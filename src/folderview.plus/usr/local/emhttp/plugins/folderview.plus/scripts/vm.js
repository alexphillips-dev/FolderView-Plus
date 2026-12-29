// @ts-check
const runtimeShared = window.FolderViewDockerRuntimeShared || {};
const folderBadgeApi = window.FolderViewPlusFolderBadges;
const pluginRequestClient = window.FolderViewPlusRequest || null;
const runtimeSnapshotApi = window.FolderViewPlusRuntimeSnapshot || null;
const runtimeStateObserverModule = window.FolderViewPlusRuntimeStateObservers || null;
const memberIdentityModule = window.FolderViewPlusMemberIdentity || null;
const themeResolver = window.FolderViewPlusThemeResolver || null, translateVmText = (key, fallback, ...params) => window.FolderViewPlusI18n?.t?.(key, fallback, ...params) || String(fallback || key).replace(/\$(\d+)/g, (match, index) => String(params[Number(index) - 1] ?? match));
const runtimeHostAdapters = window.FolderViewPlusRuntimeHostAdapters || null;
const runtimeFolderOrdering = window.FolderViewPlusRuntimeFolderOrdering || null;
const { orderChildFolderIds } = window.FolderViewPlusFoundationModules?.utilityOrdering || {};
const runtimeLiveRefreshModule = window.FolderViewPlusFoundationModules?.runtimeLiveRefresh || null;
const runtimePerformanceTelemetryModule = window.FolderViewPlusRuntimePerformanceTelemetry || null;
const vmRuntimePerformanceTelemetry = runtimePerformanceTelemetryModule?.getOrCreate?.('vm', {
    window,
    document
}) || null;
const vmLifecycleModule = window.FolderViewPlusVmRuntimeLifecycle || null;
const vmMemberModel = window.FolderViewPlusFoundationModules.runtimeMemberModel;
let vmLifecycleApi = null, vmQuickFinderApi = null;
let vmRuntimePageDisposed = false;
const applyVmThemeResolverTokens = (reason = 'vm-runtime:initial', options = {}) => (
    themeResolver && typeof themeResolver.applyResolvedThemeTokens === 'function'
        ? themeResolver.applyResolvedThemeTokens(reason, options)
        : null
);
const DEFAULT_FOLDER_ICON_PATH = '/plugins/folderview.plus/images/folder-icon.png';
const localDefaultFolderStatusColors = runtimeShared.DEFAULT_FOLDER_STATUS_COLORS || {
    started: '#55b72d',
    paused: '#b8860b',
    stopped: '#ff4d4d', text: '#ffffff'
};
const normalizeStatusHexColor = typeof runtimeShared.normalizeStatusHexColor === 'function'
    ? runtimeShared.normalizeStatusHexColor
    : ((value, fallback) => fallback);
const getFolderStatusColorOverrides = typeof runtimeShared.getFolderStatusColorOverrides === 'function'
    ? runtimeShared.getFolderStatusColorOverrides
    : (() => ({ started: '', paused: '', stopped: '' }));
const applyFolderStatusColorOverrides = typeof runtimeShared.applyFolderStatusColorOverrides === 'function'
    ? runtimeShared.applyFolderStatusColorOverrides
    : (() => {});
const applyFolderAccentStyle = typeof runtimeShared.applyFolderAccentStyle === 'function'
    ? runtimeShared.applyFolderAccentStyle
    : (() => {});
const applyPreviewBorderStyle = typeof runtimeShared.applyPreviewBorderStyle === 'function'
    ? runtimeShared.applyPreviewBorderStyle
    : (() => {});
const applyFolderDropdownStyle = typeof runtimeShared.applyFolderDropdownStyle === 'function'
    ? runtimeShared.applyFolderDropdownStyle
    : (() => {});
const getPreviewRowLimitValue = typeof runtimeShared.getPreviewRowLimitValue === 'function'
    ? runtimeShared.getPreviewRowLimitValue
    : ((settings = {}) => (settings?.preview_rows ?? settings?.previewRows ?? ''));
const normalizeFolderPreviewRowLimit = typeof runtimeShared.normalizeFolderPreviewRowLimit === 'function'
    ? runtimeShared.normalizeFolderPreviewRowLimit
    : ((settings = {}) => {
        const raw = String(getPreviewRowLimitValue(settings)).trim().toLowerCase();
        if (raw === '0' || raw === 'auto' || raw === 'unlimited') {
            return 0;
        }
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isFinite(parsed)) {
            return 1;
        }
        return Math.max(1, Math.min(4, parsed));
    });
const normalizeFolderPreviewOverflow = typeof runtimeShared.normalizeFolderPreviewOverflow === 'function'
    ? runtimeShared.normalizeFolderPreviewOverflow
    : ((settings = {}) => ['expand_row', 'scroll'].includes(settings?.preview_overflow) ? settings.preview_overflow : 'default');
const isCompactMultiRowPreview = typeof runtimeShared.isCompactMultiRowPreview === 'function'
    ? runtimeShared.isCompactMultiRowPreview
    : ((settings = {}) => {
        const normalizedRows = normalizeFolderPreviewRowLimit(settings);
        return normalizedRows === 0 || normalizedRows > 1;
    });
const getPreviewHoverAnimationClass = typeof runtimeShared.getPreviewHoverAnimationClass === 'function'
    ? runtimeShared.getPreviewHoverAnimationClass
    : ((settings = {}) => {
        const normalized = String(settings?.preview_hover_animation || settings?.previewHoverAnimation || '').trim().toLowerCase();
        const aliases = { grow: 'pop', pulse: 'glow', spin: 'flip' };
        const token = aliases[normalized] || normalized;
        return ['lift', 'bounce', 'pop', 'glow', 'flip', 'wiggle', 'slide', 'swing', 'jelly', 'orbit', 'heartbeat', 'nod'].includes(token) ? `fv-hover-animation-${token}` : '';
    });
const applyFolderPreviewLayout = typeof runtimeShared.applyFolderPreviewLayout === 'function'
    ? runtimeShared.applyFolderPreviewLayout
    : (($preview, settings = {}) => {
        if (!$preview || !$preview.length) {
            return;
        }
        const previewNode = $preview.get(0);
        if (!previewNode || !previewNode.style) {
            return;
        }
        previewNode.dataset.previewRows = String(normalizeFolderPreviewRowLimit(settings));
        previewNode.style.removeProperty('--fvplus-preview-row-limit');
        previewNode.style.removeProperty('--fvplus-preview-max-height');
        previewNode.classList.remove('fv-preview-unlimited-rows', 'fv-preview-multirow');
        const normalizedRows = normalizeFolderPreviewRowLimit(settings);
        if (normalizedRows === 0) {
            previewNode.classList.add('fv-preview-unlimited-rows', 'fv-preview-multirow');
        } else if (normalizedRows > 1) {
            previewNode.classList.add('fv-preview-multirow');
        }
    });
const flattenPreviewWrappers = typeof runtimeShared.flattenPreviewWrappers === 'function'
    ? runtimeShared.flattenPreviewWrappers
    : (($preview) => {
        if (!$preview || !$preview.length) {
            return [];
        }
        const $existingRows = $preview.children('.folder-preview-row');
        if ($existingRows.length) {
            $existingRows.children('.folder-preview-wrapper, .folder-preview-divider').appendTo($preview);
            $existingRows.remove();
        }
        const wrappers = $preview.children('.folder-preview-wrapper').get();
        $preview.children('.folder-preview-divider').remove();
        return wrappers;
    });
const restoreLinearPreviewLayout = typeof runtimeShared.restoreLinearPreviewLayout === 'function'
    ? runtimeShared.restoreLinearPreviewLayout
    : (($preview, settings = {}) => {
        const wrappers = flattenPreviewWrappers($preview);
        if (settings?.preview_vertical_bars !== true) {
            return wrappers;
        }
        const barsColor = settings?.preview_vertical_bars_color || settings?.preview_border_color || '';
        wrappers.forEach((wrapper, index) => {
            if (index < wrappers.length - 1) {
                $(wrapper).after($('<div class="folder-preview-divider"></div>').css('border-color', barsColor));
            }
        });
        return wrappers;
    });
const finalizePreviewRows = typeof runtimeShared.finalizePreviewRows === 'function'
    ? runtimeShared.finalizePreviewRows
    : (($preview, rowSlices = [], settings = {}) => {
        if (!$preview || !$preview.length) {
            return;
        }
        const addDividers = settings?.preview_vertical_bars === true;
        const barsColor = settings?.preview_vertical_bars_color || settings?.preview_border_color || '';
        $preview.children().detach();
        rowSlices.forEach((slice) => {
            const $row = $('<div class="folder-preview-row"></div>');
            slice.forEach((wrapper, index) => {
                $row.append(wrapper);
                if (addDividers && index < slice.length - 1) {
                    $row.append($('<div class="folder-preview-divider"></div>').css('border-color', barsColor));
                }
            });
            $preview.append($row);
        });
    });
const createRuntimeDebugLogger = typeof runtimeShared.createDebugLogger === 'function'
    ? runtimeShared.createDebugLogger
    : ((enabled = false) => ({
        log: (...args) => { if (enabled) console.log(...args); },
        warn: (...args) => { if (enabled) console.warn(...args); },
        error: (...args) => { if (enabled) console.error(...args); }
    }));
const utils = window.FolderViewPlusUtils || {
    normalizePrefs: () => ({
        sortMode: 'created',
        manualOrder: [],
        hideEmptyFolders: false,
        appColumnWidth: 'standard',
        autoRules: [],
        badges: { running: true, stopped: true, updates: true },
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
            privacyMaskExternalUrls: true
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
        return typeof runtimeShared.getFolderStatusColors === 'function'
            ? runtimeShared.getFolderStatusColors(settings)
            : {
                started: localDefaultFolderStatusColors.started,
                paused: localDefaultFolderStatusColors.paused,
                stopped: localDefaultFolderStatusColors.stopped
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
    }
};
const reconcileVmMemberIdentities = (folders, runtimeInfo) => {
    if (!memberIdentityModule || typeof memberIdentityModule.reconcileFolders !== 'function') {
        return folders;
    }
    const result = memberIdentityModule.reconcileFolders('vm', folders, runtimeInfo);
    const patches = result?.patches && typeof result.patches === 'object' ? result.patches : {};
    if (Object.keys(patches).length > 0 && typeof window.FolderViewPlusRequest?.postJson === 'function') {
        window.FolderViewPlusRequest.postJson('/plugins/folderview.plus/server/reconcile_member_identities.php', {
            type: 'vm',
            patches: JSON.stringify(patches)
        }, { retries: 0 }).catch((error) => {
            console.warn('folderview.plus: VM member identity reconciliation could not be persisted.', error);
        });
    }
    window.FolderViewPlusMemberIdentityDiagnostics = {
        ...(window.FolderViewPlusMemberIdentityDiagnostics || {}),
        vm: result?.diagnostics || {}
    };
    return result?.folders || folders;
};
const vmPrefsCoordinator = window.FolderViewPlusPrefsStore?.getDefaultCoordinator({
    normalizePrefs: utils.normalizePrefs,
    request: window.FolderViewPlusRequest
}) || null;
const normalizeVmPrefsResponse = (response = {}) => {
    const normalized = utils.normalizePrefs({
        ...(response?.prefs || {}),
        _metadata: response?.metadata || response?.prefs?._metadata || {}
    });
    return vmPrefsCoordinator
        ? vmPrefsCoordinator.reconcile('vm', normalized)
        : normalized;
};
const fatalBanner = window.FolderViewPlusFatalBanner || null;
const vmFatalBannerRuntimeConfig = (window.FolderViewPlusFatalRuntimeContext && typeof window.FolderViewPlusFatalRuntimeContext === 'object')
    ? window.FolderViewPlusFatalRuntimeContext
    : {};
const VM_FATAL_BANNER_HOST_SELECTOR = String(vmFatalBannerRuntimeConfig.hostSelector || '#fvplus-vm-runtime-banner-host').trim() || '#fvplus-vm-runtime-banner-host';
const createVmRuntimeDiagnosticsBridge = typeof runtimeShared.createRuntimeDiagnosticsBridge === 'function'
    ? runtimeShared.createRuntimeDiagnosticsBridge
    : null;
const vmRuntimeDiagnostics = createVmRuntimeDiagnosticsBridge
    ? createVmRuntimeDiagnosticsBridge({
        context: 'VMs',
        hostSelector: VM_FATAL_BANNER_HOST_SELECTOR,
        runtimeContext: vmFatalBannerRuntimeConfig,
        codePrefix: 'FVPLUS-VM',
        fatalTitle: 'VM runtime failed',
        fatalMessage: 'FolderView Plus could not finish rendering folders on the VMs page.',
        degradedTitle: 'VMs page loaded in degraded mode',
        degradedMessage: 'FolderView Plus kept the VMs page open, but part of the folder runtime did not load.'
    })
    : Object.freeze({
        setEnvironment: () => {},
        markStep: () => {},
        setPhase: () => {},
        recordAction: () => {},
        setModuleStatus: () => {},
        reportMissingModules: () => {},
        reportFatalError: () => {},
        reportDegradedState: () => {},
        inferCategory: (_error, fallbackCategory = 'runtime-failed') => fallbackCategory,
        createRequest: (url) => window.FolderViewPlusRequest.getText(url)
    });
const markVmFatalBannerStep = (step) => vmRuntimeDiagnostics.markStep(step);
const setVmFatalBannerPhase = (phase) => vmRuntimeDiagnostics.setPhase(phase);
const recordVmFatalBannerAction = (action) => vmRuntimeDiagnostics.recordAction(action);
const setVmFatalBannerModuleStatus = (name, status, detail = '') => vmRuntimeDiagnostics.setModuleStatus(name, status, detail);
const reportVmBootstrapDependencyBanner = (missingModules) => vmRuntimeDiagnostics.reportMissingModules(missingModules, {
    message: 'FolderView Plus could not start because required VM runtime modules failed to load.'
});
const reportVmFatalRuntimeError = (error, options = {}) => vmRuntimeDiagnostics.reportFatalError(error, options);
const reportVmDegradedRuntimeState = (error, options = {}) => vmRuntimeDiagnostics.reportDegradedState(error, options);
const inferVmFatalBannerCategory = (error, fallbackCategory = 'runtime-failed') => vmRuntimeDiagnostics.inferCategory(error, fallbackCategory);
const vmBootstrapMissingModules = [];
if (typeof folderBadgeApi?.applyStatus !== 'function') vmBootstrapMissingModules.push('runtime.folder-badges.js');
if (!window.FolderViewPlusUtils || typeof window.FolderViewPlusUtils.normalizePrefs !== 'function') {
    vmBootstrapMissingModules.push('folderviewplus.utils.js');
    setVmFatalBannerModuleStatus('folderviewplus.utils.js', 'missing', 'normalizePrefs unavailable');
} else {
    setVmFatalBannerModuleStatus('folderviewplus.utils.js', 'ok', 'normalizePrefs available');
}
if (window.FolderViewPlusThemeResolverModuleLoaded !== true || !themeResolver) {
    vmBootstrapMissingModules.push('folderviewplus.theme-resolver.js');
    setVmFatalBannerModuleStatus('folderviewplus.theme-resolver.js', 'missing', 'theme resolver unavailable');
} else {
    setVmFatalBannerModuleStatus('folderviewplus.theme-resolver.js', 'ok', 'theme resolver ready');
}
if (
    !window.FolderViewPlusRequest
    || typeof window.FolderViewPlusRequest.getJson !== 'function'
    || typeof window.FolderViewPlusRequest.postJson !== 'function'
) {
    vmBootstrapMissingModules.push('folderviewplus.request.js');
    setVmFatalBannerModuleStatus('folderviewplus.request.js', 'missing', 'request client unavailable');
} else {
    setVmFatalBannerModuleStatus('folderviewplus.request.js', 'ok', 'request client ready');
}
if (
    window.FolderViewPlusRuntimeHostAdaptersModuleLoaded !== true
    || !runtimeHostAdapters
    || typeof runtimeHostAdapters.getOrCreate !== 'function'
) {
    vmBootstrapMissingModules.push('runtime.host-adapter.js');
    setVmFatalBannerModuleStatus('runtime.host-adapter.js', 'missing', 'shared host adapter unavailable');
} else {
    setVmFatalBannerModuleStatus('runtime.host-adapter.js', 'ok', 'VM host adapter ready');
}
if (!runtimeFolderOrdering || typeof runtimeFolderOrdering.createOrderCursor !== 'function') {
    vmBootstrapMissingModules.push('runtime.folder-ordering.js');
    setVmFatalBannerModuleStatus('runtime.folder-ordering.js', 'missing', 'folder ordering contract unavailable');
} else {
    setVmFatalBannerModuleStatus('runtime.folder-ordering.js', 'ok', 'folder ordering contract ready');
}
if (!runtimeLiveRefreshModule || typeof runtimeLiveRefreshModule.createController !== 'function') {
    vmBootstrapMissingModules.push('runtime.live-refresh.js');
    setVmFatalBannerModuleStatus('runtime.live-refresh.js', 'missing', 'live refresh controller unavailable');
} else {
    setVmFatalBannerModuleStatus('runtime.live-refresh.js', 'ok', 'live refresh controller ready');
}
if (typeof runtimeShared.createFolderRowActionsController !== 'function') {
    vmBootstrapMissingModules.push('folder.runtime.row-actions.js');
    setVmFatalBannerModuleStatus('folder.runtime.row-actions.js', 'missing', 'folder row action lifecycle unavailable');
} else {
    setVmFatalBannerModuleStatus('folder.runtime.row-actions.js', 'ok', 'folder row actions ready');
}
if (
    window.FolderViewPlusVmRuntimeLifecycleModuleLoaded !== true
    || !vmLifecycleModule
    || typeof vmLifecycleModule.createApi !== 'function'
) {
    vmBootstrapMissingModules.push('vm.runtime.lifecycle.js');
    setVmFatalBannerModuleStatus('vm.runtime.lifecycle.js', 'missing', 'VM lifecycle coordinator unavailable');
} else {
    setVmFatalBannerModuleStatus('vm.runtime.lifecycle.js', 'ok', 'VM lifecycle coordinator ready');
}
if (
    !window.FolderViewDockerRuntimeShared
    || typeof window.FolderViewDockerRuntimeShared.createAsyncActionBoundary !== 'function'
    || typeof window.FolderViewDockerRuntimeShared.applyFolderDropdownStyle !== 'function'
    || typeof createVmRuntimeDiagnosticsBridge !== 'function'
) {
    vmBootstrapMissingModules.push('docker.runtime.shared.js');
    setVmFatalBannerModuleStatus('docker.runtime.shared.js', 'missing', 'shared runtime helpers unavailable');
} else {
    setVmFatalBannerModuleStatus('docker.runtime.shared.js', 'ok', 'shared runtime helpers ready');
}
if (vmBootstrapMissingModules.length > 0) {
    reportVmBootstrapDependencyBanner(vmBootstrapMissingModules);
    const error = new Error(`FolderView Plus VM runtime bootstrap failed. Missing modules: ${vmBootstrapMissingModules.join(', ')}`);
    error.fvplusPhase = 'module-load';
    error.fvplusCategory = 'missing-module';
    if (fatalBanner) {
        error.fvplusBannerShown = true;
    }
    throw error;
}
const vmHostAdapter = runtimeHostAdapters?.getOrCreate?.('vm', { window, document }) || null;
const vmQuickFinderAdapter = window.FolderViewPlusFoundationModules.runtimeQuickFinderAdapter;
const vmUnassignedGroupModule = window.FolderViewPlusFoundationModules.unassignedGroup;
const vmUnassignedGroup = vmUnassignedGroupModule?.createApi({ window, type: 'vm' });
let vmUnassignedNames = new Set();
const ensureVmHostPageStructure = () => {
    if (!vmHostAdapter || typeof vmHostAdapter.ensureStructure !== 'function') {
        throw new Error('VM host adapter unavailable');
    }
    vmHostAdapter.ensureStructure({
        onValid: () => setVmFatalBannerModuleStatus('host-page-structure', 'ok', 'expected VM host selectors detected'),
        onInvalid: (error, missing) => {
            setVmFatalBannerModuleStatus('host-page-structure', 'missing', missing.join(' | '));
            reportVmFatalRuntimeError(error, {
                title: 'VM page structure changed',
                message: 'FolderView Plus expected the standard Unraid VM table markup, but required host page elements were missing.',
                code: 'FVPLUS-VM-DOM-001',
                phase: 'host-dom',
                category: 'host-page-structure',
                detailLabel: 'Missing selectors',
                details: missing
            });
            if (fatalBanner) error.fvplusBannerShown = true;
        }
    });
};
markVmFatalBannerStep('VM runtime modules resolved');
ensureVmHostPageStructure();
markVmFatalBannerStep('VM host page signature verified');
const vmBrowserStorage = utils.resolveBrowserStorage(undefined, window),
    vmStorageWriter = vmBrowserStorage && typeof utils.createBatchedStorageWriter === 'function'
    ? utils.createBatchedStorageWriter(vmBrowserStorage, {
        defaultDelayMs: 72,
        idleTimeoutMs: 900
    })
    : null;
const createVmRuntimeStateStore = typeof runtimeShared.createRuntimeStateStore === 'function'
    ? runtimeShared.createRuntimeStateStore
    : (initialState = {}) => {
        let state = { ...(initialState && typeof initialState === 'object' ? initialState : {}) };
        return {
            getState: () => ({ ...state }),
            get: (key, fallback = undefined) => (Object.prototype.hasOwnProperty.call(state, key) ? state[key] : fallback),
            set: (patch = {}) => {
                if (patch && typeof patch === 'object') {
                    state = { ...state, ...patch };
                }
                return { ...state };
            },
            subscribe: () => () => {}
        };
    };
const createVmAsyncActionBoundary = typeof runtimeShared.createAsyncActionBoundary === 'function'
    ? runtimeShared.createAsyncActionBoundary
    : ({ onError } = {}) => ({
        run: async (actionName, action, context = {}) => {
            try {
                return { ok: true, value: await action() };
            } catch (rawError) {
                const error = rawError instanceof Error ? rawError : new Error(String(rawError || 'Unknown error'));
        if (typeof onerror === 'function') {
                    onError(actionName, error, context);
                }
                return { ok: false, error };
            }
        }
    });
const createVmRuntimePerfTelemetry = typeof runtimeShared.createRuntimePerfTelemetry === 'function'
    ? runtimeShared.createRuntimePerfTelemetry
    : () => ({ enabled: false, begin: () => {}, end: () => 0, snapshot: () => ({}) });
const createVmSafeUiActionRunner = typeof runtimeShared.createSafeUiActionRunner === 'function'
    ? runtimeShared.createSafeUiActionRunner
    : () => ({ run: async (_actionKey, action) => ({ ok: true, value: await action() }) });
const createVmContextMenuQuickStripAdapter = typeof runtimeShared.createContextMenuQuickStripAdapter === 'function'
    ? runtimeShared.createContextMenuQuickStripAdapter
    : null;
const resolveVmRuntimePerformanceProfile = typeof runtimeShared.resolveRuntimePerformanceProfile === 'function'
    ? runtimeShared.resolveRuntimePerformanceProfile
    : (prefs = {}, _counts = {}) => ({
        performanceMode: prefs?.performanceMode === true,
        strict: false,
        expandRestoreLimit: null,
        minLiveRefreshSeconds: null
    });
const createVmDeferredPreviewController = typeof runtimeShared.createDeferredPreviewController === 'function'
    ? runtimeShared.createDeferredPreviewController
    : () => ({ start: () => {}, defer: () => false, refresh: () => {}, flush: () => {}, destroy: () => {}, snapshot: () => ({ active: false, pending: 0 }) });
const vmDeferredPreviewController = createVmDeferredPreviewController({ layoutObserver: runtimeStateObserverModule?.createPreviewLayoutObserver?.(window) });
const vmRuntimeStateStore = createVmRuntimeStateStore({
    expandedFolderIds: [],
    inFlightAction: '',
    focusedFolderId: '',
    lockedFolderIds: [],
    pinnedFolderIds: [],
    performanceProfile: null
});
const layoutFolderPreviewRows = ($preview, settings = {}) => {
    if (!$preview || !$preview.length) {
        return;
    }
    if (!isCompactMultiRowPreview(settings)) {
        restoreLinearPreviewLayout($preview, settings);
        return;
    }
    const wrappers = flattenPreviewWrappers($preview);
    if (!wrappers.length) {
        return;
    }

    const overflowMode = normalizeFolderPreviewOverflow(settings);
    if (overflowMode === 'scroll') {
        finalizePreviewRows($preview, [wrappers], settings);
        return;
    }
    const rowLimit = overflowMode === 'expand_row' ? 0 : normalizeFolderPreviewRowLimit(settings);
    const addDividers = settings?.preview_vertical_bars === true;
    const previewElement = $preview.get(0);
    const availableWidth = Math.max(0, Math.floor($preview.innerWidth() || previewElement?.clientWidth || 0) - 12);
    const gapWidth = 8;
    const dividerWidth = addDividers ? 1 : 0;
    const rows = [];
    let currentRow = [];
    let currentWidth = 0;

    wrappers.forEach((wrapper) => {
        const measuredWidth = Math.max(1, Math.ceil(wrapper.getBoundingClientRect?.().width || $(wrapper).outerWidth() || 0));
        const extraWidth = currentRow.length ? gapWidth + dividerWidth : 0;
        const nextWidth = currentWidth + extraWidth + measuredWidth;
        const canWrap = availableWidth > 0 && currentRow.length > 0 && nextWidth > availableWidth;
        if (canWrap && (rowLimit === 0 || rows.length + 1 < rowLimit)) {
            rows.push(currentRow);
            currentRow = [wrapper];
            currentWidth = measuredWidth;
            return;
        }
        currentRow.push(wrapper);
        currentWidth = nextWidth;
    });
    if (currentRow.length) {
        rows.push(currentRow);
    }

    const visibleRows = rowLimit === 0 ? rows : rows.slice(0, rowLimit);
    finalizePreviewRows($preview, visibleRows, settings);
};
const folderViewPerfFromQuery = (() => {
    try {
        if (!window.location || typeof window.location.search !== 'string' || typeof URLSearchParams !== 'function') {
            return false;
        }
        return new URLSearchParams(window.location.search).get('fvperf') === '1';
    } catch (_error) {
        return false;
    }
})();
const folderViewPerfFromStorage = (() => {
    try {
        return window.localStorage && window.localStorage.getItem('fvplus_perf') === '1';
    } catch (_error) {
        return false;
    }
})();
const FOLDER_VIEW_PERF_MODE = folderViewPerfFromQuery || folderViewPerfFromStorage;
const vmPerfTelemetry = createVmRuntimePerfTelemetry('folderview-plus.vm.actions', FOLDER_VIEW_PERF_MODE);
const vmActionBoundary = createVmAsyncActionBoundary({
    prefix: 'folderview.plus vm',
    onError: (_actionName, error, context = {}) => {
        console.error('folderview.plus vm action failed', error);
        if (context && context.userVisible === false) {
            return;
        }
        const safeMessage = escapeHtml(String(context?.userMessage || error?.message || 'Unexpected runtime error'));
        swal({
            title: $.i18n('exec-error'),
            text: safeMessage,
            type: 'error',
            html: true,
            confirmButtonText: 'Ok'
        });
    }
});
const vmSafeUiActionRunner = createVmSafeUiActionRunner();
const runVmGuardedAction = async (actionName, action, context = {}) => {
    vmPerfTelemetry.begin(actionName);
    vmRuntimePerformanceTelemetry?.begin?.(`action.${actionName}`);
    const result = await vmActionBoundary.run(actionName, action, context);
    vmPerfTelemetry.end(actionName, { ok: result.ok });
    vmRuntimePerformanceTelemetry?.end?.(`action.${actionName}`, { ok: result.ok });
    return result;
};
const readVmExpandedFolderIdsFromGlobal = () => Object.entries(globalFolders || {})
    .filter(([, folder]) => folder?.status?.expanded === true)
    .map(([id]) => String(id || '').trim())
    .filter((id) => id !== '');
const syncVmRuntimeExpandedStore = () => {
    vmRuntimeStateStore.set({ expandedFolderIds: readVmExpandedFolderIdsFromGlobal() });
};
const runtimeColumnLayout = window.FolderViewPlusRuntimeColumnLayout || null;
const VM_RUNTIME_APP_WIDTH_MIN = 160;
const VM_RUNTIME_APP_WIDTH_MAX = 920;
const VM_RUNTIME_APP_MOBILE_SCALE = 0.82;
const VM_RUNTIME_APP_CHROME_WIDTH = 122;
const VM_RUNTIME_APP_TEXT_BUFFER = 12;
const VM_RUNTIME_APP_OVERFLOW_CLIENT_WIDTH_MIN = 28;
const VM_RUNTIME_APP_OVERFLOW_NUDGE_MAX = 56;
const VM_RUNTIME_WIDTH_REFLOW_DEBOUNCE_MS = 72;
const VM_RUNTIME_APP_PRESET_WIDTHS = Object.freeze({
    compact: 190,
    standard: 220,
    wide: 280
});
const vmRuntimeColumnLayoutEngine = runtimeColumnLayout && typeof runtimeColumnLayout.createColumnLayoutEngine === 'function'
    ? runtimeColumnLayout.createColumnLayoutEngine({
        minWidth: VM_RUNTIME_APP_WIDTH_MIN,
        maxWidth: VM_RUNTIME_APP_WIDTH_MAX,
        presetWidths: VM_RUNTIME_APP_PRESET_WIDTHS,
        desktopVarName: '--fvplus-vm-app-column-width',
        mobileVarName: '--fvplus-vm-app-column-width-mobile',
        mobileScale: VM_RUNTIME_APP_MOBILE_SCALE,
        mobileMin: 156
    })
    : null;
let vmRuntimeWidthReflowTimer = null;
let vmRuntimeLastWidthReflowReason = 'init';
const VM_DEBUG_MODE = false;
const vmDebug = createRuntimeDebugLogger(VM_DEBUG_MODE, 'folderview.plus vm');
const vmDebugLog = (...args) => vmDebug.log(...args);
const FV_VM_TOUCH_MODE = (() => {
    try {
        const hasMatchMedia = typeof window.matchMedia === 'function';
        const noHover = hasMatchMedia ? window.matchMedia('(hover: none)').matches : false;
        const coarsePointer = hasMatchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
        const mouseAvailable = hasMatchMedia && window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
        return !mouseAvailable && (noHover || coarsePointer);
    } catch (error) {
        return false;
    }
})();
const VM_EXPANDED_STATE_KEY = 'fvplus.runtime.expand.vm.v1';
const VM_EXPANDED_STATE_SYNC_DELAY_MS = 220;
const normalizeExpandedStateMap = runtimeStateObserverModule && typeof runtimeStateObserverModule.createExpandedStateController === 'function'
    ? runtimeStateObserverModule.createExpandedStateController({}).normalizeExpandedStateMap
    : ((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return {};
        }
        const next = {};
        for (const [rawId, expanded] of Object.entries(value)) {
            const id = String(rawId || '').trim();
            if (!id) {
                continue;
            }
            next[id] = expanded === true;
        }
        return next;
    });
const readVmServerExpandedStateMap = () => normalizeExpandedStateMap(folderTypePrefs?.expandedFolderState || {});
const writeVmServerExpandedStateMap = (map) => {
    const normalized = normalizeExpandedStateMap(map);
    folderTypePrefs = utils.normalizePrefs({
        ...(folderTypePrefs || {}),
        expandedFolderState: normalized
    });
};
const vmExpandedStateController = runtimeStateObserverModule && typeof runtimeStateObserverModule.createExpandedStateController === 'function'
    ? runtimeStateObserverModule.createExpandedStateController({
        window,
        document,
        $,
        type: 'vm',
        storageKey: VM_EXPANDED_STATE_KEY,
        storageWriter: vmStorageWriter,
        preferenceCoordinator: vmPrefsCoordinator,
        readPrefs: () => folderTypePrefs || {},
        syncDelayMs: VM_EXPANDED_STATE_SYNC_DELAY_MS,
        normalizePrefs: (prefs) => utils.normalizePrefs(prefs || {}),
        readServerMap: () => folderTypePrefs?.expandedFolderState || {},
        writeServerMap: (map) => {
            folderTypePrefs = utils.normalizePrefs({
                ...(folderTypePrefs || {}),
                expandedFolderState: normalizeExpandedStateMap(map)
            });
        },
        readFolders: () => globalFolders || {},
        readPreservedIds: () => vmFolderRenderRecovery.failedIds(),
        onPersistFromGlobal: (map) => {
            vmRuntimeStateStore.set({
                expandedFolderIds: Object.entries(map).filter(([, expanded]) => expanded === true).map(([id]) => String(id || ''))
            });
        }
    })
    : null;
const readVmExpandedStateMap = () => vmExpandedStateController ? vmExpandedStateController.readLocalMap() : {};
const writeVmExpandedStateMap = (map) => vmExpandedStateController?.persistStateMap(map, false);
const syncVmExpandedStateToServer = async () => vmExpandedStateController?.syncExpandedStateToServer();
const scheduleVmExpandedStateSync = () => vmExpandedStateController?.scheduleExpandedStateSync();
const buildVmExpandedStateMap = (folders, previousFolders = {}, serverMap = {}) => vmExpandedStateController
    ? vmExpandedStateController.buildStateMap(folders, previousFolders, serverMap)
    : {};
const persistVmExpandedStateMap = (map, syncServer = true) => vmExpandedStateController?.persistStateMap(map, syncServer);
const persistVmExpandedStateFromGlobal = (syncServer = true) => vmExpandedStateController?.persistStateFromGlobal(syncServer);
const readVmExpandedStateFromDom = () => vmExpandedStateController ? vmExpandedStateController.readStateFromDom() : {};
const persistVmExpandedStateFromDom = () => vmExpandedStateController?.persistStateFromDom();
const ensureVmExpandedStateLifecycleHooks = () => vmExpandedStateController?.ensureLifecycleHooks();
const VM_LOCKED_STATE_KEY = 'fvplus.runtime.locked.vm.v1';
let vmFocusedFolderId = String(vmRuntimeStateStore.get('focusedFolderId', '') || '').trim();
const normalizeLockedFolderIdList = (value) => {
    if (!Array.isArray(value)) {
        return [];
    }
    return Array.from(new Set(value.map((entry) => String(entry || '').trim()).filter((entry) => entry !== '')));
};
const readVmLockedFolderIds = () => {
    try {
        const raw = window.localStorage && window.localStorage.getItem(VM_LOCKED_STATE_KEY);
        if (!raw) {
            return [];
        }
        const parsed = JSON.parse(raw);
        return normalizeLockedFolderIdList(parsed);
    } catch (_error) {
        return [];
    }
};
const writeVmLockedFolderIds = (ids) => {
    try {
        if (window.localStorage) {
            const payload = JSON.stringify(normalizeLockedFolderIdList(ids));
            if (vmStorageWriter && typeof vmStorageWriter.setItem === 'function') {
                vmStorageWriter.setItem(VM_LOCKED_STATE_KEY, payload, { delayMs: 70, idle: true });
            } else {
                window.localStorage.setItem(VM_LOCKED_STATE_KEY, payload);
            }
        }
    } catch (_error) {
        // Best effort only.
    }
};
let vmLockedFolderIdSet = new Set(readVmLockedFolderIds());
vmRuntimeStateStore.set({ lockedFolderIds: Array.from(vmLockedFolderIdSet) });
vmRuntimeStateStore.subscribe((nextState, _prevState, patch) => {
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'focusedFolderId')) {
        vmFocusedFolderId = String(nextState.focusedFolderId || '').trim();
    }
});
const isVmFolderLocked = (folderId) => vmLockedFolderIdSet.has(String(folderId || '').trim());
const isVmFolderPinned = (folderId) => {
    const id = String(folderId || '').trim();
    const pinned = Array.isArray(folderTypePrefs?.pinnedFolderIds) ? folderTypePrefs.pinnedFolderIds : [];
    return pinned.includes(id);
};
const getFolderParentId = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return '';
    }
    return normalizeFolderParentId(globalFolders[id]?.parentId || globalFolders[id]?.parent_id || '');
};
const getFolderChildren = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id) {
        return [];
    }
    const children = Object.entries(globalFolders || {})
        .filter(([childId, folder]) => {
            const parentId = normalizeFolderParentId(folder?.parentId || folder?.parent_id || '');
            return parentId === id && childId !== id;
        })
        .map(([childId]) => childId);
    return orderChildFolderIds(children, globalFolders[id]);
};
const getFolderDescendants = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id) {
        return [];
    }
    const descendants = [];
    const queue = [...getFolderChildren(id)];
    const visited = new Set();
    while (queue.length) {
        const current = String(queue.shift() || '').trim();
        if (!current || visited.has(current)) {
            continue;
        }
        visited.add(current);
        descendants.push(current);
        queue.push(...getFolderChildren(current));
    }
    return descendants;
};
const getFolderAncestors = (folderId) => {
    const ancestors = [];
    let current = getFolderParentId(folderId);
    const visited = new Set();
    while (current && !visited.has(current)) {
        visited.add(current);
        ancestors.push(current);
        current = getFolderParentId(current);
    }
    return ancestors;
};
const folderHasChildren = (folderId) => getFolderChildren(folderId).length > 0;
const readFolderOwnerFromRow = (row) => {
    if (!row || !row.className) {
        return '';
    }
    const entries = String(row.className).split(/\s+/);
    for (const className of entries) {
        const match = className.match(/^folder-(.+)-element$/);
        if (match && match[1]) {
            return String(match[1] || '').trim();
        }
    }
    return '';
};
const getFocusedFolderVisibleSet = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return new Set();
    }
    return new Set([id, ...getFolderDescendants(id), ...getFolderAncestors(id)]);
};
const applyVmFolderQuickActionState = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id) {
        return;
    }
    const $row = $(`tr[class~="folder-id-${id}"]`);
    if (!$row.length) {
        return;
    }
    const pinned = isVmFolderPinned(id);
    const locked = isVmFolderLocked(id);
    const focused = vmFocusedFolderId === id;
    $row.toggleClass('fv-folder-pinned', pinned);
    $row.toggleClass('fv-folder-locked', locked);
    $row.toggleClass('fv-folder-focused', focused);
};
const refreshVmFolderQuickActionStates = () => {
    for (const id of Object.keys(globalFolders || {})) {
        applyVmFolderQuickActionState(id);
    }
};
const applyVmFocusedFolderState = () => {
    const focusId = String(vmFocusedFolderId || '').trim();
    if (!focusId || !globalFolders[focusId]) {
        vmRuntimeStateStore.set({ focusedFolderId: '' });
        vmFocusedFolderId = '';
        $('body').removeClass('fv-folder-focus-active');
        $('#kvm_list > tr').removeClass('fv-folder-focus-hidden');
        refreshVmFolderQuickActionStates();
        return;
    }
    const visibleSet = getFocusedFolderVisibleSet(focusId);
    $('body').addClass('fv-folder-focus-active');
    $('#kvm_list > tr').each((_, row) => {
        if (!row) {
            return;
        }
        const $row = $(row);
        const className = String(row.className || '');
        const folderMatch = className.match(/(?:^|\s)folder-id-([A-Za-z0-9_.:-]+)(?:\s|$)/);
        if (folderMatch && folderMatch[1]) {
            $row.toggleClass('fv-folder-focus-hidden', !visibleSet.has(folderMatch[1]));
            return;
        }
        const ownerId = readFolderOwnerFromRow(row);
        if (ownerId) {
            $row.toggleClass('fv-folder-focus-hidden', !visibleSet.has(ownerId));
            return;
        }
        $row.toggleClass('fv-folder-focus-hidden', true);
    });
    refreshVmFolderQuickActionStates();
};
const toggleVmFolderFocus = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return;
    }
    const nextFocus = (vmFocusedFolderId === id) ? '' : id;
    vmRuntimeStateStore.set({ focusedFolderId: nextFocus });
    vmFocusedFolderId = nextFocus;
    applyVmFocusedFolderState();
    scheduleVmRuntimeWidthReflow('focus-toggle', 24);
    scheduleVmZebraRefresh(0);
};
const toggleVmFolderLock = (folderId) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return;
    }
    if (isVmFolderLocked(id)) {
        vmLockedFolderIdSet.delete(id);
    } else {
        vmLockedFolderIdSet.add(id);
    }
    writeVmLockedFolderIds(Array.from(vmLockedFolderIdSet));
    vmRuntimeStateStore.set({ lockedFolderIds: Array.from(vmLockedFolderIdSet) });
    refreshVmFolderQuickActionStates();
};
const applyVmPinnedFolderIds = (nextPinnedIds) => {
    folderTypePrefs = utils.normalizePrefs({
        ...(folderTypePrefs || {}),
        pinnedFolderIds: Array.isArray(nextPinnedIds) ? [...nextPinnedIds] : []
    });
    vmRuntimeStateStore.set({ pinnedFolderIds: Array.isArray(nextPinnedIds) ? [...nextPinnedIds] : [] });
};
let vmPinnedFolderIdsOverride = null;
const normalizeVmPinnedFolderIdList = utils.normalizeStringIdList;
const vmPinnedFolderIdListsMatch = (left, right) => {
    const normalizedLeft = normalizeVmPinnedFolderIdList(left);
    const normalizedRight = normalizeVmPinnedFolderIdList(right);
    return normalizedLeft.length === normalizedRight.length
        && normalizedLeft.every((entry, index) => entry === normalizedRight[index]);
};
const rememberVmPinnedFolderIdsOverride = (nextPinnedIds) => {
    vmPinnedFolderIdsOverride = {
        pinnedFolderIds: normalizeVmPinnedFolderIdList(nextPinnedIds),
        expiresAt: Date.now() + 10000
    };
};
const clearVmPinnedFolderIdsOverride = () => {
    vmPinnedFolderIdsOverride = null;
};
const applyVmPinnedFolderPrefsOverride = (prefs = {}) => {
    const normalized = utils.normalizePrefs(prefs || {});
    if (!vmPinnedFolderIdsOverride || Date.now() > Number(vmPinnedFolderIdsOverride.expiresAt || 0)) {
        clearVmPinnedFolderIdsOverride();
        return normalized;
    }
    const overridePinnedIds = normalizeVmPinnedFolderIdList(vmPinnedFolderIdsOverride.pinnedFolderIds);
    if (vmPinnedFolderIdListsMatch(normalized.pinnedFolderIds, overridePinnedIds)) {
        return normalized;
    }
    return utils.normalizePrefs({
        ...normalized,
        pinnedFolderIds: overridePinnedIds
    });
};
const assertVmPrefsSaveResponse = (response, fallbackMessage = 'Failed to save VM preferences.') => {
    if (!response || response.ok === false) {
        throw new Error(String(response?.error || fallbackMessage));
    }
    return response;
};
const fetchVmPinnedFolderPrefs = async () => {
    const url = `/plugins/folderview.plus/server/prefs.php?type=vm&_=${Date.now()}`;
    const request = window.FolderViewPlusRequest;
    let response = null;
    if (request && typeof request.getJson === 'function') {
        response = await request.getJson(url, {
            retries: 1,
            retryDelayMs: 220
        });
    } else {
        response = await pluginRequestClient.getJson(url);
    }
    assertVmPrefsSaveResponse(response, 'Failed to confirm VM pinned folders.');
    return normalizeVmPrefsResponse(response);
};
const persistVmPinnedFolderIds = async (nextPinnedIds, currentPrefs) => {
    if (vmPrefsCoordinator) {
        const prefs = await vmPrefsCoordinator.save('vm', {
            pinnedFolderIds: nextPinnedIds
        }, {
            currentPrefs,
            immediate: true
        });
        return { ok: true, prefs };
    }
    const expectedRevision = currentPrefs?._metadata?.prefsRevision;
    if (!(expectedRevision > 0)) throw new Error('Failed to save VM pinned folders.');
    const payload = {
        type: 'vm', expectedRevision,
        prefs: JSON.stringify({ pinnedFolderIds: nextPinnedIds })
    };
    const request = window.FolderViewPlusRequest || pluginRequestClient;
    const response = await request.postJson('/plugins/folderview.plus/server/prefs.php', payload, { retries: 0 });
    assertVmPrefsSaveResponse(response, 'Failed to save VM pinned folders.');
    const confirmedPrefs = await fetchVmPinnedFolderPrefs();
    if (!vmPinnedFolderIdListsMatch(confirmedPrefs.pinnedFolderIds, nextPinnedIds)) {
        throw new Error('VM pinned folders did not persist.');
    }
    return {
        ...response,
        prefs: confirmedPrefs
    };
};
const toggleVmFolderPin = async (folderId, requestedPinned = !isVmFolderPinned(folderId)) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return;
    }
    const currentPrefs = folderTypePrefs;
    const current = normalizeVmPinnedFolderIdList(currentPrefs?.pinnedFolderIds);
    const nextPinned = requestedPinned === true
        ? (current.includes(id) ? current : [...current, id])
        : current.filter((entry) => entry !== id);
    return vmSafeUiActionRunner.run(`vm-pin:${id}`, async (intent) => {
        const result = await runVmGuardedAction('toggle-folder-pin', async () => {
            const response = await persistVmPinnedFolderIds(nextPinned, currentPrefs);
            if (!intent.isLatest()) {
                return;
            }
            applyVmPinnedFolderIds(Array.isArray(response?.prefs?.pinnedFolderIds) ? response.prefs.pinnedFolderIds : nextPinned);
            refreshVmFolderQuickActionStates();
        }, {
            userMessage: 'Failed to update pinned folders.',
            userVisible: false
        });
        if (!result.ok && intent.isLatest()) {
            clearVmPinnedFolderIdsOverride();
            const confirmed = vmPrefsCoordinator?.getConfirmedPrefs('vm');
            applyVmPinnedFolderIds(confirmed?.pinnedFolderIds || current);
            refreshVmFolderQuickActionStates();
        }
    }, { queueIfBusy: true, onIntent: () => {
        rememberVmPinnedFolderIdsOverride(nextPinned);
        applyVmPinnedFolderIds(nextPinned);
        refreshVmFolderQuickActionStates();
    } });
};
const ensureVmFolderUnlocked = (id, actionLabel = 'This action') => {
    if (!isVmFolderLocked(id)) {
        return true;
    }
    swal({
        title: 'Folder locked',
        text: `${escapeHtml(actionLabel)} is blocked while this folder is locked.<br>Click the lock icon on the folder row to unlock it.`,
        type: 'info',
        html: true,
        confirmButtonText: 'OK'
    });
    return false;
};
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
const folderSettingsTransferModule = window.FolderViewPlusFolderSettingsTransfer || null;
const getFolderSettingsTransferApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi || !folderSettingsTransferModule || typeof folderSettingsTransferModule.createApi !== 'function') {
            return cachedApi;
        }
        cachedApi = folderSettingsTransferModule.createApi({ window });
        return cachedApi;
    };
})();
if (FV_VM_TOUCH_MODE) {
    document.body.classList.add('fv-touch-device');
}

const normalizeFolderParentId = (value) => String(value || '').trim();

const buildFolderDepthById = (folders) => runtimeFolderOrdering.buildFolderDepthById(folders, {
    normalizeParentId: normalizeFolderParentId,
    maxDepth: 8
});

const isVmSavedFolderToken = (entry, vmInfo) => folderRegex.test(String(entry ?? '')) && !Object.hasOwn(vmInfo || {}, entry);

const reorderFolderSlotsInBaseOrder = (baseOrder, folders, prefs, vmInfo) => (
    runtimeFolderOrdering.reorderFolderSlotsInBaseOrder(baseOrder, folders, prefs, {
        orderFolders: utils.orderFolderIdsByPrefs,
        folderTokenPrefix: 'folder-',
        isFolderToken: (entry) => isVmSavedFolderToken(entry, vmInfo)
    })
);

const parseJsonPayloadSafe = (payload) => {
    if (payload && typeof payload === 'object') {
        return payload;
    }
    if (typeof payload === 'string') {
        const trimmed = payload.trim();
        if (!trimmed) {
            return {};
        }
        try {
            return JSON.parse(trimmed);
        } catch (_error) {
            return {};
        }
    }
    return {};
};

const postVmJsonWithFallback = async (url, payload, options = {}) => {
    return pluginRequestClient.postJson(url, payload, options);
};

const normalizeVmStateToken = (entry, fromStateMode = false) => {
    if (!entry || typeof entry !== 'object') {
        return 's:0';
    }
    if (fromStateMode) {
        const state = String(entry.state || '').toLowerCase();
        const autostart = entry.autostart === true ? '1' : '0';
        return `${state || 'unknown'}:${autostart}`;
    }
    const state = String(entry.state || '').toLowerCase();
    const autostart = entry.autostart ? '1' : '0';
    return `${state || 'unknown'}:${autostart}`;
};

const buildVmStateSignature = (source, fromStateMode = false) => {
    const map = source && typeof source === 'object' ? source : {};
    const names = Object.keys(map).sort((a, b) => a.localeCompare(b));
    if (!names.length) {
        return '';
    }
    const tokens = names.map((name) => `${name}:${normalizeVmStateToken(map[name], fromStateMode)}`);
    return tokens.join('|');
};

const buildVmFolderMatchCache = (orderSnapshot, vmInfo, folders, prefs) => utils.buildFolderMatchCache({
    type: 'vm', folders: folders || {}, rules: prefs?.autoRules || [], infoByName: vmInfo || {},
    names: Array.isArray(orderSnapshot) ? orderSnapshot.filter(name => Object.prototype.hasOwnProperty.call(vmInfo || {}, name)) : [],
    displayFolderIds: (Array.isArray(orderSnapshot) ? orderSnapshot : []).filter(name => typeof name === 'string' && isVmSavedFolderToken(name, vmInfo || {}) && Object.hasOwn(folders || {}, name.slice(7))).map(name => name.slice(7))
});
const removeRuntimeHealthBadge = () => {
    const existing = document.getElementById('fv-runtime-health-badge-vm');
    if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
    }
};

const renderRuntimeHealthBadge = (folders, prefs) => {
    const normalizedPrefs = utils.normalizePrefs(prefs || {});
    const healthPrefs = normalizedPrefs?.health && typeof normalizedPrefs.health === 'object'
        ? normalizedPrefs.health
        : {};
    if (healthPrefs.runtimeBadgeEnabled !== true) {
        removeRuntimeHealthBadge();
        return;
    }

    const folderMap = folders && typeof folders === 'object' ? folders : {};
    let startedFolders = 0;
    let pausedFolders = 0;
    let stoppedFolders = 0;
    let unknownFolders = 0;
    for (const folder of Object.values(folderMap)) {
        const status = folder?.status || {};
        const started = Number(status.started || 0);
        const paused = Number(status.paused || 0);
        if (started > 0) {
            startedFolders += 1;
        } else if (paused > 0) {
            pausedFolders += 1;
        } else if (Number(status.unknown || 0) > 0) {
            unknownFolders += 1;
        } else {
            stoppedFolders += 1;
        }
    }

    const table = vmHostAdapter?.getTable?.();
    const host = table?.parentElement || vmHostAdapter?.getPrimaryBody?.()?.parentElement;
    if (!host) {
        return;
    }
    let badge = document.getElementById('fv-runtime-health-badge-vm');
    if (!badge) {
        badge = document.createElement('div');
        badge.id = 'fv-runtime-health-badge-vm';
        badge.className = 'fv-runtime-health-badge';
        host.insertBefore(badge, host.firstChild);
    }
    badge.classList.remove('is-warning', 'is-danger');
    if (stoppedFolders > 0) {
        badge.classList.add('is-danger');
    } else if (pausedFolders > 0 || unknownFolders > 0) {
        badge.classList.add('is-warning');
    }
    badge.textContent = unknownFolders > 0
        ? translateVmText("common.health.vm-folder-summary-unknown", "Folder health: $1 running | $2 paused | $3 stopped | $4 unknown", startedFolders, pausedFolders, stoppedFolders, unknownFolders)
        : translateVmText("common.health.folder-summary", "Folder health: $1 running | $2 paused | $3 stopped", startedFolders, pausedFolders, stoppedFolders);
};

const showVmRuntimeLoadingRow = () => {
    const tbody = $(vmHostAdapter?.getPrimaryBody?.() || []);
    if (!tbody.length || tbody.find('tr.fv-runtime-loading-row').length) {
        return;
    }
    tbody.prepend('<tr class="fv-runtime-loading-row"><td colspan="12"><i class="fa fa-circle-o-notch fa-spin"></i> Loading VM folders...</td></tr>');
};

const hideVmRuntimeLoadingRow = () => {
    vmHostAdapter?.getBodies?.().forEach((body) => $(body).find('tr.fv-runtime-loading-row').remove());
};

const VM_NATIVE_DETAIL_ROW_SELECTOR = 'tr[id^="name-"]:not([data-fv-vm-folder-detail])';
const VM_NATIVE_TOGGLE_SELECTOR = 'a[onclick*="toggle_id("]';
const VM_NATIVE_DETAIL_REQUEST_WINDOW_MS = 1600;
let vmNativeDetailRowObserver = null;
let vmNativeDetailRowObserverHost = null;
let vmNativeToggleClickHost = null;
let vmNativeDetailAdoptionSuspendDepth = 0;
let vmZebraRefreshTimer = null;
let vmLastNativeDetailRequest = {
    detailId: '',
    row: null,
    requestedAt: 0
};

const applyVmZebra = () => {
    let visibleIndex = 0;
    $('#kvm_table tbody tr').filter(':visible').each(function applyVmZebraRow() {
        if (this.classList.contains('fv-runtime-loading-row')) {
            this.style.backgroundColor = '';
            return;
        }
        this.style.backgroundColor = (visibleIndex % 2 === 1)
            ? 'var(--fvplus-vm-row-alt-bg, var(--dynamix-tablesorter-tbody-row-alt-bg-color, transparent))'
            : 'var(--fvplus-vm-row-bg, transparent)';
        visibleIndex += 1;
    });
};

const scheduleVmZebraRefresh = (delayMs = 32) => {
    if (vmZebraRefreshTimer !== null) {
        window.clearTimeout(vmZebraRefreshTimer);
    }
    vmZebraRefreshTimer = window.setTimeout(() => {
        vmZebraRefreshTimer = null;
        applyVmZebra();
    }, Math.max(0, Number(delayMs) || 0));
};

const isVmNativeDetailRow = (row) => (
    row instanceof HTMLTableRowElement
    && String(row.id || '').startsWith('name-')
    && !row.hasAttribute('data-fv-vm-folder-detail')
);

const getVmNativeDetailRowId = (row) => (
    isVmNativeDetailRow(row)
        ? String(row.id || '').trim()
        : ''
);

const extractVmNativeToggleDetailId = (value) => {
    const match = String(value || '').match(/toggle_id\((['"])(name-[^'")]+)\1\)/);
    return match ? String(match[2] || '').trim() : '';
};

const clearVmFolderElementOwnership = (row) => {
    if (!(row instanceof Element)) {
        return;
    }
    Array.from(row.classList)
        .filter((token) => /^folder-.+-element$/.test(token))
        .forEach((token) => row.classList.remove(token));
    row.classList.remove('folder-element');
};

const applyVmFolderElementOwnership = (row, folderId) => {
    if (!(row instanceof Element)) {
        return;
    }
    clearVmFolderElementOwnership(row);
    const safeFolderId = String(folderId || '').trim();
    if (!safeFolderId) {
        return;
    }
    row.classList.add(`folder-${safeFolderId}-element`, 'folder-element');
};

const findVmFolderOwnerIdForRow = (row) => {
    if (!(row instanceof Element)) {
        return '';
    }
    const token = Array.from(row.classList).find((value) => /^folder-.+-element$/.test(value));
    if (!token) {
        return '';
    }
    const match = token.match(/^folder-(.+)-element$/);
    return match ? String(match[1] || '').trim() : '';
};

const indexVmNativeToggleAnchors = () => {
    const anchors = new Map();
    for (const anchor of document.querySelectorAll(VM_NATIVE_TOGGLE_SELECTOR)) {
        const id = extractVmNativeToggleDetailId(anchor.getAttribute('onclick'));
        if (id && !anchors.has(id)) anchors.set(id, anchor);
    }
    return anchors;
};

const findVmRuntimeRowForDetailId = (detailId, anchors) => {
    const targetDetailId = String(detailId || '').trim();
    if (!targetDetailId) {
        return null;
    }
    const directAnchor = anchors.get(targetDetailId);
    const directRow = directAnchor instanceof Element ? directAnchor.closest('tr') : null;
    if (directRow instanceof HTMLTableRowElement) {
        return directRow;
    }
    const requestedAt = Number(vmLastNativeDetailRequest.requestedAt || 0);
    const requestedRecently = requestedAt > 0 && (Date.now() - requestedAt) <= VM_NATIVE_DETAIL_REQUEST_WINDOW_MS;
    if (
        requestedRecently
        && vmLastNativeDetailRequest.detailId === targetDetailId
        && vmLastNativeDetailRequest.row instanceof HTMLTableRowElement
        && vmLastNativeDetailRequest.row.isConnected
    ) {
        return vmLastNativeDetailRequest.row;
    }
    return null;
};

const collectExistingVmDetailRowsForVmRow = (vmRow) => {
    if (!(vmRow instanceof HTMLTableRowElement)) {
        return [];
    }
    const detailId = extractVmNativeToggleDetailId(vmRow.querySelector(VM_NATIVE_TOGGLE_SELECTOR)?.getAttribute('onclick'));
    if (!detailId) {
        return [];
    }
    const detailRows = [];
    const parentId = vmRow.getAttribute('parent-id');
    let sibling = vmRow.nextElementSibling;
    while (isVmNativeDetailRow(sibling) && sibling.id === detailId
        && (!sibling.hasAttribute('child-id') || sibling.getAttribute('child-id') === parentId)) {
        detailRows.push(sibling);
        sibling = sibling.nextElementSibling;
    }
    return detailRows;
};

const renderVmUnassignedGroup = () => {
    const tbody = vmHostAdapter.getPrimaryBody();
    if (!vmUnassignedGroup || folderTypePrefs.groupUnassignedItems !== true || tbody?.id !== 'kvm_list'
        || tbody.classList.contains('ui-sortable')) return;
    const unassignedUuids = new Set(Array.from(vmUnassignedNames, name => vmRuntimeInfoByName[name]?.uuid).filter(Boolean));
    const rows = Array.from(tbody.querySelectorAll(':scope > tr.sortable:not(.folder)')).filter(row => {
        const uuid = vmQuickFinderAdapter.getVmRowUuid(row);
        if (unassignedUuids.has(uuid)) return true;
        const name = vmQuickFinderAdapter.getVmRowName(row);
        return vmUnassignedNames.has(name) && (!uuid || !vmRuntimeInfoByName[name]?.uuid);
    });
    vmUnassignedGroup.render(tbody, rows, {
        columnCount: rows[0]?.cells.length,
        getRelatedRows: collectExistingVmDetailRowsForVmRow,
        onToggle: () => scheduleVmZebraRefresh(0)
    });
};

const withVmNativeDetailAdoptionSuspended = (callback) => {
    vmNativeDetailAdoptionSuspendDepth += 1;
    try {
        return callback();
    } finally {
        vmNativeDetailAdoptionSuspendDepth = Math.max(0, vmNativeDetailAdoptionSuspendDepth - 1);
    }
};

const placeVmNativeDetailRowForOwner = (detailRow, vmRow) => {
    if (!isVmNativeDetailRow(detailRow) || !(vmRow instanceof HTMLTableRowElement)) {
        return false;
    }
    const childId = detailRow.getAttribute('child-id');
    if (childId !== null && vmRow.getAttribute('parent-id') !== childId) return false;
    const folderId = findVmFolderOwnerIdForRow(vmRow);
    return withVmNativeDetailAdoptionSuspended(() => {
        if (findVmFolderOwnerIdForRow(detailRow) !== folderId) {
            if (folderId) applyVmFolderElementOwnership(detailRow, folderId);
            else clearVmFolderElementOwnership(detailRow);
        }
        detailRow.dataset.fvplusVmDetailAdopted = '1';
        const adjacentDetails = collectExistingVmDetailRowsForVmRow(vmRow);
        if (adjacentDetails.includes(detailRow)) return false;
        const anchor = adjacentDetails.at(-1) || vmRow;
        anchor.after(detailRow);
        return true;
    });
};

const adoptVmNativeDetailRows = (rows = []) => {
    let adoptedCount = 0;
    let anchors;
    if (!vmLastNativeDetailRequest.row?.isConnected) vmLastNativeDetailRequest.row = null;
    rows.forEach((row) => {
        if (!isVmNativeDetailRow(row)) {
            return;
        }
        const detailId = getVmNativeDetailRowId(row);
        anchors ??= indexVmNativeToggleAnchors();
        const vmRow = findVmRuntimeRowForDetailId(detailId, anchors);
        if (!(vmRow instanceof HTMLTableRowElement)) {
            return;
        }
        if (placeVmNativeDetailRowForOwner(row, vmRow)) {
            adoptedCount += 1;
        }
    });
    if (adoptedCount > 0) {
        scheduleVmZebraRefresh();
    }
};

const ensureVmNativeDetailRowObserver = () => {
    const tbody = vmHostAdapter?.getPrimaryBody?.();
    if (!(tbody instanceof HTMLTableSectionElement)) {
        return;
    }
    if (vmNativeDetailRowObserver && vmNativeDetailRowObserverHost === tbody) {
        return;
    }
    if (vmNativeDetailRowObserver) {
        vmNativeDetailRowObserver.disconnect();
        vmNativeDetailRowObserver = null;
        vmNativeDetailRowObserverHost = null;
    }
    vmNativeDetailRowObserverHost = tbody;
    const disconnect = vmHostAdapter.observeRows(({ records: mutations }) => {
        if (vmNativeDetailAdoptionSuspendDepth > 0) {
            return;
        }
        const detailRows = [];
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (isVmNativeDetailRow(node) && !vmUnassignedGroup?.isMember(node)) {
                    detailRows.push(node);
                }
            });
        });
        if (detailRows.length > 0) {
            adoptVmNativeDetailRows(detailRows);
            if (detailRows.some(row => vmUnassignedGroup?.isMember(row.previousElementSibling))) {
                renderVmUnassignedGroup();
            }
        }
    }, { subtree: false });
    vmNativeDetailRowObserver = { disconnect };
};

const ensureVmNativeDetailInteractionHooks = () => {
    const table = vmHostAdapter?.getTable?.();
    if (!(table instanceof HTMLTableElement) || vmNativeToggleClickHost === table) {
        return;
    }
    if (vmNativeToggleClickHost instanceof HTMLTableElement) {
        vmNativeToggleClickHost.removeEventListener('click', handleVmNativeToggleClick, true);
    }
    vmNativeToggleClickHost = table;
    table.addEventListener('click', handleVmNativeToggleClick, true);
};

function handleVmNativeToggleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target ? target.closest(VM_NATIVE_TOGGLE_SELECTOR) : null;
    if (!(anchor instanceof Element)) {
        return;
    }
    const detailId = extractVmNativeToggleDetailId(anchor.getAttribute('onclick'));
    const vmRow = anchor.closest('tr');
    vmLastNativeDetailRequest = {
        detailId,
        row: vmRow instanceof HTMLTableRowElement ? vmRow : null,
        requestedAt: Date.now()
    };
    scheduleVmZebraRefresh(420);
}

let vmRenderingBundle = null;

const orderVmNestedFolderSlots = (folderIds, folders) => {
    const hierarchy = utils.buildFolderHierarchyModel(folders, { orderedIds: folderIds, includeDescendants: false });
    const rootByNestedId = new Map();
    const branches = new Map();
    const changedRoots = new Set();
    for (const rootId of hierarchy.rootIds) {
        const branch = [];
        branches.set(rootId, branch);
        const visit = (parentId) => {
            const children = hierarchy.childrenById[parentId];
            const ordered = orderChildFolderIds(children, folders[parentId]);
            if (ordered.some((id, index) => id !== children[index])) changedRoots.add(rootId);
            for (const id of ordered) {
                rootByNestedId.set(id, rootId);
                branch.push(id);
                visit(id);
            }
        };
        visit(rootId);
    }
    if (!changedRoots.size) return folderIds;
    const nextIndexByRoot = new Map();
    return folderIds.map((id) => {
        const rootId = rootByNestedId.get(id);
        if (!changedRoots.has(rootId)) return id;
        const index = nextIndexByRoot.get(rootId) ?? 0;
        nextIndexByRoot.set(rootId, index + 1);
        return branches.get(rootId)[index];
    });
};

const orderVmNestedFolderRows = (folders) => {
    if (!Object.values(folders).some(folder => (folder.settings?.child_folder_order || folder.settings?.childFolderOrder)?.length)) return;
    const tbody = vmHostAdapter.getPrimaryBody();
    if (!tbody) return;
    const rowById = new Map(Array.from(tbody.querySelectorAll(':scope > tr.folder'), (row) => [row.getAttribute('parent-id'), row]));
    const ids = Array.from(rowById.keys());
    const orderedIds = orderVmNestedFolderSlots(ids, folders);
    const changedSlots = [];
    const rowPairs = new Map();
    for (const [index, id] of ids.entries()) {
        if (id === orderedIds[index]) continue;
        const row = rowById.get(id);
        const detail = row.nextElementSibling;
        rowPairs.set(id, detail?.hasAttribute('data-fv-vm-folder-detail') && detail.getAttribute('child-id') === id
            ? [row, detail] : [row]);
        const slot = document.createComment('Folder row slot');
        row.before(slot);
        changedSlots.push([slot, orderedIds[index]]);
    }
    for (const [slot, id] of changedSlots) {
        slot.replaceWith(...rowPairs.get(id));
    }
};

const vmFolderRenderRecovery = window.FolderViewPlusFoundationModules.folderRenderRecovery.createForPage('vm', '#kvm_list', { deferred: vmDeferredPreviewController });

// Required legacy reads must still fail on malformed JSON. Projected values are already decoded.
const readVmBundleField = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const readVmBundleOrder = (value) => {
    const order = readVmBundleField(value);
    return Array.isArray(order) ? order : Object.values(order);
};

const createFolders = async (currentBundle) => {
    const prom = await Promise.all(currentBundle.requests);
    if (currentBundle !== folderReq || vmRuntimePageDisposed) return;
    vmUnassignedGroup?.clear();
    vmUnassignedNames.clear();
    vmDeferredPreviewController.cancelPending?.();
    const vmRuntimeRoot = document.querySelector('#kvm_list, #vm_view');
    vmRuntimePerformanceTelemetry?.observe?.(vmRuntimeRoot);
    vmRuntimePerformanceTelemetry?.mark?.('nativeRowsVisible', {
        nativeRowCount: vmRuntimeRoot?.querySelectorAll?.('tr.sortable:not(.folder)')?.length || 0
    });
    vmRuntimePerformanceTelemetry?.begin?.('folderGrouping');
    const performanceRenderStartedAt = typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    vmPerfTelemetry.begin('createFolders.total');
    try {
    ensureVmExpandedStateLifecycleHooks();
    markVmFatalBannerStep('VM runtime lifecycle hooks ready');
    persistVmExpandedStateFromDom();
    const previousFolders = (globalFolders && typeof globalFolders === 'object') ? globalFolders : {};
    markVmFatalBannerStep('VM runtime request bundle resolved');
    let folders = readVmBundleField(prom[0]);
    let unraidOrder = readVmBundleOrder(prom[1]);
    const vmInfo = readVmBundleField(prom[2]);
    vmRuntimeInfoByName = normalizeVmRuntimeInfoMap(vmInfo, vmRuntimeInfoByName);
    folders = reconcileVmMemberIdentities(folders, vmInfo);
    let order = readVmBundleOrder(prom[3]);
    const renderedOrderKey = runtimeSnapshotApi?.buildRuntimeOrderKey?.({ order: unraidOrder, unraidOrder: order }) ?? null;
    const prefsResponse = parseJsonPayloadSafe(prom[4]);
    folderTypePrefs = applyVmPinnedFolderPrefsOverride(normalizeVmPrefsResponse(prefsResponse));
    resolveVmStrictPerformanceProfile(folderTypePrefs, folders, vmInfo);
    applyVmPinnedFolderIds(Array.isArray(folderTypePrefs?.pinnedFolderIds) ? folderTypePrefs.pinnedFolderIds : []);
    const folderDepthById = buildFolderDepthById(folders);
    unraidOrder = reorderFolderSlotsInBaseOrder(unraidOrder, folders, folderTypePrefs, vmInfo);
    applyRuntimePrefs(folderTypePrefs);
    lastLiveRefreshStateSignature = buildVmStateSignature(vmInfo, false);
    

    
    // New VMs precede the saved folder slots.
    const savedOrder = new Set(unraidOrder);
    const newOnes = order.filter(name => !savedOrder.has(name));

    for (let index = 0; index < unraidOrder.length; index++) {
        const element = unraidOrder[index];
        if (isVmSavedFolderToken(element, vmInfo) && folders[element.slice(7)]) {
            order.splice(index+newOnes.length, 0, element);
        }
    }


    vmFolderRenderRecovery.begin();
    let foldersDone = {};

    folderEvents.dispatchEvent(new CustomEvent('vm-pre-folders-creation', {detail: {
        folders: folders,
        order: order,
        vmInfo: vmInfo
    }}));
    const folderMatchCache = buildVmFolderMatchCache(order, vmInfo, folders, folderTypePrefs);
    let matchesSaved;
    const vmRenderIndex = {
        rows: vmQuickFinderAdapter.indexVmRows(document.querySelectorAll('#kvm_list > tr.sortable')),
        matches: (folder, name) => (matchesSaved ||= vmMemberModel.buildManualMatcher('vm', vmInfo))(folder, name)
    };
    if (folderTypePrefs.groupUnassignedItems === true) {
        vmUnassignedNames = new Set(vmUnassignedGroupModule?.getNames(utils.getMembershipSnapshotFromCache(folderMatchCache)));
    }

    for (let key = 0; key < order.length; key++) {
        const container = order[key];
        if (container && isVmSavedFolderToken(container, vmInfo)) {
            let id = container.replace(folderRegex, '');
            if (folders[id]) {
                key -= createFolder(
                    folders[id],
                    id,
                    key,
                    order,
                    vmInfo,
                    Object.keys(foldersDone),
                    folderMatchCache[id] || null,
                    folderDepthById[id] || 0,
                    vmRenderIndex
                );
                if (!vmFolderRenderRecovery.hasFailed(id)) {
                    key -= newOnes.length;
                    foldersDone[id] = folders[id];
                }
                delete folders[id];
            }
        }
    }

    // Preserve original folder order when inserting at the top with unshift.
    const remainingFolders = utils.orderFolderEntriesByPrefs(folders, folderTypePrefs).reverse();
    for (const [id, value] of remainingFolders) {
        const token = `folder-${id}`;
        if (!Object.hasOwn(vmInfo || {}, token)) order.unshift(token);
        createFolder(
            value,
            id,
            0,
            order,
            vmInfo,
            Object.keys(foldersDone),
            folderMatchCache[id] || null,
            folderDepthById[id] || 0,
            vmRenderIndex
        );
        if (!vmFolderRenderRecovery.hasFailed(id)) foldersDone[id] = folders[id];
        delete folders[id];
    }

    const hiddenEmptyFolderIds = new Set();
    if (folderTypePrefs.hideEmptyFolders === true) {
        const populatedBranches = new Set();
        for (const [id, folder] of Object.entries(foldersDone)) {
            if (!Object.keys(folder.containers || {}).length) continue;
            let ancestor = id;
            while (Object.hasOwn(foldersDone, ancestor) && !populatedBranches.has(ancestor)) {
                populatedBranches.add(ancestor);
                const definition = foldersDone[ancestor];
                ancestor = normalizeFolderParentId(definition?.parentId || definition?.parent_id || '');
            }
        }
        for (const id of Object.keys(foldersDone)) {
            if (populatedBranches.has(id)) continue;
            hiddenEmptyFolderIds.add(id);
            $(`tr[class~="folder-id-${id}"], tr[data-fv-vm-folder-detail][child-id="${id}"]`).remove();
        }
    }

    if (Object.keys(vmInfo).length === 0) {
        const vmList = document.getElementById('kvm_list');
        const hasVisibleFolders = Boolean(vmList?.querySelector(':scope > tr.folder'));
        vmLifecycleModule.syncEmptyPlaceholder(vmList, hasVisibleFolders);
    }

    // All VM rows are still in their assigned folder storage before expansion restores them.
    orderVmNestedFolderRows(foldersDone);

    // Expand folders from remembered runtime state (fallback: previous in-memory state, then expand_tab).
    const expandedStateById = buildVmExpandedStateMap(
        { ...vmFolderRenderRecovery.failedFolders(), ...foldersDone },
        previousFolders,
        readVmServerExpandedStateMap()
    );
    for (const [id, value] of Object.entries(foldersDone)) {
        if (!value || typeof value !== 'object') {
            continue;
        }
        value.status = (value.status && typeof value.status === 'object') ? value.status : {};
        value.status.expanded = expandedStateById[id] === true;
    }
    const expansionIds = Object.keys(foldersDone)
        .sort((a, b) => (folderDepthById[a] || 0) - (folderDepthById[b] || 0));
    const maxRestoredExpansions = vmRuntimePerformanceProfile?.performanceMode === true
        ? Number(vmRuntimePerformanceProfile?.expandRestoreLimit || PERFORMANCE_MODE_EXPAND_RESTORE_LIMIT)
        : Number.POSITIVE_INFINITY;
    let restoredExpansionCount = 0;
    for (const id of expansionIds) {
        if (expandedStateById[id] !== true || hiddenEmptyFolderIds.has(id)) {
            continue;
        }
        const folder = foldersDone[id] || {};
        const parentId = normalizeFolderParentId(folder?.parentId || folder?.parent_id || '');
        const hasKnownParent = !!(parentId && Object.prototype.hasOwnProperty.call(foldersDone, parentId));
        if (hasKnownParent && expandedStateById[parentId] !== true) {
            continue;
        }
        if (restoredExpansionCount >= maxRestoredExpansions) {
            folder.status = (folder.status && typeof folder.status === 'object') ? folder.status : {};
            folder.status.expanded = false;
            continue;
        }
        dropDownButton(id, false);
        restoredExpansionCount++;
    }

    folderEvents.dispatchEvent(new CustomEvent('vm-post-folders-creation', {detail: {
        folders: folders,
        order: order,
        vmInfo: vmInfo
    }}));

    globalFolders = foldersDone;
    ensureVmQuickFinder();
    ensureVmNativeDetailInteractionHooks();
    ensureVmNativeDetailRowObserver();
    adoptVmNativeDetailRows(Array.from(document.querySelectorAll(`tbody#kvm_list > ${VM_NATIVE_DETAIL_ROW_SELECTOR}`)));
    renderVmUnassignedGroup();
    refreshVmFolderQuickActionStates();
    applyVmFocusedFolderState();
    syncVmRuntimeExpandedStore();
    // The restore budget is session-only. Do not overwrite the user's remembered expansion map.
    renderRuntimeHealthBadge(globalFolders, folderTypePrefs);
    scheduleVmRuntimeWidthReflow('create-folders', 0);
    applyVmZebra();

    vmFolderRenderRecovery.finish();
    markVmFatalBannerStep('VM folders rendered');
    setVmFatalBannerPhase('ready');
    recordVmFatalBannerAction('VM folders rendered successfully');
    renderedVmRuleSignature = utils.getMembershipSignature({ type: 'vm', rules: folderTypePrefs.autoRules });
    lastVmRenderedOrderKey = renderedOrderKey;
    lastVmRuntimeSnapshotToken = '';
    rememberVmRuntimeSnapshot(currentBundle.snapshot);
    vmRuntimePerformanceTelemetry?.mark?.('foldersGrouped', {
        folderCount: Object.keys(globalFolders || {}).length
    });
    vmRuntimePerformanceTelemetry?.sampleDom?.('folders-grouped');
    } catch (error) {
        reportVmFatalRuntimeError(error, {
            phase: error?.fvplusPhase || 'bootstrap-data',
            category: error?.fvplusCategory || inferVmFatalBannerCategory(error, 'runtime-failed')
        });
        throw error;
    } finally {
        vmLastRenderMs = Math.max(0, (typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now()) - performanceRenderStartedAt);
        vmPerfTelemetry.end('createFolders.total', {
            folderCount: Object.keys(globalFolders || {}).length,
            strictPerf: vmRuntimePerformanceProfile?.strict === true
        });
        vmRuntimePerformanceTelemetry?.end?.('folderGrouping', {
            folderCount: Object.keys(globalFolders || {}).length
        });
    }
};

const queueCreateFoldersRender = () => {
    const bundle = folderReq;
    if (!bundle || bundle === vmRenderingBundle || vmRuntimePageDisposed) return;
    vmRenderingBundle = bundle;
    if (!window.FolderViewPlusFoundationModules?.editorSave?.consumeEditorReturn?.()) showVmRuntimeLoadingRow();
    setVmFatalBannerPhase('bootstrap-data');
    Promise.resolve()
        .then(() => createFolders(bundle))
        .catch((error) => {
            if (bundle === folderReq && !vmRuntimePageDisposed && !error?.fvplusBannerShown) {
                reportVmFatalRuntimeError(error, {
                    phase: error?.fvplusPhase || 'runtime',
                    category: error?.fvplusCategory || inferVmFatalBannerCategory(error, 'promise-rejection')
                });
            }
        })
        .finally(() => {
            bundle.requests = [];
            if (bundle === vmRenderingBundle) vmRenderingBundle = null;
            if (bundle === folderReq) {
                vmFullRenderPending = false;
                hideVmRuntimeLoadingRow();
            }
        });
};

// Render one folder transactionally and return the number of earlier order entries moved.
// The recovery controller restores native rows if rendering fails.
const createFolder = (folder, id, position, order, vmInfo, ...options) => vmFolderRenderRecovery.render(
    folder, id, order,
    () => renderVmFolder(folder, id, position, order, vmInfo, ...options),
    isVmSavedFolderToken(`folder-${id}`, vmInfo)
);

const renderVmFolder = (folder, id, position, order, vmInfo, foldersDone, matchCacheEntry, depthLevel, renderIndex) => {
    folderEvents.dispatchEvent(new CustomEvent('vm-pre-folder-creation', {detail: {
        folder: folder,
        id: id,
        position: position,
        order: order,
        vmInfo: vmInfo,
        foldersDone: foldersDone
    }}));

    let started = 0;
    let paused = 0;
    let stopped = 0;
    let unknown = 0;
    let autostart = 0;
    let autostartStarted = 0;
    let remBefore = 0;

    const precomputed = matchCacheEntry && typeof matchCacheEntry === 'object' ? matchCacheEntry : null;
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
        : vmMemberModel.getLiveManualNames('vm', folder, vmInfo);
    explicit.forEach(pushCombined);

    let regexMatches = [];
    if (precomputed && Array.isArray(precomputed.regex)) {
        regexMatches = precomputed.regex;
    } else if (folder.regex && typeof folder.regex === 'string' && folder.regex.trim() !== "") {
        try {
            const regex = new RegExp(folder.regex);
            regexMatches = order.filter((el) => vmInfo[el] && regex.test(el));
        } catch (e) {
            regexMatches = [];
            console.warn(`folderview.plus: Invalid regex "${folder.regex}" in VM folder "${folder.name}"`);
        }
    }
    regexMatches.forEach(pushCombined);

    const ruleMatches = precomputed && Array.isArray(precomputed.rules)
        ? precomputed.rules
        : utils.getAutoRuleMatches({
            rules: folderTypePrefs.autoRules || [],
            folderId: id,
            names: order,
            infoByName: vmInfo,
            type: 'vm', folders: globalFolders
        });
    ruleMatches.forEach(pushCombined);

    const lazyPreviewEnabled = vmRuntimePerformanceProfile?.deferredPreviews === true
        || folderTypePrefs?.lazyPreviewEnabled === true;
    const lazyPreviewThreshold = Number(folderTypePrefs?.lazyPreviewThreshold || 30);
    const isExpandedByDefault = folder?.settings?.expand_tab === true;
    const lazyPreviewActive = lazyPreviewEnabled
        && Number.isFinite(lazyPreviewThreshold)
        && combinedMembers.length >= Math.max(10, Math.min(200, Math.round(lazyPreviewThreshold)))
        && !isExpandedByDefault;

    const totalCols = document.querySelector("#kvm_table > thead > tr").childElementCount;
    const colspan = totalCols - 2; // minus name + autostart columns
    const hoverClass = folder.settings.preview_hover && !FV_VM_TOUCH_MODE ? 'hover' : '';
    const safeFolderIcon = sanitizeImageSrc(folder.icon, DEFAULT_FOLDER_ICON_PATH);
    const safeFolderName = escapeHtml(folder.name);
    const pinned = isVmFolderPinned(id);
    const locked = isVmFolderLocked(id);
    const focused = vmFocusedFolderId === id;
    const lockedClass = locked ? 'fv-folder-locked' : '';
    const pinnedClass = pinned ? 'fv-folder-pinned' : '';
    const focusedClass = focused ? 'fv-folder-focused' : '';
    const hoverAnimationClass = getPreviewHoverAnimationClass(folder.settings);
    const fld = `<tr parent-id="${id}" class="sortable folder-id-${id} ${hoverClass} ${lockedClass} ${pinnedClass} ${focusedClass} ${hoverAnimationClass} folder"><td class="vm-name folder-name"><div class="folder-name-sub"><i class="fa fa-arrows-v mover orange-text"></i><span class="outer folder-outer"><span data-fv-onclick='addVMFolderContext("${id}")' class="hand folder-hand"><img src="${safeFolderIcon}" class="img folder-img" data-fv-onerror='this.src="${DEFAULT_FOLDER_ICON_PATH}"'></span><span class="inner folder-inner"><a class="folder-appname" href="#" data-fv-onclick='editFolder("${id}")'>${safeFolderName}</a><a class="folder-appname-id">folder-${id}</a><br><i id="load-folder-${id}" class="fa fa-square stopped folder-load-status"></i><span class="state folder-state fv-folder-state-stopped"> ${$.i18n('stopped')}</span></span></span><button class="dropDown-${id} folder-dropdown" type="button" aria-label="${safeFolderName}" aria-expanded="false" data-fv-onclick='dropDownButton("${id}")'><i class="fa fa-chevron-down" aria-hidden="true"></i></button></div></td><td colspan="${colspan}" class="folder-preview-cell"><div class="folder-storage"></div><div class="folder-preview"></div></td><td class="folder-autostart"><input class="autostart" type="checkbox" id="folder-${id}-auto" data-fvplus-style="fv-u-uydnfn"></td></tr><tr child-id="${id}" data-fv-vm-folder-detail data-fvplus-style="fv-u-uydnfn"><td colspan="${totalCols}" data-fvplus-style="fv-u-lwesut"></td></tr>`;

    // Keep the preceding native Info row and its owner together when inserting.
    const $vmList = $('#kvm_list');
    const $sortable = $vmList.children('tr.sortable');
    const $folderRows = $(fld);
    if (!$sortable.length) {
        $vmList.prepend($folderRows);
    } else if (position === 0) {
        $sortable.first().before($folderRows);
    } else {
        const previousRow = $sortable.get(Math.min(position, $sortable.length) - 1);
        const detailRow = previousRow.matches('tr.folder')
            ? (previousRow.nextElementSibling?.matches('[data-fv-vm-folder-detail]') ? previousRow.nextElementSibling : null)
            : collectExistingVmDetailRowsForVmRow(previousRow).at(-1);
        $(detailRow || previousRow).after($folderRows);
    }
    const $createdFolderRow = $folderRows.first();
    vmFolderRowActionsController.decorate($createdFolderRow, id);
    const safeDepth = Math.max(0, Math.min(8, Number(depthLevel) || 0));
    const depthIndentPx = safeDepth * 20;
    $createdFolderRow
        .attr('data-folder-depth', String(safeDepth))
        .find('.folder-name-sub')
        .css('padding-left', `${depthIndentPx}px`);
    applyVmFolderQuickActionState(id);

    const $preview = $createdFolderRow.find('div.folder-preview');
    const storage = $createdFolderRow.find('div.folder-storage').get(0);
    const previewElement = $preview.get(0);
    applyPreviewBorderStyle(previewElement, folder.settings);
    applyFolderDropdownStyle($createdFolderRow, folder.settings);
    $preview.addClass(`folder-preview-${folder.settings.preview}`);
    applyFolderPreviewLayout($preview, folder.settings);

    const previewMode = folder.settings.preview;
    const selector = {
        1: 'span.outer', 2: 'span.outer > span.hand', 3: 'span.outer > span.inner', 4: 'span.outer > span.inner > a'
    }[previewMode];
    const appendMember = ($target, { row, name, entry }) => {
        const $source = $(row).children('td.vm-name').find(selector).last();
        if (!$source.length) return;
        const $clone = $source.clone().toggleClass('autostart', entry.autostart === true);
        let $member = $clone;
        if (previewMode === 4) {
            let $pair = $target.children('span.outer').last();
            if (!$pair.length || $pair.children().length >= 2) $pair = $('<span class="outer"></span>').appendTo($target);
            $member = $('<span class="inner"></span>').append($clone).appendTo($pair);
        } else $target.append($member);
        $member.attr('data-fv-runtime-name', name);
        if (folder.settings.preview_grayscale) $member.find('img.img').css('filter', 'grayscale(100%)');
        if (folder.settings.preview_logs && entry.logs) {
            const $inner = $member.children('span.inner').last();
            const $logs = $('<span class="folder-element-custom-btn folder-element-logs"><a href="#"><i class="fa fa-bars" aria-hidden="true"></i></a></span>');
            $logs.children('a').on('click', (event) => {
                event.preventDefault();
                window.openTerminal('log', name, entry.logs);
            });
            ($inner.length ? $inner : $member).append($logs);
        }
        return $member;
    };
    const finishPreview = () => {
        $preview.find('span.inner > a').css('width', folder.settings.preview_text_width || '');
        $preview.children('span').wrap('<div class="folder-preview-wrapper"></div>');
        applyFolderPreviewLayout($preview, folder.settings);
        layoutFolderPreviewRows($preview, folder.settings);
        if (isCompactMultiRowPreview(folder.settings) && normalizeFolderPreviewOverflow(folder.settings) !== 'scroll') {
            vmDeferredPreviewController.observeLayout?.(previewElement, () => layoutFolderPreviewRows($preview, folder.settings));
        }
    };
    const delayed = [];
    const deferred = lazyPreviewActive && selector && vmDeferredPreviewController.defer(previewElement, {
        interactionTarget: $createdFolderRow.get(0),
        placeholder: `${combinedMembers.length} members · preview deferred`,
        build: () => {
            if (vmRuntimePageDisposed || globalFolders[id] !== folder) return;
            const $fragment = $(document.createDocumentFragment());
            for (const member of delayed) {
                const entry = vmRuntimeInfoByName[member.name];
                if (!member.row.isConnected || !entry || entry.uuid !== String(member.entry.uuid || '').trim()) continue;
                const $item = appendMember($fragment, { ...member, entry });
                if ($item) syncVmRuntimeStateSurface($item, entry);
            }
            $preview.append($fragment);
            finishPreview();
        }
    });

    let newFolder = {};

    const customOrderCursor = runtimeFolderOrdering.createOrderCursor({
        order,
        completedFolderIds: foldersDone,
        currentFolderId: id,
        isFolderToken: (entry) => isVmSavedFolderToken(entry, vmInfo)
    });
    foldersDone = foldersDone.map(e => 'folder-'+e);

    const hiddenPreviewSet = new Set(Array.isArray(folder?.hiddenPreviewMembers) ? folder.hiddenPreviewMembers : []);
    for (const container of combinedMembers) {

        const index = customOrderCursor.indexOf(container);
        const offsetIndex = order.indexOf(container);

        folderEvents.dispatchEvent(new CustomEvent('vm-pre-folder-preview', {detail: {
            folder: folder,
            id: id,
            position: position,
            order: order,
            vmInfo: vmInfo,
            foldersDone: foldersDone,
            container: container,
            vm: vmInfo[container],
            index: index,
            offsetIndex: offsetIndex
        }}));

        if (index > -1) {

            const ct = vmInfo[container];
            if (!ct) {
                continue;
            }

            // Earlier removals shift the next folder index.
            if(offsetIndex < position) {
                remBefore += 1;
            }

            customOrderCursor.remove(container);
            order.splice(offsetIndex, 1);

            newFolder[container] = {};
            newFolder[container].id = ct.uuid;
            newFolder[container].state = ct.state;

            const vmRowNode = renderIndex.rows(container, ct.uuid).find(row =>
                row.matches('#kvm_list > tr.sortable') && vmQuickFinderAdapter.matchesVmRow(row, container, ct.uuid));
            const detailRows = collectExistingVmDetailRowsForVmRow(vmRowNode);
            if (vmRowNode && storage instanceof Element) {
                // The member preview clones this anchor outside the native name cell.
                vmRowNode.querySelector('td.vm-name span.outer span.inner a')?.setAttribute('data-fvplus-user-content', '');
                applyVmFolderElementOwnership(vmRowNode, id);
                vmRowNode.classList.remove('sortable');
                storage.appendChild(vmRowNode);
                detailRows.forEach((detailRow) => {
                    applyVmFolderElementOwnership(detailRow, id);
                    detailRow.dataset.fvplusVmDetailAdopted = '1';
                    storage.appendChild(detailRow);
                });
            }

            
            if (selector && vmRowNode && !(hiddenPreviewSet.has(container) && renderIndex.matches(folder, container))) {
                const member = { row: vmRowNode, name: container, entry: ct };
                if (deferred) delayed.push(member);
                else appendMember($preview, member);
            }

            const meta = getVmRuntimeStateMeta(ct);
            if (meta.className === 'started') {
                started += 1;
            } else if (meta.paused) {
                paused += 1;
            } else if (meta.key === 'unknown') {
                unknown += 1;
            } else {
                stopped += 1;
            }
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
                    autostart,
                    autostartStarted
                }
            }}));
        }
    }

    $(storage).children('tr').last().css('border-bottom', '1px solid rgba(128, 128, 128, 0.3)');

    folder.containers = newFolder;

    if (!deferred) finishPreview();


    const total = Object.entries(folder.containers).length;
    const $folderRow = $createdFolderRow;
    applyFolderStatusColorOverrides($folderRow, folder.settings);
    applyFolderAccentStyle($folderRow, folder.settings);
    applyFolderDropdownStyle($folderRow, folder.settings);
    const $folderIcon = $folderRow.find(`i[id="load-folder-${id}"]`);
    const $folderState = $folderRow.find('span.folder-state');
    $folderState.removeClass('fv-folder-state-started fv-folder-state-paused fv-folder-state-stopped fv-folder-state-unknown');
    const aggregate = vmMemberModel.aggregateFolderState({ started, paused, stopped, unknown });
    $folderIcon.attr('class', 'fa ' + aggregate.icon + ' ' + aggregate.key + ' folder-load-status');
    const label = vmFolderStatusLabel(aggregate, total);
    $folderState.text(label).addClass('fv-folder-state-' + aggregate.key);
    const badgePrefs = folderTypePrefs?.badges || {};
    folderBadgeApi.applyStatus($folderIcon, badgePrefs);


    // Bind change after initialization to avoid toggling native VM autostart.
    const folderHasAutostart = autostart > 0;
    const $autostart = $folderRow.find(`[id="folder-${id}-auto"]`);
    $autostart.switchButton({ labels_placement: 'right', off_label: $.i18n('off'), on_label: $.i18n('on'), checked: folderHasAutostart });
    $folderRow.addClass(!folderHasAutostart ? 'no-autostart' : autostartStarted === 0 ? 'autostart-off'
        : autostart === autostartStarted ? 'autostart-full' : 'autostart-partial');

    folder.status = {};
    folder.status.started = started;
    folder.status.paused = paused;
    folder.status.stopped = stopped;
    folder.status.unknown = unknown;
    folder.status.autostart = autostart;
    folder.status.autostartStarted = autostartStarted;
    folder.status.expanded = false;

    $autostart.off("change", folderAutostart).on("change", folderAutostart);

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

const folderAutostart = ({ target }) => {
    const id = target.id.slice('folder-'.length, -'-auto'.length);
    const folder = globalFolders[id], desired = target.checked;
    const current = () => !vmRuntimePageDisposed && target.isConnected && globalFolders[id] === folder;
    if (!folder || !current()) return;
    const restore = () => runtimeHostAdapters.syncNativeSwitch($(target), folder.status?.autostart > 0);
    // The native widget finishes its visual update after firing change.
    if (!ensureVmFolderUnlocked(id, 'Folder action')) return Promise.resolve().then(() => { if (current()) restore(); });
    return vmSafeUiActionRunner.run(`vm-autostart:${id}`, () => runVmGuardedAction('vm-autostart', async () => {
        const verified = await vmLifecycleApi.setFolderAutostart({
            folder, desired, current: () => current() && !vmFullRenderPending && !isVmFolderLocked(id),
            rows: () => Array.from(document.querySelectorAll('#kvm_list tr.folder-element'))
                .filter(row => !isVmNativeDetailRow(row) && findVmFolderOwnerIdForRow(row) === id)
        });
        if (!current()) return;
        restore();
        if (!verified) throw new Error('VM autostart unconfirmed');
    }, { userMessage: translateVmText('common.runtime.autostart-unconfirmed',
        'Autostart could not be confirmed. Check the native switches before trying again.') }));
};
/**
 * Handle the dropdown expand button of folders
 * @param {string} id the id of the folder
 */
const dropDownButton = (id, persistState = true) => {
    folderEvents.dispatchEvent(new CustomEvent('vm-pre-folder-expansion', {detail: { id }}));
    const element = $(`[class~="dropDown-${id}"]`);
    const state = element.attr('active') === "true";
    if (state) {
        element.children().removeClass('fa-chevron-up').addClass('fa-chevron-down');
        $(`tr[class~="folder-id-${id}"]`).addClass('sortable');
        $(`tr[class~="folder-id-${id}"] .folder-storage`).append($(`[class~="folder-${id}-element"]`));
        element.attr('active', 'false');
    } else {
        element.children().removeClass('fa-chevron-down').addClass('fa-chevron-up');
        $(`tr[class~="folder-id-${id}"]`).removeClass('sortable').removeClass('ui-sortable-handle').off().css('cursor', '');
        $(`tr[class~="folder-id-${id}"]`).after($(`[class~="folder-${id}-element"]`));
        $(`[class~="folder-${id}-element"] > td > i.fa-arrows-v`).remove();
        element.attr('active', 'true');
    }
    element.attr('aria-expanded', String(!state));
    if(globalFolders[id]) {
        globalFolders[id].status.expanded = !state;
    }
    syncVmRuntimeExpandedStore();
    if (persistState) {
        persistVmExpandedStateFromGlobal();
    }
    scheduleVmRuntimeWidthReflow('folder-expand-toggle', 32);
    scheduleVmZebraRefresh();
    folderEvents.dispatchEvent(new CustomEvent('vm-post-folder-expansion', {detail: { id }}));
};
const vmFolderRowActionsController = runtimeShared.createFolderRowActionsController({
    document,
    $,
    surface: 'vm',
    namespace: 'fvVmFolderRowAction',
    actionAttribute: 'data-fv-vm-folder-action',
    handlers: {
        toggle: (id) => dropDownButton(id),
        edit: (id) => editFolder(id),
        context: (id) => addVMFolderContext(id)
    }
});
const bindVmFolderRowActions = () => vmFolderRowActionsController.bind();

const readVmFolderContainerNames = (containers) => {
    if (Array.isArray(containers)) {
        return Array.from(new Set(containers.map((item) => String(item || '').trim()).filter((item) => item !== '')));
    }
    if (containers && typeof containers === 'object') {
        return Array.from(new Set(Object.keys(containers).map((item) => String(item || '').trim()).filter((item) => item !== '')));
    }
    return [];
};

const getScopedVmRuntimeContainersForFolder = (folderId, includeDescendants = true) => {
    const id = String(folderId || '').trim();
    if (!id || !globalFolders[id]) {
        return {};
    }
    const targetIds = includeDescendants ? [id, ...getFolderDescendants(id)] : [id];
    const collected = {};
    for (const targetId of targetIds) {
        const folder = globalFolders[targetId];
        if (!folder || !folder.containers) {
            continue;
        }
        const containerNames = readVmFolderContainerNames(folder.containers);
        const sourceMap = !Array.isArray(folder.containers) ? folder.containers : {};
        for (const name of containerNames) {
            const key = String(name || '').trim();
            if (!key || Object.prototype.hasOwnProperty.call(collected, key)) {
                continue;
            }
            const source = sourceMap?.[key] && typeof sourceMap[key] === 'object' ? sourceMap[key] : {};
            collected[key] = {
                name: key,
                id: String(source?.id || '').trim(),
                state: String(source?.state || '').trim().toLowerCase()
            };
        }
    }
    return collected;
};

const summarizeVmFolderActionCounts = (containersMap) => {
    const summary = {
        total: 0,
        startable: 0,
        stoppable: 0,
        pausable: 0,
        resumable: 0,
        restartable: 0,
        hibernateable: 0,
        destroyable: 0
    };
    for (const entry of Object.values(containersMap || {})) {
        const state = vmMemberModel.vmRuntimeStateKind(entry?.state);
        summary.total += 1;
        const canStart = state === 'stopped';
        const canRunningOnly = state === 'started';
        const canResume = state === 'paused';
        const canForceStop = canRunningOnly || canResume;
        if (canStart) summary.startable += 1;
        if (canRunningOnly) {
            summary.stoppable += 1;
            summary.pausable += 1;
            summary.restartable += 1;
            summary.hibernateable += 1;
        }
        if (canResume) summary.resumable += 1;
        if (canForceStop) summary.destroyable += 1;
    }
    return summary;
};

const setVmFolderBranchExpanded = (id, expanded) => {
    const branchIds = [String(id || '').trim(), ...getFolderDescendants(id)];
    if (!expanded) branchIds.reverse();
    for (const folderId of branchIds) {
        const folder = globalFolders[folderId];
        if (!folder?.status) continue;
        // A remembered expansion can be deferred while the parent is collapsed.
        const control = $(`[class~="dropDown-${folderId}"]`);
        if (control.length && (control.attr('active') === 'true') !== expanded) dropDownButton(folderId, false);
        folder.status.expanded = expanded;
    }
    persistVmExpandedStateFromGlobal();
};

const readVmFolderDefinitions = () => pluginRequestClient.getJson('/plugins/folderview.plus/server/read.php?type=vm&includeMetadata=1', { cache: false });
const rmFolder = async (id) => {
    if (vmRuntimePageDisposed || !ensureVmFolderUnlocked(id, 'Delete folder')) return;
    const rendered = globalFolders[id];
    const context = { get userVisible() { return !vmRuntimePageDisposed; }, userMessage: translateVmText('common.repair.delete-failed-8727e2', 'Delete failed') };
    const review = await runVmGuardedAction('review-delete-folder', async () =>
        utils.buildFolderDeletionReview(await readVmFolderDefinitions(), id, rendered), context);
    if (vmRuntimePageDisposed || !review.ok || !review.value || !ensureVmFolderUnlocked(id, 'Delete folder')) return;
    const { name, expectedRevision, directChildCount, descendantCount } = review.value;
    const impact = [`${escapeHtml($.i18n('remove-folder'))}: ${escapeHtml(name)}`];
    if (directChildCount) {
        impact.push(escapeHtml(translateVmText('common.repair.direct-child-folders-1-total-nested-folders-in-this-branch-2-c4f8b2',
            'Direct child folders: $1. Total nested folders in this branch: $2.', directChildCount, descendantCount)));
    }
    swal({
        title: $.i18n('are-you-sure'),
        text: impact.join('<br>'),
        type: 'warning',
        html: true,
        showCancelButton: true,
        confirmButtonText: $.i18n('yes-delete'),
        cancelButtonText: $.i18n('cancel'),
        showLoaderOnConfirm: true
    },
    async (c) => {
        if (vmRuntimePageDisposed) return;
        if (!c) { setTimeout(() => { if (!vmRuntimePageDisposed) loadlist(); }); return; }
        if (!ensureVmFolderUnlocked(id, 'Delete folder')) return;
        $('div.spinner.fixed').show('slow');
        try {
            const result = await runVmGuardedAction('delete-folder', async () => {
                const response = await pluginRequestClient.postJson('/plugins/folderview.plus/server/delete.php', { type: 'vm', id, expectedRevision });
                if (response?.ok !== true) throw new Error(context.userMessage);
            }, context);
            if (result.ok && !vmRuntimePageDisposed) queueLoadlistRefresh();
        } finally {
            $('div.spinner.fixed').hide('slow');
        }
    });
};

/**
 * Redirect to the page to edit the folder
 * @param {string} id the id of the folder
 */
const EDITOR_PREFILL_STORAGE_KEY = 'fv.folder.editor.prefill.v1';
const EDITOR_PREFILL_LOCAL_STORAGE_KEY = 'fv.folder.editor.prefill.persist.v1';
const EDITOR_WINDOW_NAME_PREFIX = 'fv.folder.editor.v1:';
const EDITOR_BOOTSTRAP_COOKIE_NAME = 'fv_folder_editor_bootstrap';
const EDITOR_DEBUG_LAUNCH_STORAGE_KEY = 'fv.folder.editor.debug.launch.v1';
const clearFolderEditorPrefill = () => {
    try {
        if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(EDITOR_PREFILL_STORAGE_KEY);
        }
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(EDITOR_PREFILL_LOCAL_STORAGE_KEY);
        }
        if (String(window.name || '').startsWith(EDITOR_WINDOW_NAME_PREFIX)) {
            window.name = '';
        }
        document.cookie = `${EDITOR_BOOTSTRAP_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
    } catch (_error) {
        // Editor prefill cleanup is best-effort only.
    }
};
const recordFolderEditorLaunchDebug = (sourcePage, folderType, id, targetUrl) => {
    try {
        if (typeof localStorage === 'undefined') {
            return;
        }
        const normalizedId = String(id || '').trim();
        const folder = globalFolders && typeof globalFolders === 'object' ? globalFolders[normalizedId] : null;
        localStorage.setItem(EDITOR_DEBUG_LAUNCH_STORAGE_KEY, JSON.stringify({
            storedAt: new Date().toISOString(),
            source: String(sourcePage || 'vm').trim() || 'vm',
            type: String(folderType || '').trim() === 'docker' ? 'docker' : 'vm',
            id: normalizedId,
            folderName: String(folder?.name || normalizedId || '').trim(),
            currentUrl: String(window.location?.href || ''),
            targetUrl: String(targetUrl || '').trim(),
            hasFolderRecord: Boolean(folder && typeof folder === 'object'),
            sessionStorageAvailable: typeof sessionStorage !== 'undefined',
            localStorageAvailable: typeof localStorage !== 'undefined',
            cookiePresent: String(document.cookie || '').includes(`${EDITOR_BOOTSTRAP_COOKIE_NAME}=`)
        }));
    } catch (_error) {
        // Folder editor launch diagnostics are best-effort only.
    }
};
const seedFolderEditorPrefill = (folderType, id) => {
    try {
        const normalizedId = String(id || '').trim();
        if (!normalizedId || !globalFolders[normalizedId]) {
            return;
        }
        const payload = JSON.stringify({
            type: folderType,
            id: normalizedId,
            folder: globalFolders[normalizedId],
            storedAt: Date.now()
        });
        if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(EDITOR_PREFILL_STORAGE_KEY, payload);
        }
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(EDITOR_PREFILL_LOCAL_STORAGE_KEY, payload);
        }
        window.name = `${EDITOR_WINDOW_NAME_PREFIX}${payload}`;
        document.cookie = `${EDITOR_BOOTSTRAP_COOKIE_NAME}=${encodeURIComponent(JSON.stringify({
            type: folderType,
            id: normalizedId,
            storedAt: Date.now()
        }))}; path=/; max-age=900; SameSite=Lax`;
    } catch (_error) {
        // Editor prefill is best-effort only.
    }
};
const buildVmFolderEditorUrl = (id = '') => {
    const params = new URLSearchParams();
    const hashParams = new URLSearchParams();
    params.set('type', 'vm');
    hashParams.set('type', 'vm');
    if (String(id || '').trim()) {
        params.set('id', String(id || '').trim());
        hashParams.set('id', String(id || '').trim());
    }
    params.set('_', String(Date.now()));
    return `/VMs/Folder?${params.toString()}#${hashParams.toString()}`;
};
const editFolder = (id) => {
    if (!ensureVmFolderUnlocked(id, 'Edit folder')) {
        return;
    }
    seedFolderEditorPrefill('vm', id);
    const targetUrl = buildVmFolderEditorUrl(id);
    recordFolderEditorLaunchDebug('vm', 'vm', id, targetUrl);
    location.href = targetUrl;
};

const resolveVmFolderAction = (action, state) => {
    const current = vmMemberModel.vmRuntimeStateKind(state);
    switch (action) {
        case 'domain-start':
            return current === 'stopped' ? action : '';
        case 'domain-stop':
        case 'domain-pause':
        case 'domain-restart':
        case 'domain-pmsuspend':
            return current === 'started' ? action : '';
        case 'domain-resume':
            if (String(state || '').trim().toLowerCase() === 'pmsuspended') return 'domain-pmwakeup';
            return current === 'paused' ? action : '';
        case 'domain-destroy':
            return current === 'started' || current === 'paused' ? action : '';
        default:
            return '';
    }
};

let vmFolderActionRefreshTimer = null;
const activeVmFolderActions = new Set();
const setVmFolderActionProgress = (key, active) => {
    const wasBusy = activeVmFolderActions.size > 0;
    if (active) activeVmFolderActions.add(key);
    else activeVmFolderActions.delete(key);
    if (vmRuntimePageDisposed) return;
    const current = activeVmFolderActions.values().next().value || '';
    vmRuntimeStateStore.set({ inFlightAction: current });
    if (!wasBusy && current) $('div.spinner.fixed').show('slow');
    else if (wasBusy && !current) $('div.spinner.fixed').hide('slow');
};

const settleVmFolderActions = async (requests, source) => {
    if (vmRuntimePageDisposed || !requests.length) return;
    const nativeActions = window.FolderViewPlusFoundationModules.runtimeNativeActions;
    const results = await nativeActions.settleNativeActionRequests(requests, ({ action, uuid }) => {
        if (!uuid) throw new Error();
        return $.ajax({ url: '/plugins/dynamix.vm.manager/include/VMajax.php', type: 'POST',
            data: { action, uuid }, dataType: 'json', timeout: 30000 });
    });
    if (vmRuntimePageDisposed) return;
    nativeActions.showNativeActionFailures(results, {
        escapeHtml,
        privacy: document.body.classList.contains('fvplus-privacy-vm-runtime')
    });
    const accepted = results.filter(result => result.accepted).map(({ action, uuid }) => ({ action, uuid }));
    if (accepted.length && typeof vmLifecycleApi?.run === 'function') {
        await vmLifecycleApi.run(accepted, { source });
    }
    if (!vmRuntimePageDisposed && (!accepted.length || accepted.length < results.length || typeof vmLifecycleApi?.run !== 'function')) {
        await refreshVmRuntimeStateInPlace();
        if (vmRuntimePageDisposed) return;
        window.clearTimeout(vmFolderActionRefreshTimer);
        vmFolderActionRefreshTimer = window.setTimeout(() => {
            vmFolderActionRefreshTimer = null;
            if (!vmRuntimePageDisposed) void refreshVmRuntimeStateInPlace();
        }, 650);
    }
};

const actionFolder = async (id, action, { includeDescendants = true } = {}) => {
    const key = `vm-folder-action:${id}:${action}:${includeDescendants ? 'branch' : 'direct'}`;
    return vmSafeUiActionRunner.run(key, async () => {
        await runVmGuardedAction('vm-folder-action', async () => {
            if (vmRuntimePageDisposed || !ensureVmFolderUnlocked(id, 'Folder action') || !globalFolders[id]) return;

            const entries = Object.entries(getScopedVmRuntimeContainersForFolder(id, includeDescendants));
            const originalAction = String(action || '').trim();
            const requests = entries.flatMap(([name, entry]) => {
                const requestAction = resolveVmFolderAction(originalAction, entry?.state);
                return requestAction ? [{ name, action: requestAction, uuid: entry?.id }] : [];
            });
            if (!requests.length) return;

            setVmFolderActionProgress(key, true);
            $(`i[id="load-folder-${id}"]`).removeClass('fa-play fa-square fa-pause').addClass('fa-refresh fa-spin');
            try {
                await settleVmFolderActions(requests, 'folder-action');
            } finally {
                setVmFolderActionProgress(key, false);
                const currentFolder = globalFolders[id];
                if (!vmRuntimePageDisposed && currentFolder) updateVmFolderRuntimeSummary(id, currentFolder);
            }
        }, {
            userMessage: $.i18n('exec-error')
        });
    });
};

/**
 * Execute the desired custom action
 * @param {string} id 
 * @param {number} action 
 */
const folderCustomAction = async (id, action) => {
    const key = `vm-custom-action:${id}:${action}`;
    return vmSafeUiActionRunner.run(key, async () => {
        await runVmGuardedAction('vm-custom-action', async () => {
            if (vmRuntimePageDisposed || !ensureVmFolderUnlocked(id, 'Custom action')) return;
            const folder = globalFolders[id];
            const act = folder?.actions?.[action];
            if (!act) return;

            const nativeActions = window.FolderViewPlusFoundationModules.runtimeNativeActions;
            if (!nativeActions.validateFolderAction(act)) return;
            setVmFolderActionProgress(key, true);
            try {
                if (act.type === 1) {
                    await nativeActions.runUserScript(act, { openBox });
                    queueLoadlistRefresh();
                    return;
                }
                const actionContainers = Array.isArray(act.conatiners) ? act.conatiners
                    : (Array.isArray(act.containers) ? act.containers : []);
                const matchesSaved = vmMemberModel.buildManualMatcher('vm', vmRuntimeInfoByName);
                const requests = [...new Set(actionContainers)].flatMap(name => {
                    const entry = folder.containers?.[name];
                    if (!entry || !matchesSaved(folder, name)) return [];
                    const state = String(entry.state || '').toLowerCase();
                    let intent = '';
                    if (act.action === 0 && act.modes === 0) intent = state === 'running' ? 'domain-stop' : 'domain-start';
                    if (act.action === 0 && act.modes === 1) intent = state === 'running' ? 'domain-pause' : 'domain-resume';
                    if (act.action === 1) intent = ['domain-start', 'domain-stop', 'domain-pause', 'domain-resume'][act.modes];
                    if (act.action === 2) intent = 'domain-restart';
                    const requestAction = resolveVmFolderAction(intent, state);
                    return requestAction ? [{ name, action: requestAction, uuid: entry.id }] : [];
                });
                await settleVmFolderActions(requests, 'custom-folder-action');
            } finally {
                setVmFolderActionProgress(key, false);
            }
        });
    });
};

const cloneVmFolderFromMenu = async (id) => {
    await runVmGuardedAction('clone-folder', async () => {
        if (vmRuntimePageDisposed || !ensureVmFolderUnlocked(id, 'Clone folder')) return;
        const snapshot = await readVmFolderDefinitions();
        if (vmRuntimePageDisposed || !ensureVmFolderUnlocked(id, 'Clone folder')) return;
        const source = snapshot?.folders?.[id];
        if (snapshot?.ok === false || !source?.name || !Array.isArray(source.containers)) {
            throw new Error('Folder definitions are unavailable.');
        }
        const defaultName = `${String(source?.name || 'Folder').trim() || 'Folder'} (Copy)`;
        const nextName = String(window.prompt(translateVmText("legacy.surface.ed8d02ead698dc52", "Clone folder"), defaultName) || '').trim();
        if (!nextName) {
            return;
        }
        const clonePayload = utils.cloneStoredFolder(source, nextName);
        $('div.spinner.fixed').show('slow');
        try {
            await pluginRequestClient.postJson('/plugins/folderview.plus/server/create.php', {
                type: 'vm',
                content: JSON.stringify(clonePayload)
            });
            await pluginRequestClient.postJson('/plugins/folderview.plus/server/sync_order.php', { type: 'vm' });
            queueLoadlistRefresh();
        } finally {
            $('div.spinner.fixed').hide('slow');
        }
    }, {
        userMessage: 'Failed to clone folder.',
        get userVisible() { return !vmRuntimePageDisposed; }
    });
};

const buildVmFolderSettingsSummaryHtml = (entry) => {
    const transferApi = getFolderSettingsTransferApi();
    const summary = transferApi?.summarizeClipboardEntry(entry) || {
        sourceName: 'Copied folder settings',
        copiedActionCount: 0,
        droppedMemberBoundActionCount: 0,
        labels: ['Folder settings']
    };
    const labelHtml = summary.labels.map((label) => `<span class="fv-folder-settings-pill">${escapeHtml(label)}</span>`).join(' ');
    const skippedHint = summary.droppedMemberBoundActionCount > 0
        ? `<div data-fvplus-style="fv-u-1wnpfz0">${escapeHtml(translateVmText("common.repair.custom-actions-tied-to-source-members-were-skipped-to-avoid-copyi-2c21bd", "Custom actions tied to source members were skipped to avoid copying source-specific targets. Actions skipped: $1.", summary.droppedMemberBoundActionCount))}</div>`
        : '';
    return [
        `<div><strong>Source:</strong> ${escapeHtml(summary.sourceName)}</div>`,
        `<div data-fvplus-style="fv-u-1wnpfz0"><strong>Will apply:</strong> ${labelHtml || '<span class="fv-folder-settings-pill">Folder settings</span>'}</div>`,
        skippedHint
    ].join('');
};

const copyVmFolderSettingsFromMenu = async (id) => {
    await runVmGuardedAction('copy-folder-settings', async () => {
        if (!ensureVmFolderUnlocked(id, 'Copy folder settings')) {
            return;
        }
        const transferApi = getFolderSettingsTransferApi();
        if (!transferApi) {
            throw new Error('Folder settings transfer module is unavailable.');
        }
        const source = globalFolders[id];
        if (!source || typeof source !== 'object') {
            return;
        }
        const clipboardEntry = transferApi.buildClipboardEntry('vm', source, {
            sourceId: id,
            sourceName: String(source?.name || id).trim(),
            sourceContext: 'vm-runtime'
        });
        if (!clipboardEntry || transferApi.writeClipboardEntry(clipboardEntry) !== true) {
            throw new Error('Unable to copy folder settings into the clipboard.');
        }
        swal({
            title: 'Folder settings copied',
            text: buildVmFolderSettingsSummaryHtml(clipboardEntry),
            type: 'success',
            html: true,
            confirmButtonText: 'OK'
        });
    }, {
        userMessage: 'Failed to copy folder settings.',
        userVisible: true
    });
};

const pasteVmFolderSettingsFromMenu = async (id) => {
    const context = { userMessage: 'Failed to paste folder settings.', userVisible: true };
    await runVmGuardedAction('paste-folder-settings', async () => {
        if (!ensureVmFolderUnlocked(id, 'Paste folder settings')) {
            return;
        }
        const transferApi = getFolderSettingsTransferApi();
        if (!transferApi) {
            throw new Error('Folder settings transfer module is unavailable.');
        }
        const targetFolder = globalFolders[id];
        if (!targetFolder || typeof targetFolder !== 'object') {
            return;
        }
        const clipboardEntry = transferApi.readClipboardEntry('vm');
        if (!clipboardEntry) {
            swal({
                title: 'No folder settings copied',
                text: 'Copy folder settings from another VM folder first.',
                type: 'info',
                confirmButtonText: 'OK'
            });
            return;
        }
        const endpoint = '/plugins/folderview.plus/server/apply_folder_settings.php';
        const request = { type: 'vm', targetIds: JSON.stringify([id]),
            categories: JSON.stringify(clipboardEntry.categories), settings: JSON.stringify(clipboardEntry.payload),
            ...(lastVmRuntimeSnapshotRevisions.folder > 0 ? { expectedRevision: lastVmRuntimeSnapshotRevisions.folder } : {}) };
        const preview = (await postVmJsonWithFallback(endpoint, { ...request, preview: '1' })).result;
        const summaryHtml = [
            `<div><strong>Target:</strong> ${escapeHtml(String(targetFolder?.name || id).trim() || id)}</div>`,
            `<div data-fvplus-style="fv-u-1tei6ul">${buildVmFolderSettingsSummaryHtml(clipboardEntry)}</div>`
        ].join('');
        swal({
            title: 'Paste folder settings',
            text: summaryHtml,
            type: 'warning',
            html: true,
            showCancelButton: true,
            confirmButtonText: 'Paste',
            cancelButtonText: 'Cancel',
            closeOnConfirm: false,
            showLoaderOnConfirm: true
        }, async (confirmed) => {
            if (!confirmed || !ensureVmFolderUnlocked(id, 'Paste folder settings')) {
                return;
            }
            await runVmGuardedAction('paste-folder-settings', async () => {
                try {
                    $('div.spinner.fixed').show('slow');
                    if (JSON.stringify(transferApi.readClipboardEntry('vm')) !== JSON.stringify(clipboardEntry)) {
                        throw new Error('Clipboard changed during confirmation.');
                    }
                    await postVmJsonWithFallback(endpoint, { ...request, expectedRevision: preview.folderRevision },
                        { retries: 0, retryDelayMs: 260 });
                    swal.close();
                    queueLoadlistRefresh();
                } finally {
                    $('div.spinner.fixed').hide('slow');
                }
            }, context);
        });
    }, context);
};

const VM_CONTEXT_QUICK_ACTION_LABELS = new Set([
    'focus folder',
    'clear focus',
    'pin folder',
    'unpin folder',
    'lock folder',
    'unlock folder'
]);
const vmContextQuickStripAdapter = createVmContextMenuQuickStripAdapter
    ? createVmContextMenuQuickStripAdapter({
        menuClassName: 'fvplus-vm-context-menu',
        quickItemClassName: 'fvplus-vm-quick-item',
        clearClassName: 'fvplus-vm-quick-clear',
        labelSet: VM_CONTEXT_QUICK_ACTION_LABELS,
        iconClassCandidates: [
            'fa-bullseye',
            'fa-dot-circle-o',
            'fa-star',
            'fa-star-o',
            'fa-lock',
            'fa-unlock-alt'
        ]
    })
    : null;
const queueVmFolderContextQuickIcons = (attempt = 0) => {
    if (!vmContextQuickStripAdapter || typeof vmContextQuickStripAdapter.queueEnhance !== 'function') {
        return;
    }
    vmContextQuickStripAdapter.queueEnhance(attempt);
};

/**
 * Atach the menu when clicking the folder icon
 * @param {string} id the id of the folder
 */
const addVMFolderContext = (id) => {
    vmPerfTelemetry.begin('context-menu-build');
    if (!globalFolders[id]) {
        vmPerfTelemetry.end('context-menu-build', { id, aborted: true });
        return;
    }
    let opts = [];
    const appendDivider = () => {
        if (!opts.length || opts[opts.length - 1]?.divider) {
            return;
        }
        opts.push({ divider: true });
    };
    const normalizeDividers = (items) => {
        const normalized = [];
        for (const item of items) {
            if (item?.divider) {
                if (!normalized.length || normalized[normalized.length - 1].divider) {
                    continue;
                }
            }
            normalized.push(item);
        }
        while (normalized.length && normalized[normalized.length - 1]?.divider) {
            normalized.pop();
        }
        return normalized;
    };
    const appendScopeAwareAction = ({ label, icon, directCount, branchCount, runScoped }) => {
        if (branchCount <= 0 || typeof runScoped !== 'function') {
            return;
        }
        if (branchCount > directCount) {
            opts.push({
                text: `${label} (${branchCount})`,
                icon,
                subMenu: [
                    {
                        text: `Folder only (${directCount})`,
                        icon,
                        action: (evt) => {
                            evt.preventDefault();
                            runScoped(false);
                        }
                    },
                    {
                        text: `Folder + children (${branchCount})`,
                        icon,
                        action: (evt) => {
                            evt.preventDefault();
                            runScoped(true);
                        }
                    }
                ]
            });
            return;
        }
        opts.push({
            text: `${label} (${branchCount})`,
            icon,
            action: (evt) => {
                evt.preventDefault();
                runScoped(true);
            }
        });
    };

    context.settings({
        right: false,
        above: false
    });
    const folderData = globalFolders[id];
    const hasChildren = folderHasChildren(id);
    const focused = vmFocusedFolderId === id;
    const pinned = isVmFolderPinned(id);
    const locked = isVmFolderLocked(id);
    const directScopeContainers = getScopedVmRuntimeContainersForFolder(id, false);
    const branchScopeContainers = getScopedVmRuntimeContainersForFolder(id, true);
    const directCounts = summarizeVmFolderActionCounts(directScopeContainers);
    const branchCounts = summarizeVmFolderActionCounts(branchScopeContainers);

    opts.push({
        text: focused ? 'Clear focus' : 'Focus folder',
        icon: focused ? 'fa-dot-circle-o' : 'fa-bullseye',
        action: (evt) => {
            evt.preventDefault();
            toggleVmFolderFocus(id);
        }
    });
    opts.push({
        text: pinned ? 'Unpin folder' : 'Pin folder',
        icon: pinned ? 'fa-star' : 'fa-star-o',
        action: (evt) => {
            evt.preventDefault();
            toggleVmFolderPin(id, !pinned);
        }
    });
    opts.push({
        text: locked ? 'Unlock folder' : 'Lock folder',
        icon: locked ? 'fa-lock' : 'fa-unlock-alt',
        action: (evt) => {
            evt.preventDefault();
            toggleVmFolderLock(id);
        }
    });
    appendDivider();

    if (folderData.settings.override_default_actions && folderData.actions && folderData.actions.length) {
        opts.push(
            ...folderData.actions.map((entry, index) => ({
                text: entry.name,
                icon: entry.script_icon || 'fa-bolt',
                action: (evt) => {
                    evt.preventDefault();
                    folderCustomAction(id, index);
                }
            }))
        );
        appendDivider();
    } else if (!folderData.settings.default_action) {
        appendScopeAwareAction({
            label: $.i18n('start'),
            icon: 'fa-play',
            directCount: directCounts.startable,
            branchCount: branchCounts.startable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-start', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('stop'),
            icon: 'fa-stop',
            directCount: directCounts.stoppable,
            branchCount: branchCounts.stoppable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-stop', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('pause'),
            icon: 'fa-pause',
            directCount: directCounts.pausable,
            branchCount: branchCounts.pausable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-pause', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('resume'),
            icon: 'fa-play-circle',
            directCount: directCounts.resumable,
            branchCount: branchCounts.resumable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-resume', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('restart'),
            icon: 'fa-refresh',
            directCount: directCounts.restartable,
            branchCount: branchCounts.restartable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-restart', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('hibernate'),
            icon: 'fa-bed',
            directCount: directCounts.hibernateable,
            branchCount: branchCounts.hibernateable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-pmsuspend', { includeDescendants })
        });
        appendScopeAwareAction({
            label: $.i18n('force-stop'),
            icon: 'fa-bomb',
            directCount: directCounts.destroyable,
            branchCount: branchCounts.destroyable,
            runScoped: (includeDescendants) => actionFolder(id, 'domain-destroy', { includeDescendants })
        });
        appendDivider();
    }
    if (hasChildren) {
        const branchSubMenu = [
            {
                text: 'Expand branch',
                icon: 'fa-angle-double-down',
                action: (evt) => {
                    evt.preventDefault();
                    setVmFolderBranchExpanded(id, true);
                }
            },
            {
                text: 'Collapse branch',
                icon: 'fa-angle-double-up',
                action: (evt) => {
                    evt.preventDefault();
                    setVmFolderBranchExpanded(id, false);
                }
            }
        ];
        if (branchCounts.startable > 0) {
            branchSubMenu.push({
                text: `Start branch (${branchCounts.startable})`,
                icon: 'fa-play',
                action: (evt) => {
                    evt.preventDefault();
                    actionFolder(id, 'domain-start', { includeDescendants: true });
                }
            });
        }
        if (branchCounts.stoppable > 0) {
            branchSubMenu.push({
                text: `Stop branch (${branchCounts.stoppable})`,
                icon: 'fa-stop',
                action: (evt) => {
                    evt.preventDefault();
                    actionFolder(id, 'domain-stop', { includeDescendants: true });
                }
            });
        }
        if (branchSubMenu.length > 0) {
            opts.push({
                text: 'Branch actions',
                icon: 'fa-sitemap',
                subMenu: branchSubMenu
            });
            appendDivider();
        }
    }
    opts.push({
        text: $.i18n('edit'),
        icon: 'fa-wrench',
        action: (evt) => { evt.preventDefault(); editFolder(id); }
    });
    opts.push({
        text: translateVmText('diagnostics.capture.page-action', 'Capture page diagnostics'),
        icon: 'fa-camera',
        action: (evt) => { evt.preventDefault(); window.FolderViewPlusFoundationModules?.runtimePageDiagnostics?.captureAndAnnounce?.({ surface: 'vm', variant: 'default', trigger: 'manual', root: document.querySelector('#kvm_list, #vm_view') }); }
    });
    opts.push({
        text: 'Clone',
        icon: 'fa-clone',
        subMenu: [
            {
                text: 'Clone folder',
                icon: 'fa-clone',
                action: (evt) => {
                    evt.preventDefault();
                    cloneVmFolderFromMenu(id);
                }
            },
            {
                text: 'Copy Folder Settings',
                icon: 'fa-files-o',
                action: (evt) => {
                    evt.preventDefault();
                    copyVmFolderSettingsFromMenu(id);
                }
            },
            {
                text: 'Paste Folder Settings',
                icon: 'fa-clipboard',
                action: (evt) => {
                    evt.preventDefault();
                    pasteVmFolderSettingsFromMenu(id);
                }
            }
        ]
    });

    opts.push({
        text: $.i18n('remove'),
        icon: 'fa-trash',
        action: (evt) => { evt.preventDefault(); rmFolder(id); }
    });

    if (!folderData.settings.override_default_actions && folderData.actions && folderData.actions.length) {
        appendDivider();
        opts.push({
            text: $.i18n('custom-actions'),
            icon: 'fa-bars',
            subMenu: folderData.actions.map((entry, index) => ({
                text: entry.name,
                icon: entry.script_icon || 'fa-bolt',
                action: (evt) => {
                    evt.preventDefault();
                    folderCustomAction(id, index);
                }
            }))
        });
    }

    opts = normalizeDividers(opts);
    folderEvents.dispatchEvent(new CustomEvent('vm-folder-context', { detail: { id, opts } }));
    context.attach('#' + vmFolderRowActionsController.contextTriggerId(id), opts);
    queueVmFolderContextQuickIcons();
    vmPerfTelemetry.end('context-menu-build', { id, optsCount: opts.length });
};
let loadedFolder = false;
let globalFolders = {};
let lastAppliedRuntimePrefs = null;
let renderedVmRuleSignature = '';
const folderRegex = /^folder-/;
let folderReq = null;
let folderTypePrefs = utils.normalizePrefs({});
let vmRuntimeInfoByName = {};
let vmRuntimeRequestGeneration = 0;
let vmFullRenderPending = false;
let vmNativeListRequest = null;
let queuedLoadlistTimer = null;
let queuedLoadlistRequestedAt = 0;
let lastLiveRefreshStateSignature = '';
let lastVmRuntimeSnapshotToken = '';
let lastVmRuntimeSnapshotRevisions = { folder: 0, prefs: 0 };
let lastVmRenderedOrderKey = null;
const LOADLIST_REFRESH_DEBOUNCE_MS = 90;
const LOADLIST_REFRESH_MIN_GAP_MS = 420;
const PERFORMANCE_MODE_EXPAND_RESTORE_LIMIT = 12;
let vmLastRenderMs = 0;
let vmRuntimePerformanceProfile = resolveVmRuntimePerformanceProfile(folderTypePrefs, {
    folderCount: 0,
    itemCount: 0
});

const resolveVmStrictPerformanceProfile = (prefs, folders, vmInfo) => {
    const folderCount = Object.keys(folders && typeof folders === 'object' ? folders : {}).length;
    const itemCount = Object.keys(vmInfo && typeof vmInfo === 'object' ? vmInfo : {}).length;
    vmRuntimePerformanceProfile = resolveVmRuntimePerformanceProfile(prefs || {}, {
        folderCount,
        itemCount,
        renderMs: vmLastRenderMs,
        previousStrict: vmRuntimePerformanceProfile?.strict === true
    });
    vmRuntimeStateStore.set({ performanceProfile: vmRuntimePerformanceProfile });
    return vmRuntimePerformanceProfile;
};

const queueLoadlistRefresh = () => {
    if (folderReq) folderReq.primed = false;
    if (vmRuntimePageDisposed || queuedLoadlistTimer) {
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

const fetchVmRuntimeSnapshotCheck = async () => {
    if (!runtimeSnapshotApi || typeof runtimeSnapshotApi.buildUrl !== 'function') {
        const parsed = await pluginRequestClient.getJson('/plugins/folderview.plus/server/read_info.php', {
            data: { type: 'vm', mode: 'state', nocache: 1 },
            cache: false
        });
        const signature = buildVmStateSignature(parsed, true);
        return {
            notModified: signature === lastLiveRefreshStateSignature,
            snapshotToken: '',
            legacyRuntime: parsed,
            runtimeSignature: signature
        };
    }
    const payload = await pluginRequestClient.getJson(runtimeSnapshotApi.buildUrl('vm', 'check', {
        since: lastVmRuntimeSnapshotToken,
        includeState: true,
        forceRefresh: true
    }), { cache: false });
    return runtimeSnapshotApi.parsePayload(payload);
};

const rememberVmRuntimeSnapshot = (snapshot) => {
    if (snapshot?.snapshotToken) {
        lastVmRuntimeSnapshotToken = String(snapshot.snapshotToken);
    }
    if (snapshot?.revisions && typeof snapshot.revisions === 'object') {
        lastVmRuntimeSnapshotRevisions = {
            folder: Math.max(0, Number(snapshot.revisions.folder) || 0),
            prefs: Math.max(0, Number(snapshot.revisions.prefs) || 0)
        };
    }
};

const vmRuntimeSnapshotConfigMatches = (snapshot) => {
    const nextOrderKey = runtimeSnapshotApi?.buildRuntimeOrderKey?.(snapshot) ?? null;
    if (lastVmRenderedOrderKey !== null && nextOrderKey !== null && lastVmRenderedOrderKey !== nextOrderKey) return false;
    if (!lastVmRuntimeSnapshotToken || !snapshot?.revisions) {
        return true;
    }
    return Math.max(0, Number(snapshot.revisions.folder) || 0) === lastVmRuntimeSnapshotRevisions.folder
        && Math.max(0, Number(snapshot.revisions.prefs) || 0) === lastVmRuntimeSnapshotRevisions.prefs;
};

const normalizeVmRuntimeInfoMap = (source, previousMap = null) => {
    const rawMap = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
    const previous = previousMap && typeof previousMap === 'object' && !Array.isArray(previousMap) ? previousMap : {};
    const normalized = {};
    Object.entries(rawMap).forEach(([name, entry]) => {
        const safeName = String(name || entry?.name || '').trim();
        if (!safeName || !entry || typeof entry !== 'object') {
            return;
        }
        normalized[safeName] = {
            ...(entry.uuid && String(previous[safeName]?.uuid || '').toLowerCase() === String(entry.uuid).toLowerCase() ? previous[safeName] : {}),
            ...entry,
            name: safeName,
            uuid: String(entry.uuid || '').trim(),
            state: String(entry.state || 'unknown').trim().toLowerCase(),
            autostart: entry.autostart === true
        };
    });
    return normalized;
};

const getVmRuntimeStateMeta = vmMemberModel.vmRuntimeStateMeta;

const syncVmRuntimeStateSurface = ($surface, entry = {}) => {
    if (!$surface || !$surface.length) {
        return;
    }
    const meta = getVmRuntimeStateMeta(entry);
    const label = meta.key === 'unknown' ? translateVmText("common.runtime.unknown", "Unknown")
        : (typeof $.i18n === 'function' ? String($.i18n(meta.key) || meta.key) : meta.key);
    const $outer = $surface.hasClass('outer') ? $surface : $surface.find('span.outer').first();
    const $scope = $outer.length ? $outer : $surface;
    const $state = $scope.find('span.state').first();
    const $icon = $state.length ? $state.prevAll('i.fa').first() : $scope.find('i[id^="load-"], i.folder-load-status-vm').first();
    $scope.add($scope.find('span.hand, span.inner, a'))
        .removeClass('started paused stopped running shutoff pmsuspended unknown green-text orange-text red-text')
        .addClass(meta.className);
    $surface.attr('data-fv-runtime-state', meta.state);
    if ($icon.length && !$icon.is('[data-fvplus-vm-host-icon-classes]')) {
        $icon.removeClass('fa-play fa-pause fa-square fa-question-circle fa-refresh fa-spin fa-spinner fa-circle-o-notch started paused stopped running shutoff pmsuspended unknown green-text orange-text red-text')
            .addClass(`fa ${meta.icon} ${meta.className} ${meta.colorClass}`)
            .removeAttr('aria-busy');
    }
    if ($state.length) {
        if ($state[0]?.textContent !== ` ${label}`) $state.text(` ${label}`);
        $state.removeClass('started paused stopped unknown').addClass(meta.className);
    }
    $scope.toggleClass('autostart', entry?.autostart === true);
    if ($surface.is('tr')) runtimeHostAdapters?.syncNativeSwitch?.($surface.find('input.autostart[type="checkbox"]').first(), entry?.autostart);
};

const findVmRuntimeRowsByName = (name) => $(vmQuickFinderAdapter.findVmRows(document, name, vmRuntimeInfoByName[name]?.uuid));

const getVmRuntimeEntryByUuid = (uuid, fallbackName = '') => {
    const safeUuid = String(uuid || '').trim();
    const safeName = String(fallbackName || '').trim();
    const namedEntry = safeName && Object.hasOwn(vmRuntimeInfoByName, safeName) ? vmRuntimeInfoByName[safeName] : null;
    if (!safeUuid) return namedEntry;
    if (namedEntry?.uuid === safeUuid) return namedEntry;
    return Object.values(vmRuntimeInfoByName || {}).find((entry) => (
        String(entry?.uuid || entry?.id || '').trim() === safeUuid
    )) || null;
};

// VM summaries count direct members. Query each affected row at update time so a
// deferred preview built after the initial render is included without retaining nodes.
const visitVmRuntimeFolders = (changedSet, visitPreview, visitFolder) => {
    const ids = runtimeSnapshotApi?.lookupRuntimeFolders?.(globalFolders, changedSet);
    const patchPreview = (_, node) => {
        const name = node.getAttribute('data-fv-runtime-name');
        if (changedSet.has(name)) visitPreview(node, name);
    };
    if (!ids) {
        // Older runtimes and unresolved membership can still have rendered previews.
        $('#kvm_list [data-fv-runtime-name]').each(patchPreview);
        if (!visitFolder) return;
        for (const [id, folder] of Object.entries(globalFolders || {})) {
            if (Object.keys(folder?.containers || {}).some(name => changedSet.has(name))) visitFolder(id, folder);
        }
        return;
    }
    for (const id of ids) {
        const folder = globalFolders[id];
        if (!folder) continue;
        const $row = $(`tr[class~="folder-id-${id}"]`);
        $row.find('.folder-preview [data-fv-runtime-name]').each(patchPreview);
        visitFolder?.(id, folder, $row);
    }
};

const getVmLifecycleSurfaces = (request = {}) => {
    if (vmRuntimePageDisposed) return [];
    const entry = getVmRuntimeEntryByUuid(request?.uuid);
    const name = String(entry?.name || '').trim();
    if (!name) return [];
    const surfaces = [];
    findVmRuntimeRowsByName(name).each((_, row) => surfaces.push(row));
    visitVmRuntimeFolders(new Set([name]), node => surfaces.push(node));
    return Array.from(new Set(surfaces));
};

const updateVmFolderRuntimeSummary = (id, folder, $folderRow = $(`tr[class~="folder-id-${id}"]`)) => {
    const names = Object.keys(folder?.containers || {});
    const entries = names.map((name) => vmRuntimeInfoByName[name]).filter(Boolean);
    let started = 0;
    let paused = 0;
    let stopped = 0;
    let unknown = 0;
    let autostart = 0;
    let autostartStarted = 0;
    entries.forEach((entry) => {
        const meta = getVmRuntimeStateMeta(entry);
        if (meta.className === 'started') started += 1;
        else if (meta.className === 'paused') paused += 1;
        else if (meta.key === 'unknown') unknown += 1;
        else stopped += 1;
        if (entry.autostart === true) {
            autostart += 1;
            if (meta.active) autostartStarted += 1;
        }
        const current = folder.containers[entry.name] && typeof folder.containers[entry.name] === 'object'
            ? folder.containers[entry.name]
            : {};
        folder.containers[entry.name] = { ...current, id: entry.uuid || current.id || '', state: entry.state, autostart: entry.autostart === true };
    });
    const total = entries.length;
    const $folderIcon = $folderRow.find(`i[id="load-folder-${id}"]`);
    const $folderState = $folderRow.find('span.folder-state');
    const aggregate = vmMemberModel.aggregateFolderState({ started, paused, stopped, unknown });
    const healthChanged = vmMemberModel.aggregateFolderState(folder.status || {}).key !== aggregate.key;
    const label = vmFolderStatusLabel(aggregate, total);
    const labelChanged = $folderState[0]?.textContent !== label;
    const aggregateColorClass = aggregate.colorClass;
    $folderIcon.removeClass('fa-play fa-pause fa-square fa-question-circle fa-refresh fa-spin fa-spinner fa-circle-o-notch started paused stopped unknown green-text orange-text red-text')
        .addClass(`fa ${aggregate.icon} ${aggregate.className} ${aggregateColorClass} folder-load-status`)
        .removeAttr('aria-busy');
    folderBadgeApi.applyStatus($folderIcon, folderTypePrefs?.badges);
    if (labelChanged) $folderState.text(label);
    $folderState.removeClass('fv-folder-state-started fv-folder-state-paused fv-folder-state-stopped fv-folder-state-unknown')
        .addClass(`fv-folder-state-${aggregate.className}`);
    $folderRow.removeClass('no-autostart autostart-off autostart-partial autostart-full');
    if (autostart === 0) $folderRow.addClass('no-autostart');
    else if (autostartStarted === 0) $folderRow.addClass('autostart-off');
    else if (autostartStarted < autostart) $folderRow.addClass('autostart-partial');
    else $folderRow.addClass('autostart-full');
    runtimeHostAdapters?.syncNativeSwitch?.($(`[id="folder-${id}-auto"]`), autostart > 0);
    const expanded = folder?.status?.expanded === true;
    folder.status = { started, paused, stopped, unknown, autostart, autostartStarted, expanded };
    return { healthChanged, labelChanged: labelChanged && !!$folderState.length && !$folderRow.is('.fv-nested-hidden, .fv-folder-focus-hidden') };
};

const vmFolderStatusLabel = (aggregate, total) => aggregate.key === 'started'
    ? translateVmText("common.runtime.1-2-started", "$1/$2 Running", aggregate.count, total)
    : aggregate.key === 'paused' ? translateVmText("common.runtime.1-2-paused", "$1/$2 paused", aggregate.count, total)
    : aggregate.key === 'unknown' ? translateVmText("common.runtime.1-2-unknown", "$1/$2 unknown", aggregate.count, total)
    : translateVmText("common.runtime.1-2-stopped", "$1/$2 stopped", aggregate.count, total);

const syncVmRuntimeRows = (changedNames) => {
    const changedSet = Object.prototype.toString.call(changedNames) === '[object Set]' ? changedNames : new Set(Array.isArray(changedNames) ? changedNames : []);
    if (!changedSet.size || vmRuntimePageDisposed) return;
    const rows = changedSet.size > 1 ? vmQuickFinderAdapter.indexVmRows(document.querySelectorAll('#kvm_list tr')) : null;
    changedSet.forEach((name) => {
        const entry = vmRuntimeInfoByName[name];
        if (!entry) return;
        const $rows = rows ? $(rows(name, entry.uuid)) : findVmRuntimeRowsByName(name);
        $rows.each((_, row) => syncVmRuntimeStateSurface($(row), entry));
    });
    let patchedFolders = 0, healthChanged = false, labelChanged = false;
    visitVmRuntimeFolders(changedSet, (node, name) => {
        if (vmRuntimeInfoByName[name]) syncVmRuntimeStateSurface($(node), vmRuntimeInfoByName[name]);
    }, (id, folder, $row) => {
        const changes = updateVmFolderRuntimeSummary(id, folder, $row);
        healthChanged ||= changes.healthChanged;
        labelChanged ||= changes.labelChanged;
        patchedFolders += 1;
    });
    if (healthChanged && folderTypePrefs?.health?.runtimeBadgeEnabled) renderRuntimeHealthBadge(globalFolders, folderTypePrefs);
    if (labelChanged) scheduleVmRuntimeWidthReflow('folder-status');
    vmRuntimeStateStore.set({
        rowReconciliation: {
            mode: 'incremental',
            changedRows: changedSet.size,
            patchedFolders,
            capturedAt: new Date().toISOString()
        }
    });
};

const refreshVmRuntimeStateInPlace = async (options = {}) => {
    if (vmRuntimePageDisposed || vmFullRenderPending) return false;
    const generation = ++vmRuntimeRequestGeneration;
    const isVmRefreshCurrent = () => !vmRuntimePageDisposed && generation === vmRuntimeRequestGeneration;
    const preserveGroupedDom = options?.preserveGroupedDom === true;
    vmRuntimePerformanceTelemetry?.begin?.('incrementalReconciliation');
    try {
        const useSnapshot = runtimeSnapshotApi && typeof runtimeSnapshotApi.buildUrl === 'function';
        const check = options.check;
        const checkedState = useSnapshot
            ? (check?.mode === 'state' && check.type === 'vm' && check.runtimeIncluded === true ? check : null)
            : check?.legacyRuntime;
        const payload = checkedState ?? await pluginRequestClient.getJson(useSnapshot
            ? runtimeSnapshotApi.buildUrl('vm', 'state', { forceRefresh: true })
            : '/plugins/folderview.plus/server/read_info.php?type=vm&mode=state&nocache=1', { cache: false });
        if (!isVmRefreshCurrent()) return false;
        const snapshot = useSnapshot ? runtimeSnapshotApi.parsePayload(payload) : null;
        const parsed = snapshot ? snapshot.runtime : parseJsonPayloadSafe(payload);
        if (!parsed || Object.keys(parsed).length <= 0 || (snapshot && !vmRuntimeSnapshotConfigMatches(snapshot))) {
            if (!preserveGroupedDom) queueLoadlistRefresh();
            return false;
        }
        if (options.acceptRuntime && !options.acceptRuntime(parsed, snapshot)) return false;
        const nextRuntimeInfo = normalizeVmRuntimeInfoMap(parsed, vmRuntimeInfoByName);
        const rowDiff = runtimeSnapshotApi && typeof runtimeSnapshotApi.diffRuntimeRows === 'function'
            ? runtimeSnapshotApi.diffRuntimeRows('vm', vmRuntimeInfoByName, nextRuntimeInfo)
            : { changed: Object.keys(nextRuntimeInfo), structuralChanged: true, hasChanges: true };
        // Native controls bind to the UUID when Unraid renders the row.
        const identityChanged = rowDiff.changed.some(name => Object.hasOwn(vmRuntimeInfoByName, name)
            && vmRuntimeInfoByName[name].uuid !== nextRuntimeInfo[name].uuid);
        if (rowDiff.structuralChanged || identityChanged) {
            vmRuntimeStateStore.set({
                rowReconciliation: {
                    mode: 'structural-fallback',
                    changedRows: Number(rowDiff.changed?.length || 0),
                    addedRows: Number(rowDiff.added?.length || 0),
                    removedRows: Number(rowDiff.removed?.length || 0),
                    capturedAt: new Date().toISOString()
                }
            });
            if (identityChanged || !preserveGroupedDom) queueLoadlistRefresh();
            return false;
        }
        vmRuntimeInfoByName = nextRuntimeInfo; vmQuickFinderApi?.refresh();
        lastLiveRefreshStateSignature = buildVmStateSignature(parsed, true);
        if (rowDiff.hasChanges) syncVmRuntimeRows(rowDiff.changed);
        if (snapshot) rememberVmRuntimeSnapshot(snapshot);
        return true;
    } catch (_error) {
        if (isVmRefreshCurrent() && !preserveGroupedDom) queueLoadlistRefresh();
        return false;
    } finally {
        vmRuntimePerformanceTelemetry?.end?.('incrementalReconciliation', { preserveGroupedDom });
    }
};

vmLifecycleApi = vmLifecycleModule.createApi({
    window,
    document,
    $,
    hostAdapter: vmHostAdapter,
    refreshRuntimeStateInPlace: (options = {}) => refreshVmRuntimeStateInPlace(options),
    getRuntimeEntry: (uuid, name = '') => getVmRuntimeEntryByUuid(uuid, name),
    getSurfaces: (request) => getVmLifecycleSurfaces(request),
    syncRuntimeState: (request) => {
        const entry = getVmRuntimeEntryByUuid(request?.uuid);
        const name = String(entry?.name || '').trim();
        if (name) syncVmRuntimeRows(new Set([name]));
    },
    queueNativeRefresh: () => queueLoadlistRefresh(),
    shouldTrackRequest: () => !String(vmRuntimeStateStore.get('inFlightAction', '') || '').trim(),
    isPageCurrent: () => !vmRuntimePageDisposed,
    delaysMs: [0, 500, 1250, 2500]
});
window.getVmLifecycleDiagnosticsSnapshot = () => vmLifecycleApi?.getSnapshot?.() || null;

const vmLiveRefreshController = runtimeLiveRefreshModule.createController({
    window,
    document,
    keys: ['vm'],
    isEnabled: () => folderTypePrefs?.liveRefreshEnabled === true && $('#kvm_list').length > 0,
    tick: async () => {
        const generation = vmRuntimeRequestGeneration;
        let check = null;
        try {
            check = await fetchVmRuntimeSnapshotCheck();
        } catch (_error) {
            check = null;
        }
        if (vmRuntimePageDisposed || vmFullRenderPending || generation !== vmRuntimeRequestGeneration) return false;
        if (!check || (!check.snapshotToken && !check.runtimeSignature)) {
            queueLoadlistRefresh();
            return false;
        }
        if (check.notModified !== true) await refreshVmRuntimeStateInPlace({ check });
        return true;
    }
});

const scheduleLiveRefresh = (prefs) => {
    const normalized = utils.normalizePrefs(prefs || {});
    const requestedSeconds = Math.max(10, Math.min(300, Number(normalized.liveRefreshSeconds) || 20));
    const policyMinSeconds = Number(vmRuntimePerformanceProfile?.minLiveRefreshSeconds || 0);
    const seconds = Math.max(requestedSeconds, policyMinSeconds);
    const ms = seconds * 1000;
    vmLiveRefreshController.schedule('vm', {
        enabled: normalized.liveRefreshEnabled === true,
        intervalMs: ms
    });
};

const normalizeVmRuntimeAppColumnMode = (value) => {
    const fallbackNormalize = () => {
        const mode = String(value || '').trim().toLowerCase();
        return mode === 'compact' || mode === 'wide' ? mode : 'standard';
    };
    if (!utils || typeof utils.normalizeAppColumnWidth !== 'function') {
        return fallbackNormalize();
    }
    return utils.normalizeAppColumnWidth(value);
};

const getVmRuntimePresetAppWidth = () => {
    let mode = 'standard';
    if (folderTypePrefs && typeof folderTypePrefs === 'object') {
        mode = normalizeVmRuntimeAppColumnMode(folderTypePrefs.appColumnWidth);
    } else if (document.body && typeof document.body.getAttribute === 'function') {
        mode = normalizeVmRuntimeAppColumnMode(document.body.getAttribute('data-fvplus-vm-app-width'));
    }
    if (vmRuntimeColumnLayoutEngine && typeof vmRuntimeColumnLayoutEngine.resolvePresetWidth === 'function') {
        return vmRuntimeColumnLayoutEngine.resolvePresetWidth(mode);
    }
    const preset = VM_RUNTIME_APP_PRESET_WIDTHS[mode] || VM_RUNTIME_APP_PRESET_WIDTHS.standard;
    return Math.max(VM_RUNTIME_APP_WIDTH_MIN, Math.min(VM_RUNTIME_APP_WIDTH_MAX, Math.round(Number(preset) || VM_RUNTIME_APP_PRESET_WIDTHS.standard)));
};

const estimateVmRuntimeAutoAppWidth = () => {
    const baseline = getVmRuntimePresetAppWidth() || VM_RUNTIME_APP_PRESET_WIDTHS.standard;
    const rows = Array.from(document.querySelectorAll('#kvm_table tr.folder, tbody#kvm_list tr.folder, tbody#kvm_view tr.folder'));
    if (vmRuntimeColumnLayoutEngine && typeof vmRuntimeColumnLayoutEngine.estimateFromRows === 'function') {
        const estimated = vmRuntimeColumnLayoutEngine.estimateFromRows({
            rows,
            baseline,
            nameSelector: '.folder-appname',
            auxSelectors: ['.folder-state'],
            indentSelector: '.folder-name-sub',
            hiddenClass: 'fv-nested-hidden',
            chromeWidth: VM_RUNTIME_APP_CHROME_WIDTH,
            textBuffer: VM_RUNTIME_APP_TEXT_BUFFER
        });
        return estimated || baseline;
    }
    return baseline;
};

const adjustVmRuntimeAppWidthForRenderedOverflow = (baseWidth = null) => {
    const fallback = getVmRuntimePresetAppWidth() || VM_RUNTIME_APP_PRESET_WIDTHS.standard;
    const startingWidth = Number.isFinite(Number(baseWidth))
        ? Math.max(VM_RUNTIME_APP_WIDTH_MIN, Math.min(VM_RUNTIME_APP_WIDTH_MAX, Math.round(Number(baseWidth))))
        : fallback;
    const rows = Array.from(document.querySelectorAll('tbody#kvm_list tr.folder, tbody#kvm_view tr.folder'));
    if (!rows.length) {
        return startingWidth;
    }
    let maxOverflow = 0;
    rows.forEach((row) => {
        if (!row || row.offsetParent === null || row.classList.contains('fv-nested-hidden') || row.classList.contains('fv-folder-focus-hidden')) {
            return;
        }
        const widthNodes = [
            row.querySelector('.folder-appname'),
            row.querySelector('.folder-state')
        ].filter(Boolean);
        if (!widthNodes.length) {
            return;
        }
        widthNodes.forEach((node) => {
            const clientWidth = Math.max(0, Math.ceil(node.clientWidth || 0));
            if (clientWidth <= 0) {
                return;
            }
            const rawOverflow = Math.ceil((node.scrollWidth || 0) - clientWidth);
            if (clientWidth < VM_RUNTIME_APP_OVERFLOW_CLIENT_WIDTH_MIN && rawOverflow <= 0) {
                return;
            }
            if (rawOverflow <= 0) {
                return;
            }
            const overflow = Math.min(rawOverflow, VM_RUNTIME_APP_OVERFLOW_NUDGE_MAX);
            if (overflow > maxOverflow) {
                maxOverflow = overflow;
            }
        });
    });
    if (maxOverflow <= 0) {
        return startingWidth;
    }
    const scale = window.matchMedia?.('(max-width: 980px)').matches ? VM_RUNTIME_APP_MOBILE_SCALE : 1;
    return Math.max(
        VM_RUNTIME_APP_WIDTH_MIN,
        Math.min(VM_RUNTIME_APP_WIDTH_MAX, startingWidth + Math.ceil((maxOverflow + VM_RUNTIME_APP_TEXT_BUFFER) / scale))
    );
};

const runVmRuntimeWidthReflow = (reason = 'direct') => {
    vmRuntimeLastWidthReflowReason = String(reason || 'direct');
    // Scope writes below the document theme watcher, including after a native table replacement.
    const table = vmHostAdapter.getTable();
    const targets = vmHostAdapter.getBodies().filter(body => !table?.contains(body));
    if (table) targets.push(table);
    if (!targets.length) return;

    // Measure at the same baseline on every pass. Both writes complete before paint,
    // so a correction that made the text fit cannot invalidate itself on the next pass.
    const estimatedWidth = estimateVmRuntimeAutoAppWidth();
    targets.forEach(target => applyVmRuntimeAppWidthVariables(estimatedWidth, target));
    const overflowAdjustedWidth = adjustVmRuntimeAppWidthForRenderedOverflow(estimatedWidth);
    if (overflowAdjustedWidth !== estimatedWidth) {
        targets.forEach(target => applyVmRuntimeAppWidthVariables(overflowAdjustedWidth, target));
    }
    return overflowAdjustedWidth;
};

const scheduleVmRuntimeWidthReflow = (reason = 'event', delayMs = VM_RUNTIME_WIDTH_REFLOW_DEBOUNCE_MS) => {
    if (vmRuntimePageDisposed) return;
    const safeReason = String(reason || 'event');
    const safeDelay = Number.isFinite(Number(delayMs)) ? Math.max(0, Number(delayMs)) : VM_RUNTIME_WIDTH_REFLOW_DEBOUNCE_MS;
    if (vmRuntimeWidthReflowTimer !== null) {
        window.clearTimeout(vmRuntimeWidthReflowTimer);
    }
    vmRuntimeWidthReflowTimer = window.setTimeout(() => {
        vmRuntimeWidthReflowTimer = null;
        runVmRuntimeWidthReflow(safeReason);
    }, safeDelay);
};

const applyVmRuntimeAppWidthVariables = (desktopWidthPx, target) => {
    if (vmRuntimeColumnLayoutEngine && typeof vmRuntimeColumnLayoutEngine.applyCssWidthVars === 'function') {
        vmRuntimeColumnLayoutEngine.applyCssWidthVars(desktopWidthPx, target);
        return;
    }
    const mobileWidth = Math.max(156, Math.round(desktopWidthPx * VM_RUNTIME_APP_MOBILE_SCALE));
    target.style.setProperty('--fvplus-vm-app-column-width', `${desktopWidthPx}px`);
    target.style.setProperty('--fvplus-vm-app-column-width-mobile', `${mobileWidth}px`);
};

const vmRuntimeThemeReflowController = runtimeStateObserverModule && typeof runtimeStateObserverModule.createThemeReflowController === 'function'
    ? runtimeStateObserverModule.createThemeReflowController({
        window,
        document,
        viewportReason: 'viewport-resize',
        viewportDelayMs: 48,
        themeReasonPrefix: 'theme-change',
        themeDelayMs: 40,
        scheduleReflow: (reason, delayMs) => scheduleVmRuntimeWidthReflow(reason, delayMs),
        onQueueReason: (reason) => {
            vmDebugLog(`theme-reflow:${reason}`);
            applyVmThemeResolverTokens(`vm-runtime:${reason}`, {
                root: document.body,
                modeInput: 'auto'
            });
        }
    })
    : null;

const applyVmRuntimeResolvedThemeTokens = (reason = 'vm-runtime:initial') => applyVmThemeResolverTokens(reason, {
    root: document.body,
    modeInput: 'auto'
});

const bindVmRuntimeViewportWidthSync = () => {
    vmRuntimeThemeReflowController?.bindViewportWidthSync();
};

const queueVmRuntimeThemeReflow = (reason = 'theme-change') => {
    vmRuntimeThemeReflowController?.queueThemeReflow(reason);
};

const bindVmRuntimeThemeReflow = () => {
    applyVmRuntimeResolvedThemeTokens('vm-runtime:bind');
    vmRuntimeThemeReflowController?.bindThemeReflow();
};

const applyRuntimePrefs = (prefs) => {
    const normalized = utils.normalizePrefs(prefs || {});
    lastAppliedRuntimePrefs = normalized;
    resolveVmStrictPerformanceProfile(normalized, globalFolders, vmRuntimeInfoByName);
    if (!vmRuntimePerformanceProfile.deferredPreviews && normalized.lazyPreviewEnabled !== true) {
        vmDeferredPreviewController.flush();
    }
    const appColumnWidth = typeof utils.normalizeAppColumnWidth === 'function'
        ? utils.normalizeAppColumnWidth(normalized.appColumnWidth)
        : (['compact', 'wide'].includes(String(normalized.appColumnWidth || '').toLowerCase()) ? String(normalized.appColumnWidth || '').toLowerCase() : 'standard');
    if (document.body && typeof document.body.setAttribute === 'function') {
        document.body.setAttribute('data-fvplus-vm-app-width', appColumnWidth);
    }
    bindVmRuntimeViewportWidthSync();
    bindVmRuntimeThemeReflow();
    scheduleVmRuntimeWidthReflow('runtime-prefs', 0);
    $('body').toggleClass('fvplus-performance-mode', vmRuntimePerformanceProfile?.reduceMotion === true);
    $('body').toggleClass('fvplus-performance-mode-strict', vmRuntimePerformanceProfile?.strict === true);
    if (document.body) {
        document.body.setAttribute('data-fvplus-performance-profile', String(vmRuntimePerformanceProfile?.mode || 'standard'));
        document.body.setAttribute('data-fvplus-performance-reason', String(vmRuntimePerformanceProfile?.reason || 'standard-profile'));
    }
    try {
        window.localStorage?.setItem('fv.performancePolicy.vm.v1', JSON.stringify({
            ...(vmRuntimePerformanceProfile || {}),
            capturedAt: new Date().toISOString()
        }));
    } catch (_error) {
        // Runtime policy visibility is best effort and never blocks rendering.
    }
    const vmPrivacyMode = normalized?.dashboard?.privacyMode === true;
    $('body').toggleClass('fvplus-privacy-vm-runtime', vmPrivacyMode);
    $('body').toggleClass('fvplus-privacy-vm-runtime-mask-names', vmPrivacyMode && normalized?.dashboard?.privacyMaskNames !== false);
    window.FolderViewPlusRuntimePrivacy?.apply('vm', vmPrivacyMode, normalized?.dashboard || {});
    renderRuntimeHealthBadge(globalFolders, normalized);
    scheduleLiveRefresh(normalized);
};
const bindVmRuntimePreferenceSync = () => {
    if (!vmPrefsCoordinator || typeof vmPrefsCoordinator.subscribe !== 'function') {
        return;
    }
    vmPrefsCoordinator.subscribe((snapshot) => {
        if (snapshot?.type !== 'vm' || !snapshot?.prefs) {
            return;
        }
        if (folderReq) folderReq.primed = false;
        const previousPrefs = lastAppliedRuntimePrefs;
        folderTypePrefs = applyVmPinnedFolderPrefsOverride(utils.normalizePrefs(snapshot.prefs));
        applyRuntimePrefs(folderTypePrefs);
        const rulesChanged = snapshot.pending !== true && !vmFullRenderPending && renderedVmRuleSignature
            && renderedVmRuleSignature !== utils.getMembershipSignature({ type: 'vm', rules: folderTypePrefs.autoRules });
        if (previousPrefs && (
            rulesChanged || previousPrefs.hideEmptyFolders !== folderTypePrefs.hideEmptyFolders
            || previousPrefs.groupUnassignedItems !== folderTypePrefs.groupUnassignedItems
            || ['running', 'stopped'].some(key => previousPrefs.badges?.[key] !== folderTypePrefs.badges?.[key])
        )) {
            if (folderTypePrefs.groupUnassignedItems !== true) vmUnassignedGroup?.clear({ resetExpansion: true });
            queueLoadlistRefresh();
        }
    });
};
bindVmRuntimePreferenceSync();
window.getVmRuntimePerfTelemetrySnapshot = () => {
    if (!vmPerfTelemetry || typeof vmPerfTelemetry.snapshot !== 'function') {
        return {};
    }
    return vmPerfTelemetry.snapshot();
};
window.getVmHostAdapterSnapshot = () => vmHostAdapter?.getSnapshot?.() || null;
window.getVmRuntimePerformancePolicySnapshot = () => ({
    ...(vmRuntimePerformanceProfile || {}),
    deferredPreviewQueue: vmDeferredPreviewController.snapshot()
});
window.getVmRuntimeStateSnapshot = () => vmRuntimeStateStore.getState();

function buildVmFolderReq() {
    // Native reload owns the next commit of configuration, runtime data, and its token.
    const generation = ++vmRuntimeRequestGeneration;
    vmFullRenderPending = true;
    const ready = window.FolderViewPlusFoundationModules?.editorSave?.ready;
    const bundle = { requests: [], snapshot: null, generation, ready, primed: false };
    const invalidatePrime = () => { bundle.primed = false; };
    const createVmRuntimeRequest = (url, options = {}) => {
        const readVm = () => vmRuntimePageDisposed || generation !== vmRuntimeRequestGeneration
            ? null : vmRuntimeDiagnostics.createRequest(url, options);
        const request = ready ? ready.then(readVm, readVm) : readVm();
        // A settled snapshot or even a partial legacy result is no longer safe to adopt.
        Promise.resolve(request).then(invalidatePrime, invalidatePrime);
        return request;
    };
    const cacheBust = Date.now();
    const legacyFactories = [
        () => createVmRuntimeRequest('/plugins/folderview.plus/server/read.php?type=vm', {
            source: 'folders',
            label: 'VM folder definitions'
        }),
        () => createVmRuntimeRequest('/plugins/folderview.plus/server/read_order.php?type=vm', {
            source: 'folder-order',
            label: 'VM folder order'
        }),
        () => createVmRuntimeRequest('/plugins/folderview.plus/server/read_info.php?type=vm', {
            source: 'runtime-info',
            label: 'VM runtime info'
        }),
        () => createVmRuntimeRequest('/plugins/folderview.plus/server/read_unraid_order.php?type=vm', {
            source: 'host-order',
            label: 'VM host order'
        }),
        () => createVmRuntimeRequest(`/plugins/folderview.plus/server/prefs.php?type=vm&_=${cacheBust}`, {
            source: 'prefs',
            label: 'VM preferences',
            allowFallback: true,
            fallbackValue: JSON.stringify({ ok: false, prefs: {} })
        })
    ];
    if (!runtimeSnapshotApi || typeof runtimeSnapshotApi.createProjectedBundle !== 'function') {
        bundle.requests = legacyFactories.map((factory) => factory());
        return bundle;
    }
    const snapshotRequest = createVmRuntimeRequest(runtimeSnapshotApi.buildUrl('vm', 'full', {
        cacheBust, vmPage: true
    }), {
        source: 'runtime-snapshot-full',
        label: 'VM runtime snapshot'
    });
    bundle.requests = runtimeSnapshotApi.createProjectedBundle(
        snapshotRequest,
        ['folders', 'order', 'runtime', 'unraidOrder', 'prefsResponse'],
        {
            objects: true,
            onSnapshot: ({ snapshotToken, revisions }) => {
                bundle.snapshot = { snapshotToken, revisions };
            },
            fallbackFactories: legacyFactories
        }
    );
    // A replacement native request can abandon a projection before createFolders awaits it.
    // Observe failures here without consuming the renderer's rejection.
    for (const request of bundle.requests) request.catch(invalidatePrime);
    return bundle;
}

// Prime requests for environments where loadlist isn't called first.
folderReq = buildVmFolderReq();
folderReq.primed = true;
markVmFatalBannerStep('VM request bundle primed');

// Each native list request owns one bundle, even when the host bypasses loadlist.
const beginVmNativeLoad = (explicit = false) => {
    vmUnassignedGroup?.preserveFocus?.();
    vmUnassignedGroup?.clear();
    vmUnassignedNames.clear();
    const reuse = folderReq?.primed && !explicit && !loadedFolder && !vmNativeListRequest && !vmRenderingBundle
        && vmFullRenderPending && folderReq.generation === vmRuntimeRequestGeneration
        && folderReq.ready === window.FolderViewPlusFoundationModules?.editorSave?.ready;
    loadedFolder = false;
    if (!reuse) folderReq = buildVmFolderReq();
    folderReq.primed = false;
    folderReq.awaitingNative = true;
    vmNativeListRequest?.abort();
};

// Route the Unraid host lifecycle through the same adapter contract as Docker.
vmHostAdapter.wrapHook('loadlist', ({ args, invokeOriginal }) => {
    if (vmRuntimePageDisposed) return;
    beginVmNativeLoad(args.length > 0);
    if (typeof window.loadlist_original === 'function') {
        return invokeOriginal(...args);
    } else {
        reportVmDegradedRuntimeState('VM host loadlist hook was unavailable when the runtime tried to refresh.', {
            phase: 'loadlist',
            category: 'host-hook-missing',
            detailLabel: 'Missing host hooks',
            details: ['window.loadlist_original was not callable during a VM runtime refresh.']
        });
    }
    return undefined;
}, {
    legacyAlias: 'loadlist_original',
    onCapture: () => markVmFatalBannerStep('VM loadlist hook captured'),
    onMissing: () => reportVmDegradedRuntimeState('VM host loadlist hook was unavailable during bootstrap.', {
        phase: 'hook-install',
        category: 'host-hook-missing',
        detailLabel: 'Missing host hooks',
        details: ['window.loadlist was not a function when FolderView Plus initialized.']
    }),
    onWrapped: () => markVmFatalBannerStep('VM loadlist hook wrapped'),
    onInvoke: () => recordVmFatalBannerAction('VM host loadlist invoked')
});
if (vmUnassignedGroup && typeof window.LockButton === 'function') {
    // Native sorting submits current row order, so restore it before giving control to Unraid.
    vmHostAdapter.wrapHook('LockButton', ({ invokeOriginal }) => {
        if (folderTypePrefs.groupUnassignedItems !== true) return invokeOriginal();
        vmUnassignedGroup.clear();
        const result = invokeOriginal();
        renderVmUnassignedGroup();
        applyVmFocusedFolderState();
        return result;
    });
}
vmLifecycleApi.bind();
markVmFatalBannerStep('VM lifecycle dispatch and context hooks ready');

const PINNED_FOLDER_CHANGE_STORAGE_KEY = 'fv.folderviewplus.pinnedFolders.changed.v1';
const PINNED_FOLDER_CHANGE_EVENT = 'fvplus:pinned-folders-changed';
const applyVmSettingsPinSyncPayload = (payload) => {
    if (!payload || payload.type !== 'vm') {
        return;
    }
    clearVmPinnedFolderIdsOverride();
    queueLoadlistRefresh();
};
const bindVmSettingsPinSyncListener = () => {
    window.addEventListener('storage', (event) => {
        if (event.key !== PINNED_FOLDER_CHANGE_STORAGE_KEY || !event.newValue) {
            return;
        }
        let payload = null;
        try {
            payload = JSON.parse(event.newValue);
        } catch (_error) {
            return;
        }
        applyVmSettingsPinSyncPayload(payload);
    });
    window.addEventListener(PINNED_FOLDER_CHANGE_EVENT, (event) => {
        applyVmSettingsPinSyncPayload(event.detail || null);
    });
};
bindVmSettingsPinSyncListener();

function ensureVmQuickFinder() {
    vmQuickFinderApi ||= vmQuickFinderAdapter.createApi({
        window, document, type: 'vm', hostAdapter: vmHostAdapter,
        getFolders: () => globalFolders, getRuntime: () => vmRuntimeInfoByName,
        getVmState: (entry) => getVmRuntimeStateMeta(entry).key,
        clearFocus: () => toggleVmFolderFocus(vmFocusedFolderId),
        revealHidden: (item) => item.kind === 'item' && vmUnassignedGroup?.reveal(findVmRuntimeRowsByName(item.id).get(0)),
        expand: dropDownButton, edit: editFolder, focus: toggleVmFolderFocus
    });
    vmQuickFinderApi.mount();
}
const createFolderBtn = () => {
    recordVmFatalBannerAction('VM Add Folder clicked');
    clearFolderEditorPrefill();
    location.href = buildVmFolderEditorUrl();
};
window.addVMFolderContext = addVMFolderContext;
window.dropDownButton = dropDownButton;
window.editFolder = editFolder;
window.createFolderBtn = createFolderBtn;
bindVmFolderRowActions(); ensureVmQuickFinder();


vmLifecycleApi.bindPageFilter((options, originalOptions, jqXHR) => {
    if (vmRuntimePageDisposed) return;
    if (options.url === '/plugins/dynamix.vm.manager/include/VMajax.php'
        || options.url === '/plugins/dynamix.vm.manager/include/UserPrefs.php') folderReq.primed = false;
    if (options.url === "/plugins/dynamix.vm.manager/include/UserPrefs.php") {
        const data = new URLSearchParams(options.data);
        const serializedNames = data.get('names');
        if (serializedNames === null) return;
        // The host concatenates every anchor's text in each name cell, including both anchors of a Plus folder.
        const nameCells = $('#kvm_list').children().find('td.vm-name').get();
        const sourceNames = nameCells.map((cell) => $(cell).find('a').text());
        const sourceOrder = sourceNames.join(';');
        if (serializedNames !== sourceOrder && serializedNames !== `${sourceOrder};`) return;
        // Folder labels may contain semicolons. Replace them before sending Unraid's delimited payload.
        const names = nameCells.map((cell, index) => {
            const folderToken = cell.parentElement?.classList.contains('folder') && cell.querySelector('.folder-appname-id');
            return folderToken ? folderToken.textContent : sourceNames[index];
        });
        data.set('names', names.join(';') + (nameCells.length && serializedNames.endsWith(';') ? ';' : ''));
        data.set('index', names.map((_, index) => `${index};`).join(''));
        options.data = data.toString();
        $('.unhide').show();
    } else if (options.url === "/plugins/dynamix.vm.manager/include/VMMachines.php") {
        if (!folderReq.awaitingNative) beginVmNativeLoad();
        const bundle = folderReq;
        bundle.awaitingNative = false;
        vmNativeListRequest = jqXHR;
        jqXHR.promise().then(() => {
            if (vmRuntimePageDisposed || bundle !== folderReq || loadedFolder) return;
            vmLifecycleApi.bind();
            queueCreateFoldersRender();
            $('div.spinner.fixed').hide();
            loadedFolder = true;
        }, () => {
            if (bundle === folderReq) vmFullRenderPending = false;
        });
        jqXHR.always(() => {
            if (vmNativeListRequest === jqXHR) vmNativeListRequest = null;
        });
    }
});

window.FolderViewPlusFoundationModules?.runtimeDebugDownload?.bind('vm');

window.addEventListener('pagehide', function releaseVmPage(event) {
    if (event?.persisted) return;
    window.removeEventListener('pagehide', releaseVmPage);
    vmRuntimePageDisposed = true;
    vmLifecycleApi?.dispose?.();
    vmNativeListRequest?.abort();
    vmUnassignedGroup?.clear({ resetFocus: true });
    window.clearTimeout(vmFolderActionRefreshTimer);
    vmQuickFinderApi?.dispose();
    vmLiveRefreshController.dispose();
    clearTimeout(queuedLoadlistTimer);
    clearTimeout(vmRuntimeWidthReflowTimer);
    clearTimeout(vmZebraRefreshTimer);
    vmFolderRowActionsController.destroy();
    vmNativeDetailRowObserver?.disconnect?.();
    vmNativeDetailRowObserver = vmNativeDetailRowObserverHost = null;
    if (vmNativeToggleClickHost instanceof HTMLTableElement) {
        vmNativeToggleClickHost.removeEventListener('click', handleVmNativeToggleClick, true);
        vmNativeToggleClickHost = vmLastNativeDetailRequest.row = null;
    }
    vmDeferredPreviewController.destroy();
    runtimeHostAdapters?.release?.('vm', { window, restoreHooks: true });
});
