(function fvplusDashboardScope(window, $) {
if (!window || !$) {
    return;
}
const folderContract = window.FolderViewPlusFolderContract || null;
const requestClient = window.FolderViewPlusRequest || null;
const runtimePerformanceTelemetryModule = window.FolderViewPlusRuntimePerformanceTelemetry || null;
const dashboardRuntimePerformanceTelemetry = runtimePerformanceTelemetryModule?.getOrCreate?.('dashboard', { window, document }) || null;
const runtimeSnapshotApi = window.FolderViewPlusRuntimeSnapshot || null;
const prefsStoreModule = window.FolderViewPlusPrefsStore || null;
const runtimeShared = window.FolderViewDockerRuntimeShared || {};
const runtimeHostAdapters = window.FolderViewPlusRuntimeHostAdapters || null;
const runtimeFolderOrdering = window.FolderViewPlusRuntimeFolderOrdering || null;
const { orderChildFolderIds } = window.FolderViewPlusFoundationModules?.utilityOrdering || {};
const runtimeLiveRefreshModule = window.FolderViewPlusFoundationModules?.runtimeLiveRefresh || null;
const dashboardHostAdapterModule = window.FolderViewPlusDashboardHostAdapter || null;
const dashboardRuntimeSurfaceModule = window.FolderViewPlusDashboardRuntimeSurface || null;
const dashboardStateStoreModule = window.FolderViewPlusDashboardStateStore || null;
const dockerRuntimeReconcileModule = window.FolderViewPlusDockerRuntimeReconcile || null;
const dashboardDockerProviderRegistry = window.FolderViewPlusDockerProviders?.getDefaultRegistry?.({ window, document, transport: window.FolderViewPlusRuntimeTransport || null }) || null;
void dashboardDockerProviderRegistry?.prepare?.({ timeoutMs: 4000 }).catch?.(() => {});
const resolveDashboardPerformancePolicy = typeof runtimeShared.resolveRuntimePerformanceProfile === 'function'
    ? runtimeShared.resolveRuntimePerformanceProfile
    : (prefs = {}, counts = {}) => ({
        mode: prefs?.performanceMode === true ? 'adaptive' : 'standard',
        performanceMode: prefs?.performanceMode === true,
        reduceMotion: prefs?.performanceMode === true,
        strict: false,
        reason: 'fallback-policy',
        folderCount: Number(counts?.folderCount || 0),
        itemCount: Number(counts?.itemCount || 0),
        minLiveRefreshSeconds: prefs?.performanceMode === true ? 20 : 0
    });
const memberIdentityModule = window.FolderViewPlusMemberIdentity || null;
const dashboardT = (key, fallback = '', ...params) => (
    window.FolderViewPlusI18n?.t(key, fallback, ...params) || fallback || key
);
const localDefaultFolderStatusColors = {
    started: '#55b72d',
    paused: '#b8860b',
    stopped: '#ff4d4d',
    text: '#ffffff'
};
const localResolvedFolderStatusColors = {
    started: 'var(--fvplus-folder-status-started, var(--fvplus-status-started, var(--fvplus-theme-foreground, currentColor)))',
    paused: 'var(--fvplus-folder-status-paused, var(--fvplus-status-paused, #b8860b))',
    stopped: 'var(--fvplus-folder-status-stopped, var(--fvplus-status-stopped, #ff4d4d))'
};
const DEFAULT_FOLDER_ACCENT_COLOR = folderContract?.DEFAULT_FOLDER_ACCENT_COLOR || '#ffca63';
const getPreviewHoverAnimationClass = (settings = {}) => {
    const normalized = String(settings?.preview_hover_animation || settings?.previewHoverAnimation || '').trim().toLowerCase();
    const aliases = { grow: 'pop', pulse: 'glow', spin: 'flip' };
    const token = aliases[normalized] || normalized;
    return ['lift', 'bounce', 'pop', 'glow', 'flip', 'wiggle'].includes(token) ? `fv-hover-animation-${token}` : '';
};
const themeResolver = window.FolderViewPlusThemeResolver || null;
const applyDashboardResolvedThemeTokens = (reason = 'dashboard:initial') => {
    if (window.FolderViewPlusThemeResolverModuleLoaded !== true || !themeResolver) {
        return null;
    }
    return themeResolver.applyResolvedThemeTokens(reason, {
        root: document.body,
        modeInput: 'auto'
    });
};
const normalizeStatusHexColor = (value, fallback) => {
    if (typeof value !== 'string') {
        return fallback;
    }
    const trimmed = value.trim();
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
        return fallback;
    }
    if (trimmed.length === 4) {
        return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase();
    }
    return trimmed.toLowerCase();
};
const resolveDashboardFolderStatusColors = (settings) => {
    const colors = typeof utils.getFolderStatusColors === 'function'
        ? utils.getFolderStatusColors(settings)
        : localDefaultFolderStatusColors;
    if (settings?.status_color_lock === true || settings?.statusColorLock === true) {
        return { ...colors, text: colors.text || '' };
    }
    return {
        started: colors.started,
        paused: colors.paused === localDefaultFolderStatusColors.paused
            ? localResolvedFolderStatusColors.paused
            : colors.paused,
        stopped: colors.stopped === localDefaultFolderStatusColors.stopped
            ? localResolvedFolderStatusColors.stopped
            : colors.stopped,
        text: colors.text || ''
    };
};
const applyDashboardFolderStatusTextColor = ($statusText, color) => { if ($statusText?.length) $statusText.css('color', color || ''); };
const isFolderAccentEnabled = typeof folderContract?.isFolderAccentEnabled === 'function'
    ? folderContract.isFolderAccentEnabled
    : ((settings) => {
        const source = settings && typeof settings === 'object' ? settings : {};
        if (!Object.prototype.hasOwnProperty.call(source, 'folder_accent_enabled')) {
            return false;
        }
        const raw = source.folder_accent_enabled;
        if (typeof raw === 'string') {
            const normalized = raw.trim().toLowerCase();
            return normalized === '1' || normalized === 'true' || normalized === 'on' || normalized === 'yes';
        }
        return raw === true || raw === 1;
    });
const utils = window.FolderViewPlusUtils || {
    normalizePrefs: () => ({
        sortMode: 'created',
        manualOrder: [],
        autoRules: [],
        runtimePrefsSchema: 5,
        liveRefreshEnabled: false,
        liveRefreshSeconds: 20,
        performanceProfile: 'standard',
        performanceMode: false,
        lazyPreviewEnabled: false,
        lazyPreviewThreshold: 30,
        dashboard: {
            layout: 'classic',
            expandToggle: true,
            greyscale: false,
            folderLabel: true,
            privacyMode: false,
            privacyMaskNames: true,
            privacyMaskContainerIps: true,
            privacyMaskLocalIps: true,
            privacyMaskPorts: true,
            privacyMaskVolumePaths: true,
            privacyMaskImageRegistry: true,
            privacyMaskVmDiskPaths: true,
            privacyMaskMacAddresses: true,
            privacyMaskPublicIps: true,
            privacyMaskInterfaces: true,
            privacyMaskExternalUrls: true,
            previewContext: 'native',
            previewTrigger: 'click',
            previewGraph: 1,
            previewGraphTime: 60
        },
        health: {
            cardsEnabled: true,
            runtimeBadgeEnabled: false,
            warnStoppedPercent: 60,
            criticalStoppedPercent: 90,
            profile: 'balanced',
            updatesMode: 'maintenance',
            allStoppedMode: 'critical'
        }
    }),
    getAutoRuleMatches: () => [],
    DEFAULT_FOLDER_STATUS_COLORS: localDefaultFolderStatusColors,
    getFolderStatusColors: (settings) => {
        const incoming = settings && typeof settings === 'object' ? settings : {};
        return {
            started: normalizeStatusHexColor(incoming.status_color_started, localDefaultFolderStatusColors.started),
            paused: normalizeStatusHexColor(incoming.status_color_paused, localDefaultFolderStatusColors.paused),
            stopped: normalizeStatusHexColor(incoming.status_color_stopped, localDefaultFolderStatusColors.stopped),
            text: ((normalized, hasMarker) => (hasMarker ? (incoming.status_color_text_explicit === true || incoming.statusColorTextExplicit === true) : normalized !== localDefaultFolderStatusColors.text) ? normalized : '')(normalizeStatusHexColor(incoming.status_color_text, localDefaultFolderStatusColors.text), Object.prototype.hasOwnProperty.call(incoming, 'status_color_text_explicit') || Object.prototype.hasOwnProperty.call(incoming, 'statusColorTextExplicit'))
        };
    },
    escapeHtml: (value) => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;'),
    sanitizeImageSrc: (value, fallback = '/plugins/dynamix.docker.manager/images/question.png') => {
        const raw = String(value || '').trim();
        if (!raw || /^javascript:/i.test(raw)) {
            return fallback;
        }
        return String(raw)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },
    DASHBOARD_LAYOUT_OPTIONS: Object.freeze(['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed']),
    DASHBOARD_LAYOUT_LABELS: Object.freeze({
        classic: 'Classic',
        legacy: 'Legacy',
        fullwidth: 'Full Width',
        accordion: 'Accordion',
        inset: 'Inset',
        compactmatrix: 'Compact Matrix',
        embossed: 'Embossed'
    }),
    normalizeDashboardLayout: (value) => {
        const normalized = String(value || '').trim().toLowerCase();
        return ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed'].includes(normalized)
            ? normalized
            : 'classic';
    },
    normalizeDashboardOverflowMode: (value) => {
        const normalized = String(value || '').trim().toLowerCase();
        return ['default', 'expand_row', 'scroll'].includes(normalized) ? normalized : 'default';
    }
};
const reconcileDashboardMemberIdentities = (type, folders, runtimeInfo) => {
    if (!memberIdentityModule || typeof memberIdentityModule.reconcileFolders !== 'function') {
        return folders;
    }
    const result = memberIdentityModule.reconcileFolders(type, folders, runtimeInfo);
    const patches = result?.patches && typeof result.patches === 'object' ? result.patches : {};
    if (Object.keys(patches).length > 0 && typeof window.FolderViewPlusRequest?.postJson === 'function') {
        window.FolderViewPlusRequest.postJson('/plugins/folderview.plus/server/reconcile_member_identities.php', {
            type,
            patches: JSON.stringify(patches)
        }, { retries: 0 }).catch((error) => {
            console.warn(`folderview.plus: ${type} member identity reconciliation could not be persisted from Dashboard.`, error);
        });
    }
    window.FolderViewPlusMemberIdentityDiagnostics = {
        ...(window.FolderViewPlusMemberIdentityDiagnostics || {}),
        [type]: result?.diagnostics || {}
    };
    return result?.folders || folders;
};
const dashboardPrefsCoordinator = window.FolderViewPlusPrefsStore?.getDefaultCoordinator({
    normalizePrefs: utils.normalizePrefs,
    request: window.FolderViewPlusRequest
}) || null;
const dashboardLayoutStateStore = prefsStoreModule?.getDefaultDashboardLayoutStateStore?.({ window }) || null;
const readDashboardPrefsRevision = (prefs) => Math.max(
    0,
    Number.parseInt(String(prefs?._metadata?.prefsRevision ?? '0'), 10) || 0
);
const recordDashboardLayoutTransition = (type, event = {}) => (
    dashboardLayoutStateStore?.recordTransition?.(type, event) || null
);
const recordDashboardLayoutHydration = (type, prefs = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const committedLayout = normalizeDashboardLayoutMode(prefs?.dashboard?.layout);
    const previousLayout = dashboardLayoutStateStore?.read?.(resolvedType)?.currentPreference || null;
    return recordDashboardLayoutTransition(resolvedType, {
        requestedLayout: null,
        previousLayout,
        committedLayout,
        source: 'hydration',
        preferenceRevision: readDashboardPrefsRevision(prefs),
        outcome: previousLayout === committedLayout ? 'reconciled' : 'hydrated'
    });
};
const normalizeDashboardPrefsResponse = (type, response = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalized = utils.normalizePrefs({
        ...(response?.prefs || {}),
        _metadata: response?.metadata || response?.prefs?._metadata || {}
    });
    return dashboardPrefsCoordinator
        ? dashboardPrefsCoordinator.reconcile(resolvedType, normalized)
        : normalized;
};
const dashboardBrowserStorage = utils.resolveBrowserStorage(undefined, window),
    dashboardStorageWriter = dashboardBrowserStorage && typeof utils.createBatchedStorageWriter === 'function'
    ? utils.createBatchedStorageWriter(dashboardBrowserStorage, {
        defaultDelayMs: 84,
        idleTimeoutMs: 900
    })
    : null;
const dashboardExpandedStateStore = dashboardStateStoreModule?.createStore?.({
    window,
    storage: dashboardBrowserStorage,
    writer: dashboardStorageWriter
}) || null;
const persistDashboardLayoutTelemetry = (type, snapshot = {}) => {
    dashboardLayoutStateStore?.recordMeasurement?.(type, snapshot);
};
const FOLDER_LABEL_KEYS = ['folderview.plus', 'folder.view3', 'folder.view2', 'folder.view'];
const getFolderLabelValue = (labels) => {
    const source = labels && typeof labels === 'object' ? labels : {};
    for (const key of FOLDER_LABEL_KEYS) {
        if (typeof source[key] === 'string' && source[key].trim() !== '') {
            return source[key].trim();
        }
    }
    return '';
};
const dashboardFolderMatchCacheModule = window.FolderViewPlusDashboardFolderMatchCache || null;
const dashboardBootstrapMissingModules = [];
if (!window.FolderViewPlusUtils || typeof window.FolderViewPlusUtils.normalizePrefs !== 'function') {
    dashboardBootstrapMissingModules.push('folderviewplus.utils.js');
}
if (
    !window.FolderViewPlusRequest
    || typeof window.FolderViewPlusRequest.getJson !== 'function'
    || typeof window.FolderViewPlusRequest.postJson !== 'function'
) {
    dashboardBootstrapMissingModules.push('folderviewplus.request.js');
}
if (!runtimeHostAdapters || typeof runtimeHostAdapters.getOrCreate !== 'function') {
    dashboardBootstrapMissingModules.push('runtime.host-adapter.js');
}
if (!runtimeFolderOrdering || typeof runtimeFolderOrdering.createOrderCursor !== 'function') {
    dashboardBootstrapMissingModules.push('runtime.folder-ordering.js');
}
if (!runtimeLiveRefreshModule || typeof runtimeLiveRefreshModule.createController !== 'function') {
    dashboardBootstrapMissingModules.push('runtime.live-refresh.js');
}
if (!window.FolderViewPlusDashboardFolderMatchCache || typeof window.FolderViewPlusDashboardFolderMatchCache.createApi !== 'function') {
    dashboardBootstrapMissingModules.push('dashboard.folder-match-cache.js');
}
if (!dashboardHostAdapterModule || typeof dashboardHostAdapterModule.getOrCreate !== 'function') {
    dashboardBootstrapMissingModules.push('dashboard.host-adapter.js');
}
if (!dashboardRuntimeSurfaceModule || typeof dashboardRuntimeSurfaceModule.createApi !== 'function') {
    dashboardBootstrapMissingModules.push('dashboard.runtime-surface.js');
}
if (!dashboardExpandedStateStore) {
    dashboardBootstrapMissingModules.push('dashboard.state-store.js');
}
if (
    !window.FolderViewPlusDashboardLayoutQuickRail
    || typeof window.FolderViewPlusDashboardLayoutQuickRail.createController !== 'function'
) {
    dashboardBootstrapMissingModules.push('dashboard.layout-quickrail.js');
}
if (
    !window.FolderViewPlusDashboardVisualDiagnostics
    || typeof window.FolderViewPlusDashboardVisualDiagnostics.createController !== 'function'
) {
    dashboardBootstrapMissingModules.push('dashboard.visual-diagnostics.js');
}
if (dashboardBootstrapMissingModules.length > 0) {
    const error = new Error(`FolderView Plus Dashboard bootstrap failed. Missing modules: ${dashboardBootstrapMissingModules.join(', ')}`);
    error.fvplusBannerShown = true;
    window.FolderViewPlusFatalBanner?.reportMissingModules?.(dashboardBootstrapMissingModules, {
        context: 'Dashboard',
        hostSelector: '#fvplus-dashboard-runtime-banner-host',
        code: 'FVPLUS-DSH-BOOT-001',
        phase: 'module-load',
        category: 'missing-module'
    });
    return;
}
if (!dashboardFolderMatchCacheModule || typeof dashboardFolderMatchCacheModule.createApi !== 'function') {
    console.error('folderview.plus dashboard: missing dashboard.folder-match-cache.js');
    return;
}
const dashboardFolderMatchCacheApi = dashboardFolderMatchCacheModule.createApi({
    utils,
    getFolderLabelValue
});
const dashboardRuntimeSurfaceApi = dashboardRuntimeSurfaceModule.createApi({
    window,
    document,
    $,
    translate: (key) => key === 'unknown' ? dashboardT('common.runtime.unknown', 'Unknown') : $.i18n(key)
});
const {
    sortFolderIdsByPrefs,
    filterDashboardToRootFolders,
    buildFolderChildrenIndex,
    aggregateRootMatchCache,
    isDashboardFolderToken,
    reorderFolderSlotsInBaseOrder,
    parseJsonPayloadSafe,
    buildDockerStateSignature,
    buildVmStateSignature,
    buildDashboardDockerFolderMatchCache,
    buildDashboardVmFolderMatchCache
} = dashboardFolderMatchCacheApi;
const escapeHtml = typeof utils.escapeHtml === 'function'
    ? utils.escapeHtml
    : ((value) => String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;'));
const sanitizeImageSrc = typeof utils.sanitizeImageSrc === 'function'
    ? utils.sanitizeImageSrc
    : ((value, fallback = '/plugins/dynamix.docker.manager/images/question.png') => {
        const raw = String(value || '').trim();
        if (!raw || /^javascript:/i.test(raw)) {
            return fallback;
        }
        return escapeHtml(raw);
    });
const DEFAULT_FOLDER_ICON_PATH = '/plugins/folderview.plus/images/folder-icon.png';
const WEBUI_OPEN_REL = 'noopener';
const getSafeWebUiUrl = (value) => {
    const raw = String(value || '').trim();
    return raw && !/^javascript:/i.test(raw) ? raw : '';
};
const openWebUiInNewTab = (url) => {
    const safeUrl = getSafeWebUiUrl(url);
    if (!safeUrl) {
        return false;
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = WEBUI_OPEN_REL;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
};
const dashboardAdvancedPreviewModule = window.FolderViewPlusDashboardAdvancedPreview || null;
const dashboardAdvancedPreviewApi = dashboardAdvancedPreviewModule && typeof dashboardAdvancedPreviewModule.createApi === 'function'
    ? dashboardAdvancedPreviewModule.createApi({
        window,
        document,
        $,
        escapeHtml,
        sanitizeImageSrc,
        getSafeWebUiUrl,
        openWebUiInNewTab
    })
    : null;
const getDashboardAdvancedPreviewSettings = () => {
    const dashboard = folderTypePrefs.docker.dashboard || {};
    if (dashboard.previewContext === 'advanced') dashboardCpuRequest ??= refreshDashboardDockerCpuCores();
    const graph = Number(dashboard.previewGraph);
    const graphTime = Number(dashboard.previewGraphTime);
    return {
        previewContext: dashboard.previewContext === 'advanced' ? 'advanced' : 'native',
        previewTrigger: dashboard.previewTrigger === 'hover' ? 'hover' : 'click',
        previewGraph: Number.isFinite(graph) ? Math.max(0, Math.min(4, Math.round(graph))) : 1,
        previewGraphTime: Number.isFinite(graphTime) ? Math.max(5, Math.min(600, Math.round(graphTime))) : 60
    };
};
const resolveDashboardPreviewActionPrefs = (settings = {}) => (
    typeof utils.resolvePreviewActionPrefs === 'function'
        ? utils.resolvePreviewActionPrefs(settings)
        : {
            preview_webui: settings?.preview_webui === true,
            preview_console: settings?.preview_console === true,
            preview_logs: settings?.preview_logs === true
        }
);
const attachDashboardAdvancedPreviewIfEnabled = ($containerEl, ct, folder) => {
    if (!dashboardAdvancedPreviewApi || typeof dashboardAdvancedPreviewApi.attachAdvancedPreview !== 'function') {
        return false;
    }
    if (!$containerEl || !$containerEl.length || !ct || typeof ct !== 'object') {
        return false;
    }
    const settings = getDashboardAdvancedPreviewSettings();
    if (settings.previewContext !== 'advanced') return false;
    const $handle = $containerEl.children('span.hand').first();
    const folderSettings = folder && typeof folder === 'object' ? (folder.settings || {}) : {};
    const actionPrefs = resolveDashboardPreviewActionPrefs(folderSettings);
    return dashboardAdvancedPreviewApi.attachAdvancedPreview({
        triggerEl: $handle.length ? $handle : $containerEl,
        ct,
        getCurrentEntry: () => dashboardRuntimeInfoByType.docker[ct.info?.Name],
        cpus: () => dashboardDockerCpuCores || window.fvplusCpuCores || window.fv3CpuCores || 1,
        settings: {
            previewTrigger: settings.previewTrigger,
            previewGraph: settings.previewGraph,
            previewGraphTime: settings.previewGraphTime,
            ...actionPrefs
        }
    });
};
const appendDashboardDockerMemberQuickActions = ($containerEl, ct, settings = {}) => {
    if (!$containerEl || !$containerEl.length || !ct || typeof ct !== 'object') {
        return;
    }
    const actionPrefs = resolveDashboardPreviewActionPrefs(settings);
    const allowWebUiAction = actionPrefs.preview_webui === true;
    const allowConsoleAction = actionPrefs.preview_console === true;
    const allowLogsAction = actionPrefs.preview_logs === true;
    let $targetForAppend = $containerEl.children('span.inner').last();
    if (!$targetForAppend.length) {
        $targetForAppend = $containerEl;
    }
    if (!$targetForAppend.length) {
        return;
    }

    let $actionBar = $targetForAppend.children('span.fv-dashboard-member-actions');
    if (!$actionBar.length) {
        $actionBar = $('<span class="fv-dashboard-member-actions"></span>');
        $targetForAppend.append($actionBar);
    } else {
        $actionBar.empty();
    }

    if (allowWebUiAction) {
        const $web = $(
            '<a class="fv-dashboard-member-action fv-dashboard-member-webui" target="_blank" rel="noopener noreferrer" title="WebUI" aria-label="WebUI">' +
                '<i class="fa fa-globe" aria-hidden="true"></i>' +
            '</a>'
        );
        $web.on('click', (event) => {
            event.preventDefault();
            openWebUiInNewTab($web.attr('href'));
        });
        $actionBar.append($web);
        dashboardRuntimeSurfaceApi.syncDockerWebUiAction($containerEl, ct, getSafeWebUiUrl);
    }

    const containerName = String(ct?.info?.Name || '').trim();
    const containerShell = String(ct?.info?.Shell || 'sh').trim() || 'sh';
    if (containerName && typeof window.openTerminal === 'function') {
        if (allowConsoleAction) {
            const $console = $(
                '<a href="#" class="fv-dashboard-member-action fv-dashboard-member-console" title="Console" aria-label="Console">' +
                    '<i class="fa fa-terminal" aria-hidden="true"></i>' +
                '</a>'
            );
            $console.on('click', (event) => {
                event.preventDefault();
                window.openTerminal('docker', containerName, containerShell);
            });
            $actionBar.append($console);
        }

        if (allowLogsAction) {
            const $logs = $(
                '<a href="#" class="fv-dashboard-member-action fv-dashboard-member-logs" title="Logs" aria-label="Logs">' +
                    '<i class="fa fa-bars" aria-hidden="true"></i>' +
                '</a>'
            );
            $logs.on('click', (event) => {
                event.preventDefault();
                window.openTerminal('docker', containerName, '.log');
            });
            $actionBar.append($logs);
        }
    }

    if (!$actionBar.children().length) {
        $actionBar.remove();
    }
};
const DASHBOARD_DEBUG_MODE = false;
const dashboardDebugLog = (...args) => {
    if (DASHBOARD_DEBUG_MODE) {
        console.log(...args);
    }
};
const DASHBOARD_LAYOUT_MODES = Array.isArray(utils.DASHBOARD_LAYOUT_OPTIONS)
    ? utils.DASHBOARD_LAYOUT_OPTIONS
    : ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed'];
const DASHBOARD_LAYOUT_LABEL_FALLBACKS = utils.DASHBOARD_LAYOUT_LABELS || Object.freeze({
    classic: 'Classic',
    legacy: 'Legacy',
    fullwidth: 'Full Width',
    accordion: 'Accordion',
    inset: 'Inset',
    compactmatrix: 'Compact Matrix',
    embossed: 'Embossed'
});
const DASHBOARD_LAYOUT_LABELS = Object.freeze({
    classic: dashboardT('dashboard.layout.classic', DASHBOARD_LAYOUT_LABEL_FALLBACKS.classic || 'Classic'),
    legacy: dashboardT('dashboard.layout.legacy', DASHBOARD_LAYOUT_LABEL_FALLBACKS.legacy || 'Legacy'),
    fullwidth: dashboardT('dashboard.layout.fullwidth', DASHBOARD_LAYOUT_LABEL_FALLBACKS.fullwidth || 'Full Width'),
    accordion: dashboardT('dashboard.layout.accordion', DASHBOARD_LAYOUT_LABEL_FALLBACKS.accordion || 'Accordion'),
    inset: dashboardT('dashboard.layout.inset', DASHBOARD_LAYOUT_LABEL_FALLBACKS.inset || 'Inset'),
    compactmatrix: dashboardT('dashboard.layout.compactmatrix', DASHBOARD_LAYOUT_LABEL_FALLBACKS.compactmatrix || 'Compact Matrix'),
    embossed: dashboardT('dashboard.layout.embossed', DASHBOARD_LAYOUT_LABEL_FALLBACKS.embossed || 'Embossed')
});
const normalizeDashboardLayoutMode = typeof utils.normalizeDashboardLayout === 'function'
    ? utils.normalizeDashboardLayout
    : ((value) => {
        const normalized = String(value || '').trim().toLowerCase();
        return DASHBOARD_LAYOUT_MODES.includes(normalized) ? normalized : 'classic';
    });
const normalizeDashboardOverflowMode = typeof utils.normalizeDashboardOverflowMode === 'function'
    ? utils.normalizeDashboardOverflowMode
    : ((value) => {
        const normalized = String(value || '').trim().toLowerCase();
        return ['default', 'expand_row', 'scroll'].includes(normalized) ? normalized : 'default';
    });
const dashboardLayoutQuickRailModule = window.FolderViewPlusDashboardLayoutQuickRail || null;
const dashboardVisualDiagnosticsModule = window.FolderViewPlusDashboardVisualDiagnostics || null;
const normalizeDashboardPrefsForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const prefs = folderTypePrefs[resolvedType];
    const dashboard = prefs?.dashboard && typeof prefs.dashboard === 'object'
        ? prefs.dashboard
        : {};
    return {
        layout: typeof utils.normalizeDashboardLayout === 'function'
            ? utils.normalizeDashboardLayout(dashboard.layout)
            : normalizeDashboardLayoutMode(dashboard.layout),
        expandToggle: dashboard.expandToggle !== false,
        greyscale: dashboard.greyscale === true,
        folderLabel: dashboard.folderLabel !== false,
        privacyMode: dashboard.privacyMode === true,
        privacyMaskNames: dashboard.privacyMaskNames !== false,
        privacyMaskContainerIps: dashboard.privacyMaskContainerIps !== false,
        privacyMaskLocalIps: dashboard.privacyMaskLocalIps !== false,
        privacyMaskPorts: dashboard.privacyMaskPorts !== false,
        privacyMaskVolumePaths: dashboard.privacyMaskVolumePaths !== false,
        privacyMaskImageRegistry: dashboard.privacyMaskImageRegistry !== false,
        privacyMaskVmDiskPaths: dashboard.privacyMaskVmDiskPaths !== false,
        privacyMaskMacAddresses: dashboard.privacyMaskMacAddresses !== false,
        privacyMaskPublicIps: dashboard.privacyMaskPublicIps !== false,
        privacyMaskInterfaces: dashboard.privacyMaskInterfaces !== false,
        privacyMaskExternalUrls: dashboard.privacyMaskExternalUrls !== false
    };
};
const dashboardTypeMeta = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    return {
        type: resolvedType,
        tbodySelector: resolvedType === 'vm' ? 'tbody#vm_view' : 'tbody#docker_view',
        outerSelector: resolvedType === 'vm' ? 'span.outer.vms.folder-vm' : 'span.outer.apps.folder-docker'
    };
};
let dashboardQuickRailController = null;
let dashboardVisualDiagnosticsController = null;
const getDashboardVisualDiagnosticsController = () => {
    if (dashboardVisualDiagnosticsController) {
        return dashboardVisualDiagnosticsController;
    }
    if (
        !dashboardVisualDiagnosticsModule
        || typeof dashboardVisualDiagnosticsModule.createController !== 'function'
        || typeof dashboardLayoutQuickRailModule?.deriveCompactMatrixLayout !== 'function'
    ) {
        return null;
    }
    dashboardVisualDiagnosticsController = dashboardVisualDiagnosticsModule.createController({
        window,
        document,
        deriveCompactMatrixLayout: dashboardLayoutQuickRailModule.deriveCompactMatrixLayout,
        minimumMemberWidthPx: dashboardLayoutQuickRailModule.COMPACT_MATRIX_LAYOUT?.minMemberWidth || 220
    });
    return dashboardVisualDiagnosticsController;
};
const getDashboardQuickRailController = () => {
    if (dashboardQuickRailController) {
        return dashboardQuickRailController;
    }
    if (!dashboardLayoutQuickRailModule || typeof dashboardLayoutQuickRailModule.createController !== 'function') {
        return null;
    }
    dashboardQuickRailController = dashboardLayoutQuickRailModule.createController({
        window,
        $,
        ui: window.FolderViewPlusUI || null,
        t: dashboardT,
        dashboardTypeMeta,
        dashboardLayoutModes: DASHBOARD_LAYOUT_MODES,
        dashboardLayoutLabels: DASHBOARD_LAYOUT_LABELS,
        normalizeDashboardPrefsForType,
        isDashboardPrefsHydratedForType: (type) => dashboardPrefsHydratedByType[type === 'vm' ? 'vm' : 'docker'] === true,
        isDashboardRenderCompleteForType: (type) => dashboardFolderRenderCompleteByType[type === 'vm' ? 'vm' : 'docker'] === true,
        getDashboardStartedOnlySelectorForType,
        isDashboardStartedOnlyEnabledForType: (type) => isDashboardStartedOnlyEnabledForType(type),
        syncDashboardHostSummary: (type, enabled, runtimeMap = dashboardRuntimeInfoByType[type]) => (
            dashboardRuntimeSurfaceApi.syncHostSummary(type, runtimeMap, enabled)
        ),
        readDashboardHealthEmphasisStateForType: (type) => readDashboardHealthEmphasisStateForType(type),
        readDashboardCompactDensityStateForType: (type) => readDashboardCompactDensityStateForType(type),
        isDashboardLegacyLayoutForType: (type) => isDashboardLegacyLayoutForType(type),
        isDashboardLayoutTransitionInFlightForType: (type) => isDashboardLayoutTransitionInFlightForType(type),
        resolveFolderIdFromCard: ($card) => resolveFolderIdFromCard($card),
        isFolderExpandedByDefault: (type, id) => isDashboardFolderExpandedByDefault(type, id),
        updateExpandToggleIcon: ($card, expanded) => updateExpandToggleIcon($card, expanded),
        onLayoutCycle: (type, nextLayout) => handleDashboardWidgetLayoutQuickSwitch(type, nextLayout),
        onToggleExpandAll: (type) => toggleDashboardExpandAllForType(type),
        onSetStartedOnlyEnabled: (type, enabled) => setDashboardStartedOnlyEnabledForType(type, enabled),
        onToggleHealthEmphasis: (type, enabled) => {
            writeDashboardHealthEmphasisStateForType(type, enabled);
            scheduleDashboardLayoutApplyForType(type);
        },
        onToggleDensity: (type, enabled) => {
            writeDashboardCompactDensityStateForType(type, enabled);
            scheduleDashboardLayoutApplyForType(type);
        },
        onResetView: (type) => resetDashboardWidgetViewStateForType(type),
        onOpenSettings: () => openFolderViewPlusSettings(),
        onLayoutTelemetry: (type, snapshot) => persistDashboardLayoutTelemetry(type, snapshot),
        onVisualDiagnostics: (type, options = {}) => (
            getDashboardVisualDiagnosticsController()?.scheduleCapture?.(type, options)
        ),
        onCaptureDiagnostics: (type) => (
            getDashboardVisualDiagnosticsController()?.capture?.(type, {
                trigger: 'manual-capture',
                minimumMemberWidthPx: dashboardLayoutQuickRailModule.COMPACT_MATRIX_LAYOUT?.minMemberWidth || 220
            }) || null
        )
    });
    return dashboardQuickRailController;
};
const resolveDashboardWidgetInlineHostForType = (type) => {
    const controller = getDashboardQuickRailController();
    return controller ? controller.resolveDashboardWidgetInlineHostForType(type) : $();
};
const DASHBOARD_HEALTH_EMPHASIS_STORAGE_KEYS = Object.freeze({
    docker: 'fvplus.runtime.dashboard.health-emphasis.docker.v1',
    vm: 'fvplus.runtime.dashboard.health-emphasis.vm.v1'
});
const DASHBOARD_COMPACT_DENSITY_STORAGE_KEYS = Object.freeze({
    docker: 'fvplus.runtime.dashboard.compact-density.docker.v1',
    vm: 'fvplus.runtime.dashboard.compact-density.vm.v1'
});
const readDashboardHealthEmphasisStateForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const storageKey = DASHBOARD_HEALTH_EMPHASIS_STORAGE_KEYS[resolvedType];
    if (!storageKey) {
        return false;
    }
    try {
        const raw = window.localStorage && window.localStorage.getItem(storageKey);
        return raw === '1';
    } catch (_error) {
        return false;
    }
};
const writeDashboardHealthEmphasisStateForType = (type, enabled) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const storageKey = DASHBOARD_HEALTH_EMPHASIS_STORAGE_KEYS[resolvedType];
    if (!storageKey) {
        return;
    }
    try {
        if (!window.localStorage) {
            return;
        }
        if (dashboardStorageWriter && typeof dashboardStorageWriter.setItem === 'function') {
            dashboardStorageWriter.setItem(storageKey, enabled === true ? '1' : '0', { delayMs: 0, idle: false });
        } else {
            window.localStorage.setItem(storageKey, enabled === true ? '1' : '0');
        }
    } catch (_error) {
        // Ignore localStorage failures so dashboard rendering remains stable.
    }
};
const readDashboardCompactDensityStateForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const storageKey = DASHBOARD_COMPACT_DENSITY_STORAGE_KEYS[resolvedType];
    if (!storageKey) {
        return false;
    }
    try {
        const raw = window.localStorage && window.localStorage.getItem(storageKey);
        return raw === '1';
    } catch (_error) {
        return false;
    }
};
const writeDashboardCompactDensityStateForType = (type, enabled) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const storageKey = DASHBOARD_COMPACT_DENSITY_STORAGE_KEYS[resolvedType];
    if (!storageKey) {
        return;
    }
    try {
        if (!window.localStorage) {
            return;
        }
        if (dashboardStorageWriter && typeof dashboardStorageWriter.setItem === 'function') {
            dashboardStorageWriter.setItem(storageKey, enabled === true ? '1' : '0', { delayMs: 0, idle: false });
        } else {
            window.localStorage.setItem(storageKey, enabled === true ? '1' : '0');
        }
    } catch (_error) {
        // Ignore localStorage failures so dashboard rendering remains stable.
    }
};
const getDashboardStartedOnlySelectorForType = (type) => (type === 'vm' ? 'input#vms' : 'input#apps');
const isDashboardLegacyLayoutForType = (type) => normalizeDashboardPrefsForType(type).layout === 'legacy';
const isDashboardLayoutTransitionInFlightForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    return dashboardLayoutTransitionInFlightByType?.[resolvedType] === true;
};
const getDashboardNativeRowSelectorForType = (type) => (
    type === 'vm'
        ? 'span.outer.vms:not(.folder-vm)'
        : 'span.outer.apps:not(.folder-docker)'
);
const getDashboardNativeRowName = ($row) => String(
    $row?.find('span.inner').contents().first().text() || ''
).trim();
const dashboardUnassignedGroupModule = window.FolderViewPlusFoundationModules?.unassignedGroup;
const dashboardUnassignedGroups = Object.fromEntries(['docker', 'vm'].map((type) => [
    type, dashboardUnassignedGroupModule?.createApi({ window, type })
]));
const dashboardUnassignedMembersByType = { docker: new Map(), vm: new Map() };
const dashboardPendingUnassignedFocus = new Set();
const normalizeDashboardUnassignedId = (type, value) => {
    const id = String(value ?? '').trim().toLowerCase();
    return type === 'vm' ? id.replace(/^vm-/, '') : id.replace(/^sha256:/, '').slice(0, 12);
};
const renderDashboardUnassignedGroup = (type, widget, members, { restoreFocus = false } = {}) => {
    const group = dashboardUnassignedGroups[type];
    if (!group) return;
    if (folderTypePrefs[type]?.groupUnassignedItems !== true) {
        group.clear({ resetExpansion: true });
        return;
    }
    if (!widget || isDashboardLegacyLayoutForType(type)) return;
    const host = widget.querySelector(':scope > tr.updated > td');
    const selector = getDashboardNativeRowSelectorForType(type);
    const unassignedDashboardRows = group.getUngroupedRows(host).filter((row) => {
        if (!row.matches(selector)) return false;
        const rowId = normalizeDashboardUnassignedId(type, row.querySelector(':scope > span.hand[id]')?.id);
        return rowId !== '' && members.get(getDashboardNativeRowName($(row))) === rowId;
    });
    group.render(host, unassignedDashboardRows, { onToggle: () => scheduleDashboardLayoutApplyForType(type) });
    if (restoreFocus) {
        Array.from(host?.children || []).find(node => group.isHeader(node))?.querySelector('button')?.focus({ preventScroll: true });
    }
};
const stripDashboardFolderizedStateFromRow = ($row) => {
    if (!$row || !$row.length) {
        return;
    }
    $row.find('span.fv-dashboard-member-actions').remove();
    $row.removeAttr('data-fv-runtime-state').removeClass('fv-dashboard-started-only-hidden');
    $row.removeClass((_, className = '') => className
        .split(/\s+/)
        .filter((token) => {
            if (!token) {
                return false;
            }
            if (token === 'folder-element-docker' || token === 'folder-element-vm' || token === 'autostart') {
                return true;
            }
            return /^folder-[A-Za-z0-9._-]+-element$/.test(token);
        })
        .join(' '));
};
const readDashboardNativeOrderSnapshotForType = async (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const existingReq = Array.isArray(folderReq?.[resolvedType]) ? folderReq[resolvedType][3] : null;
    if (existingReq && typeof existingReq.then === 'function') {
        try {
            return Object.values(JSON.parse(await existingReq));
        } catch (_error) {
            // Fall through to a fresh fetch.
        }
    }
    try {
        const payload = await requestClient.getJson('/plugins/folderview.plus/server/read_unraid_order.php', {
            data: { type: resolvedType }
        });
        return Object.values(payload);
    } catch (_error) {
        return [];
    }
};
const restoreDashboardNativeRowsForType = async (type, isCurrent) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const orderSnapshot = await readDashboardNativeOrderSnapshotForType(resolvedType);
    if (!isCurrent()) return;
    dashboardUnassignedGroups[resolvedType]?.clear();
    const $container = resolveDashboardWidgetInlineHostForType(resolvedType).first();
    if (!$container.length) {
        return;
    }
    if (resolvedType === 'docker') dashboardAdvancedPreviewApi?.detachAll();
    const selector = getDashboardNativeRowSelectorForType(resolvedType);
    const rowEntries = [];
    $container.find(selector).each((_, node) => {
        const $row = $(node);
        if ($row.closest('.fv-dashboard-layout-inline-host').length) {
            return;
        }
        rowEntries.push({
            $row,
            name: getDashboardNativeRowName($row)
        });
    });
    rowEntries.forEach((entry) => {
        stripDashboardFolderizedStateFromRow(entry.$row);
        entry.$row.detach();
    });
    $container.children('.folder-showcase-outer').remove();
    const rowMap = new Map();
    const appended = new Set();
    for (const entry of rowEntries) {
        if (entry.name && !rowMap.has(entry.name)) {
            rowMap.set(entry.name, entry);
        }
    }
    for (const name of orderSnapshot) {
        const key = String(name || '').trim();
        if (!key || !rowMap.has(key) || appended.has(key)) {
            continue;
        }
        appended.add(key);
        $container.append(rowMap.get(key).$row);
    }
    for (const entry of rowEntries) {
        const key = String(entry.name || '').trim();
        if (key && appended.has(key)) {
            continue;
        }
        $container.append(entry.$row);
    }
    if (resolvedType === 'vm') {
        globalFolders.vms = {};
    } else {
        globalFolders.docker = {};
    }
};
const isDashboardStartedOnlyEnabledForType = (type) => {
    const selector = getDashboardStartedOnlySelectorForType(type);
    const $toggle = $(selector).first();
    return $toggle.length ? $toggle.is(':checked') : false;
};
const setDashboardStartedOnlyEnabledForType = (type, enabled) => {
    const selector = getDashboardStartedOnlySelectorForType(type);
    const $toggle = $(selector).first();
    if (!$toggle.length) {
        return false;
    }
    const nextValue = enabled === true;
    if ($toggle.is(':checked') === nextValue) {
        applyDashboardStartedOnlyFilterForType(type);
        return true;
    }
    $toggle.prop('checked', nextValue);
    $toggle.trigger('change');
    applyDashboardStartedOnlyFilterForType(type);
    return true;
};
const getDashboardFolderIdsForType = (type) => {
    const controller = getDashboardQuickRailController();
    return controller ? controller.getDashboardFolderIdsForType(type) : [];
};
const areAllDashboardFoldersExpandedForType = (type) => {
    const controller = getDashboardQuickRailController();
    return controller ? controller.areAllDashboardFoldersExpandedForType(type) : false;
};
const toggleDashboardExpandAllForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const ids = getDashboardFolderIdsForType(resolvedType);
    if (!ids.length) {
        return;
    }
    const targetExpanded = !areAllDashboardFoldersExpandedForType(resolvedType);
    for (const id of ids) {
        toggleFolderExpansion(resolvedType, id, {
            forceExpanded: targetExpanded,
            persistExpandedState: true,
            suppressAccordion: true
        });
    }
};
const openFolderViewPlusSettings = () => {
    window.location.href = '/Settings/FolderViewPlus';
};
const isDashboardFolderExpandedByDefault = (type, id) =>
    globalFolders[type === 'vm' ? 'vms' : 'docker']?.[id]?.settings?.expand_dashboard === true;
const resetDashboardWidgetViewStateForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    setDashboardStartedOnlyEnabledForType(resolvedType, false);
    writeDashboardHealthEmphasisStateForType(resolvedType, false);
    writeDashboardCompactDensityStateForType(resolvedType, false);

    const ids = getDashboardFolderIdsForType(resolvedType);
    for (const id of ids) {
        toggleFolderExpansion(resolvedType, id, {
            forceExpanded: isDashboardFolderExpandedByDefault(resolvedType, id),
            persistExpandedState: false,
            suppressAccordion: true
        });
    }
    writeDashboardExpandedStateMap(resolvedType, {});
    scheduleDashboardLayoutApplyForType(resolvedType);
    syncDashboardWidgetLayoutQuickControlForType(resolvedType);
};
const syncDashboardWidgetLayoutQuickControlForType = (type) => {
    const controller = getDashboardQuickRailController();
    if (controller) {
        controller.syncDashboardWidgetLayoutQuickControlForType(type);
    }
};
const saveDashboardLayoutPrefForType = async (type, layout) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalizedLayout = normalizeDashboardLayoutMode(layout);
    const patch = { dashboard: { layout: normalizedLayout } };
    if (dashboardPrefsCoordinator) {
        const prefs = await dashboardPrefsCoordinator.save(resolvedType, patch, {
            currentPrefs: folderTypePrefs?.[resolvedType] || {},
            immediate: true
        });
        return { ok: true, prefs };
    }
    return requestClient.postJson('/plugins/folderview.plus/server/prefs.php', {
        type: resolvedType,
        prefs: JSON.stringify(patch)
    }, {
        retries: 0,
        timeoutMs: 10000
    });
};
const rerenderDashboardWidgetStructureForType = async (type, { isCurrent = () => true } = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const previousRequests = folderReq[resolvedType];
    const canRestore = () => isCurrent() && !dashboardHostAdapter?.isDisposed?.() && previousRequests === folderReq[resolvedType];
    dashboardLayoutTransitionInFlightByType[resolvedType] = true;
    scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
    try {
        await restoreDashboardNativeRowsForType(resolvedType, canRestore);
        if (!canRestore()) return false;
        if (isDashboardLegacyLayoutForType(resolvedType)) {
            scheduleDashboardLayoutApplyForType(resolvedType);
            syncDashboardWidgetLayoutQuickControlForType(resolvedType);
            scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
            return true;
        }
        prepareDashboardFolderRequestsForType(resolvedType);
        const rendered = await createFolders(resolvedType, { isCurrent });
        scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
        return rendered;
    } finally {
        dashboardLayoutTransitionInFlightByType[resolvedType] = false;
        scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
    }
};
const handleDashboardWidgetLayoutQuickSwitch = async (type, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const nextLayout = normalizeDashboardLayoutMode(value);
    const previousPrefs = utils.normalizePrefs(folderTypePrefs?.[resolvedType] || {});
    const previousDashboard = normalizeDashboardPrefsForType(resolvedType);
    const requiresStructureReload = previousDashboard.layout === 'legacy' || nextLayout === 'legacy';
    if (previousDashboard.layout === nextLayout) {
        syncDashboardWidgetLayoutQuickControlForType(resolvedType);
        return { ok: true, unchanged: true };
    }

    recordDashboardLayoutTransition(resolvedType, {
        requestedLayout: nextLayout,
        previousLayout: previousDashboard.layout,
        committedLayout: null,
        source: 'dashboard-quick-switch',
        preferenceRevision: readDashboardPrefsRevision(previousPrefs),
        outcome: 'requested'
    });

    const nextPrefs = {
        ...previousPrefs,
        dashboard: {
            ...(previousPrefs.dashboard || {}),
            layout: nextLayout
        }
    };
    const saveToken = (dashboardLayoutPersistTokenByType[resolvedType] || 0) + 1;
    dashboardLayoutPersistTokenByType[resolvedType] = saveToken;
    if (requiresStructureReload) {
        dashboardLayoutTransitionInFlightByType[resolvedType] = true;
        scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
    }
    folderTypePrefs[resolvedType] = utils.normalizePrefs(nextPrefs);
    scheduleDashboardLayoutApplyForType(resolvedType);
    syncDashboardWidgetLayoutQuickControlForType(resolvedType);

    try {
        const response = await saveDashboardLayoutPrefForType(resolvedType, nextLayout);
        if (dashboardLayoutPersistTokenByType[resolvedType] !== saveToken) {
            return;
        }
        if (!response || response.ok !== true) {
            throw new Error(response?.error || 'Failed to save dashboard preferences.');
        }
        const committedPrefs = utils.normalizePrefs(response.prefs || nextPrefs);
        const committedLayout = normalizeDashboardLayoutMode(committedPrefs?.dashboard?.layout);
        if (committedLayout !== nextLayout) {
            recordDashboardLayoutTransition(resolvedType, {
                requestedLayout: nextLayout,
                previousLayout: previousDashboard.layout,
                committedLayout,
                source: 'dashboard-quick-switch',
                preferenceRevision: readDashboardPrefsRevision(committedPrefs),
                outcome: 'mismatch'
            });
            throw new Error(`Dashboard layout save mismatch: requested ${nextLayout}, received ${committedLayout}.`);
        }
        folderTypePrefs[resolvedType] = committedPrefs;
        recordDashboardLayoutTransition(resolvedType, {
            requestedLayout: nextLayout,
            previousLayout: previousDashboard.layout,
            committedLayout,
            source: 'dashboard-quick-switch',
            preferenceRevision: readDashboardPrefsRevision(committedPrefs),
            outcome: 'committed'
        });
    } catch (error) {
        if (dashboardLayoutPersistTokenByType[resolvedType] !== saveToken) {
            if (requiresStructureReload) {
                dashboardLayoutTransitionInFlightByType[resolvedType] = false;
                scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
            }
            return;
        }
        if (requiresStructureReload) {
            dashboardLayoutTransitionInFlightByType[resolvedType] = false;
            scheduleDashboardWidgetVisibilitySyncForType(resolvedType, 0);
        }
        folderTypePrefs[resolvedType] = previousPrefs;
        recordDashboardLayoutTransition(resolvedType, {
            requestedLayout: nextLayout,
            previousLayout: previousDashboard.layout,
            committedLayout: normalizeDashboardLayoutMode(folderTypePrefs[resolvedType]?.dashboard?.layout),
            source: 'dashboard-quick-switch',
            preferenceRevision: readDashboardPrefsRevision(folderTypePrefs[resolvedType]),
            outcome: 'failed'
        });
        scheduleDashboardLayoutApplyForType(resolvedType);
        syncDashboardWidgetLayoutQuickControlForType(resolvedType);
        return { ok: false, error };
    }

    if (requiresStructureReload) {
        try {
            await rerenderDashboardWidgetStructureForType(resolvedType);
        } catch (_error) {
            if (dashboardLayoutPersistTokenByType[resolvedType] === saveToken && !dashboardHostAdapter?.isDisposed?.()) {
                showDashboardRuntimeFailedRow(resolvedType);
                queueLoadlistRefresh();
            }
        }
    } else {
        scheduleDashboardLayoutApplyForType(resolvedType);
        syncDashboardWidgetLayoutQuickControlForType(resolvedType);
    }
    return { ok: true };
};
const getDashboardCard = (type, id) => {
    const meta = dashboardTypeMeta(type);
    const safeId = String(id || '').trim();
    return $(meta.tbodySelector)
        .find('.folder-showcase-outer[data-fv-folder-id]')
        .filter((_, element) => String(element.getAttribute('data-fv-folder-id') || '') === safeId)
        .first();
};
const updateExpandToggleIcon = ($card, expanded) => {
    if (!$card || !$card.length) {
        return;
    }
    const $surface = $card.children('[data-fv-dashboard-folder-toggle]').first();
    $surface.attr('aria-expanded', expanded === true ? 'true' : 'false');
    const icon = $card.find('.fv-dashboard-expand-toggle-btn i.fa').first();
    if (!icon.length) {
        return;
    }
    icon.toggleClass('fa-chevron-down', expanded !== true);
    icon.toggleClass('fa-chevron-up', expanded === true);
};
const applyFolderDashboardCardSettings = (type, id, folder) => {
    const $card = getDashboardCard(type, id);
    if (!$card.length) {
        return;
    }
    const overflowMode = normalizeDashboardOverflowMode(folder?.settings?.dashboard_overflow);
    const isExpanded = $card.attr('expanded') === 'true';
    $card.attr('data-fv-folder-id', String(id || '').trim());
    $card.attr('data-fv-dashboard-overflow', overflowMode);
    $card.toggleClass('fv-dashboard-overflow-scroll', overflowMode === 'scroll');
    $card.toggleClass('fv-dashboard-overflow-expand-row', overflowMode === 'expand_row');
    $card.toggleClass('fv-dashboard-card-expanded', isExpanded);
    $card.toggleClass('fv-dashboard-card-collapsed', !isExpanded);
    $card.toggleClass('fv-folder-has-accent', isFolderAccentEnabled(folder?.settings || {}));
    if ($card[0]?.style) {
        $card[0].style.removeProperty('--fv-folder-accent-color');
        if (isFolderAccentEnabled(folder?.settings || {})) {
            $card[0].style.setProperty(
                '--fv-folder-accent-color',
                normalizeStatusHexColor(folder?.settings?.folder_accent_color, DEFAULT_FOLDER_ACCENT_COLOR)
            );
        }
    }
    updateExpandToggleIcon($card, isExpanded);
};
const getGlobalFoldersForType = (type) => (type === 'vm' ? globalFolders?.vms : globalFolders?.docker);
const setFolderExpandedState = (type, id, expanded) => {
    const map = getGlobalFoldersForType(type);
    if (map && map[id] && map[id].status) {
        map[id].status.expanded = expanded === true;
    }
};
const readDashboardExpandedStateMap = (type) => dashboardExpandedStateStore.read(type);
const writeDashboardExpandedStateMap = (type, map) => dashboardExpandedStateStore.write(type, map);
const applyDashboardExpandedStateChanges = (type, changes) => dashboardExpandedStateStore.patch(type, changes);
const resolveFolderIdFromCard = ($card) => {
    if (!$card || !$card.length) {
        return '';
    }
    const fromAttr = String($card.attr('data-fv-folder-id') || '').trim();
    if (fromAttr) {
        return fromAttr;
    }
    const className = String($card.attr('class') || '');
    const match = className.match(/(?:^|\s)folder-showcase-outer-([A-Za-z0-9_.:-]+)(?:\s|$)/);
    return match ? String(match[1] || '').trim() : '';
};
const scheduleDashboardLayoutApplyForType = (type) => {
    const controller = getDashboardQuickRailController();
    if (controller) {
        controller.scheduleDashboardLayoutApplyForType(type);
    }
};
const scheduleDashboardWidgetVisibilitySyncForType = (type, delayMs = 40) => {
    const controller = getDashboardQuickRailController();
    if (controller) {
        controller.scheduleDashboardWidgetVisibilitySyncForType(type, delayMs);
    }
};
const bindDashboardQuickActionSyncHandlers = () => {
    const controller = getDashboardQuickRailController();
    if (controller) {
        controller.bindDashboardQuickActionSyncHandlers();
    }
};

const applyDashboardStartedOnlyFilterForType = (type, runtimeMap) => {
    const controller = getDashboardQuickRailController();
    return controller && typeof controller.applyDashboardStartedOnlyFilterForType === 'function'
        ? controller.applyDashboardStartedOnlyFilterForType(type, runtimeMap)
        : null;
};

const showDashboardRuntimeLoadingRow = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const tbodyId = resolvedType === 'docker' ? 'docker_view' : 'vm_view';
    const label = resolvedType === 'docker' ? 'Docker' : 'VM';
    const tbody = $(`tbody#${tbodyId}`);
    tbody.children('tr.fv-dashboard-load-failed').remove();
    if (!tbody.length || tbody.children('tr.fv-runtime-loading-row').length) {
        return;
    }
    tbody.children('tr.updated').before(`<tr class="fv-runtime-loading-row"><td colspan="18"><span role="status"><i class="fa fa-circle-o-notch fa-spin" aria-hidden="true"></i> Loading ${label} folders...</span></td></tr>`);
};

const hideDashboardRuntimeLoadingRow = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const tbodyId = resolvedType === 'docker' ? 'docker_view' : 'vm_view';
    $(`tbody#${tbodyId} > tr.fv-runtime-loading-row`).remove();
};

const showDashboardRuntimeFailedRow = (type) => {
    const tbody = $(dashboardTypeMeta(type).tbodySelector);
    if (tbody.children('tr.fv-dashboard-load-failed').length) return;
    const row = $('<tr class="fv-dashboard-load-failed"><td colspan="18"><span role="status"></span></td></tr>');
    row.find('[role="status"]').text(dashboardT('common.folder-render.title', 'Some folders could not be displayed.'));
    tbody.children('tr.updated').before(row);
};
const parseDashboardPayloadOr = (payload, fallback) => {
    try {
        const parsed = parseJsonPayloadSafe(payload);
        return parsed === undefined || parsed === null ? fallback : parsed;
    } catch (_error) {
        return fallback;
    }
};
const recordDashboardRequestFallback = (type, label, error) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    window.console?.warn?.(`[FolderView Plus] Dashboard ${resolvedType} ${label} failed.`, { status: Number(error?.status) || 0 });
};
const getDashboardRequestWithFallback = (type, label, url, fallback) => requestClient.getText(url)
    .then((data) => {
        let value = data;
        try {
            if (typeof data === 'string') value = JSON.parse(data.replace(/^\uFEFF/, ''));
        } catch (_error) {
            value = null;
        }
        if (!value || typeof value !== 'object' || value.ok === false) {
            throw new Error('Dashboard request returned invalid data.');
        }
        return data;
    })
    .catch((error) => {
        recordDashboardRequestFallback(type, label, error);
        if (fallback === undefined) throw error;
        return JSON.stringify(fallback);
    });
const ensureDashboardFolderDefaults = (folder) => {
    const target = folder && typeof folder === 'object' ? folder : {};
    target.name = String(target.name || 'Folder');
    target.icon = String(target.icon || DEFAULT_FOLDER_ICON_PATH).trim() || DEFAULT_FOLDER_ICON_PATH;
    target.containers = Array.isArray(target.containers) ? target.containers : [];
    target.settings = target.settings && typeof target.settings === 'object' ? target.settings : {};
    target.actions = Array.isArray(target.actions) ? target.actions : [];
    target.status = target.status && typeof target.status === 'object' ? target.status : {};
    return target;
};
const normalizeDashboardFolderMap = (folders) => {
    const source = folders && typeof folders === 'object' ? folders : {};
    Object.keys(source).forEach((id) => {
        source[id] = ensureDashboardFolderDefaults(source[id]);
    });
    return source;
};

const dashboardFolderRenderRecovery = Object.fromEntries(['docker', 'vm'].map((type) => [type,
    window.FolderViewPlusFoundationModules.folderRenderRecovery.createForPage(type, type === 'docker' ? '#docker_view' : '#vm_view')
]));

const insertDashboardFolderSlots = (order, unraidOrder, folders, info) => {
    const saved = new Set(unraidOrder);
    const newOnes = order.filter(name => !saved.has(name));
    unraidOrder.forEach((token, index) => {
        if (isDashboardFolderToken(token, info) && folders[token.slice(7)]) {
            order.splice(index + newOnes.length, 0, token);
        }
    });
    return newOnes;
};

const renderDashboardDockerFolders = (prom) => {
        // Parse the results
        let folders = parseDashboardPayloadOr(prom[0], {});
        let allDockerFolders = normalizeDashboardFolderMap(folders);
        const containersInfo = normalizeDashboardRuntimeInfoMap('docker', parseDashboardPayloadOr(prom[2], {}));
        dashboardRuntimeInfoByType.docker = containersInfo;
        allDockerFolders = reconcileDashboardMemberIdentities('docker', allDockerFolders, containersInfo);
        const dockerTreeIndex = buildFolderChildrenIndex(allDockerFolders);
        const dockerChildrenByParent = dockerTreeIndex.childrenByParent || {};
        let unraidOrder = Object.values(parseDashboardPayloadOr(prom[1], {}));
        let order = Object.values(parseDashboardPayloadOr(prom[3], {}));
        const dockerRootFolders = filterDashboardToRootFolders(allDockerFolders);
        folders = dockerRootFolders;
        unraidOrder = reorderFolderSlotsInBaseOrder(unraidOrder, folders, folderTypePrefs.docker, 'docker', containersInfo);
        lastDashboardStateSignatures.docker = buildDockerStateSignature(containersInfo, false);
        if (isDashboardLegacyLayoutForType('docker')) {
            globalFolders.docker = {};
            dashboardFolderRenderCompleteByType.docker = true;
            scheduleDashboardLayoutApplyForType('docker');
            syncDashboardWidgetLayoutQuickControlForType('docker');
        } else {
        const newOnes = insertDashboardFolderSlots(order, unraidOrder, folders, containersInfo);
        let foldersDone = {};

        folderEvents.dispatchEvent(new CustomEvent('docker-pre-folders-creation', {detail: {
            folders: folders,
            order: order,
            containersInfo: containersInfo
        }}));
        const tileIndex = indexDashboardNativeTiles('docker');
        const dockerFullMatchCache = buildDashboardDockerFolderMatchCache(order, containersInfo, allDockerFolders, folderTypePrefs.docker);
        const dockerMatchCache = aggregateRootMatchCache(allDockerFolders, folders, dockerFullMatchCache);
        const createdRootIds = [];
        const createdNestedIds = new Set();
        const renderDockerChildren = (parentId) => {
            const parentKey = String(parentId || '').trim();
            if (!parentKey) {
                return;
            }
            const childIds = orderChildFolderIds(
                sortFolderIdsByPrefs(dockerChildrenByParent[parentKey] || [], allDockerFolders, folderTypePrefs.docker),
                allDockerFolders[parentKey]
            );
            for (const childId of childIds) {
                if (!allDockerFolders[childId] || createdNestedIds.has(childId)) {
                    continue;
                }
                createdNestedIds.add(childId);
                const childHasChildren = Array.isArray(dockerChildrenByParent[childId]) && dockerChildrenByParent[childId].length > 0;
                createFolderDocker(
                    allDockerFolders[childId],
                    childId,
                    0,
                    order,
                    containersInfo,
                    Object.keys(foldersDone),
                    dockerFullMatchCache[childId] || null,
                    {
                        appendTo: dashboardFolderRenderRecovery.docker.hasFailed(parentKey) ? undefined : `#docker_view [class~="folder-showcase-outer-${parentKey}"] > [class~="folder-showcase-${parentKey}"]`,
                        tileIndex, preserveWhenEmpty: childHasChildren
                    }
                );
                if (!dashboardFolderRenderRecovery.docker.hasFailed(childId)) foldersDone[childId] = allDockerFolders[childId];
                renderDockerChildren(childId);
            }
        };

        // Draw the folders in the order
        for (let key = 0; key < order.length; key++) {
            const container = order[key];
            if (isDashboardFolderToken(container, containersInfo)) {
                const id = container.slice(7);
                if (folders[id]) {
                    const hasChildren = Array.isArray(dockerChildrenByParent[id]) && dockerChildrenByParent[id].length > 0;
                    const rootCacheEntry = hasChildren
                        ? (dockerFullMatchCache[id] || null)
                        : (dockerMatchCache[id] || dockerFullMatchCache[id] || null);
                    key -= createFolderDocker(
                        folders[id],
                        id,
                        key,
                        order,
                        containersInfo,
                        Object.keys(foldersDone),
                        rootCacheEntry,
                        { tileIndex, preserveWhenEmpty: hasChildren }
                    );
                    if (!dashboardFolderRenderRecovery.docker.hasFailed(id)) {
                        key -= newOnes.length;
                        foldersDone[id] = folders[id];
                    }
                    createdRootIds.push(id);
                    delete folders[id];
                }
            }
        }
    
        // Draw the foldes outside of the order
        // Preserve original folder order when inserting at the top with unshift.
        const remainingDockerFolders = utils.orderFolderEntriesByPrefs(folders, folderTypePrefs.docker).reverse();
        for (const [id, value] of remainingDockerFolders) {
            // Add the folder on top of the array
            const token = `folder-${id}`;
            if (isDashboardFolderToken(token, containersInfo)) order.unshift(token);
            const hasChildren = Array.isArray(dockerChildrenByParent[id]) && dockerChildrenByParent[id].length > 0;
            const rootCacheEntry = hasChildren
                ? (dockerFullMatchCache[id] || null)
                : (dockerMatchCache[id] || dockerFullMatchCache[id] || null);
            createFolderDocker(
                value,
                id,
                0,
                order,
                containersInfo,
                Object.keys(foldersDone),
                rootCacheEntry,
                { tileIndex, preserveWhenEmpty: hasChildren }
            );
            // Move the folder to the done object and delete it from the undone one
            if (!dashboardFolderRenderRecovery.docker.hasFailed(id)) foldersDone[id] = folders[id];
            createdRootIds.push(id);
            delete folders[id];
        }

        for (const rootId of createdRootIds) {
            renderDockerChildren(rootId);
        }
    
        // Keep global map in sync before restoring expansion state.
        globalFolders.docker = foldersDone;
    
        const dockerExpandedStateMap = readDashboardExpandedStateMap('docker');
        // Restore the complete saved state without Accordion closing earlier restored folders.
        // Missing entries fall back to the per-folder expand default.
        for (const [id, value] of Object.entries(foldersDone)) {
            const shouldExpand = Object.prototype.hasOwnProperty.call(dockerExpandedStateMap, id)
                ? dockerExpandedStateMap[id] === true
                : isDashboardFolderExpandedByDefault('docker', id);
            value.status.expanded = shouldExpand === true;
            if (shouldExpand) {
                expandFolderDocker(id, { persistExpandedState: false, suppressAccordion: true });
            }
        }
        applyDashboardStartedOnlyFilterForType('docker');

        folderEvents.dispatchEvent(new CustomEvent('docker-post-folders-creation', {detail: {
            folders: folders,
            order: order,
            containersInfo: containersInfo
        }}));
    
        // Assing the folder done to the global object
        globalFolders.docker = foldersDone;
        dashboardFolderRenderCompleteByType.docker = true;
        scheduleDashboardLayoutApplyForType('docker');
        return utils.getMembershipSnapshotFromCache(dockerFullMatchCache);
        }
};

const renderDashboardVmFolders = (prom) => {
        // Parse the results
        let folders = parseDashboardPayloadOr(prom[0], {});
        let allVmFolders = normalizeDashboardFolderMap(folders);
        const vmInfo = parseDashboardPayloadOr(prom[2], {});
        dashboardRuntimeInfoByType.vm = vmInfo;
        allVmFolders = reconcileDashboardMemberIdentities('vm', allVmFolders, vmInfo);
        const vmTreeIndex = buildFolderChildrenIndex(allVmFolders);
        const vmChildrenByParent = vmTreeIndex.childrenByParent || {};
        let unraidOrder = Object.values(parseDashboardPayloadOr(prom[1], {}));
        let order = Object.values(parseDashboardPayloadOr(prom[3], {}));
        const vmRootFolders = filterDashboardToRootFolders(allVmFolders);
        folders = vmRootFolders;
        unraidOrder = reorderFolderSlotsInBaseOrder(unraidOrder, folders, folderTypePrefs.vm, 'vm', vmInfo);
        lastDashboardStateSignatures.vm = buildVmStateSignature(vmInfo, false);
        if (isDashboardLegacyLayoutForType('vm')) {
            globalFolders.vms = {};
            dashboardFolderRenderCompleteByType.vm = true;
            scheduleDashboardLayoutApplyForType('vm');
            syncDashboardWidgetLayoutQuickControlForType('vm');
        } else {
        const newOnes = insertDashboardFolderSlots(order, unraidOrder, folders, vmInfo);
        let foldersDone = {};

        folderEvents.dispatchEvent(new CustomEvent('vm-pre-folders-creation', {detail: {
            folders: folders,
            order: order,
            vmInfo: vmInfo
        }}));
        const tileIndex = indexDashboardNativeTiles('vm');
        const vmFullMatchCache = buildDashboardVmFolderMatchCache(order, vmInfo, allVmFolders, folderTypePrefs.vm);
        const vmMatchCache = aggregateRootMatchCache(allVmFolders, folders, vmFullMatchCache);
        const createdRootVmIds = [];
        const createdNestedVmIds = new Set();
        const renderVmChildren = (parentId) => {
            const parentKey = String(parentId || '').trim();
            if (!parentKey) {
                return;
            }
            const childIds = orderChildFolderIds(
                sortFolderIdsByPrefs(vmChildrenByParent[parentKey] || [], allVmFolders, folderTypePrefs.vm),
                allVmFolders[parentKey]
            );
            for (const childId of childIds) {
                if (!allVmFolders[childId] || createdNestedVmIds.has(childId)) {
                    continue;
                }
                createdNestedVmIds.add(childId);
                const childHasChildren = Array.isArray(vmChildrenByParent[childId]) && vmChildrenByParent[childId].length > 0;
                createFolderVM(
                    allVmFolders[childId],
                    childId,
                    0,
                    order,
                    vmInfo,
                    Object.keys(foldersDone),
                    vmFullMatchCache[childId] || null,
                    {
                        appendTo: dashboardFolderRenderRecovery.vm.hasFailed(parentKey) ? undefined : `#vm_view [class~="folder-showcase-outer-${parentKey}"] > [class~="folder-showcase-${parentKey}"]`,
                        tileIndex, preserveWhenEmpty: childHasChildren
                    }
                );
                if (!dashboardFolderRenderRecovery.vm.hasFailed(childId)) foldersDone[childId] = allVmFolders[childId];
                renderVmChildren(childId);
            }
        };

        // Draw the folders in the order
        for (let key = 0; key < order.length; key++) {
            const container = order[key];
            if (isDashboardFolderToken(container, vmInfo)) {
                const id = container.slice(7);
                if (folders[id]) {
                    const hasChildren = Array.isArray(vmChildrenByParent[id]) && vmChildrenByParent[id].length > 0;
                    const rootCacheEntry = hasChildren
                        ? (vmFullMatchCache[id] || null)
                        : (vmMatchCache[id] || vmFullMatchCache[id] || null);
                    key -= createFolderVM(
                        folders[id],
                        id,
                        key,
                        order,
                        vmInfo,
                        Object.keys(foldersDone),
                        rootCacheEntry,
                        { tileIndex, preserveWhenEmpty: hasChildren }
                    );
                    if (!dashboardFolderRenderRecovery.vm.hasFailed(id)) {
                        key -= newOnes.length;
                        foldersDone[id] = folders[id];
                    }
                    createdRootVmIds.push(id);
                    delete folders[id];
                }
            }
        }
    
        // Draw the foldes outside of the order
        // Preserve original folder order when inserting at the top with unshift.
        const remainingVmFolders = utils.orderFolderEntriesByPrefs(folders, folderTypePrefs.vm).reverse();
        for (const [id, value] of remainingVmFolders) {
            // Add the folder on top of the array
            const token = `folder-${id}`;
            if (isDashboardFolderToken(token, vmInfo)) order.unshift(token);
            const hasChildren = Array.isArray(vmChildrenByParent[id]) && vmChildrenByParent[id].length > 0;
            const rootCacheEntry = hasChildren
                ? (vmFullMatchCache[id] || null)
                : (vmMatchCache[id] || vmFullMatchCache[id] || null);
            createFolderVM(
                value,
                id,
                0,
                order,
                vmInfo,
                Object.keys(foldersDone),
                rootCacheEntry,
                { tileIndex, preserveWhenEmpty: hasChildren }
            );
            // Move the folder to the done object and delete it from the undone one
            if (!dashboardFolderRenderRecovery.vm.hasFailed(id)) foldersDone[id] = folders[id];
            createdRootVmIds.push(id);
            delete folders[id];
        }

        for (const rootId of createdRootVmIds) {
            renderVmChildren(rootId);
        }

        // Keep global map in sync before restoring expansion state.
        globalFolders.vms = foldersDone;

        const vmExpandedStateMap = readDashboardExpandedStateMap('vm');
        // Restore the complete saved state without Accordion closing earlier restored folders.
        // Missing entries fall back to the per-folder expand default.
        for (const [id, value] of Object.entries(foldersDone)) {
            const shouldExpand = Object.prototype.hasOwnProperty.call(vmExpandedStateMap, id)
                ? vmExpandedStateMap[id] === true
                : isDashboardFolderExpandedByDefault('vm', id);
            value.status.expanded = shouldExpand === true;
            if (shouldExpand) {
                expandFolderVM(id, { persistExpandedState: false, suppressAccordion: true });
            }
        }
        applyDashboardStartedOnlyFilterForType('vm');

        folderEvents.dispatchEvent(new CustomEvent('vm-post-folders-creation', {detail: {
            folders: folders,
            order: order,
            vmInfo: vmInfo
        }}));

        globalFolders.vms = foldersDone;
        dashboardFolderRenderCompleteByType.vm = true;
        scheduleDashboardLayoutApplyForType('vm');
        return utils.getMembershipSnapshotFromCache(vmFullMatchCache);
        }
};

const createFolders = async (type, { isCurrent = () => true } = {}) => {
    const requests = folderReq[type];
    const fullRender = dashboardPendingFullRenders.get(requests);
    const widget = document.querySelector(dashboardTypeMeta(type).tbodySelector);
    const isActive = () => isCurrent() && !dashboardHostAdapter?.isDisposed?.()
        && requests === folderReq[type] && widget?.isConnected;
    if (!requests.length || !isActive()) return false;
    const unassignedGroup = dashboardUnassignedGroups[type];
    const previousUnassignedMembers = dashboardUnassignedMembersByType[type];
    const restoreNativeFocus = dashboardPendingUnassignedFocus.delete(type) && document.activeElement === document.body;
    renderDashboardUnassignedGroup(type, widget, previousUnassignedMembers, { restoreFocus: restoreNativeFocus });
    dashboardFolderRenderCompleteByType[type] = false;
    showDashboardRuntimeLoadingRow(type);
    let rendering = false;
    let restoreUnassignedFocus = false;
    try {
        // A failed folder read must not block the confirmed refresh policy.
        const hydratePrefs = requests[4].then((payload) => {
            if (!isActive()) return;
            const response = parseDashboardPayloadOr(payload, {});
            if (!response.prefs || typeof response.prefs !== 'object' || Array.isArray(response.prefs)) return;
            folderTypePrefs[type] = normalizeDashboardPrefsResponse(type, response);
            dashboardPrefsHydratedByType[type] = true;
            recordDashboardLayoutHydration(type, folderTypePrefs[type]);
            // Coordinator reconciliation already notified the preference listener synchronously.
            if (!unsubscribeDashboardPrefs) applyDashboardRuntimePrefs();
        });
        const [prom] = await Promise.all([Promise.all(requests), hydratePrefs]);
        if (!isActive()) return false;
        restoreUnassignedFocus = unassignedGroup?.isHeader(document.activeElement?.parentElement) === true
            || (restoreNativeFocus && document.activeElement === document.body);
        unassignedGroup?.clear();
        dashboardFolderRenderRecovery[type].begin();
        rendering = true;
        const render = type === 'vm' ? renderDashboardVmFolders : renderDashboardDockerFolders;
        const membership = render(prom);
        if (unassignedGroup) {
            const members = new Map(dashboardUnassignedGroupModule.getNames(membership).map((name) => [
                name, normalizeDashboardUnassignedId(type, membership.factsByName[name]?.id)
            ]));
            renderDashboardUnassignedGroup(type, widget, members, { restoreFocus: restoreUnassignedFocus });
            dashboardUnassignedMembersByType[type] = members;
        }
        applyDashboardRuntimePrefs();
        dashboardRenderedRuleSignatures[type] = getDashboardRuleSignature(type);
        const snapshot = fullRender?.snapshot;
        const orderSnapshot = Array.isArray(snapshot?.order) && Array.isArray(snapshot.unraidOrder) ? snapshot : {
            order: Object.values(parseDashboardPayloadOr(prom[1], {})),
            unraidOrder: Object.values(parseDashboardPayloadOr(prom[3], {}))
        };
        lastDashboardRenderedOrderKeys[type] = runtimeSnapshotApi?.buildRuntimeOrderKey?.(orderSnapshot) ?? null;
        lastDashboardSnapshotTokens[type] = '';
        if (fullRender?.snapshot) rememberDashboardRuntimeSnapshot(type, fullRender.snapshot);
        return true;
    } catch (error) {
        if (!isActive()) return false;
        dashboardFolderRenderCompleteByType[type] = false;
        if (rendering) {
            renderDashboardUnassignedGroup(type, widget, previousUnassignedMembers, { restoreFocus: restoreUnassignedFocus });
        }
        showDashboardRuntimeFailedRow(type);
        throw error;
    } finally {
        dashboardPendingFullRenders.delete(requests);
        if (isActive()) {
            hideDashboardRuntimeLoadingRow(type);
            if (rendering) dashboardFolderRenderRecovery[type].finish();
        }
    }
};

// Render one folder transactionally and return the number of earlier order entries moved.
// The recovery controller restores native rows if rendering fails.
const createFolderDocker = (...args) => dashboardFolderRenderRecovery.docker.render(args[0], args[1], args[3], () => renderFolderDocker(...args), isDashboardFolderToken(`folder-${args[1]}`, args[4]));

const renderFolderDocker = (folder, id, position, order, containersInfo, foldersDone, matchCacheEntry = null, options = {}) => {
    folderEvents.dispatchEvent(new CustomEvent('docker-pre-folder-creation', {detail: {
        folder: folder,
        id: id,
        position: position,
        order: order,
        containersInfo: containersInfo,
        foldersDone: foldersDone
    }}));

    // default varibles
    let upToDate = true;
    let started = 0;
    let paused = 0;
    let autostart = 0;
    let autostartStarted = 0;
    let managed = 0;
    let managerTypes = new Set();
    let remBefore = 0;

    const precomputed = matchCacheEntry && typeof matchCacheEntry === 'object' ? matchCacheEntry : null;
    const appendToSelector = typeof options?.appendTo === 'string' ? options.appendTo.trim() : '';
    const preserveWhenEmpty = options?.preserveWhenEmpty === true;
    const combinedMembers = [];
    const combinedSet = new Set();
    const pushCombined = (name) => {
        const key = String(name || '').trim();
        if (!key || combinedSet.has(key) || !containersInfo[key]) {
            return;
        }
        combinedSet.add(key);
        combinedMembers.push(key);
    };
    const explicit = precomputed
        ? (Array.isArray(precomputed.explicit) ? precomputed.explicit : [])
        : window.FolderViewPlusFoundationModules.runtimeMemberModel.getLiveManualNames('docker', folder, containersInfo);
    explicit.forEach(pushCombined);

    let regexMatches = [];
    if (precomputed && Array.isArray(precomputed.regex)) {
        regexMatches = precomputed.regex;
    } else {
        const regexRaw = String(folder.regex || '').trim();
        if (regexRaw) {
            try {
                const regex = new RegExp(regexRaw);
                regexMatches = order.filter((entry) => containersInfo[entry] && regex.test(entry));
            } catch (_error) {
                regexMatches = [];
            }
        }
    }
    regexMatches.forEach(pushCombined);

    const labelMatches = precomputed && Array.isArray(precomputed.label)
        ? precomputed.label
        : order.filter((entry) => {
            const labels = containersInfo[entry]?.Labels || {};
            return getFolderLabelValue(labels) === folder.name;
        });
    labelMatches.forEach(pushCombined);

    const ruleMatches = precomputed && Array.isArray(precomputed.rules)
        ? precomputed.rules
        : utils.getAutoRuleMatches({
            rules: folderTypePrefs.docker.autoRules || [],
            folderId: id,
            names: order,
            infoByName: containersInfo,
            type: 'docker', folders: globalFolders.docker
        });
    ruleMatches.forEach(pushCombined);

    // the HTML template for the folder
    const safeFolderIcon = sanitizeImageSrc(folder.icon, DEFAULT_FOLDER_ICON_PATH);
    const safeFolderName = escapeHtml(folder.name);
    const overflowMode = normalizeDashboardOverflowMode(folder?.settings?.dashboard_overflow);
    const hoverAnimationClass = getPreviewHoverAnimationClass(folder.settings);
    const fld = `<div class="folder-showcase-outer-${id} folder-showcase-outer ${hoverAnimationClass}" data-fv-folder-id="${id}" data-fv-dashboard-overflow="${overflowMode}"><span class="outer solid apps stopped folder-docker" role="button" tabindex="0" data-fv-dashboard-folder-toggle data-fv-dashboard-type="docker" aria-expanded="false" aria-controls="folder-showcase-docker-${id}" aria-label="${escapeHtml(dashboardT('dashboard.folder.toggle-members', 'Toggle folder members'))}"><span id="folder-id-${id}" class="hand docker folder-hand-docker"><img src="${safeFolderIcon}" class="img folder-img-docker" alt="" aria-hidden="true" data-fv-onerror='this.src="${DEFAULT_FOLDER_ICON_PATH}"'></span><span class="inner folder-inner-docker"><span class="folder-appname-docker">${safeFolderName}</span><br><i class="fa fa-square stopped folder-load-status-docker"></i><span class="state folder-state-docker">${$.i18n('stopped')}</span></span><span class="fv-dashboard-expand-toggle-btn" aria-hidden="true"><i class="fa fa-chevron-down" aria-hidden="true"></i></span><div class="folder-storage"></div></span><div id="folder-showcase-docker-${id}" class="folder-showcase-${id} folder-showcase"></div></div>`;

    // insertion at position of the folder
    if (appendToSelector) {
        const $appendTarget = $(appendToSelector).first();
        if ($appendTarget.length > 0) {
            $appendTarget.append($(fld));
        } else if (position === 0) {
            $('tbody#docker_view > tr.updated > td').children().eq(position).before($(fld));
        } else {
            $('tbody#docker_view > tr.updated > td').children().eq(position - 1).after($(fld));
        }
    } else if (position === 0) {
        $('tbody#docker_view > tr.updated > td').children().eq(position).before($(fld));
    } else {
        $('tbody#docker_view > tr.updated > td').children().eq(position - 1).after($(fld));
    }
    applyFolderDashboardCardSettings('docker', id, folder);
    const $storage = $(`tbody#docker_view span[id="folder-id-${id}"]`).siblings('div.folder-storage');

    // new folder is needed for not altering the old containers
    let newFolder = {};

    const customOrderCursor = runtimeFolderOrdering.createOrderCursor({
        order,
        completedFolderIds: foldersDone,
        currentFolderId: id,
        isFolderToken: (entry) => isDashboardFolderToken(entry, containersInfo)
    });
    foldersDone = foldersDone.map(e => 'folder-'+e);

    // loop over the containers
    for (const container of combinedMembers) {
        // get both index, tis is needed for removing from the orders later
        const index = customOrderCursor.indexOf(container);
        const offsetIndex = order.indexOf(container);

        folderEvents.dispatchEvent(new CustomEvent('docker-pre-folder-preview', {detail: {
            folder: folder,
            id: id,
            position: position,
            order: order,
            containersInfo: containersInfo,
            foldersDone: foldersDone,
            container: container,
            ct: containersInfo[container],
            index: index,
            offsetIndex: offsetIndex
        }}));

        if (index > -1) {

            // Keep track of removed elements before the folder to set back the for loop for creating folders, otherwise folder will be skipped
            if(offsetIndex < position) {
                remBefore += 1;
            }

            // remove the containers from the order
            customOrderCursor.remove(container);
            order.splice(offsetIndex, 1);
            const ct = containersInfo[container];

            const $containerEl = options.tileIndex(container, ct);
            $storage.append($containerEl.attr({
                'data-fv-runtime-name': container,
                'data-fv-runtime-state': getDashboardRuntimeStateMeta('docker', ct).state
            }).addClass(`folder-${id}-element`).addClass(`folder-element-docker`).addClass(`${!(ct.info.State.Autostart === false) ? 'autostart' : ''}`));
            appendDashboardDockerMemberQuickActions($containerEl, ct, folder.settings || {});
            attachDashboardAdvancedPreviewIfEnabled($containerEl, ct, folder);
            

            newFolder[container] = {};
            newFolder[container].id = ct.shortId;
            newFolder[container].pause = ct.info.State.Paused;
            newFolder[container].state = ct.info.State.Running;
            newFolder[container].update = ct.info.State.Updated === false && ct.info.State.manager === 'dockerman';
            newFolder[container].managed = ct.info.State.manager === 'dockerman';
            newFolder[container].manager = ct.info.State.manager;

            if (folder.settings?.preview_update && newFolder[container].update) {
                $containerEl.find('.blue-text').addClass('orange-text');
            }


            // set the status of the folder
            upToDate = upToDate && !newFolder[container].update;
            started += newFolder[container].state ? 1 : 0;
            paused += newFolder[container].state && newFolder[container].pause ? 1 : 0;
            const isDockerMan = ct.info.State.manager === 'dockerman';
            autostart += (isDockerMan && !(ct.info.State.Autostart === false)) ? 1 : 0;
            autostartStarted += (isDockerMan && !(ct.info.State.Autostart === false) && newFolder[container].state) ? 1 : 0;
            managerTypes.add(ct.info.State.manager);
            managed += newFolder[container].managed ? 1 : 0;

            folderEvents.dispatchEvent(new CustomEvent('docker-post-folder-preview', {detail: {
                folder: folder,
                id: id,
                position: position,
                order: order,
                containersInfo: containersInfo,
                foldersDone: foldersDone,
                container: container,
                ct: containersInfo[container],
                index: index,
                offsetIndex: offsetIndex,
                states: {
                    upToDate,
                    started,
                    paused,
                    autostart,
                    autostartStarted,
                    managed
                }
            }}));
        }
    }

    // replace the old containers array with the newFolder object
    folder.containers = newFolder;
    if (folderTypePrefs?.docker?.hideEmptyFolders === true && Object.keys(folder.containers).length === 0 && !preserveWhenEmpty) {
        $(`#docker_view [class~="folder-showcase-outer-${id}"]`).remove();
        return remBefore;
    }

    //temp var
    const sel = $(`tbody#docker_view span[id="folder-id-${id}"]`);
    const statusColors = resolveDashboardFolderStatusColors(folder.settings);
    const $statusIcon = sel.next('span.inner').children('i');
    const $statusText = sel.next('span.inner').children('span.state');
    $statusIcon.css('color', statusColors.stopped);
    applyDashboardFolderStatusTextColor($statusText, statusColors.text);
    
    //set the status of a folder

    if (!upToDate && managerTypes.has('dockerman')) {
        sel.next('span.inner').children().first().addClass(folder.settings?.preview_update ? 'orange-text' : 'blue-text');
    }

    if (started) {
        const allStartedArePaused = paused > 0 && paused === started;
        const statusClass = allStartedArePaused ? 'paused' : 'started';
        const statusIconClass = allStartedArePaused ? 'fa-pause' : 'fa-play';
        const statusColor = allStartedArePaused ? statusColors.paused : statusColors.started;
        const statusLabel = allStartedArePaused ? $.i18n('paused') : $.i18n('started');
        sel.parent().removeClass('stopped paused started').addClass(statusClass);
        const $nextStatusIcon = $(`<i class="fa ${statusIconClass} ${statusClass} folder-load-status-docker"></i>`);
        $nextStatusIcon.css('color', statusColor);
        $statusIcon.replaceWith($nextStatusIcon);
        applyDashboardFolderStatusTextColor($statusText.text(`${started}/${Object.entries(folder.containers).length} ${statusLabel}`), statusColors.text);
    }

    const $cardSurfaces = sel.closest('.folder-showcase-outer').add(sel.parent());
    if(autostart === 0) {
        $cardSurfaces.addClass('no-autostart');
    } else if (autostart > 0 && autostartStarted === 0) {
        $cardSurfaces.addClass('autostart-off');
    } else if (autostart > 0 && autostartStarted > 0 && autostart !== autostartStarted) {
        $cardSurfaces.addClass('autostart-partial');
    } else if (autostart > 0 && autostartStarted > 0 && autostart === autostartStarted) {
        $cardSurfaces.addClass('autostart-full');
    }

    if(managed === 0) {
        $cardSurfaces.addClass('no-managed');
    } else if (managed > 0 && managed < Object.values(folder.containers).length) {
        $cardSurfaces.addClass('managed-partial');
    } else if (managed > 0 && managed === Object.values(folder.containers).length) {
        $cardSurfaces.addClass('managed-full');
    }

    // set the status
    folder.status = {};
    folder.status.upToDate = upToDate;
    folder.status.started = started;
    folder.status.paused = paused;
    folder.status.autostart = autostart;
    folder.status.autostartStarted = autostartStarted;
    folder.status.managed = managed;
    folder.status.managerTypes = Array.from(managerTypes);
    folder.status.expanded = false;


    folderEvents.dispatchEvent(new CustomEvent('docker-post-folder-creation', {detail: {
        folder: folder,
        id: id,
        position: position,
        order: order,
        containersInfo: containersInfo,
        foldersDone: foldersDone
    }}));

    return remBefore;
};

// Render one folder transactionally and return the number of earlier order entries moved.
// The recovery controller restores native rows if rendering fails.
const createFolderVM = (...args) => dashboardFolderRenderRecovery.vm.render(args[0], args[1], args[3], () => renderFolderVM(...args), isDashboardFolderToken(`folder-${args[1]}`, args[4]));

const renderFolderVM = (folder, id, position, order, vmInfo, foldersDone, matchCacheEntry = null, options = {}) => {
    folderEvents.dispatchEvent(new CustomEvent('vm-pre-folder-creation', {detail: {
        folder: folder,
        id: id,
        position: position,
        order: order,
        vmInfo: vmInfo,
        foldersDone: foldersDone
    }}));

    // default varibles
    let started = 0;
    let paused = 0;
    let autostart = 0;
    let autostartStarted = 0;
    let remBefore = 0;

    const precomputed = matchCacheEntry && typeof matchCacheEntry === 'object' ? matchCacheEntry : null;
    const appendToSelector = typeof options?.appendTo === 'string' ? options.appendTo.trim() : '';
    const preserveWhenEmpty = options?.preserveWhenEmpty === true;
    const combinedMembers = [];
    const combinedSet = new Set();
    const pushCombined = (name) => {
        const key = String(name || '').trim();
        if (!key || combinedSet.has(key) || !vmInfo[key]) {
            return;
        }
        combinedSet.add(key);
        combinedMembers.push(key);
    };
    const explicit = precomputed
        ? (Array.isArray(precomputed.explicit) ? precomputed.explicit : [])
        : window.FolderViewPlusFoundationModules.runtimeMemberModel.getLiveManualNames('vm', folder, vmInfo);
    explicit.forEach(pushCombined);

    let regexMatches = [];
    if (precomputed && Array.isArray(precomputed.regex)) {
        regexMatches = precomputed.regex;
    } else {
        const regexRaw = String(folder.regex || '').trim();
        if (regexRaw) {
            try {
                const regex = new RegExp(regexRaw);
                regexMatches = order.filter((entry) => vmInfo[entry] && regex.test(entry));
            } catch (_error) {
                regexMatches = [];
            }
        }
    }
    regexMatches.forEach(pushCombined);

    const ruleMatches = precomputed && Array.isArray(precomputed.rules)
        ? precomputed.rules
        : utils.getAutoRuleMatches({
            rules: folderTypePrefs.vm.autoRules || [],
            folderId: id,
            names: order,
            infoByName: vmInfo,
            type: 'vm', folders: globalFolders.vms
        });
    ruleMatches.forEach(pushCombined);

    // the HTML template for the folder
    const safeFolderIcon = sanitizeImageSrc(folder.icon);
    const safeFolderName = escapeHtml(folder.name);
    const overflowMode = normalizeDashboardOverflowMode(folder?.settings?.dashboard_overflow);
    const hoverAnimationClass = getPreviewHoverAnimationClass(folder.settings);
    const fld = `<div class="folder-showcase-outer-${id} folder-showcase-outer ${hoverAnimationClass}" data-fv-folder-id="${id}" data-fv-dashboard-overflow="${overflowMode}"><span class="outer solid vms stopped folder-vm" role="button" tabindex="0" data-fv-dashboard-folder-toggle data-fv-dashboard-type="vm" aria-expanded="false" aria-controls="folder-showcase-vm-${id}" aria-label="${escapeHtml(dashboardT('dashboard.folder.toggle-members', 'Toggle folder members'))}"><span id="folder-id-${id}" class="hand vm folder-hand-vm"><img src="${safeFolderIcon}" class="img folder-img-vm" alt="" aria-hidden="true" data-fv-onerror='this.src="${DEFAULT_FOLDER_ICON_PATH}"'></span><span class="inner folder-inner-vm"><span class="folder-appname-vm">${safeFolderName}</span><br><i class="fa fa-square stopped folder-load-status-vm"></i><span class="state folder-state-vm">${$.i18n('stopped')}</span></span><span class="fv-dashboard-expand-toggle-btn" aria-hidden="true"><i class="fa fa-chevron-down" aria-hidden="true"></i></span><div class="folder-storage" data-fvplus-style="fv-u-uydnfn"></div></span><div id="folder-showcase-vm-${id}" class="folder-showcase-${id} folder-showcase"></div></div>`;

    // insertion at position of the folder
    if (appendToSelector) {
        const $appendTarget = $(appendToSelector).first();
        if ($appendTarget.length > 0) {
            $appendTarget.append($(fld));
        } else if (position === 0) {
            $('tbody#vm_view > tr.updated > td').children().eq(position).before($(fld));
        } else {
            $('tbody#vm_view > tr.updated > td').children().eq(position - 1).after($(fld));
        }
    } else if (position === 0) {
        $('tbody#vm_view > tr.updated > td').children().eq(position).before($(fld));
    } else {
        $('tbody#vm_view > tr.updated > td').children().eq(position - 1).after($(fld));
    }
    applyFolderDashboardCardSettings('vm', id, folder);
    const $storage = $(`tbody#vm_view span[id="folder-id-${id}"]`).siblings('div.folder-storage');

    // new folder is needed for not altering the old containers
    let newFolder = {};

    const customOrderCursor = runtimeFolderOrdering.createOrderCursor({
        order,
        completedFolderIds: foldersDone,
        currentFolderId: id,
        isFolderToken: (entry) => isDashboardFolderToken(entry, vmInfo)
    });
    foldersDone = foldersDone.map(e => 'folder-'+e);

    // loop over the containers
    for (const container of combinedMembers) {
        // get both index, tis is needed for removing from the orders later
        const index = customOrderCursor.indexOf(container);
        const offsetIndex = order.indexOf(container);

        folderEvents.dispatchEvent(new CustomEvent('vm-pre-folder-preview', {detail: {
            folder: folder,
            id: id,
            position: position,
            order: order,
            vmInfo: vmInfo,
            foldersDone: foldersDone,
            vm: container,
            ct: vmInfo[container],
            index: index,
            offsetIndex: offsetIndex
        }}));

        if (index > -1) {

            // Keep track of removed elements before the folder to set back the for loop for creating folders, otherwise folder will be skipped
            if(offsetIndex < position) {
                remBefore += 1;
            }

            // remove the containers from the order
            customOrderCursor.remove(container);
            order.splice(offsetIndex, 1);

            // add the id to the container name 
            const ct = vmInfo[container];
            newFolder[container] = {};
            newFolder[container].id = ct.uuid;
            newFolder[container].state = ct.state;

            const $vmEl = options.tileIndex(container, ct);
            $storage.append($vmEl.attr({
                'data-fv-runtime-name': container,
                'data-fv-runtime-state': getDashboardRuntimeStateMeta('vm', ct).state
            }).addClass(`folder-${id}-element`).addClass(`folder-element-vm`).addClass(`${ct.autostart ? 'autostart' : ''}`));

            
            // set the status of the folder
            const meta = getDashboardRuntimeStateMeta('vm', ct);
            if (meta.key === 'started') started += 1;
            if (meta.paused) paused += 1;
            if (ct.autostart === true) {
                autostart += 1;
                if (meta.active) autostartStarted += 1;
            }

            folderEvents.dispatchEvent(new CustomEvent('vm-post-folder-preview', {detail: {
                folder: folder,
                id: id,
                position: position,
                order: order,
                vmInfo: vmInfo,
                foldersDone: foldersDone,
                vm: container,
                ct: vmInfo[container],
                index: index,
                offsetIndex: offsetIndex,
                states: {
                    started,
                    paused,
                    autostart,
                    autostartStarted
                }
            }}));
        }
    }

    // replace the old containers array with the newFolder object
    folder.containers = newFolder;
    if (folderTypePrefs?.vm?.hideEmptyFolders === true && Object.keys(folder.containers).length === 0 && !preserveWhenEmpty) {
        $(`#vm_view [class~="folder-showcase-outer-${id}"]`).remove();
        return remBefore;
    }

    
    updateDashboardFolderRuntimeSummary('vm', id, folder, vmInfo);

    folderEvents.dispatchEvent(new CustomEvent('vm-post-folder-creation', {detail: {
        folder: folder,
        id: id,
        position: position,
        order: order,
        vmInfo: vmInfo,
        foldersDone: foldersDone
    }}));

    return remBefore;
};

/**
 * Handle the dropdown expand button of folders
 * @param {string} id the id of the folder
 */
const toggleFolderExpansion = (type, id, options = {}) => {
    const meta = dashboardTypeMeta(type);
    const safeId = String(id || '').trim();
    if (!safeId) {
        return;
    }
    const persistExpandedState = options?.persistExpandedState !== false;
    const expandedStateChanges = {};
    const forceExpanded = Object.prototype.hasOwnProperty.call(options || {}, 'forceExpanded')
        ? options.forceExpanded === true
        : null;
    const suppressAccordion = options?.suppressAccordion === true;
    const eventPrefix = meta.type === 'vm' ? 'vm' : 'docker';
    folderEvents.dispatchEvent(new CustomEvent(`${eventPrefix}-pre-folder-expansion`, {detail: { id: safeId }}));
    const card = getDashboardCard(meta.type, safeId);
    const el = card.children(meta.outerSelector).first();
    if (!card.length || !el.length) {
        return;
    }
    const state = el.attr('expanded') === 'true';
    const nextState = forceExpanded === null ? !state : forceExpanded;
    if (state !== nextState && typeof getDashboardVisualDiagnosticsController === 'function') getDashboardVisualDiagnosticsController()?.beginExpansion?.(meta.type, card[0]);
    const storage = el.children('div.folder-storage').first();
    const showcase = card.children(`div[class~="folder-showcase-${safeId}"]`).first();
    if (!storage.length || !showcase.length) {
        return;
    }
    const setExpandedAttrs = (expanded) => {
        const nextExpanded = expanded === true;
        el.attr('expanded', nextExpanded ? 'true' : 'false');
        card.attr('expanded', nextExpanded ? 'true' : 'false');
        if (nextExpanded) {
            card.attr('data-fv-expanded-at', String(Date.now()));
        } else {
            card.removeAttr('data-fv-expanded-at');
        }
        setFolderExpandedState(meta.type, safeId, nextExpanded);
        applyFolderDashboardCardSettings(meta.type, safeId, getGlobalFoldersForType(meta.type)?.[safeId]);
    };

    if (nextState && !state && !suppressAccordion) {
        const layout = normalizeDashboardPrefsForType(meta.type).layout;
        if (layout === 'accordion') {
            $(`${meta.tbodySelector} .folder-showcase-outer[expanded="true"]`).each((_, node) => {
                const $node = $(node);
                const nodeId = resolveFolderIdFromCard($node);
                // Ancestors must stay expanded to keep the target folder visible.
                if (!nodeId || nodeId === safeId || $.contains(node, card[0])) {
                    return;
                }
                const nodeOuter = $node.children(meta.outerSelector).first();
                const nodeStorage = nodeOuter.children('div.folder-storage').first();
                const nodeShowcase = $node.children(`div[class~="folder-showcase-${nodeId}"]`).first();
                if (!nodeOuter.length || !nodeStorage.length || !nodeShowcase.length) {
                    return;
                }
                nodeStorage.append(nodeShowcase.children());
                nodeOuter.attr('expanded', 'false');
                $node.attr('expanded', 'false').removeAttr('data-fv-expanded-at');
                setFolderExpandedState(meta.type, nodeId, false);
                if (persistExpandedState) {
                    expandedStateChanges[nodeId] = false;
                }
                applyFolderDashboardCardSettings(meta.type, nodeId, getGlobalFoldersForType(meta.type)?.[nodeId]);
            });
        }
    }

    if (nextState === state) {
        setExpandedAttrs(nextState);
        if (persistExpandedState) {
            expandedStateChanges[safeId] = nextState;
            applyDashboardExpandedStateChanges(meta.type, expandedStateChanges);
        }
        applyDashboardStartedOnlyFilterForType(meta.type);
        scheduleDashboardLayoutApplyForType(meta.type);
        folderEvents.dispatchEvent(new CustomEvent(`${eventPrefix}-post-folder-expansion`, {detail: { id: safeId }}));
        return;
    }

    if (nextState) {
        showcase.append(storage.children());
    } else {
        storage.append(showcase.children());
    }
    setExpandedAttrs(nextState);
    if (persistExpandedState) {
        expandedStateChanges[safeId] = nextState;
        applyDashboardExpandedStateChanges(meta.type, expandedStateChanges);
    }
    applyDashboardStartedOnlyFilterForType(meta.type);
    scheduleDashboardLayoutApplyForType(meta.type);
    folderEvents.dispatchEvent(new CustomEvent(`${eventPrefix}-post-folder-expansion`, {detail: { id: safeId }}));
};

/**
 * Handle the dropdown expand button of folders
 * @param {string} id the id of the folder
 */
const expandFolderDocker = (id, options = {}) => toggleFolderExpansion('docker', id, options);
const expandFolderVM = (id, options = {}) => toggleFolderExpansion('vm', id, options);

const activateDashboardFolderToggle = (element) => {
    const $surface = $(element).closest('[data-fv-dashboard-folder-toggle]');
    const $card = $surface.closest('.folder-showcase-outer');
    const id = resolveFolderIdFromCard($card);
    if (!id) {
        return;
    }
    if ($surface.attr('data-fv-dashboard-type') === 'vm') {
        expandFolderVM(id);
    } else {
        expandFolderDocker(id);
    }
};

$(document)
    .off('click.fvDashboardFolderToggle', '[data-fv-dashboard-folder-toggle]')
    .on('click.fvDashboardFolderToggle', '[data-fv-dashboard-folder-toggle]', function(event) {
        event.preventDefault();
        activateDashboardFolderToggle(this);
    })
    .off('keydown.fvDashboardFolderToggle', '[data-fv-dashboard-folder-toggle]')
    .on('keydown.fvDashboardFolderToggle', '[data-fv-dashboard-folder-toggle]', function(event) {
        if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
            return;
        }
        event.preventDefault();
        activateDashboardFolderToggle(this);
    });

// Keep public expand handlers for integrations that invoke them directly.
window.expandFolderDocker = expandFolderDocker;
window.expandFolderVM = expandFolderVM;

// Global variables
let globalFolders = {};
let folderTypePrefs = {
    docker: utils.normalizePrefs({}),
    vm: utils.normalizePrefs({})
};
let folderReq = {
    docker: [],
    vm: []
};
const dashboardPendingFullRenders = new WeakMap();
const dashboardRenderedRuleSignatures = { docker: '', vm: '' };
const getDashboardRuleSignature = (type) => utils.getMembershipSignature({ type, rules: folderTypePrefs[type]?.autoRules || [] });
let dashboardPerformancePolicies = { docker: null, vm: null };
let dashboardDockerRuntimeReconcileApi = null;
const dashboardDockerHostAdapter = runtimeHostAdapters?.getOrCreate?.('docker', { window, document }) || null;
let dashboardHostAdapter = null;
let queuedLoadlistTimer = null;
let queuedLoadlistRequestedAt = 0;
let dashboardDockerCpuCores = 1;
let dashboardCpuRequest;
let lastDashboardStateSignatures = {
    docker: '',
    vm: ''
};
let lastDashboardSnapshotTokens = {
    docker: '',
    vm: ''
};
let lastDashboardSnapshotRevisions = {
    docker: { folder: 0, prefs: 0 },
    vm: { folder: 0, prefs: 0 }
};
const lastDashboardRenderedOrderKeys = { docker: null, vm: null };
let dashboardRuntimeInfoByType = {
    docker: {},
    vm: {}
};
const dashboardRuntimeReadsByType = {
    docker: { requested: 0, applied: 0 },
    vm: { requested: 0, applied: 0 }
};
const LOADLIST_REFRESH_DEBOUNCE_MS = 90;
const LOADLIST_REFRESH_MIN_GAP_MS = 420;
let dashboardLayoutPersistTokenByType = {
    docker: 0,
    vm: 0
};
let dashboardLayoutTransitionInFlightByType = {
    docker: false,
    vm: false
};
let dashboardPrefsHydratedByType = {
    docker: false,
    vm: false
};
let dashboardFolderRenderCompleteByType = {
    docker: false,
    vm: false
};
let dashboardThemeReflowBound = false;
let dashboardThemeReflowUnsubscribe = null;
let dashboardThemeReflowTimer = 0;
bindDashboardQuickActionSyncHandlers();

const queueDashboardThemeReflow = (reason = 'theme-change') => {
    const nextReason = String(reason || 'theme-change');
    if (dashboardThemeReflowTimer) {
        window.clearTimeout(dashboardThemeReflowTimer);
    }
    dashboardThemeReflowTimer = window.setTimeout(() => {
        dashboardThemeReflowTimer = 0;
        dashboardDebugLog(`theme-reflow:${nextReason}`);
        applyDashboardResolvedThemeTokens(`dashboard:${nextReason}`);
        scheduleDashboardLayoutApplyForType('docker');
        scheduleDashboardLayoutApplyForType('vm');
        syncDashboardWidgetLayoutQuickControlForType('docker');
        syncDashboardWidgetLayoutQuickControlForType('vm');
        scheduleDashboardWidgetVisibilitySyncForType('docker', 0);
        scheduleDashboardWidgetVisibilitySyncForType('vm', 0);
    }, 40);
};

const bindDashboardThemeReflowHandlers = () => {
    if (dashboardThemeReflowBound) {
        return;
    }
    dashboardThemeReflowBound = true;
    dashboardThemeReflowUnsubscribe = window.FolderViewPlusFoundationModules?.themeIntegration?.observeThemeChanges(queueDashboardThemeReflow, {
        document, window, onSuspend:() => { window.clearTimeout(dashboardThemeReflowTimer); dashboardThemeReflowTimer = 0; }
    });
};
bindDashboardThemeReflowHandlers();
applyDashboardResolvedThemeTokens('dashboard:bind');

const queueLoadlistRefresh = () => {
    if (queuedLoadlistTimer) {
        return;
    }
    const now = Date.now();
    const elapsed = now - queuedLoadlistRequestedAt;
    const minGapWait = elapsed >= LOADLIST_REFRESH_MIN_GAP_MS
        ? 0
        : (LOADLIST_REFRESH_MIN_GAP_MS - elapsed);
    const delayMs = Math.max(LOADLIST_REFRESH_DEBOUNCE_MS, minGapWait);
    queuedLoadlistTimer = setTimeout(() => {
        queuedLoadlistTimer = null;
        queuedLoadlistRequestedAt = Date.now();
        loadlist();
    }, delayMs);
};

const fetchDashboardTypeSnapshotCheck = async (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    if (!runtimeSnapshotApi || typeof runtimeSnapshotApi.buildUrl !== 'function') {
        const parsed = await requestClient.getJson('/plugins/folderview.plus/server/read_info.php', {
            data: { type: resolvedType, mode: 'state' },
            cache: false
        });
        const signature = resolvedType === 'docker'
            ? buildDockerStateSignature(parsed, true)
            : buildVmStateSignature(parsed, true);
        return {
            notModified: signature === lastDashboardStateSignatures[resolvedType],
            snapshotToken: '',
            runtimeSignature: signature
        };
    }
    const payload = await requestClient.getJson(runtimeSnapshotApi.buildUrl(resolvedType, 'check', {
        since: lastDashboardSnapshotTokens[resolvedType],
        includeState: true,
        forceRefresh: true
    }), { cache: false });
    return runtimeSnapshotApi.parsePayload(payload);
};

const rememberDashboardRuntimeSnapshot = (type, snapshot) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    if (snapshot?.snapshotToken) {
        lastDashboardSnapshotTokens[resolvedType] = String(snapshot.snapshotToken);
    }
    if (snapshot?.revisions && typeof snapshot.revisions === 'object') {
        lastDashboardSnapshotRevisions[resolvedType] = {
            folder: Math.max(0, Number(snapshot.revisions.folder) || 0),
            prefs: Math.max(0, Number(snapshot.revisions.prefs) || 0)
        };
    }
};

const dashboardRuntimeSnapshotConfigMatches = (type, snapshot) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const renderedOrderKey = lastDashboardRenderedOrderKeys[resolvedType];
    const nextOrderKey = runtimeSnapshotApi?.buildRuntimeOrderKey?.(snapshot) ?? null;
    if (renderedOrderKey !== null && nextOrderKey !== null && renderedOrderKey !== nextOrderKey) return false;
    if (!lastDashboardSnapshotTokens[resolvedType] || !snapshot?.revisions) {
        return true;
    }
    const previous = lastDashboardSnapshotRevisions[resolvedType] || {};
    return Math.max(0, Number(snapshot.revisions.folder) || 0) === Math.max(0, Number(previous.folder) || 0)
        && Math.max(0, Number(snapshot.revisions.prefs) || 0) === Math.max(0, Number(previous.prefs) || 0);
};

const normalizeDashboardRuntimeInfoMap = (type, source, previousMap = null) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const rawMap = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
    const previous = previousMap && typeof previousMap === 'object' && !Array.isArray(previousMap) ? previousMap : {};
    const memberModel = window.FolderViewPlusFoundationModules.runtimeMemberModel;
    const dockerFacts = (entry) => memberModel.runtimeMemberIdentityFacts('docker', entry);
    const prefixCounts = resolvedType === 'docker'
        ? memberModel.memberIdentityPrefixCounts(Object.values(rawMap).filter(entry => entry && typeof entry === 'object').map(dockerFacts))
        : null;
    const normalized = {};
    Object.entries(rawMap).forEach(([name, entry]) => {
        const safeName = String(name || entry?.name || '').trim();
        if (!safeName || !entry || typeof entry !== 'object') return;
        if (resolvedType === 'vm') {
            normalized[safeName] = {
                ...(entry.uuid && String(previous[safeName]?.uuid || '').toLowerCase() === String(entry.uuid).toLowerCase() ? previous[safeName] : {}),
                ...entry,
                name: safeName,
                uuid: String(entry.uuid || '').trim(),
                state: String(entry.state || 'unknown').trim().toLowerCase(),
                autostart: entry.autostart === true
            };
            return;
        }
        const priorEntry = previous[safeName] || {};
        const entryId = dockerFacts(entry).containerId;
        const priorId = dockerFacts(priorEntry).containerId;
        const prior = memberModel.matchesDockerIdentityId(entryId, priorId, prefixCounts) ? priorEntry : {};
        const priorInfo = prior.info && typeof prior.info === 'object' ? prior.info : {};
        const priorState = priorInfo.State && typeof priorInfo.State === 'object' ? priorInfo.State : {};
        const sourceInfo = entry.info && typeof entry.info === 'object' ? entry.info : {};
        const sourceState = sourceInfo.State && typeof sourceInfo.State === 'object' ? sourceInfo.State : {};
        const runtimeState = getDashboardRuntimeStateMeta('docker', entry);
        const isRebuildReady = Object.hasOwn(entry, 'isRebuildReady') ? entry.isRebuildReady : prior.isRebuildReady;
        normalized[safeName] = {
            ...prior,
            ...entry,
            shortId: (entryId || String(entry.id || entry.shortId || '').replace(/^sha256:/i, '')).slice(0, 12),
            Labels: entry.Labels && typeof entry.Labels === 'object' ? { ...entry.Labels } : { ...(prior.Labels || {}) },
            image: String(entry.Image ?? entry.image ?? prior.image ?? prior.Image ?? ''),
            Image: String(entry.Image ?? entry.image ?? prior.image ?? prior.Image ?? ''),
            info: {
                ...priorInfo,
                ...sourceInfo,
                Name: safeName,
                State: {
                    ...priorState,
                    ...sourceState,
                    ...dashboardRuntimeSurfaceModule.resolveDockerWebUi(entry, prior),
                    Running: runtimeState.active,
                    Paused: runtimeState.paused,
                    Autostart: Object.prototype.hasOwnProperty.call(entry, 'autostart') ? entry.autostart === true : sourceState.Autostart === true,
                    Updated: isRebuildReady === true ? null : (Object.hasOwn(entry, 'Updated') ? entry.Updated : sourceState.Updated),
                    manager: String(entry.manager || sourceState.manager || priorState.manager || '').trim()
                }
            }
        };
    });
    return normalized;
};

const getDashboardRuntimeStateMeta = dashboardRuntimeSurfaceApi.getRuntimeStateMeta;
const DASHBOARD_RUNTIME_ICON_CLASSES = dashboardRuntimeSurfaceModule.RUNTIME_ICON_CLASSES;
const restoreDashboardRuntimeSurfaceIcons = dashboardRuntimeSurfaceApi.restoreSurfaceIcons;
const collectDashboardRuntimeSurfaceDiagnostics = dashboardRuntimeSurfaceApi.collectDiagnostics;
const persistDashboardLifecycleDiagnostics = dashboardRuntimeSurfaceApi.persistDiagnostics;
const syncDashboardRuntimeSurface = dashboardRuntimeSurfaceApi.syncSurface;

const updateDashboardFolderRuntimeSummary = (type, id, folder, runtimeMap) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const entries = Object.keys(folder?.containers || {}).map((name) => runtimeMap[name]).filter(Boolean);
    let started = 0;
    let paused = 0;
    let stopped = 0;
    let unknown = 0;
    let autostart = 0;
    let autostartStarted = 0;
    let managed = 0;
    let upToDate = true;
    const managerTypes = new Set();
    entries.forEach((entry) => {
        const meta = getDashboardRuntimeStateMeta(resolvedType, entry);
        if (meta.paused) paused += 1;
        else if (meta.active) started += 1;
        else if (meta.key === 'unknown') unknown += 1;
        else stopped += 1;
        const stateNode = entry?.info?.State || {};
        const isAutostart = resolvedType === 'vm' ? entry.autostart === true : stateNode.Autostart === true;
        if (isAutostart) {
            autostart += 1;
            if (meta.active) autostartStarted += 1;
        }
        if (resolvedType === 'docker') {
            const manager = String(stateNode.manager || entry.manager || '').trim();
            if (manager) managerTypes.add(manager);
            if (manager === 'dockerman') managed += 1;
            if (manager === 'dockerman' && stateNode.Updated === false) upToDate = false;
        }
    });
    const total = entries.length;
    const $outer = $(`${resolvedType === 'vm' ? 'tbody#vm_view' : 'tbody#docker_view'} [class~="folder-showcase-outer-${id}"]`).first();
    const $folderSurface = $outer.children('span.outer').first();
    const $statusIcon = $folderSurface.find(`i.folder-load-status-${resolvedType}`).first();
    const $statusText = $folderSurface.find(`span.folder-state-${resolvedType}`).first();
    // Docker's started total includes paused containers. VM Running counts only executing guests.
    const active = started + paused;
    if (resolvedType === 'docker' && started > 0) started = active;
    const aggregate = window.FolderViewPlusFoundationModules.runtimeMemberModel.aggregateFolderState({ started, paused, stopped, unknown });
    const statusColors = resolveDashboardFolderStatusColors(folder?.settings || {});
    const statusColor = statusColors[aggregate.className] || '';
    $folderSurface.removeClass('started paused stopped unknown').addClass(aggregate.className);
    $statusIcon
        .removeClass(DASHBOARD_RUNTIME_ICON_CLASSES)
        .addClass(`fa ${aggregate.icon} ${aggregate.className}`)
        .removeAttr('aria-busy')
        .css('color', statusColor);
    const label = aggregate.key === 'unknown' ? dashboardT('common.runtime.1-2-unknown', '$1/$2 unknown', aggregate.count, total)
        : `${aggregate.count}/${total} ${$.i18n(aggregate.key)}`;
    applyDashboardFolderStatusTextColor($statusText.text(label), statusColors.text);
    $outer.add($folderSurface).removeClass('no-autostart autostart-off autostart-partial autostart-full no-managed managed-partial managed-full');
    if (autostart === 0) $outer.add($folderSurface).addClass('no-autostart');
    else if (autostartStarted === 0) $outer.add($folderSurface).addClass('autostart-off');
    else if (autostartStarted < autostart) $outer.add($folderSurface).addClass('autostart-partial');
    else $outer.add($folderSurface).addClass('autostart-full');
    if (resolvedType === 'docker') {
        if (managed === 0) $outer.add($folderSurface).addClass('no-managed');
        else if (managed < total) $outer.add($folderSurface).addClass('managed-partial');
        else $outer.add($folderSurface).addClass('managed-full');
        $folderSurface.find('.folder-appname-docker').toggleClass(folder?.settings?.preview_update ? 'orange-text' : 'blue-text', !upToDate);
    }
    const expanded = folder?.status?.expanded === true;
    folder.status = { started: resolvedType === 'docker' ? active : started, active, paused, stopped, unknown, autostart, autostartStarted, managed, upToDate, managerTypes: Array.from(managerTypes), expanded };
};

const matchesDashboardNativeTile = (type, $tile, entry) => {
    const handle = String($tile.children('span.hand[id]').attr('id') || '').trim().toLowerCase();
    if (type === 'vm') return !handle.startsWith('vm-') || handle.slice(3) === String(entry?.uuid || '').toLowerCase();
    const memberModel = window.FolderViewPlusFoundationModules.runtimeMemberModel;
    const nativeId = memberModel.dockerIdentityId(handle);
    const runtimeId = memberModel.runtimeMemberIdentityFacts('docker', entry).containerId;
    return !nativeId || (runtimeId.length === 64 ? runtimeId.startsWith(nativeId) : nativeId === runtimeId);
};

const dashboardTileName = $tile => String($tile.attr('data-fv-runtime-name') || getDashboardNativeRowName($tile)).trim();

// Keep this index local to one synchronous render. A failed folder can restore a moved tile.
const indexDashboardNativeTiles = (type) => {
    const selector = `${dashboardTypeMeta(type).tbodySelector} > tr.updated > td > span.outer:not(.folder-${type})`;
    let byName;
    const scan = () => {
        byName = new Map();
        $(selector).each((_, tile) => {
            const name = dashboardTileName($(tile));
            if (!byName.has(name)) byName.set(name, []);
            byName.get(name).push(tile);
        });
    };
    return (name, entry) => {
        // Wait for the first actual member and rescan if an integration replaced its native node.
        if (!byName || byName.get(name)?.some(tile => !tile.isConnected)) scan();
        return $((byName.get(name) || []).find(tile => {
            if (!tile.isConnected || !tile.matches(selector)) return false;
            const $tile = $(tile);
            return dashboardTileName($tile) === name && matchesDashboardNativeTile(type, $tile, entry);
        }));
    };
};

const syncDashboardRuntimeRows = (type, changedNames, runtimeMap) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const changedSet = new Set(Array.isArray(changedNames) ? changedNames : []);
    const tbodySelector = resolvedType === 'vm' ? 'tbody#vm_view' : 'tbody#docker_view';
    $(`${tbodySelector} span.outer`).not(`.folder-${resolvedType}`).each((_, node) => {
        const $tile = $(node);
        const name = dashboardTileName($tile);
        if (!changedSet.has(name)) return;
        const entry = runtimeMap[name];
        if (!entry || !matchesDashboardNativeTile(resolvedType, $tile, entry)) return;
        syncDashboardRuntimeSurface(resolvedType, $tile, entry);
        if (resolvedType === 'docker') {
            dashboardRuntimeSurfaceApi.syncDockerWebUiAction($tile, entry, getSafeWebUiUrl);
            dashboardAdvancedPreviewApi?.refreshAdvancedPreview($tile.children('span.hand').get(0) || node);
        }
    });
    const folderMap = resolvedType === 'vm' ? (globalFolders.vms || {}) : (globalFolders.docker || {});
    let patchedFolders = 0;
    Object.entries(folderMap).forEach(([id, folder]) => {
        if (!Object.keys(folder?.containers || {}).some((name) => changedSet.has(name))) return;
        updateDashboardFolderRuntimeSummary(resolvedType, id, folder, runtimeMap);
        patchedFolders += 1;
    });
    applyDashboardStartedOnlyFilterForType(resolvedType, runtimeMap);
    window.FolderViewPlusDashboardRowReconciliation = {
        ...(window.FolderViewPlusDashboardRowReconciliation || {}),
        [resolvedType]: {
            mode: 'incremental',
            changedRows: changedSet.size,
            patchedFolders,
            capturedAt: new Date().toISOString()
        }
    };
};

const refreshDashboardTypeRuntimeStateInPlace = async (type, { isCurrent = () => true, check = null } = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const requests = folderReq[resolvedType];
    const reads = dashboardRuntimeReadsByType[resolvedType];
    const revision = ++reads.requested;
    const isActive = () => isCurrent() && !dashboardHostAdapter?.isDisposed?.()
        && requests === folderReq[resolvedType] && !dashboardPendingFullRenders.has(requests)
        && !dashboardLayoutTransitionInFlightByType[resolvedType] && revision >= reads.applied;
    if (!isActive()) return null;
    try {
        const useSnapshot = runtimeSnapshotApi && typeof runtimeSnapshotApi.buildUrl === 'function';
        const supplied = check?.mode === 'state' && check.type === resolvedType && check.runtimeIncluded === true;
        const payload = supplied ? check : await requestClient.getJson(useSnapshot
            ? runtimeSnapshotApi.buildUrl(resolvedType, 'state', { forceRefresh: true })
            : '/plugins/folderview.plus/server/read_info.php', {
                data: useSnapshot ? undefined : { type: resolvedType, mode: 'state', nocache: 1 },
                cache: false
            });
        if (!isActive()) return null;
        const snapshot = useSnapshot ? runtimeSnapshotApi.parsePayload(payload) : null;
        const parsed = snapshot ? snapshot.runtime : parseDashboardPayloadOr(payload, {});
        if (!parsed || Object.keys(parsed).length <= 0 || (snapshot && !dashboardRuntimeSnapshotConfigMatches(resolvedType, snapshot))) return false;
        const nextRuntimeInfo = normalizeDashboardRuntimeInfoMap(resolvedType, parsed, dashboardRuntimeInfoByType[resolvedType]);
        const rowDiff = runtimeSnapshotApi && typeof runtimeSnapshotApi.diffRuntimeRows === 'function'
            ? runtimeSnapshotApi.diffRuntimeRows(resolvedType, dashboardRuntimeInfoByType[resolvedType], nextRuntimeInfo)
            : { changed: Object.keys(nextRuntimeInfo), structuralChanged: true, hasChanges: true };
        const matchingInputs = { type: resolvedType, rules: folderTypePrefs[resolvedType]?.autoRules || [] };
        const membershipChanged = utils.getMembershipSignature({ ...matchingInputs, infoByName: dashboardRuntimeInfoByType[resolvedType] })
            !== utils.getMembershipSignature({ ...matchingInputs, infoByName: nextRuntimeInfo });
        reads.applied = revision;
        if (rowDiff.structuralChanged || membershipChanged) {
            window.FolderViewPlusDashboardRowReconciliation = {
                ...(window.FolderViewPlusDashboardRowReconciliation || {}),
                [resolvedType]: {
                    mode: 'structural-fallback',
                    changedRows: Number(rowDiff.changed?.length || 0),
                    addedRows: Number(rowDiff.added?.length || 0),
                    removedRows: Number(rowDiff.removed?.length || 0),
                    capturedAt: new Date().toISOString()
                }
            };
            return false;
        }
        const previous = dashboardRuntimeInfoByType[resolvedType];
        const changedNames = new Set(rowDiff.changed);
        if (resolvedType === 'docker') Object.entries(nextRuntimeInfo).forEach(([name, entry]) => {
            if (entry.info.State.WebUi !== previous[name]?.info?.State?.WebUi) changedNames.add(name);
        });
        dashboardRuntimeInfoByType[resolvedType] = nextRuntimeInfo;
        if (changedNames.size) syncDashboardRuntimeRows(resolvedType, [...changedNames], nextRuntimeInfo);
        lastDashboardStateSignatures[resolvedType] = resolvedType === 'docker'
            ? buildDockerStateSignature(parsed, true)
            : buildVmStateSignature(parsed, true);
        if (snapshot) rememberDashboardRuntimeSnapshot(resolvedType, snapshot);
        if (resolvedType === 'docker') await dashboardRuntimeSurfaceModule.hydrateDockerWebUi(nextRuntimeInfo,
            () => requestClient.getJson('/plugins/folderview.plus/server/read_info.php',
                { data: { type: 'docker', mode: 'full', nocache: 1 }, cache: false }),
            () => isActive() && dashboardRuntimeInfoByType.docker === nextRuntimeInfo,
            (changed) => syncDashboardRuntimeRows('docker', changed, nextRuntimeInfo));
        return true;
    } catch (_error) {
        return isActive() ? false : null;
    }
};

const resolveDashboardDockerLifecycleEntry = (request = {}) => {
    const runtimeMap = dashboardRuntimeInfoByType.docker || {};
    return dockerRuntimeReconcileModule.resolveLifecycleEntry(
        request, Object.values(runtimeMap), (name) => Object.hasOwn(runtimeMap, name) ? runtimeMap[name] : null
    );
};

const getDashboardDockerLifecycleControlId = (request) => {
    const entry = resolveDashboardDockerLifecycleEntry(request);
    const id = entry?.shortId || entry?.id || (request.containerIdentityType === 'name' ? '' : request.container);
    return String(id || '').trim().split(':').pop().slice(0, 12);
};
const captureDashboardRuntimeSurface = (request) => dashboardRuntimeSurfaceApi.captureSurface({
    container: getDashboardDockerLifecycleControlId(request)
});

const resolveDashboardDockerLifecycleRuntime = (request = {}) => {
    const entry = resolveDashboardDockerLifecycleEntry(request);
    return entry ? getDashboardRuntimeStateMeta('docker', entry) : null;
};

const getDashboardDockerLifecycleStateSnapshot = (request = {}) => {
    const state = resolveDashboardDockerLifecycleRuntime(request);
    return state ? {
        state: state.state,
        active: state.active === true,
        paused: state.paused === true
    } : null;
};

const isDashboardDockerLifecycleStateSettled = (request = {}) => {
    const action = String(request?.action || '').trim().toLowerCase();
    const state = resolveDashboardDockerLifecycleRuntime(request);
    if (!state) return false;
    if (action === 'stop') return state.active !== true;
    if (action === 'pause') return state.active === true && state.paused === true;
    if (action === 'start' || action === 'resume' || action === 'restart') {
        return state.active === true && state.paused !== true;
    }
    return false;
};

const appendDashboardLifecycleTrace = (eventType, details = {}) => {
    const previous = window.FolderViewPlusDashboardLifecycleReconciliation;
    const events = Array.isArray(previous?.events) ? previous.events.slice(-39) : [];
    events.push({
        eventType: String(eventType || 'runtime-reconcile'),
        capturedAt: new Date().toISOString(),
        ...details
    });
    window.FolderViewPlusDashboardLifecycleReconciliation = {
        strategy: 'state-aware-incremental',
        latest: events[events.length - 1],
        events
    };
    const containerId = String(details?.containerId || previous?.latest?.containerId || '').trim();
    persistDashboardLifecycleDiagnostics({
        schemaVersion: 1,
        strategy: window.FolderViewPlusDashboardLifecycleReconciliation.strategy,
        capturedAt: new Date().toISOString(),
        latest: window.FolderViewPlusDashboardLifecycleReconciliation.latest,
        events,
        surface: collectDashboardRuntimeSurfaceDiagnostics(containerId)
    });
};

const finalizeDashboardDockerLifecycleSurface = (request = {}, outcome = {}) => {
    const containerId = getDashboardDockerLifecycleControlId(request);
    const control = containerId ? document.getElementById(containerId) : null;
    const $surface = control ? $(control).parent('span.outer').first() : $();
    if ($surface.length) {
        restoreDashboardRuntimeSurfaceIcons($surface);
        const entry = resolveDashboardDockerLifecycleEntry(request);
        if (entry) syncDashboardRuntimeSurface('docker', $surface, entry);
    }
    appendDashboardLifecycleTrace('lifecycleSurfaceFinalized', {
        action: String(request?.action || '').trim().toLowerCase(),
        containerId,
        reason: String(outcome?.reason || '').trim() || 'unknown',
        settled: outcome?.settled === true,
        success: outcome?.success === true,
        attempt: Number(outcome?.attempt || 0),
        observedState: outcome?.observedState || null
    });
    dashboardHostAdapter?.notifyRuntimeActionCompleted?.({
        type: 'docker',
        action: String(request?.action || '').trim().toLowerCase(),
        containerId,
        reason: String(outcome?.reason || '').trim() || 'unknown',
        settled: outcome?.settled === true,
        success: outcome?.success === true,
        observedState: outcome?.observedState || null
    });
    if (outcome?.settled === true) return true;
    window.setTimeout(() => {
        appendDashboardLifecycleTrace('lifecycleNativeRefreshFallback', {
            action: String(request?.action || '').trim().toLowerCase(),
            containerId,
            reason: String(outcome?.reason || 'attempts-exhausted')
        });
        if (typeof window.loadlist === 'function') window.loadlist();
    }, 0);
    return true;
};

const getDashboardDockerRuntimeReconcileApi = () => {
    if (
        !dashboardDockerRuntimeReconcileApi
        && dockerRuntimeReconcileModule
        && typeof dockerRuntimeReconcileModule.createApi === 'function'
        && dashboardDockerHostAdapter
    ) {
        dashboardDockerRuntimeReconcileApi = dockerRuntimeReconcileModule.createApi({
            window,
            document,
            refreshDockerRuntimeStateInPlace: (options) => refreshDashboardTypeRuntimeStateInPlace('docker', options),
            getDockerRuntimeContainerInfo: (containerName) => (
                dashboardRuntimeInfoByType.docker?.[String(containerName || '').trim()] || null
            ),
            appendDockerBulkUpdateTrace: appendDashboardLifecycleTrace,
            getDockerHostGuardsApi: () => ({
                wrapHostHook: (name, handler, options = {}) => dashboardDockerHostAdapter.wrapHook(name, handler, options)
            }),
            prepareDockerLifecycleSurface: captureDashboardRuntimeSurface,
            getDockerLifecycleStateSnapshot: getDashboardDockerLifecycleStateSnapshot,
            finalizeDockerLifecycleSurface: finalizeDashboardDockerLifecycleSurface,
            isDockerLifecycleStateSettled: isDashboardDockerLifecycleStateSettled,
            lifecycleRefreshCallbackName: '__fvplusDashboardDockerLifecycleRefresh',
            lifecycleRefreshDelaysMs: [0, 300, 750, 1500, 2500]
        });
    }
    return dashboardDockerRuntimeReconcileApi;
};

const dashboardLiveRefreshController = runtimeLiveRefreshModule.createController({
    window,
    document,
    keys: ['docker', 'vm'],
    isEnabled: (type) => {
        const resolvedType = type === 'vm' ? 'vm' : 'docker';
        const tbodySelector = resolvedType === 'vm' ? 'tbody#vm_view' : 'tbody#docker_view';
        return $(tbodySelector).length > 0 && folderTypePrefs?.[resolvedType]?.liveRefreshEnabled === true;
    },
    tick: async (type) => {
        const resolvedType = type === 'vm' ? 'vm' : 'docker';
        const requests = folderReq[resolvedType];
        const isCurrent = () => requests === folderReq[resolvedType] && !dashboardPendingFullRenders.has(requests)
            && !dashboardLayoutTransitionInFlightByType[resolvedType] && !dashboardHostAdapter?.isDisposed?.();
        if (!isCurrent()) return false;
        const retry = dashboardHostAdapter?.retryFailedWidget?.(resolvedType,
            (options) => rerenderDashboardWidgetStructureForType(resolvedType, options));
        if (retry) return retry;
        const reads = dashboardRuntimeReadsByType[resolvedType];
        const revision = ++reads.requested;
        let check = null;
        try {
            check = await fetchDashboardTypeSnapshotCheck(resolvedType);
        } catch (_error) {
            check = null;
        }
        if (!isCurrent() || revision !== reads.requested) return false;
        if (!check || (!check.snapshotToken && !check.runtimeSignature)) {
            queueLoadlistRefresh();
            return false;
        }
        if (check.notModified !== true || (resolvedType === 'docker'
            && dashboardRuntimeSurfaceModule.needsDockerWebUiDetails(dashboardRuntimeInfoByType.docker))) {
            if (!dashboardFolderRenderCompleteByType[resolvedType] && !isDashboardLegacyLayoutForType(resolvedType)) {
                queueLoadlistRefresh();
                return false;
            }
            const patched = await refreshDashboardTypeRuntimeStateInPlace(resolvedType, { isCurrent, check });
            if (patched === false && isCurrent()) queueLoadlistRefresh();
        }
        return true;
    }
});

const scheduleDashboardTypeLiveRefresh = (type, prefs, policy) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const requestedSeconds = Math.max(10, Math.min(300, Number(prefs.liveRefreshSeconds) || 20));
    const intervalMs = Math.max(requestedSeconds, Number(policy?.minLiveRefreshSeconds || 0)) * 1000;
    dashboardLiveRefreshController.schedule(resolvedType, {
        enabled: prefs.liveRefreshEnabled === true,
        intervalMs
    });
};

const applyDashboardRuntimePrefs = () => {
    const { docker: dockerPrefs, vm: vmPrefs } = folderTypePrefs;
    dashboardPerformancePolicies = {
        docker: resolveDashboardPerformancePolicy(dockerPrefs, {
            folderCount: Object.keys(globalFolders?.docker || {}).length,
            itemCount: Object.keys(dashboardRuntimeInfoByType?.docker || {}).length,
            previousStrict: dashboardPerformancePolicies.docker?.strict === true
        }),
        vm: resolveDashboardPerformancePolicy(vmPrefs, {
            folderCount: Object.keys(globalFolders?.vms || {}).length,
            itemCount: Object.keys(dashboardRuntimeInfoByType?.vm || {}).length,
            previousStrict: dashboardPerformancePolicies.vm?.strict === true
        })
    };
    const reduceMotion = dashboardPerformancePolicies.docker?.reduceMotion === true
        || dashboardPerformancePolicies.vm?.reduceMotion === true;
    $('body').toggleClass('fvplus-performance-mode', reduceMotion);
    $('body').toggleClass('fvplus-performance-mode-docker', dashboardPerformancePolicies.docker?.reduceMotion === true);
    $('body').toggleClass('fvplus-performance-mode-vm', dashboardPerformancePolicies.vm?.reduceMotion === true);
    if (document.body) {
        document.body.setAttribute('data-fvplus-docker-performance-profile', String(dashboardPerformancePolicies.docker?.mode || 'standard'));
        document.body.setAttribute('data-fvplus-vm-performance-profile', String(dashboardPerformancePolicies.vm?.mode || 'standard'));
    }
    const dockerPrivacyMode = dockerPrefs?.dashboard?.privacyMode === true;
    const vmPrivacyMode = vmPrefs?.dashboard?.privacyMode === true;
    $('body').toggleClass('fvplus-privacy-docker-dashboard', dockerPrivacyMode);
    $('body').toggleClass('fvplus-privacy-docker-dashboard-mask-names', dockerPrivacyMode && dockerPrefs?.dashboard?.privacyMaskNames !== false);
    $('body').toggleClass('fvplus-privacy-docker-dashboard-mask-local-ips', dockerPrivacyMode && dockerPrefs?.dashboard?.privacyMaskLocalIps !== false);
    $('body').toggleClass('fvplus-privacy-docker-dashboard-mask-ports', dockerPrivacyMode && dockerPrefs?.dashboard?.privacyMaskPorts !== false);
    $('body').toggleClass('fvplus-privacy-vm-dashboard', vmPrivacyMode);
    $('body').toggleClass('fvplus-privacy-vm-dashboard-mask-names', vmPrivacyMode && vmPrefs?.dashboard?.privacyMaskNames !== false);
    window.FolderViewPlusRuntimePrivacy?.apply('docker', dockerPrivacyMode, dockerPrefs?.dashboard || {});
    window.FolderViewPlusRuntimePrivacy?.apply('vm', vmPrivacyMode, vmPrefs?.dashboard || {});

    scheduleDashboardTypeLiveRefresh('docker', dockerPrefs, dashboardPerformancePolicies.docker);
    scheduleDashboardTypeLiveRefresh('vm', vmPrefs, dashboardPerformancePolicies.vm);
};

const bindDashboardPreferenceSync = () => {
    if (!dashboardPrefsCoordinator || typeof dashboardPrefsCoordinator.subscribe !== 'function') {
        return;
    }
    return dashboardPrefsCoordinator.subscribe((snapshot) => {
        const type = snapshot?.type === 'vm' ? 'vm' : 'docker';
        if (!snapshot?.prefs) {
            return;
        }
        if (snapshot.hydrated === true) {
            dashboardPrefsHydratedByType[type] = true;
        }
        const wasLegacy = isDashboardLegacyLayoutForType(type);
        const groupWasEnabled = folderTypePrefs[type]?.groupUnassignedItems === true;
        folderTypePrefs[type] = utils.normalizePrefs(snapshot.prefs);
        applyDashboardRuntimePrefs();
        const isLegacy = isDashboardLegacyLayoutForType(type);
        const rulesChanged = !isLegacy && snapshot.pending !== true && getDashboardRuleSignature(type) !== dashboardRenderedRuleSignatures[type];
        if ((wasLegacy !== isLegacy || rulesChanged) && dashboardFolderRenderCompleteByType[type]
            && !dashboardLayoutTransitionInFlightByType[type] && !dashboardPendingFullRenders.has(folderReq[type])) {
            void rerenderDashboardWidgetStructureForType(type).catch(() => {
                if (!dashboardHostAdapter?.isDisposed?.()) queueLoadlistRefresh();
            });
            return;
        }
        const groupEnabled = folderTypePrefs[type].groupUnassignedItems === true;
        if (groupWasEnabled !== groupEnabled && (!groupEnabled || dashboardFolderRenderCompleteByType[type])) {
            const widget = document.querySelector(dashboardTypeMeta(type).tbodySelector);
            renderDashboardUnassignedGroup(type, widget, dashboardUnassignedMembersByType[type]);
        }
    });
};
const unsubscribeDashboardPrefs = bindDashboardPreferenceSync();
window.getDashboardRuntimePerformancePolicySnapshot = () => ({
    docker: { ...(dashboardPerformancePolicies.docker || {}) },
    vm: { ...(dashboardPerformancePolicies.vm || {}) },
    refreshMsByType: { ...dashboardLiveRefreshController.snapshot().intervalMsByKey }
});

const refreshDashboardDockerCpuCores = () => requestClient.getText('/plugins/folderview.plus/server/cpu.php')
    .then((value) => {
        if (dashboardHostAdapter?.isDisposed?.()) return;
        const numeric = Number.parseInt(String(value || '').trim(), 10);
        dashboardDockerCpuCores = Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
        window.fvplusCpuCores = dashboardDockerCpuCores;
    }, () => {
        if (dashboardHostAdapter?.isDisposed?.()) return;
        dashboardDockerCpuCores = Number.parseInt(String(window.fvplusCpuCores || window.fv3CpuCores || 1), 10) || 1;
        window.fvplusCpuCores = dashboardDockerCpuCores;
    });

const renderDashboardWidget = ({ type, isCurrent }) => createFolders(type, { isCurrent });
const hasDashboardWidget = (type) => $(dashboardTypeMeta(type).tbodySelector).length > 0;
const prepareDashboardFolderRequestsForType = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    hideDashboardRuntimeLoadingRow(resolvedType);
    if (!hasDashboardWidget(resolvedType)) {
        folderReq[resolvedType] = [];
        return [];
    }
    const legacyFactories = [
        () => getDashboardRequestWithFallback(resolvedType, 'folders', `/plugins/folderview.plus/server/read.php?type=${resolvedType}`),
        () => getDashboardRequestWithFallback(resolvedType, 'folder order', `/plugins/folderview.plus/server/read_order.php?type=${resolvedType}`, {}),
        () => getDashboardRequestWithFallback(resolvedType, 'runtime info', `/plugins/folderview.plus/server/read_info.php?type=${resolvedType}`),
        () => getDashboardRequestWithFallback(resolvedType, 'unraid order', `/plugins/folderview.plus/server/read_unraid_order.php?type=${resolvedType}`, {}),
        () => getDashboardRequestWithFallback(resolvedType, 'preferences', `/plugins/folderview.plus/server/prefs.php?type=${resolvedType}`)
    ];
    const fullRender = { snapshot: null };
    let requests;
    if (!runtimeSnapshotApi || typeof runtimeSnapshotApi.createProjectedBundle !== 'function') {
        requests = legacyFactories.map((factory) => factory());
    } else {
        const snapshotRequest = requestClient.getJson(runtimeSnapshotApi.buildUrl(resolvedType, 'full', {
            cacheBust: Date.now()
        }), { cache: false }).then((data) => {
            if (data?.type !== resolvedType || ![data.folders, data.runtime, data.prefs].every(value => value && typeof value === 'object')) {
                throw new Error('Dashboard snapshot did not include the requested widget data.');
            }
            return data;
        }).catch((error) => {
            recordDashboardRequestFallback(resolvedType, 'runtime snapshot', error);
            throw error;
        });
        requests = runtimeSnapshotApi.createProjectedBundle(snapshotRequest,
            ['folders', 'order', 'runtime', 'unraidOrder', 'prefsResponse'], {
            onSnapshot: (snapshot) => { fullRender.snapshot = snapshot; },
            fallbackFactories: legacyFactories
        });
    }
    // Requests start during loadlist, before the native rows are ready to group.
    // Observe early rejections while preserving the rejected field for the renderer.
    requests.forEach((request) => request.catch(() => {}));
    dashboardPendingFullRenders.set(requests, fullRender);
    folderReq[resolvedType] = requests;
    return requests;
};

dashboardHostAdapter = dashboardHostAdapterModule.getOrCreate({
    window,
    document,
    $,
    runtimeHostAdapter: dashboardDockerHostAdapter,
    hasWidget: hasDashboardWidget,
    prepareFolderRequests: prepareDashboardFolderRequestsForType,
    renderFolders: renderDashboardWidget,
    hideSpinner: () => $('div.spinner.fixed').hide(),
    onEvent: (event = {}) => {
        const eventName = String(event?.name || 'dashboardEvent');
        if (eventName === 'nativeRowsLoading') {
            const activeElement = document.activeElement;
            if (activeElement !== document.body) dashboardPendingUnassignedFocus.clear();
            for (const [type, group] of Object.entries(dashboardUnassignedGroups)) {
                if (group?.isHeader(activeElement?.parentElement)) dashboardPendingUnassignedFocus.add(type);
            }
            dashboardRuntimePerformanceTelemetry?.begin?.('folderGrouping');
        } else if (eventName === 'nativeRowsFailed') {
            dashboardPendingUnassignedFocus.clear();
            Object.values(folderReq).forEach(requests => dashboardPendingFullRenders.delete(requests));
        } else if (eventName === 'nativeRowsLoaded') {
            dashboardAdvancedPreviewApi?.detachAll();
            const dashboardRoot = document.querySelector('#docker_view')?.parentElement
                || document.querySelector('#vm_view')?.parentElement;
            dashboardRuntimePerformanceTelemetry?.observe?.(dashboardRoot);
            dashboardRuntimePerformanceTelemetry?.mark?.('nativeRowsVisible');
        } else if (eventName === 'foldersGrouped') {
            dashboardRuntimePerformanceTelemetry?.end?.('folderGrouping');
            dashboardRuntimePerformanceTelemetry?.mark?.('foldersGrouped');
            dashboardRuntimePerformanceTelemetry?.sampleDom?.('folders-grouped');
        } else if (eventName === 'runtimeActionCompleted') {
            dashboardRuntimePerformanceTelemetry?.mark?.('runtimeActionCompleted');
        } else if (eventName === 'folderRenderFailed') {
            dashboardRuntimePerformanceTelemetry?.end?.('folderGrouping', { success: false });
        }
    }
});
dashboardHostAdapter.bind();
window.getFolderViewPlusDashboardHostSnapshot = () => dashboardHostAdapter.getSnapshot();
window.getDashboardRuntimePerformanceTelemetrySnapshot = () => dashboardRuntimePerformanceTelemetry?.getSnapshot?.() || null;

// Docker may acknowledge a lifecycle command before its next runtime snapshot reflects
// the new state. Keep the grouped Dashboard DOM mounted and reconcile until the requested
// state is observed, even when periodic live refresh is disabled.
const dashboardDockerLifecycleApi = getDashboardDockerRuntimeReconcileApi();
dashboardDockerLifecycleApi?.bindLifecycleEventControlPatch?.();
dashboardDockerLifecycleApi?.bindDockerContainerContextStatePatch?.();
const dashboardVmLifecycleApi = window.FolderViewPlusVmRuntimeLifecycle?.createApi({
    window,
    document,
    hostAdapter: runtimeHostAdapters.getOrCreate('vm', { window, document }),
    storage: null,
    getRuntimeEntry: (uuid, name) => {
        const entry = dashboardRuntimeInfoByType.vm[name];
        return uuid && entry?.uuid === uuid ? entry : null;
    }
});
dashboardVmLifecycleApi?.bindContextStatePatch();

window.FolderViewPlusFoundationModules?.runtimeDebugDownload?.bind('dashboard');
window.addEventListener('pagehide', function releaseDashboardPage(event) {
    dashboardStorageWriter?.flush?.();
    if (event?.persisted) return;
    // Invalidate both pending saves before releasing the widget controllers.
    for (const type of ['docker', 'vm']) dashboardLayoutPersistTokenByType[type] += 1;
    unsubscribeDashboardPrefs?.();
    $(document).off('.fvDashboardFolderToggle');
    dashboardQuickRailController?.dispose?.();
    dashboardDockerLifecycleApi?.disposeLifecycleRefreshes?.();
    dashboardVmLifecycleApi?.dispose?.();
    dashboardAdvancedPreviewApi?.detachAll();
    Object.values(dashboardUnassignedGroups).forEach(group => group?.clear());
    dashboardLiveRefreshController.dispose();
    clearTimeout(queuedLoadlistTimer);
    clearTimeout(dashboardThemeReflowTimer);
    dashboardThemeReflowUnsubscribe?.();
    dashboardHostAdapterModule?.release?.({ window, restoreLoadlist: true });
    runtimeHostAdapters?.release?.('docker', { window, restoreHooks: true });
    runtimeHostAdapters?.release?.('vm', { window, restoreHooks: true });
    dashboardDockerProviderRegistry?.dispose?.();
    window.removeEventListener('pagehide', releaseDashboardPage);
});
})(window, window.jQuery || window.$);
