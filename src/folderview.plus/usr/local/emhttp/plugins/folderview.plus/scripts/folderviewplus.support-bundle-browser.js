(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(root);
        return;
    }
    root.FolderViewPlusSupportBundleBrowser = factory(root);
    root.FolderViewPlusSupportBundleBrowserModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(root) {
    const CONSOLE_ERROR_STORAGE_KEY = 'fv.support.bundle.consoleErrors.v1';
    const CONSOLE_ERROR_LIMIT = 200;
    const CONSOLE_ERROR_RECENT_MS = 30 * 24 * 60 * 60 * 1000;
    const DASHBOARD_VISUAL_STALE_AFTER_MS = 30 * 60 * 1000;
    const clientStorageIsAvailable = (kind) => {
        try {
            return typeof root?.[kind] !== 'undefined';
        } catch (_error) {
            return false;
        }
    };

    const createCollectors = (deps = {}) => {
        const readClientDiagnosticsStorageRecord = typeof deps.readClientDiagnosticsStorageRecord === 'function'
            ? deps.readClientDiagnosticsStorageRecord
            : (() => null);
        const storageKeys = deps.storageKeys && typeof deps.storageKeys === 'object' && !Array.isArray(deps.storageKeys)
            ? deps.storageKeys
            : {};
        const sanitizeUiRecord = (uiRedactor, fieldPath, key, value) => (
            uiRedactor && typeof uiRedactor.sanitizeValue === 'function'
                ? uiRedactor.sanitizeValue(fieldPath, key, value)
                : value
        );

        const readCookieValue = (name) => {
            const safeName = String(name || '').trim();
            const rawCookie = String(root?.document?.cookie || '');
            if (!safeName || !rawCookie) {
                return '';
            }
            const prefix = `${safeName}=`;
            const parts = rawCookie.split(';');
            for (const part of parts) {
                const candidate = String(part || '').trim();
                if (candidate.startsWith(prefix)) {
                    try {
                        return decodeURIComponent(candidate.slice(prefix.length));
                    } catch (_error) {
                        return candidate.slice(prefix.length);
                    }
                }
            }
            return '';
        };

        const normalizeDockerListViewMode = (value) => {
            const raw = String(value || '').trim().toLowerCase();
            if (raw === 'advanced' || raw === 'basic') {
                return raw;
            }
            return null;
        };

        const normalizeEnum = (value, allowed, fallback = '') => {
            const normalized = String(value || '').trim().toLowerCase();
            const isAllowed = allowed instanceof Set
                ? allowed.has(normalized)
                : (Array.isArray(allowed) && allowed.includes(normalized));
            return isAllowed ? normalized : fallback;
        };

        const normalizeIsoTimestamp = (value) => {
            const parsed = Date.parse(String(value || ''));
            return Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
        };

        const normalizeAssetVersionToken = (value) => {
            const raw = String(value || '').trim();
            if (!raw || raw === '0' || raw === 'null' || raw === 'undefined' || raw === 'false') {
                return '';
            }
            return raw;
        };

        const collectBrowserCapabilities = () => ({
            clipboardWrite: Boolean(root?.navigator?.clipboard && typeof root.navigator.clipboard.writeText === 'function'),
            cookieEnabled: root?.navigator?.cookieEnabled !== false,
            fetch: typeof root?.fetch === 'function',
            mutationObserver: typeof root?.MutationObserver === 'function',
            pointerEvent: typeof root?.PointerEvent === 'function',
            resizeObserver: typeof root?.ResizeObserver === 'function',
            touchPoints: Number.isFinite(Number(root?.navigator?.maxTouchPoints)) ? Number(root.navigator.maxTouchPoints) : 0,
            viewport: {
                width: Number.isFinite(Number(root?.innerWidth)) ? Number(root.innerWidth) : 0,
                height: Number.isFinite(Number(root?.innerHeight)) ? Number(root.innerHeight) : 0,
                devicePixelRatio: Number.isFinite(Number(root?.devicePixelRatio)) ? Number(root.devicePixelRatio) : 1
            }
        });

        const collectClientStorageDiagnostics = () => {
            let preferenceSaves = null;
            try {
                const coordinator = root?.FolderViewPlusPrefsStore?.getDefaultCoordinator?.();
                preferenceSaves = coordinator?.getDiagnostics?.() || null;
            } catch (_error) {
                preferenceSaves = null;
            }
            const normalizePerformancePolicy = (source) => {
                if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
                return {
                    mode: normalizeEnum(source.mode, ['standard', 'adaptive', 'maximum'], 'standard'),
                    strict: source.strict === true,
                    reason: normalizeEnum(source.reason, ['standard-profile', 'adaptive-profile', 'large-library', 'measured-render-cost', 'maximum-profile'], 'standard-profile'),
                    folderCount: Math.max(0, Number(source.folderCount) || 0),
                    itemCount: Math.max(0, Number(source.itemCount) || 0),
                    renderMs: Math.max(0, Number(source.renderMs) || 0),
                    effectiveRefreshSeconds: Math.max(0, Number(source.effectiveRefreshSeconds) || 0),
                    expandRestoreLimit: source.expandRestoreLimit === null ? null : Math.max(0, Number(source.expandRestoreLimit) || 0),
                    previewStrategy: normalizeEnum(source.previewStrategy, ['immediate', 'deferred'], 'immediate'),
                    capturedAt: normalizeIsoTimestamp(source.capturedAt)
                };
            };
            const dockerPerformancePolicy = normalizePerformancePolicy(readClientDiagnosticsStorageRecord(storageKeys.dockerPerformancePolicy || ''));
            const vmPerformancePolicy = normalizePerformancePolicy(readClientDiagnosticsStorageRecord(storageKeys.vmPerformancePolicy || ''));
            return {
                localStorageAvailable: clientStorageIsAvailable('localStorage'),
                sessionStorageAvailable: clientStorageIsAvailable('sessionStorage'),
                dockerListViewModeCookie: normalizeDockerListViewMode(readCookieValue('docker_listview_mode')),
                preferenceSaves,
                performancePolicies: {
                    docker: dockerPerformancePolicy,
                    vm: vmPerformancePolicy
                },
                folderEditorDebug: {
                    launchPresent: Boolean(readClientDiagnosticsStorageRecord(storageKeys.launch || '')),
                    bootstrapPresent: Boolean(readClientDiagnosticsStorageRecord(storageKeys.bootstrap || '')),
                    surfacePresent: Boolean(readClientDiagnosticsStorageRecord(storageKeys.surface || ''))
                }
            };
        };

        const collectCurrentPageTelemetry = (uiRedactor) => {
            const href = String(root?.location?.href || '');
            return {
                path: String(root?.location?.pathname || ''),
                href: uiRedactor ? uiRedactor.redactUrl('uiTelemetry.currentPage.href', href) : href
            };
        };

        const collectLoadedAssetTelemetry = (uiRedactor, options = {}) => {
            const doc = root?.document || null;
            if (!doc || typeof doc.querySelectorAll !== 'function') {
                return { count: 0, entries: [] };
            }
            const entries = [];
            const seen = new Set();
            const fallbackVersionToken = normalizeAssetVersionToken(options?.pluginVersion || '');
            const sanitizedV3 = options.sanitizedV3 === true;
            const safeAssetPath = /^\/plugins\/folderview\.plus\/(?:scripts\/(?:docker|vm|dashboard|folder|folderviewplus|folderviewplus\.(?:activity-diagnostics|support-bundle-(?:browser|preview|telemetry)|settings-loader))\.js|styles\/(?:folderviewplus|folderviewplus\.diagnostics|dashboard)\.css)$/;
            const safeAssetVersion = /^(?:[0-9]{1,16}|[0-9]{4}(?:\.[0-9]{2}){2,3})$/;
            doc.querySelectorAll('script[src*="/plugins/folderview.plus/"], link[href*="/plugins/folderview.plus/"]').forEach((node) => {
                const rawUrl = String(node?.src || node?.href || '').trim();
                if (!rawUrl || seen.has(rawUrl)) {
                    return;
                }
                seen.add(rawUrl);
                let pathname;
                let rawVersionQuery = '';
                let versionQuery = '';
                let bootQuery = '';
                let versionSource = 'none';
                try {
                    const parsed = new URL(rawUrl, root?.location?.origin || 'http://fvplus.local');
                    pathname = parsed.pathname || rawUrl;
                    rawVersionQuery = String(parsed.searchParams.get('v') || '');
                    versionQuery = normalizeAssetVersionToken(rawVersionQuery);
                    bootQuery = String(parsed.searchParams.get('boot') || '');
                } catch (_error) {
                    pathname = rawUrl.replace(/^https?:\/\/[^/?#]+/i, '').replace(/[?#].*$/, '') || rawUrl;
                }
                if (sanitizedV3) {
                    if (!safeAssetPath.test(pathname)) pathname = uiRedactor.redactName('uiTelemetry.loadedAssets.entries.*.path', pathname);
                    rawVersionQuery = safeAssetVersion.test(rawVersionQuery) ? rawVersionQuery : '';
                    versionQuery = normalizeAssetVersionToken(rawVersionQuery);
                    bootQuery = /^[0-9]{1,16}$/.test(bootQuery) ? bootQuery : '';
                }
                if (versionQuery) {
                    versionSource = 'query';
                } else if (fallbackVersionToken && (!sanitizedV3 || safeAssetVersion.test(fallbackVersionToken))) {
                    versionQuery = fallbackVersionToken;
                    versionSource = 'bundleMeta.pluginVersion';
                }
                entries.push({
                    tag: String(node?.tagName || '').toLowerCase() || 'asset',
                    url: sanitizedV3 || !uiRedactor ? pathname : uiRedactor.redactUrl(`uiTelemetry.loadedAssets.entries.${entries.length}.url`, rawUrl),
                    path: pathname,
                    rawVersionQuery,
                    versionQuery,
                    versionSource,
                    bootQuery,
                    async: node?.async === true,
                    defer: node?.defer === true,
                    rel: sanitizedV3 && !['stylesheet', 'preload', 'modulepreload', 'prefetch'].includes(node?.rel) ? '' : String(node?.rel || ''),
                    media: sanitizedV3 && !['all', 'screen', 'print'].includes(node?.media) ? '' : String(node?.media || ''),
                    loaded: node?.tagName === 'LINK' ? Boolean(node.sheet) : true
                });
            });
            return {
                count: entries.length,
                entries
            };
        };

        const collectBrowserConsoleErrors = (options = {}) => {
            const fallbackStorage = readClientDiagnosticsStorageRecord(CONSOLE_ERROR_STORAGE_KEY);
            const apiSnapshot = (
                root?.FolderViewPlusFatalBanner
                && typeof root.FolderViewPlusFatalBanner.getBrowserConsoleErrorSnapshot === 'function'
            )
                ? root.FolderViewPlusFatalBanner.getBrowserConsoleErrorSnapshot()
                : null;
            const snapshot = apiSnapshot && typeof apiSnapshot === 'object' && !Array.isArray(apiSnapshot)
                ? apiSnapshot
                : {
                    storageKey: CONSOLE_ERROR_STORAGE_KEY,
                    maxEntries: CONSOLE_ERROR_LIMIT,
                    count: Array.isArray(fallbackStorage) ? fallbackStorage.length : 0,
                    entries: Array.isArray(fallbackStorage) ? fallbackStorage : []
                };
            const sessionId = String(snapshot.sessionId || '').trim();
            const retainedEntries = (Array.isArray(snapshot.entries) ? snapshot.entries : [])
                .slice(-CONSOLE_ERROR_LIMIT)
                .map((entry) => {
                    const safeEntry = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {};
                    const entrySessionId = String(safeEntry.sessionId || '').trim();
                    return {
                        ...safeEntry,
                        observedPluginVersion: String(safeEntry.observedPluginVersion || 'unknown').trim() || 'unknown',
                        currentSession: safeEntry.currentSession === true || Boolean(sessionId && entrySessionId === sessionId)
                    };
                });
            const timestamps = retainedEntries
                .map((entry) => String(entry.at || '').trim())
                .filter(Boolean)
                .sort();
            const currentSessionCount = retainedEntries.filter((entry) => entry.currentSession === true).length;
            const nowMs = Number.isFinite(Number(options.nowMs)) ? Number(options.nowMs) : Date.now();
            const recentCutoff = nowMs - CONSOLE_ERROR_RECENT_MS;
            const entries = retainedEntries.filter((entry) => entry.currentSession === true || Date.parse(String(entry.at || '')) >= recentCutoff);
            const olderEntries = retainedEntries.filter((entry) => {
                const observedAt = Date.parse(String(entry.at || ''));
                return entry.currentSession !== true && Number.isFinite(observedAt) && observedAt < recentCutoff;
            });
            const olderByCategory = {};
            olderEntries.forEach((entry) => {
                const category = String(entry.category || 'unknown').trim() || 'unknown';
                olderByCategory[category] = Math.max(0, Number(olderByCategory[category]) || 0) + 1;
            });
            const unknownAgeCount = retainedEntries.filter((entry) => !Number.isFinite(Date.parse(String(entry.at || '')))).length;
            return {
                storageKey: String(snapshot.storageKey || CONSOLE_ERROR_STORAGE_KEY),
                maxEntries: Number.isFinite(Number(snapshot.maxEntries)) ? Number(snapshot.maxEntries) : CONSOLE_ERROR_LIMIT,
                count: entries.length,
                retainedCount: retainedEntries.length,
                collectionPluginVersion: String(
                    snapshot.collectionPluginVersion || options.pluginVersion || 'unknown'
                ).trim() || 'unknown',
                firstSeenAt: String(snapshot.firstSeenAt || timestamps[0] || '').trim() || null,
                lastSeenAt: String(snapshot.lastSeenAt || timestamps[timestamps.length - 1] || '').trim() || null,
                sessionId: sessionId || null,
                sessionStartedAt: String(snapshot.sessionStartedAt || '').trim() || null,
                currentSessionCount,
                last30DaysCount: entries.filter((entry) => entry.currentSession !== true).length,
                historicalCount: Math.max(0, retainedEntries.length - currentSessionCount),
                olderCount: olderEntries.length,
                unknownAgeCount,
                olderByCategory,
                detailsScope: 'current-session-and-last-30-days',
                entries
            };
        };

        const collectStartupIncident = (uiRedactor) => {
            const api = root?.FolderViewPlusFatalBanner || null;
            const snapshot = api && typeof api.getStartupIncidentSnapshot === 'function'
                ? api.getStartupIncidentSnapshot()
                : null;
            if (!snapshot || typeof snapshot !== 'object' || snapshot.available !== true) {
                return { available: false, schemaVersion: 1 };
            }
            return sanitizeUiRecord(
                uiRedactor,
                'uiTelemetry.startupIncident',
                'startupIncident',
                { ...snapshot, available: true }
            );
        };

        const collectDockerPageDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerPage || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dockerDiagnostics.pageSnapshot', 'pageSnapshot', {
                available: true,
                ...record
            });
        };

        const collectDockerCompatibilityDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerCompatibility || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(
                uiRedactor,
                'uiTelemetry.dockerDiagnostics.compatibility',
                'compatibility',
                { available: true, ...record }
            );
        };

        const collectDockerBulkUpdateTrace = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerBulkUpdateTrace || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dockerDiagnostics.bulkUpdateTrace', 'bulkUpdateTrace', {
                available: true,
                ...record
            });
        };
        const collectDockerRequestBundleTrace = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerRequestBundleTrace || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dockerDiagnostics.requestBundleTrace', 'requestBundleTrace', {
                available: true,
                ...record
            });
        };
        const collectDockerTraceHealth = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerTraceHealth || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dockerDiagnostics.traceHealth', 'traceHealth', {
                available: true,
                ...record
            });
        };
        const collectDockerRefreshDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerRefreshDiagnostics || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dockerDiagnostics.refreshDiagnostics', 'refreshDiagnostics', {
                available: true,
                ...record
            });
        };
        const collectDashboardLayoutDiagnostics = (uiRedactor) => {
            const collectType = (type, storageKey) => {
                const record = readClientDiagnosticsStorageRecord(storageKey || '');
                if (!record || typeof record !== 'object' || Array.isArray(record)) {
                    return { available: false };
                }
                return sanitizeUiRecord(
                    uiRedactor,
                    `uiTelemetry.dashboardLayout.${type}`,
                    type,
                    { available: true, ...record }
                );
            };
            return {
                docker: collectType('docker', storageKeys.dashboardLayoutDocker),
                vm: collectType('vm', storageKeys.dashboardLayoutVm)
            };
        };

        const collectDashboardVisualDiagnostics = (uiRedactor, options = {}) => {
            const normalizeGeometrySnapshot = snapshot => snapshot?.geometry ? { ...snapshot, geometry: root.FolderViewPlusUiStateDiagnostics?.normalizeDashboardGeometry?.(snapshot.geometry) || { available: false } } : snapshot;
            const currentPluginVersion = String(options.pluginVersion || '').trim();
            const currentCapabilities = collectBrowserCapabilities();
            const collectType = (type, storageKey) => {
                const record = readClientDiagnosticsStorageRecord(storageKey || '');
                if (!record || typeof record !== 'object' || Array.isArray(record)) {
                    return {
                        available: false,
                        freshness: 'unavailable',
                        captureQuality: {
                            status: 'missing',
                            reasons: ['no-dashboard-visual-snapshot']
                        }
                    };
                }
                const latest = record.latest && typeof record.latest === 'object' && !Array.isArray(record.latest)
                    ? record.latest
                    : null;
                if (!latest) {
                    return {
                        available: false,
                        freshness: 'unavailable',
                        captureQuality: {
                            status: 'missing',
                            reasons: ['no-dashboard-visual-snapshot']
                        }
                    };
                }
                const capturedAtMs = Date.parse(String(latest.capturedAt || ''));
                const ageMs = Number.isFinite(capturedAtMs) ? Math.max(0, Date.now() - capturedAtMs) : null;
                const capturedPluginVersion = String(latest.pluginVersion || '').trim();
                const versionMismatch = Boolean(
                    currentPluginVersion
                    && capturedPluginVersion
                    && currentPluginVersion !== capturedPluginVersion
                );
                const stale = ageMs === null || ageMs > DASHBOARD_VISUAL_STALE_AFTER_MS;
                const capturedTouchCapable = Boolean(
                    Number(latest.environment?.input?.touchPoints || 0) > 0
                    || latest.environment?.input?.coarsePointer === true
                    || latest.environment?.input?.mobileHint === true
                );
                const currentTouchCapable = Boolean(
                    Number(currentCapabilities.touchPoints || 0) > 0
                    || root?.matchMedia?.('(pointer: coarse)')?.matches === true
                    || root?.navigator?.userAgentData?.mobile === true
                );
                const environmentMismatch = capturedTouchCapable !== currentTouchCapable
                    || String(latest.environment?.viewportClass || '') !== (
                        currentCapabilities.viewport?.width <= 600
                            ? 'phone-size'
                            : (currentCapabilities.viewport?.width <= 1024 ? 'tablet-size' : 'desktop-size')
                    );
                const reasons = [];
                if (versionMismatch) reasons.push('plugin-version-mismatch');
                if (stale) reasons.push('stale-dashboard-snapshot');
                if (environmentMismatch) reasons.push('export-environment-differs');
                if (latest.verdict?.status === 'error') reasons.push('render-verdict-error');
                if (latest.verdict?.status === 'warning') reasons.push('render-verdict-warning');
                const freshness = versionMismatch ? 'version-mismatch' : (stale ? 'stale' : 'fresh');
                const result = {
                    available: true,
                    schemaVersion: Math.max(1, Number(record.schemaVersion) || 1),
                    type,
                    capturedAt: String(latest.capturedAt || '') || null,
                    ageMs,
                    freshness,
                    capturedPluginVersion: capturedPluginVersion || null,
                    currentPluginVersion: currentPluginVersion || null,
                    capturedOnTouchCapableDevice: capturedTouchCapable,
                    capturedViewportClass: String(latest.environment?.viewportClass || '') || null,
                    environmentComparison: {
                        currentRoute: String(root?.location?.pathname || ''),
                        capturedRoute: String(latest.origin?.route || latest.environment?.route || ''),
                        currentTouchCapable,
                        capturedTouchCapable,
                        differs: environmentMismatch
                    },
                    captureQuality: {
                        status: reasons.length === 0 ? 'ready' : (latest.verdict?.status === 'error' ? 'error' : 'attention'),
                        reasons
                    },
                    latest: normalizeGeometrySnapshot(latest),
                    historyCount: Array.isArray(record.snapshots) ? record.snapshots.length : 0,
                    snapshots: Array.isArray(record.snapshots) ? record.snapshots.slice(-12).map(normalizeGeometrySnapshot) : []
                };
                return sanitizeUiRecord(
                    uiRedactor,
                    `uiTelemetry.dashboardVisual.${type}`,
                    type,
                    result
                );
            };
            return {
                schemaVersion: 1,
                staleAfterMs: DASHBOARD_VISUAL_STALE_AFTER_MS,
                docker: collectType('docker', storageKeys.dashboardVisualDocker),
                vm: collectType('vm', storageKeys.dashboardVisualVm)
            };
        };

        const collectDashboardLifecycleDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dashboardLifecycle || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.dashboardLifecycle', 'dashboardLifecycle', {
                available: true,
                ...record
            });
        };

        const collectRuntimePageDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.runtimePageDiagnostics || '');
            const runtimeDiagnostics = deps.runtimePageDiagnostics || root?.FolderViewPlusFoundationModules?.runtimePageDiagnostics;
            const normalized = runtimeDiagnostics?.normalizeRecord?.(record) || { schemaVersion: 1, expiresAfterMs: 0, maxCapturesPerSurface: 0, surfaces: { docker: [], vm: [], dashboard: [] } };
            const surfaces = normalized.surfaces;
            const count = Object.values(surfaces).reduce((total, entries) => total + entries.length, 0);
            const menuDiagnostics = deps.runtimeMenuDiagnostics || root?.FolderViewPlusFoundationModules?.runtimeMenuDiagnostics;
            const menuActions = menuDiagnostics?.read?.() || [];
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.runtimePageDiagnostics', 'runtimePageDiagnostics', {
                available: count > 0 || menuActions.length > 0,
                schemaVersion: normalized.schemaVersion,
                expiresAfterMs: normalized.expiresAfterMs,
                maxCapturesPerSurface: normalized.maxCapturesPerSurface,
                count,
                surfaces,
                menuActions
            });
        };

        const collectVmLifecycleDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.vmLifecycle || '');
            if (!record || typeof record !== 'object' || Array.isArray(record)) {
                return { available: false };
            }
            return sanitizeUiRecord(uiRedactor, 'uiTelemetry.vmLifecycle', 'vmLifecycle', {
                available: true,
                ...record
            });
        };

        return Object.freeze({
            collectBrowserCapabilities,
            collectClientStorageDiagnostics,
            collectCurrentPageTelemetry,
            collectLoadedAssetTelemetry,
            collectBrowserConsoleErrors,
            collectStartupIncident,
            collectDockerPageDiagnostics,
            collectDockerCompatibilityDiagnostics,
            collectDockerBulkUpdateTrace,
            collectDockerRequestBundleTrace,
            collectDockerTraceHealth,
            collectDockerRefreshDiagnostics,
            collectDashboardLayoutDiagnostics,
            collectDashboardVisualDiagnostics,
            collectRuntimePageDiagnostics,
            collectDashboardLifecycleDiagnostics,
            collectVmLifecycleDiagnostics
        });
    };

    return Object.freeze({
        createCollectors,
        clientStorageIsAvailable,
        CONSOLE_ERROR_STORAGE_KEY,
        CONSOLE_ERROR_LIMIT,
        CONSOLE_ERROR_RECENT_MS,
        DASHBOARD_VISUAL_STALE_AFTER_MS
    });
}));
