const surfaceT = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
const utils = window.FolderViewPlusUtils || null;
const EXPORT_BASENAME = 'FolderView Plus Export';
const REQUEST_TOKEN_STORAGE_KEY = 'fv.request.token';
const requestClient = window.FolderViewPlusRequest || null;
const runtimePerformanceTelemetryModule = window.FolderViewPlusRuntimePerformanceTelemetry || null;
const settingsRuntimePerformanceTelemetry = runtimePerformanceTelemetryModule?.getOrCreate?.('settings', {
    window,
    document
}) || null;
let settingsRuntimePerformanceVisibleRecorded = false;
settingsRuntimePerformanceTelemetry?.begin?.('settingsBootstrap');
const runtimeSnapshotApi = window.FolderViewPlusRuntimeSnapshot || null;
const prefsStoreModule = window.FolderViewPlusPrefsStore || null;
const dashboardLayoutStateStore = prefsStoreModule?.getDefaultDashboardLayoutStateStore?.({ window }) || null;
const themeResolver = window.FolderViewPlusThemeResolver || null, translateSettingsText = (key, fallback, ...params) => window.FolderViewPlusI18n?.t?.(key, fallback, ...params) || String(fallback || key).replace(/\$(\d+)/g, (match, index) => String(params[Number(index) - 1] ?? match));
const compareLocalizedText = (left, right, options = {}) => (
    window.FolderViewPlusI18n?.compare?.(left, right, options)
    ?? String(left ?? '').localeCompare(String(right ?? ''), undefined, options)
);
const resolveThemeCompatibilityMode = (value) => {
    if (themeResolver && typeof themeResolver.normalizeThemeCompatibilityMode === 'function') {
        return themeResolver.normalizeThemeCompatibilityMode(value);
    }
    if (utils && typeof utils.normalizeThemeCompatibilityMode === 'function') {
        return utils.normalizeThemeCompatibilityMode(value);
    }
    const normalized = String(value || '').trim().toLowerCase();
    return ['auto', 'host', 'safe', 'highcontrast'].includes(normalized) ? normalized : 'auto';
};
const resolveThemeModeWeight = (value) => {
    if (themeResolver && typeof themeResolver.getThemeCompatibilityModeWeight === 'function') {
        return themeResolver.getThemeCompatibilityModeWeight(value);
    }
    const normalized = resolveThemeCompatibilityMode(value);
    return Number({
        host: 0,
        auto: 1,
        safe: 2,
        highcontrast: 3
    }[normalized] ?? 1);
};
const buildThemeResolverSnapshot = (modeInput = null, options = {}) => (
    themeResolver && typeof themeResolver.buildResolvedThemeSnapshot === 'function'
        ? themeResolver.buildResolvedThemeSnapshot(modeInput, options)
        : { requestedMode: 'auto', appliedMode: 'auto', classification: 'mixed', autoHealed: false, contrastChecks: [], statusChecks: {}, tokens: {}, adjustments: [], warnings: [] }
);
const applyThemeResolverTokens = (reason = 'runtime', options = {}) => (
    themeResolver && typeof themeResolver.applyResolvedThemeTokens === 'function'
        ? themeResolver.applyResolvedThemeTokens(reason, options)
        : buildThemeResolverSnapshot(options.modeInput ?? null, options)
);
const configureThemeResolverRuntimeApi = (options = {}) => {
    if (themeResolver && typeof themeResolver.configureRuntime === 'function') {
        themeResolver.configureRuntime(options);
    }
};
const settingsChrome = window.FolderViewPlusSettingsChrome || null;
const dirtyTracker = window.FolderViewPlusDirtyTracker || null;
const settingsRegistry = window.FolderViewPlusSettingsRegistry || null;
const viewSettingsModule = window.FolderViewPlusViewSettings || null;
const settingsSearchModule = window.FolderViewPlusFoundationModules?.settingsSearch || null;
const ruleTemplatesModule = window.FolderViewPlusFoundationModules?.ruleTemplates || null;
const rulesWorkspaceModule = window.FolderViewPlusFoundationModules?.rulesWorkspace;
const viewSettingsChangeController = viewSettingsModule?.createChangeController?.({ registry: settingsRegistry })?.start?.() || null;
const resolveViewSettingsChange = (handler, type, key, value, fallback) => (
    viewSettingsChangeController?.resolve?.(handler, type, key, value, fallback) || null
);
const settingsMetadata = window.FolderViewPlusSettingsMetadata || null;
const settingsTableModule = window.FolderViewPlusSettingsTable || null;
const settingsActionSupportModule = window.FolderViewPlusSettingsActionSupport || null;
const rowDetailsModule = window.FolderViewPlusRowDetails || null;
const settingsHealthModule = window.FolderViewPlusSettingsHealth || null;
const settingsWorkspacesModule = window.FolderViewPlusSettingsWorkspaces || null;
const folderSettingsTransferModule = window.FolderViewPlusFolderSettingsTransfer || null;
const themeWorkspaceModule = window.FolderViewPlusThemeWorkspace || null;
const settingsTreeModule = window.FolderViewPlusSettingsTree || null;
const treeIntegrityModule = window.FolderViewPlusTreeIntegrity || null;
const mobileReorderModule = window.FolderViewPlusMobileReorder || null;
const settingsLoader = window.FolderViewPlusSettingsLoader;
const deferredBulk = settingsLoader?.hasFeature?.('bulk') === true;
const deferredWizard = settingsLoader?.hasFeature?.('wizard') === true;
const settingsRuntimeActionsModule = window.FolderViewPlusSettingsRuntimeActions || null;
const fatalBanner = window.FolderViewPlusFatalBanner || null;
const markFatalBannerStep = (step) => {
    if (fatalBanner && typeof fatalBanner.markStep === 'function') {
        fatalBanner.markStep(step);
    }
};
const recordFatalBannerRequest = (entry = {}) => {
    if (fatalBanner && typeof fatalBanner.recordRequest === 'function') {
        fatalBanner.recordRequest(entry);
    }
};
const setFatalBannerPrefsStatus = (patch = {}) => {
    if (fatalBanner && typeof fatalBanner.setPrefsStatus === 'function') {
        fatalBanner.setPrefsStatus(patch);
    }
};
const setFatalBannerEnvironment = (patch = {}) => {
    if (fatalBanner && typeof fatalBanner.setEnvironment === 'function') {
        fatalBanner.setEnvironment(patch);
    }
};
const setFatalBannerPhase = (phase) => {
    if (fatalBanner && typeof fatalBanner.setPhase === 'function') {
        fatalBanner.setPhase(phase);
    }
};
const recordFatalBannerAction = (action) => {
    if (fatalBanner && typeof fatalBanner.recordAction === 'function') {
        fatalBanner.recordAction(action);
    }
};
const reportFatalBannerDegradedState = (error, options = {}) => {
    if (fatalBanner && typeof fatalBanner.reportDegradedState === 'function') {
        fatalBanner.reportDegradedState(error, options);
    }
};
const clearFatalBannerResolvedState = () => {
    if (fatalBanner && typeof fatalBanner.clearResolvedIssue === 'function') {
        fatalBanner.clearResolvedIssue();
    }
};
const markSettingsBootstrapState = (patch = {}) => {
    const cleanPatch = {};
    if (patch && typeof patch === 'object') {
        for (const [key, value] of Object.entries(patch)) {
            if (value !== undefined) {
                cleanPatch[key] = value;
            }
        }
    }
    if (typeof window.FolderViewPlusMarkSettingsBootstrapState === 'function') {
        window.FolderViewPlusMarkSettingsBootstrapState(cleanPatch);
    } else {
        window.FolderViewPlusSettingsBootstrapState = {
            ...(window.FolderViewPlusSettingsBootstrapState || {}),
            ...cleanPatch,
            lastUpdatedAt: new Date().toISOString()
        };
    }
};
const trimFatalBannerDiagnosticString = (value) => String(value ?? '').trim();
const extractFatalBannerTraceId = (error) => {
    const direct = trimFatalBannerDiagnosticString(error?.traceId);
    if (direct) {
        return direct;
    }
    const message = trimFatalBannerDiagnosticString(error?.message || error);
    const match = message.match(/\(trace:\s*([^)]+)\)/i);
    return match ? trimFatalBannerDiagnosticString(match[1]) : '';
};
const extractFatalBannerStatus = (error) => {
    const direct = Number(error?.jqXHR?.status || error?.status || 0);
    if (Number.isFinite(direct) && direct > 0) {
        return String(direct);
    }
    const message = trimFatalBannerDiagnosticString(error?.message || error);
    const match = message.match(/\bHTTP\s+(\d{3})\b/i);
    return match ? trimFatalBannerDiagnosticString(match[1]) : '';
};
const extractFatalBannerResponseSnippet = (error) => {
    const responseText = trimFatalBannerDiagnosticString(error?.jqXHR?.responseText || error?.responseText || '');
    if (!responseText) {
        return '';
    }
    const normalized = responseText.replace(/\s+/g, ' ').trim();
    if (!normalized) {
        return '';
    }
    return normalized.length > 180 ? `${normalized.slice(0, 177)}...` : normalized;
};
const inferFatalBannerCategory = (error, fallbackCategory = 'runtime-failed') => {
    if (fatalBanner && typeof fatalBanner.classifyError === 'function') {
        return fatalBanner.classifyError(error, fallbackCategory);
    }
    const message = trimFatalBannerDiagnosticString(error?.message || error).toLowerCase();
    if (!message) {
        return fallbackCategory;
    }
    if (message.includes('missing modules') || message.includes('module did not load')) {
        return 'missing-module';
    }
    if (message.includes('invalid json response') || message.includes('unexpected json response type')) {
        return 'invalid-response';
    }
    if (message.includes('json response') && message.includes('empty')) {
        return 'invalid-response';
    }
    if (message.includes('request failed for ')) {
        return 'request-failed';
    }
    if (message.includes('prefs')) {
        return 'prefs-corrupt';
    }
    if (message.includes('render')) {
        return 'render-failed';
    }
    return fallbackCategory;
};
const annotateFatalBannerError = (error, {
    phase = '',
    category = '',
    action = ''
} = {}) => {
    if (!error || typeof error !== 'object') {
        return error;
    }
    if (phase && !error.fvplusPhase) {
        error.fvplusPhase = phase;
    }
    if (category && !error.fvplusCategory) {
        error.fvplusCategory = category;
    }
    if (action && !error.fvplusAction) {
        error.fvplusAction = action;
    }
    return error;
};
const withFatalBannerPhase = async ({
    phase = '',
    step = '',
    action = '',
    category = 'runtime-failed'
} = {}, callback) => {
    if (phase) {
        setFatalBannerPhase(phase);
    }
    if (step) {
        markFatalBannerStep(step);
    }
    if (action) {
        recordFatalBannerAction(action);
    }
    markSettingsBootstrapState({
        lastPhase: phase || undefined,
        lastStep: step || undefined,
        lastAction: action || undefined
    });
    try {
        return await callback();
    } catch (error) {
        throw annotateFatalBannerError(error, { phase, category, action });
    }
};
setFatalBannerEnvironment({
    page: 'Settings',
    url: window.location?.href || '',
    userAgent: window.navigator?.userAgent || ''
});
setFatalBannerPhase('module-load');
recordFatalBannerAction('Load Settings runtime');
markFatalBannerStep('Loaded settings runtime');
markSettingsBootstrapState({
    runtimeLoaded: true,
    ready: false,
    failed: false,
    lastPhase: 'module-load',
    lastAction: 'Load Settings runtime',
    lastStep: 'Loaded settings runtime'
});
const renderBootstrapDependencyBanner = (missingModules) => {
    if (fatalBanner && typeof fatalBanner.reportMissingModules === 'function') {
        fatalBanner.reportMissingModules(missingModules, {
            context: 'Settings',
            hostSelector: '#fv-settings-root',
            code: 'FVPLUS-SET-BOOT-001',
            phase: 'module-load'
        });
        return;
    }
};

const bootstrapMissingModules = [];
const checkSettingsDependency = (name, missing, missingDetail = '', readyDetail = '') => {
    if (missing) bootstrapMissingModules.push(name);
    if (fatalBanner && typeof fatalBanner.setModuleStatus === 'function') {
        fatalBanner.setModuleStatus(name, missing ? 'missing' : 'ok', missing ? missingDetail : readyDetail);
    }
};
checkSettingsDependency(
    'folderviewplus.utils.js',
    typeof utils?.normalizePrefs !== 'function' || typeof utils.resolveBrowserStorage !== 'function',
    'settings utilities unavailable', 'settings utilities ready'
);
checkSettingsDependency(
    'folderviewplus.request.js',
    !requestClient || typeof requestClient.getJson !== 'function' || typeof requestClient.postJson !== 'function',
    'request client unavailable', 'request client ready'
);
checkSettingsDependency(
    'folderviewplus.runtime-snapshot.js',
    !runtimeSnapshotApi || typeof runtimeSnapshotApi.buildUrl !== 'function' || typeof runtimeSnapshotApi.parsePayload !== 'function',
    'runtime snapshot client unavailable', 'runtime snapshot client ready'
);
checkSettingsDependency(
    'folderviewplus.theme-resolver.js',
    window.FolderViewPlusThemeResolverModuleLoaded !== true || !themeResolver,
    'theme resolver unavailable', 'theme resolver ready'
);
checkSettingsDependency(
    'folderviewplus.chrome.js',
    !settingsChrome || typeof settingsChrome.getTopbarHtml !== 'function',
    'settings chrome exports unavailable', 'settings chrome ready'
);
checkSettingsDependency(
    'folderviewplus.dirty.js',
    !dirtyTracker
    || typeof dirtyTracker.getTrackedInputs !== 'function'
    || typeof dirtyTracker.captureBaseline !== 'function',
    'dirty tracking exports unavailable', 'dirty tracking ready'
);
checkSettingsDependency(
    'folderviewplus.membership.js',
    typeof window.FolderViewPlusFoundationModules?.runtimeMemberModel?.vmRuntimeStateKind !== 'function'
    || typeof window.FolderViewPlusFoundationModules?.runtimeMemberModel?.dockerRuntimeStateMeta !== 'function'
    || typeof window.FolderViewPlusFoundationModules?.legacyMembership?.build !== 'function',
    'membership helpers unavailable', 'membership helpers ready'
);
checkSettingsDependency('folderviewplus.runtime-parity.js', window.FolderViewPlusRuntimeParityModuleLoaded !== true);
checkSettingsDependency(
    'folderviewplus.settings-registry.js',
    !settingsRegistry || typeof settingsRegistry.resolveChange !== 'function' || !Array.isArray(settingsRegistry.definitions),
    'Filter/View registry unavailable', `${settingsRegistry?.definitions?.length} settings registered`
);
checkSettingsDependency(
    'folderviewplus.view-settings.js',
    !viewSettingsModule || typeof viewSettingsModule.createUiStateStore !== 'function' || !viewSettingsChangeController,
    'view settings controller unavailable', 'view settings lifecycle ready'
);
checkSettingsDependency(
    'folderviewplus.settings-metadata.js',
    !settingsMetadata || !settingsMetadata.SETTINGS_TABLE_COLUMN_SCHEMA_BY_TYPE,
    'column schema unavailable', 'column schema loaded'
);
checkSettingsDependency('folderviewplus.settings-sections.js', window.FolderViewPlusSettingsSectionsModuleLoaded !== true);
checkSettingsDependency(
    'folderviewplus.settings-search.js',
    !settingsSearchModule || typeof settingsSearchModule.createApi !== 'function',
    'settings search controller unavailable', 'settings search controller ready'
);
checkSettingsDependency(
    'folderviewplus.settings-table.js',
    !settingsTableModule || ![
        'normalizeSettingsTableColumnWidthPreset', 'normalizeSettingsTablePreset', 'buildPresetColumnVisibilityForType', 'reconcileFolderRows',
        'buildDefaultColumnWidthsForType', 'normalizeColumnVisibilityForType', 'normalizeSingleColumnWidth', 'buildEffectiveSettingsTableWidths'
    ].every((name) => typeof settingsTableModule[name] === 'function') || ![
        'TABLE_COLUMN_SELECTOR_MAP', 'SETTINGS_TABLE_WIDTH_PRESET_VALUES',
        'TABLE_COLUMN_RESIZE_CONFIG_BY_TYPE', 'TABLE_COLUMN_RESIZE_KEYS_BY_TYPE'
    ].every((name) => settingsTableModule[name] && typeof settingsTableModule[name] === 'object'),
    'settings table helpers unavailable', 'settings table helpers loaded'
);
checkSettingsDependency('folderviewplus.setup-assistant.js', window.FolderViewPlusSetupAssistantSupportModuleLoaded !== true);
checkSettingsDependency('folderviewplus.smart-detect-config.js', window.FolderViewPlusSmartDetectConfigModuleLoaded !== true);
checkSettingsDependency('folderviewplus.starter-templates.js', window.FolderViewPlusStarterTemplatesModuleLoaded !== true);
checkSettingsDependency(
    'folderviewplus.diagnostics-view-model.js',
    window.FolderViewPlusDiagnosticsViewModelModuleLoaded !== true
    || typeof window.FolderViewPlusDiagnosticsViewModel?.buildDiagnosticsViewModel !== 'function',
    'diagnostics view model unavailable', 'diagnostics view model ready'
);
checkSettingsDependency(
    'folderviewplus.diagnostics-view.js',
    window.FolderViewPlusDiagnosticsViewModuleLoaded !== true
    || typeof window.FolderViewPlusDiagnosticsView?.createApi !== 'function',
    'diagnostics renderer unavailable', 'diagnostics renderer ready'
);
checkSettingsDependency('folderviewplus.activity-diagnostics.js', window.FolderViewPlusDiagnosticsModuleLoaded !== true);
checkSettingsDependency('folderviewplus.folder-editor.js', window.FolderViewPlusFolderEditorModuleLoaded !== true);
checkSettingsDependency(
    'folderviewplus.row-details.js',
    !rowDetailsModule || window.FolderViewPlusRowDetailsModuleLoaded !== true || typeof rowDetailsModule.createApi !== 'function',
    'row detail api unavailable', 'row detail api ready'
);
checkSettingsDependency(
    'folderviewplus.settings-health.js',
    !settingsHealthModule || window.FolderViewPlusSettingsHealthModuleLoaded !== true || ![
        'createApi', 'applyHealthProfilePreset', 'syncHealthSummaryVisibility', 'classifyDockerFolderHealth'
    ].every((name) => typeof settingsHealthModule[name] === 'function') || !settingsHealthModule.HEALTH_PROFILE_PRESETS,
    'settings health api unavailable', 'settings health api ready'
);
checkSettingsDependency(
    'folderviewplus.settings-workspaces.js',
    !settingsWorkspacesModule || window.FolderViewPlusSettingsWorkspacesModuleLoaded !== true || typeof settingsWorkspacesModule.createApi !== 'function',
    'settings workspace api unavailable', 'settings workspace api ready'
);
checkSettingsDependency(
    'folder.settings-transfer.js',
    !folderSettingsTransferModule || window.FolderViewPlusFolderSettingsTransferModuleLoaded !== true || typeof folderSettingsTransferModule.createApi !== 'function',
    'folder settings transfer api unavailable', 'folder settings transfer api ready'
);
checkSettingsDependency(
    'folderviewplus.theme-workspace.js',
    !themeWorkspaceModule || window.FolderViewPlusThemeWorkspaceModuleLoaded !== true || typeof themeWorkspaceModule.createApi !== 'function',
    'theme workspace api unavailable', 'theme workspace api ready'
);
checkSettingsDependency(
    'folderviewplus.settings-tree.js',
    !settingsTreeModule || window.FolderViewPlusSettingsTreeModuleLoaded !== true,
    'settings tree helpers unavailable', 'settings tree helpers ready'
);
checkSettingsDependency(
    'folderviewplus.tree-integrity.js',
    !treeIntegrityModule || window.FolderViewPlusTreeIntegrityModuleLoaded !== true || typeof treeIntegrityModule.createApi !== 'function',
    'tree integrity api unavailable', 'tree integrity api ready'
);
checkSettingsDependency(
    'folderviewplus.mobile-reorder.js',
    !mobileReorderModule || window.FolderViewPlusMobileReorderModuleLoaded !== true || typeof mobileReorderModule.createApi !== 'function',
    'mobile reorder api unavailable', 'mobile reorder api ready'
);
const checkBulkDependencies = (checkSettingsDependency) => {
    const bulkAssignmentSharedModule = window.FolderViewPlusBulkAssignmentShared || null;
    const bulkAssignmentModule = window.FolderViewPlusBulkAssignment || null;
    checkSettingsDependency(
        'folderviewplus.bulk-assignment.shared.js',
        !bulkAssignmentSharedModule || window.FolderViewPlusBulkAssignmentSharedModuleLoaded !== true || typeof bulkAssignmentSharedModule.createApi !== 'function',
        'bulk assignment shared api unavailable', 'bulk assignment shared api ready'
    );
    checkSettingsDependency(
        'folderviewplus.bulk-assignment.js',
        !bulkAssignmentModule || window.FolderViewPlusBulkAssignmentModuleLoaded !== true || typeof bulkAssignmentModule.createApi !== 'function',
        'bulk assignment api unavailable', 'bulk assignment api ready'
    );
    checkSettingsDependency(
        'folderviewplus.bulk-assignment.view.js',
        window.FolderViewPlusBulkAssignmentViewModuleLoaded !== true || typeof window.FolderViewPlusBulkAssignmentView?.createApi !== 'function',
        'bulk move view unavailable', 'bulk move view ready'
    );
};
if (!deferredBulk) checkBulkDependencies(checkSettingsDependency);
checkSettingsDependency(
    'folderviewplus.runtime-actions.js',
    !settingsRuntimeActionsModule || window.FolderViewPlusSettingsRuntimeActionsModuleLoaded !== true || typeof settingsRuntimeActionsModule.createApi !== 'function',
    'settings runtime action api unavailable', 'settings runtime action api ready'
);
checkSettingsDependency(
    'folderviewplus.wizard-persistence.js',
    typeof window.FolderViewPlusFoundationModules?.wizardPersistence?.createApi !== 'function',
    'wizard persistence api unavailable', 'wizard persistence api ready'
);
checkSettingsDependency(
    'folderviewplus.prefs-store.js',
    !prefsStoreModule
    || window.FolderViewPlusPrefsStoreModuleLoaded !== true
    || typeof prefsStoreModule.getDefaultCoordinator !== 'function'
);
const checkWizardDependencies = (checkSettingsDependency) => {
    checkSettingsDependency('folderviewplus.wizard-smart-detect.js', window.FolderViewPlusWizardSmartDetectModuleLoaded !== true);
    checkSettingsDependency(
        'folderviewplus.wizard-review.js',
        typeof window.FolderViewPlusFoundationModules?.wizardReview?.createApi !== 'function',
        'wizard review api unavailable', 'wizard review api ready'
    );
    checkSettingsDependency('folderviewplus.wizard.js', window.FolderViewPlusWizardModuleLoaded !== true);
};
if (!deferredWizard) checkWizardDependencies(checkSettingsDependency);
checkSettingsDependency('folderviewplus.import.js', window.FolderViewPlusImportModuleLoaded !== true);
checkSettingsDependency(
    'folderviewplus.actions-support.js',
    !settingsActionSupportModule
    || window.FolderViewPlusSettingsActionSupportModuleLoaded !== true
    || typeof settingsActionSupportModule.createSupportActions !== 'function'
    || typeof settingsActionSupportModule.registerActions !== 'function',
    'support action exports unavailable', 'support actions ready'
);
if (bootstrapMissingModules.length > 0) {
    renderBootstrapDependencyBanner(bootstrapMissingModules);
    const error = new Error(`FolderView Plus bootstrap failed. Missing modules: ${bootstrapMissingModules.join(', ')}`);
    error.fvplusBannerShown = true;
    error.fvplusPhase = 'module-load';
    error.fvplusCategory = 'missing-module';
    throw error;
}
setFatalBannerPhase('bootstrap-state');
recordFatalBannerAction('Validated required Settings modules');
markFatalBannerStep('Validated required settings modules');

const settingsBrowserStorage = utils.resolveBrowserStorage(undefined, window),
    settingsStorageWriter = settingsBrowserStorage && typeof utils.createBatchedStorageWriter === 'function'
    ? utils.createBatchedStorageWriter(settingsBrowserStorage, {
        defaultDelayMs: 80,
        idleTimeoutMs: 900
    })
    : null;
const writeSettingsStorage = (key, value, options = {}) => {
    const safeKey = String(key || '').trim();
    if (!safeKey) {
        return;
    }
    try {
        if (settingsStorageWriter && typeof settingsStorageWriter.setItem === 'function') {
            settingsStorageWriter.setItem(safeKey, String(value ?? ''), options);
            return;
        }
        localStorage.setItem(safeKey, String(value ?? ''));
    } catch (_error) {
        // Best effort only.
    }
};
const removeSettingsStorage = (key, options = {}) => {
    const safeKey = String(key || '').trim();
    if (!safeKey) {
        return;
    }
    try {
        if (settingsStorageWriter && typeof settingsStorageWriter.removeItem === 'function') {
            settingsStorageWriter.removeItem(safeKey, options);
            return;
        }
        localStorage.removeItem(safeKey);
    } catch (_error) {
        // Best effort only.
    }
};
const REMOVED_SETTINGS_STORAGE_KEYS = Object.freeze([
    'fv.native.organizer.status.v1'
]);
for (const storageKey of REMOVED_SETTINGS_STORAGE_KEYS) {
    removeSettingsStorage(storageKey, { delayMs: 0 });
}

const folderSnapshotsByType = {
    docker: { folders: {}, revision: null, sequence: 0 },
    vm: { folders: {}, revision: null, sequence: 0 }
};
const optimisticFoldersByType = { docker: null, vm: null };
const settingsRefreshSequence = { docker: 0, vm: 0 };
const settingsRuntimeRefreshSequence = { docker: 0, vm: 0 };
const settingsConfigAvailability = {
    docker: { unavailable: false, sequence: 0 },
    vm: { unavailable: false, sequence: 0 }
};
const isSettingsConfigurationUnavailable = (type) => settingsConfigAvailability[type]?.unavailable === true;
const settingsConfigurationUnavailableMessage = () => surfaceT(
    'settings.configuration.unavailable',
    'Saved configuration is unavailable. Open Recovery to review backups or Diagnostics for details.'
);
let pluginVersion = '0.0.0';
let prefsByType = {
    docker: utils.normalizePrefs({}),
    vm: utils.normalizePrefs({})
};
let infoByType = {
    docker: {},
    vm: {}
};
let runtimeHydrationStateByType = {
    docker: 'pending',
    vm: 'pending'
};
const backupSetHashByType = { docker: '', vm: '' };
let backupsByType = {
    docker: [],
    vm: []
};
const backupScheduleByType = { docker: {}, vm: {} };
let recoverySelectedBackupByType = {
    docker: '',
    vm: ''
};
let templatesByType = {
    docker: [],
    vm: []
};
let selectedRuleIdsByType = {
    docker: new Set(),
    vm: new Set()
};
let smartRuleSuggestionCacheByType = {
    docker: [],
    vm: []
};
let lastRulePreviewRowsByType = {
    docker: null,
    vm: null
};
let selectedTemplateIdsByType = {
    docker: new Set(),
    vm: new Set()
};
let filtersByType = {
    docker: {
        folders: '',
        rules: '',
        backups: '',
        templates: '',
        bulk: ''
    },
    vm: {
        folders: '',
        rules: '',
        backups: '',
        templates: '',
        bulk: ''
    }
};
let healthSeverityFilterByType = {
    docker: 'all',
    vm: 'all'
};
let statusFilterByType = {
    docker: 'all',
    vm: 'all'
};
let quickFolderFilterByType = {
    docker: 'all',
    vm: 'all'
};
const SETTINGS_TABLE_COLUMN_SCHEMA_BY_TYPE = settingsMetadata?.SETTINGS_TABLE_COLUMN_SCHEMA_BY_TYPE || Object.freeze({
    docker: Object.freeze([]),
    vm: Object.freeze([])
});
const SETTINGS_TABLE_COLUMN_SCHEMA_MAP_BY_TYPE = settingsMetadata?.SETTINGS_TABLE_COLUMN_SCHEMA_MAP_BY_TYPE || Object.freeze({
    docker: Object.freeze({}),
    vm: Object.freeze({})
});
const DEFAULT_COLUMN_VISIBILITY_BY_TYPE = settingsMetadata?.DEFAULT_COLUMN_VISIBILITY_BY_TYPE || Object.freeze({
    docker: Object.freeze({}),
    vm: Object.freeze({})
});
let columnVisibilityByType = {
    docker: { ...DEFAULT_COLUMN_VISIBILITY_BY_TYPE.docker },
    vm: { ...DEFAULT_COLUMN_VISIBILITY_BY_TYPE.vm }
};
let columnPresetByType = {
    docker: 'balanced',
    vm: 'balanced'
};
let settingsTableWidthPresetByType = {
    docker: { name: 'standard', actions: 'standard' },
    vm: { name: 'standard', actions: 'standard' }
};
let collapsedTreeParentsByType = {
    docker: new Set(),
    vm: new Set()
};
let statusSnapshotByType = {
    docker: {},
    vm: {}
};
let dockerUpdatesOnlyFilter = false;
let activityFeedEntries = [];
const treeMoveUndoTimersByType = {
    docker: null,
    vm: null
};
let treeMoveUndoNoticeByType = {
    docker: null,
    vm: null
};
const treeMoveHistoryByType = {
    docker: {
        undoStack: [],
        redoStack: []
    },
    vm: {
        undoStack: [],
        redoStack: []
    }
};
const treeMoveHistoryBusyByType = { docker: false, vm: false };
const TREE_MOVE_HISTORY_LIMIT = 20;
const TREE_INTEGRITY_DEPTH_WARN_LEVEL = 4;
let mobileTreeReorderModeByType = {
    docker: false,
    vm: false
};
let pendingTableRenderFrameByType = {
    docker: null,
    vm: null
};
let pendingSecondarySurfaceFrameByType = {
    docker: null,
    vm: null
};

let settingsSectionRegistrySignature = '';
let trackedSettingsInputsCache = null;
let rowLongPressByType = {
    docker: null,
    vm: null
};
let rowFocusTimersByType = {
    docker: null,
    vm: null
};
let folderTreeMoveErrorsByType = {
    docker: {},
    vm: {}
};
let folderTreeMoveErrorTimersByType = {
    docker: {},
    vm: {}
};
let importSelectionState = null;
let importDiffPagingState = {
    rows: [],
    page: 1,
    pageSize: 80
};
let backupCompareDiffPagingState = {
    rows: [],
    page: 1,
    pageSize: 120
};
const PINNED_FOLDER_CHANGE_STORAGE_KEY = 'fv.folderviewplus.pinnedFolders.changed.v1';
const PINNED_FOLDER_CHANGE_EVENT = 'fvplus:pinned-folders-changed';
let backupCompareSelectionByType = {
    docker: {
        left: '',
        right: '__current__',
        includePrefs: true
    },
    vm: {
        left: '',
        right: '__current__',
        includePrefs: true
    }
};
let selectedOperationsTemplateIdByType = {
    docker: '',
    vm: ''
};
let activeOperationsWorkspaceType = 'docker';
let activeRulesWorkspaceType = 'docker';
let activeRecoveryWorkspaceType = 'docker';

const UI_MODE_STORAGE_KEY = 'fv.settings.mode.v1';
const OPERATIONS_WORKSPACE_STORAGE_KEY = 'fv.settings.operationsWorkspace.v1';
const RULES_WORKSPACE_STORAGE_KEY = 'fv.settings.rulesWorkspace.v1';
const RECOVERY_WORKSPACE_STORAGE_KEY = 'fv.settings.recoveryWorkspace.v1';
const UPDATE_NOTES_SEEN_VERSION_STORAGE_KEY = 'fv.settings.updateNotesSeenVersion.v1';
const RUNTIME_CONFLICT_ACTIVE_STORAGE_KEY = 'fv.runtimeConflict.active.v1';
const RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY = 'fv.runtimeConflict.resolvedPending.v1';
const IMPORT_PREVIEW_FIRST_STORAGE_KEY = 'fv.import.previewFirst.v1';
const TABLE_UI_STATE_STORAGE_KEY = 'fv.settings.tableUiState.v1';
const LONG_PRESS_DELAY_MS = 560;
const IMPORT_PRESET_DEFAULT_ID = 'builtin:merge';
const UNDO_WINDOW_MS = 10000;
const ROW_FOCUS_HIGHLIGHT_MS = 2200;
const SETTINGS_TABLE_COLUMN_COUNT = Number.isFinite(Number(settingsMetadata?.SETTINGS_TABLE_COLUMN_COUNT))
    ? Number(settingsMetadata.SETTINGS_TABLE_COLUMN_COUNT)
    : 10;
const IMPORT_PRESET_BUILTINS = [
    {
        id: 'builtin:merge',
        name: 'Merge safely',
        mode: 'merge',
        dryRunOnly: false
    },
    {
        id: 'builtin:replace',
        name: 'Replace fully',
        mode: 'replace',
        dryRunOnly: false
    },
    {
        id: 'builtin:skip',
        name: 'Add new only',
        mode: 'skip',
        dryRunOnly: false
    },
    {
        id: 'builtin:dryrun',
        name: 'Dry-run merge',
        mode: 'merge',
        dryRunOnly: true
    }
];
const UPDATE_NOTES_CHANGELOG_URL = 'https://github.com/alexphillips-dev/FolderView-Plus/blob/main/folderview.plus.plg';
const SUPPORT_THREAD_URL = 'https://forums.unraid.net/topic/197631-plugin-folderview-plus/';
const settingsUiState = {
    initialized: false,
    controlsInitialized: false,
    mode: 'basic',
    query: '',
    basicSearchQuery: '',
    sections: [],
    baselineByInputId: new Map(),
    activeSectionKey: '',
    advancedTab: 'operations',
    advancedSearchByTab: {
        automation: '',
        rules: '',
        recovery: '',
        operations: '',
        diagnostics: '',
        logs: ''
    },
    searchAllAdvanced: false,
    searchDebounceTimer: null,
    wizardShown: false
};
const SETTINGS_SEARCH_ALIASES_BY_SECTION = window.FolderViewPlusSettingsSections?.SETTINGS_SEARCH_ALIASES_BY_SECTION
    || window.SETTINGS_SEARCH_ALIASES_BY_SECTION
    || {};
const advancedModuleStatusByKey = {
    docker_backups: { state: 'idle', message: '' },
    vm_backups: { state: 'idle', message: '' },
    docker_templates: { state: 'idle', message: '' },
    vm_templates: { state: 'idle', message: '' },
    change_history: { state: 'idle', message: '' }
};
const advancedOperationLockByType = {
    docker: {
        backups: false,
        templates: false,
        bulk: false,
        'rule-preview-apply': false
    },
    vm: {
        backups: false,
        templates: false,
        bulk: false,
        'rule-preview-apply': false
    }
};
const setupAssistantState = {
    version: SETUP_ASSISTANT_VERSION,
    open: false,
    force: false,
    step: 0,
    busy: false,
    applying: false,
    progressLabel: '',
    progressPercent: 0,
    route: 'new',
    mode: 'basic',
    experienceMode: 'guided',
    applySafetyMode: 'auto',
    quickPreset: 'balanced',
    profile: 'balanced',
    applyProfileDefaults: true,
    environmentPreset: 'home_lab',
    applyEnvironmentDefaults: true,
    dryRunOnly: false,
    focusModeEnabled: true,
    contrastPreference: 'auto',
    contrastTierApplied: 'normal',
    lastContrastReport: null,
    collapsedChipRows: {},
    context: null,
    importPlans: {
        docker: null,
        vm: null
    },
    templateBootstrap: {
        docker: {
            enabled: true,
            category: 'smart',
            selectedTemplateNames: [],
            autoAssignExisting: true
        },
        vm: {
            enabled: true,
            category: 'smart',
            selectedTemplateNames: [],
            autoAssignExisting: true
        }
    },
    ruleBootstrap: {
        docker: {
            enabled: false,
            suggestions: []
        },
        vm: {
            enabled: false,
            suggestions: []
        }
    },
    behavior: {
        docker: null,
        vm: null
    },
    reviewNotes: [],
    impactBaseline: null,
    suggestedRoute: 'new',
    suggestedMode: 'basic',
    suggestedQuickPreset: 'balanced',
    suggestedReason: '',
    selectedPresetId: '',
    presetDraftName: '',
    lastApplyReport: null,
    rollbackCheckpointName: '',
    draftRestored: false,
    restoredDraftSavedAt: '',
    mobileSidebarSummaryOpen: false
};
let setupAssistantLastFocusedElement = null;
let overflowGuardBound = false;
let mobileLayoutGuardBound = false;
let settingsThemeReflowBound = false;
let settingsThemeReflowUnsubscribe = null;
let settingsThemeReflowTimer = null;
let lastThemeResolverSnapshot = null;
const MOBILE_LAYOUT_BREAKPOINT_PX = 1100;
const MOBILE_LAYOUT_COARSE_BREAKPOINT_PX = 1600;

const getEffectiveThemeCompatibilityMode = () => {
    const dockerPrefs = utils.normalizePrefs(prefsByType?.docker || {});
    const vmPrefs = utils.normalizePrefs(prefsByType?.vm || {});
    const dockerMode = resolveThemeCompatibilityMode(dockerPrefs.themeCompatibilityMode);
    const vmMode = resolveThemeCompatibilityMode(vmPrefs.themeCompatibilityMode);
    return resolveThemeModeWeight(dockerMode) >= resolveThemeModeWeight(vmMode)
        ? dockerMode
        : vmMode;
};

const getViewportWidth = () => {
    const visualWidth = Number(window?.visualViewport?.width || 0);
    const innerWidth = Number(window.innerWidth || 0);
    const docWidth = Number(document?.documentElement?.clientWidth || 0);
    return [visualWidth, innerWidth, docWidth]
        .filter((value) => Number.isFinite(value) && value > 0)
        .reduce((min, value) => Math.min(min, value), Number.POSITIVE_INFINITY);
};

const isLikelyMobileUserAgent = () => (
    /android|iphone|ipod|ipad|mobile|windows phone/i.test(String(navigator?.userAgent || ''))
);

const shouldUseCompactMobileLayout = () => {
    const width = getViewportWidth();
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (Number.isFinite(width) && width > 0) {
        if (width <= MOBILE_LAYOUT_BREAKPOINT_PX) {
            return true;
        }
        if (coarsePointer && width <= MOBILE_LAYOUT_COARSE_BREAKPOINT_PX) {
            return true;
        }
    }
    return coarsePointer || isLikelyMobileUserAgent();
};

const syncCompactMobileLayoutClass = () => {
    const enabled = shouldUseCompactMobileLayout();
    const root = document.getElementById('fv-settings-root');
    if (root) {
        root.classList.toggle('fv-mobile-compact', enabled);
    }
    if (document.body) {
        document.body.classList.toggle('fv-mobile-compact', enabled);
    }
    try {
        applyColumnWidths('docker');
        applyColumnWidths('vm');
    } catch (_error) {
        console.warn('[FolderView Plus] Settings compact layout sync failed.', _error);
    }
};

const initCompactMobileLayoutGuard = () => {
    syncCompactMobileLayoutClass();
    if (mobileLayoutGuardBound) {
        return;
    }
    mobileLayoutGuardBound = true;
    window.addEventListener('resize', syncCompactMobileLayoutClass);
    window.addEventListener('orientationchange', syncCompactMobileLayoutClass);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        window.visualViewport.addEventListener('resize', syncCompactMobileLayoutClass);
    }
};

const applySettingsThemeAwareReflow = () => {
    applySettingsResolvedThemeTokens('settings-reflow');
    syncCompactMobileLayoutClass();
    enforceNoHorizontalOverflow();
    refreshSettingsUx({ renderSecondaryWorkspaces: false });
    if (shouldRefreshSecondaryAdvancedGroup('themes')) getThemeWorkspaceApi().renderSummary();
};

const queueSettingsThemeAwareReflow = (reason = 'theme-change') => {
    if (settingsThemeReflowTimer !== null) {
        window.clearTimeout(settingsThemeReflowTimer);
    }
    settingsThemeReflowTimer = window.setTimeout(() => {
        settingsThemeReflowTimer = null;
        applySettingsThemeAwareReflow();
    }, 60);
};

const initThemeAwareSettingsReflow = () => {
    applySettingsThemeAwareReflow();
    if (settingsThemeReflowBound) {
        return;
    }
    settingsThemeReflowBound = true;
    settingsThemeReflowUnsubscribe = window.FolderViewPlusFoundationModules?.themeIntegration?.observeThemeChanges(queueSettingsThemeAwareReflow, {
        document, window, onSuspend:() => { window.clearTimeout(settingsThemeReflowTimer); settingsThemeReflowTimer = null; }
    });
    const teardown = event => {
        if (event.persisted) return;
        settingsThemeReflowUnsubscribe?.(); settingsThemeReflowUnsubscribe = null; settingsThemeReflowBound = false;
        window.removeEventListener('pagehide', teardown);
    };
    window.addEventListener('pagehide', teardown);
};
configureThemeResolverRuntimeApi({
    getMode: getEffectiveThemeCompatibilityMode,
    // Passive theme resolution is local UI work. Recording every application
    // as a server event caused startup request storms and diagnostic noise.
    trackEvent: null
});

const applySettingsResolvedThemeTokens = (reason = 'runtime') => {
    lastThemeResolverSnapshot = applyThemeResolverTokens(reason, {
        root: document.getElementById('fv-settings-root') || document.body
    });
    return lastThemeResolverSnapshot;
};
if (requestClient && typeof requestClient.configureSecurityHeaders === 'function') {
    requestClient.configureSecurityHeaders({
        tokenStorageKey: REQUEST_TOKEN_STORAGE_KEY
    });
}

const getOptionalRequestToken = () => {
    const metaToken = document.querySelector('meta[name="fv-request-token"]');
    if (metaToken && typeof metaToken.content === 'string') {
        const fromMeta = String(metaToken.content || '').trim();
        if (fromMeta) {
            return fromMeta;
        }
    }
    return '';
};

const slugifySectionKey = (text) => String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const getInputSerializedValue = (input) => {
    if (dirtyTracker && typeof dirtyTracker.getInputSerializedValue === 'function') {
        return dirtyTracker.getInputSerializedValue(input);
    }
    if (!input) {
        return '';
    }
    if (input.type === 'checkbox') {
        return input.checked ? '1' : '0';
    }
    return String(input.value ?? '');
};

const INSTANT_PERSIST_ONCHANGE_TOKENS = Object.freeze(
    dirtyTracker && Array.isArray(dirtyTracker.DEFAULT_INSTANT_PERSIST_ONCHANGE_TOKENS)
        ? dirtyTracker.DEFAULT_INSTANT_PERSIST_ONCHANGE_TOKENS
        : [
            'changesortmode(',
            'changebadgepref(',
            'changevisibilitypref(',
            'changestatuspref(',
            'changeruntimepref(',
            'changedashboardpref(',
            'changehealthpref(',
            'changebackupschedulepref(',
            'changecolumnvisibility(',
            'changesettingstablecolumnwidthpreset(',
            'togglerulekindfields(',
            'toggleallruleselections(',
            'togglealltemplateselections('
        ]
);

const isInstantPersistInput = (input) => {
    if (dirtyTracker && typeof dirtyTracker.isInstantPersistInput === 'function') {
        return dirtyTracker.isInstantPersistInput(input, {
            tokens: INSTANT_PERSIST_ONCHANGE_TOKENS
        });
    }
    if (!(input instanceof HTMLElement)) {
        return false;
    }
    if (String(input.dataset.fvTrackSave || '') === '0') {
        return true;
    }
    if (String(input.dataset.fvTrackSave || '') === '1') {
        return false;
    }
    const handler = String(input.getAttribute('onchange') || '').trim().toLowerCase();
    if (!handler) {
        // Inputs without an onchange handler are typically transient filters/test fields
        // and should not trigger the global save/cancel action dock.
        return true;
    }
    return INSTANT_PERSIST_ONCHANGE_TOKENS.some((token) => handler.includes(token));
};

const getSectionBehaviorHint = (sectionOrKey = null) => {
    const sectionKey = typeof sectionOrKey === 'string'
        ? sectionOrKey
        : String(sectionOrKey?.key || '').trim().toLowerCase();
    if (!sectionKey) {
        return '';
    }
    return String(SECTION_APPLY_BEHAVIOR?.[sectionKey] || '').trim().toLowerCase();
};

const getInputOwningSection = (input) => {
    if (!(input instanceof HTMLElement) || !Array.isArray(settingsUiState.sections)) {
        return null;
    }
    for (const section of settingsUiState.sections) {
        const nodes = Array.isArray(section?.nodes) ? section.nodes : [];
        for (const node of nodes) {
            if (!(node instanceof Element)) {
                continue;
            }
            if (node === input || node.contains(input)) {
                return section;
            }
        }
    }
    return null;
};

const shouldTrackSettingsInput = (input, section = null) => {
    if (!(input instanceof HTMLElement)) {
        return false;
    }
    if (String(input.dataset.fvTrackSave || '') === '0') {
        return false;
    }
    if (isInstantPersistInput(input)) {
        return false;
    }
    const ownerSection = section || getInputOwningSection(input);
    if (getSectionBehaviorHint(ownerSection) === 'instant') {
        return false;
    }
    return true;
};

const invalidateTrackedSettingsInputs = () => {
    trackedSettingsInputsCache = null;
};

const getTrackedInputs = () => {
    if (Array.isArray(trackedSettingsInputsCache)) {
        return trackedSettingsInputsCache.filter((input) => input instanceof HTMLElement && input.isConnected);
    }
    trackedSettingsInputsCache = dirtyTracker && typeof dirtyTracker.getTrackedInputs === 'function'
        ? dirtyTracker.getTrackedInputs(document, {
            tokens: INSTANT_PERSIST_ONCHANGE_TOKENS,
            shouldTrackInput: shouldTrackSettingsInput
        })
        : Array
        .from(document.querySelectorAll('input[id], select[id], textarea[id]'))
        .filter((input) => shouldTrackSettingsInput(input));
    return trackedSettingsInputsCache;
};

const getChangedTrackedInputs = () => {
    if (dirtyTracker && typeof dirtyTracker.getChangedInputs === 'function') {
        return dirtyTracker.getChangedInputs(
            getTrackedInputs(),
            settingsUiState.baselineByInputId,
            getInputSerializedValue
        );
    }
    return getTrackedInputs().filter((input) => (
        settingsUiState.baselineByInputId.has(input.id)
        && settingsUiState.baselineByInputId.get(input.id) !== getInputSerializedValue(input)
    ));
};

const normalizeAdvancedGroup = (value) => (
    ADVANCED_GROUPS.includes(String(value || ''))
        ? String(value || '')
        : 'operations'
);

const readSettingsLaunchOverrides = () => {
    if (typeof URLSearchParams === 'undefined' || !window?.location) {
        return null;
    }
    const params = new URLSearchParams(window.location.search || '');
    const modeRaw = String(params.get('fvMode') || '').trim().toLowerCase();
    const advancedTabRaw = String(params.get('fvAdvancedTab') || '').trim().toLowerCase();
    const sectionKey = String(params.get('fvSection') || '').trim().toLowerCase();
    const rulesTypeRaw = String(params.get('fvRulesType') || '').trim().toLowerCase();
    const overrides = {};
    if (modeRaw === 'advanced' || modeRaw === 'basic') {
        overrides.mode = modeRaw;
    }
    if (ADVANCED_GROUPS.includes(advancedTabRaw)) {
        overrides.advancedTab = advancedTabRaw;
    }
    if (sectionKey) {
        overrides.sectionKey = sectionKey;
    }
    if (rulesTypeRaw === 'docker' || rulesTypeRaw === 'vm') {
        overrides.rulesType = rulesTypeRaw;
    }
    return Object.keys(overrides).length > 0 ? overrides : null;
};

const settingsLaunchOverrides = readSettingsLaunchOverrides();

const normalizeAdvancedSearchMap = (value) => {
    const source = value && typeof value === 'object' ? value : {};
    const next = {};
    for (const group of ADVANCED_GROUPS) {
        next[group] = normalizedFilter(source[group]);
    }
    return next;
};

const readActiveAdvancedSearchQuery = () => {
    const tab = normalizeAdvancedGroup(settingsUiState.advancedTab);
    const map = normalizeAdvancedSearchMap(settingsUiState.advancedSearchByTab);
    settingsUiState.advancedSearchByTab = map;
    return normalizedFilter(map[tab]);
};

const writeActiveAdvancedSearchQuery = (query) => {
    const tab = normalizeAdvancedGroup(settingsUiState.advancedTab);
    const map = normalizeAdvancedSearchMap(settingsUiState.advancedSearchByTab);
    map[tab] = normalizedFilter(query);
    settingsUiState.advancedSearchByTab = map;
};

const persistActiveAdvancedSection = (sectionKey) => {
    const key = String(sectionKey || '').trim();
    if (!key) {
        removeSettingsStorage(ADVANCED_SECTION_STORAGE_KEY, { delayMs: 40, idle: true });
        return;
    }
    writeSettingsStorage(ADVANCED_SECTION_STORAGE_KEY, key, { delayMs: 70, idle: true });
};

const hydrateActiveDiagnosticsPreview = () => {
    if (
        settingsUiState.initialized !== true
        || settingsUiState.mode !== 'advanced'
        || settingsUiState.advancedTab !== 'diagnostics'
    ) {
        return;
    }
    const hydrate = window.FolderViewPlusHydrateDiagnosticsPreview;
    if (typeof hydrate === 'function') {
        void hydrate();
    }
};

const setAdvancedTab = (tab, persist = true) => {
    settingsUiState.advancedTab = normalizeAdvancedGroup(tab);
    if (settingsUiState.mode === 'advanced' && settingsUiState.searchAllAdvanced !== true) {
        const nextQuery = readActiveAdvancedSearchQuery();
        settingsUiState.query = nextQuery;
        const searchInput = $('#fv-settings-search');
        if (searchInput.length) {
            searchInput.val(nextQuery);
        }
    }
    if (persist) {
        writeSettingsStorage(ADVANCED_TAB_STORAGE_KEY, settingsUiState.advancedTab, { delayMs: 70, idle: true });
        persistTableUiState();
    }
    if (settingsUiState.mode === 'advanced') {
        void ensureAdvancedDataLoaded();
    }
    hydrateActiveDiagnosticsPreview();
};

const applySettingsLaunchOverrides = ({ persist = false } = {}) => {
    if (!settingsLaunchOverrides) {
        return false;
    }
    if (settingsLaunchOverrides.mode === 'advanced' || settingsLaunchOverrides.mode === 'basic') {
        settingsUiState.mode = settingsLaunchOverrides.mode;
    }
    if (settingsLaunchOverrides.advancedTab) {
        setAdvancedTab(settingsLaunchOverrides.advancedTab, persist);
    }
    if (settingsLaunchOverrides.sectionKey) {
        settingsUiState.activeSectionKey = settingsLaunchOverrides.sectionKey;
    }
    if (settingsLaunchOverrides.rulesType) {
        activeRulesWorkspaceType = normalizeRulesWorkspaceType(settingsLaunchOverrides.rulesType);
        if (persist) {
            writeSettingsStorage(RULES_WORKSPACE_STORAGE_KEY, activeRulesWorkspaceType, { delayMs: 60, idle: true });
        }
    }
    return true;
};

const captureSettingsBaseline = () => {
    if (dirtyTracker && typeof dirtyTracker.captureBaseline === 'function') {
        dirtyTracker.captureBaseline(
            getTrackedInputs(),
            settingsUiState.baselineByInputId,
            getInputSerializedValue
        );
    } else {
        settingsUiState.baselineByInputId.clear();
        for (const input of getTrackedInputs()) {
            settingsUiState.baselineByInputId.set(input.id, getInputSerializedValue(input));
        }
    }
};

const isInputInvalidForUi = (input) => {
    if (!input) {
        return false;
    }
    if (input.type === 'number' && input.value !== '') {
        const parsed = Number(input.value);
        if (!Number.isFinite(parsed)) {
            return true;
        }
        if (input.min !== '' && parsed < Number(input.min)) {
            return true;
        }
        if (input.max !== '' && parsed > Number(input.max)) {
            return true;
        }
    }
    if ((input.id === 'docker-rule-pattern' || input.id === 'vm-rule-pattern') && document.getElementById(input.id.replace('-pattern', '-regex'))?.checked) {
        const type = input.id.split('-')[0];
        const kind = document.getElementById(input.id.replace('-pattern', '-kind'))?.value;
        const { pattern, regexMode } = normalizeRuleBuilderRuleInput({ type, kind, pattern: input.value });
        if (!pattern) return false;
        try {
            // eslint-disable-next-line no-new
            new RegExp(pattern, regexMode === 'legacy' ? '' : 'u');
        } catch (_error) {
            return true;
        }
    }
    return false;
};

const refreshInputInvalidStyles = () => {
    for (const input of getTrackedInputs()) {
        input.classList.toggle('fv-input-invalid', isInputInvalidForUi(input));
    }
};

const getSettingsSectionRegistrySignature = () => Array.from(document.querySelectorAll('h2[data-fv-section]'))
    .map((heading) => [
        String(heading.dataset.fvSection || slugifySectionKey(heading.textContent)),
        String(heading.dataset.fvAdvanced || ''),
        String(heading.dataset.fvAdvancedGroup || '')
    ].join(':'))
    .join('|');

const buildSettingsSections = (options = {}) => {
    const force = options.force === true;
    const headings = Array.from(document.querySelectorAll('h2[data-fv-section]'));
    const signature = getSettingsSectionRegistrySignature();
    if (!force && settingsUiState.sections.length > 0 && signature === settingsSectionRegistrySignature) {
        return false;
    }
    const sections = [];

    for (const heading of headings) {
        const key = String(heading.dataset.fvSection || slugifySectionKey(heading.textContent));
        const title = Array.from(heading.childNodes)
            .filter((node) => !(
                node instanceof HTMLElement
                && (
                    node.classList.contains('fv-section-badge')
                    || node.classList.contains('fv-section-mode')
                )
            ))
            .map((node) => node.textContent || '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        const advanced = heading.dataset.fvAdvanced === '1' || ADVANCED_SECTION_KEYS.has(key);
        const advancedGroup = advanced
            ? normalizeAdvancedGroup(heading.dataset.fvAdvancedGroup || ADVANCED_GROUP_BY_SECTION[key] || 'operations')
            : 'main';
        const sectionRow = heading.closest('[data-fv-section-row="1"]');
        const sectionStartNode = sectionRow instanceof HTMLElement ? sectionRow : heading;
        const nodes = [sectionStartNode];

        let cursor = sectionStartNode.nextElementSibling;
        while (cursor && cursor.tagName !== 'H2' && cursor.tagName !== 'SCRIPT') {
            if (cursor.querySelector?.('h2[data-fv-section]')) {
                break;
            }
            // Keep shared modals outside section visibility toggles so dialogs never render blank.
            if (cursor.id === 'import-preview-dialog') {
                break;
            }
            nodes.push(cursor);
            cursor = cursor.nextElementSibling;
        }

        heading.id = heading.id || `fv-section-${key}`;
        heading.dataset.fvSection = key;
        heading.dataset.fvAdvancedGroup = advancedGroup;
        heading.dataset.fvAdvanced = advanced ? '1' : '0';

        let badge = heading.querySelector('.fv-section-badge');
        if (advanced) {
            badge?.remove();
            badge = null;
        } else if (!badge) {
            badge = document.createElement('span');
            badge.className = 'fv-section-badge is-ok';
            heading.appendChild(badge);
        }

        let modeBadge = heading.querySelector('.fv-section-mode');
        if (advanced) {
            modeBadge?.remove();
            modeBadge = null;
        } else if (!modeBadge) {
            modeBadge = document.createElement('span');
            modeBadge.className = 'fv-section-mode is-instant';
            modeBadge.textContent = 'Applies instantly';
            heading.appendChild(modeBadge);
        }

        sections.push({
            key,
            title,
            advanced,
            advancedGroup,
            heading,
            badge,
            modeBadge,
            nodes
        });
    }

    settingsUiState.sections = sections;
    settingsSectionRegistrySignature = signature;
    invalidateTrackedSettingsInputs();
    invalidateSettingsSearchIndex();
    return true;
};

const getSectionApplyMode = (section) => {
    if (!section || !Array.isArray(section.nodes)) {
        return null;
    }
    const behaviorHint = getSectionBehaviorHint(section);
    if (behaviorHint === 'instant') {
        return null;
    }
    if (behaviorHint === 'staged') {
        return { id: 'staged', label: 'Requires Save' };
    }
    const seen = new Set();
    let hasStagedApply = false;
    for (const node of section.nodes) {
        if (!(node instanceof HTMLElement)) {
            continue;
        }
        const inputs = node.querySelectorAll('input[id], select[id], textarea[id]');
        for (const input of inputs) {
            const inputId = String(input.id || '').trim();
            if (!inputId || seen.has(inputId)) {
                continue;
            }
            seen.add(inputId);
            if (String(input.dataset.fvTrackSave || '') === '1') {
                hasStagedApply = true;
                continue;
            }
            const handler = String(input.getAttribute('onchange') || '').trim().toLowerCase();
            if (!handler) {
                continue;
            }
            if (!isInstantPersistInput(input)) {
                hasStagedApply = true;
            }
        }
    }
    if (hasStagedApply) {
        return { id: 'staged', label: 'Requires Save' };
    }
    return null;
};

const refreshSectionApplyModeBadges = () => {
    for (const section of settingsUiState.sections) {
        if (!section?.modeBadge) {
            continue;
        }
        const mode = getSectionApplyMode(section);
        section.modeBadge.classList.remove('is-instant', 'is-staged', 'is-mixed');
        if (!mode) {
            section.modeBadge.textContent = '';
            section.modeBadge.hidden = true;
            section.modeBadge.removeAttribute('title');
            continue;
        }
        section.modeBadge.hidden = false;
        section.modeBadge.textContent = mode.label;
        section.modeBadge.classList.add(`is-${mode.id}`);
        section.modeBadge.setAttribute('title', mode.label);
    }
};

const getSectionSearchAliases = (section) => {
    const key = String(section?.key || '').trim();
    const aliases = SETTINGS_SEARCH_ALIASES_BY_SECTION[key];
    return Array.isArray(aliases) ? aliases.join(' ') : '';
};

const SETTINGS_SEARCH_DEBOUNCE_MS = 90;
const getSettingsSearchApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        if (!settingsSearchModule || typeof settingsSearchModule.createApi !== 'function') {
            throw new Error('FolderView Plus Settings bootstrap failed: missing folderviewplus.settings-search.js');
        }
        cachedApi = settingsSearchModule.createApi({
            window,
            document,
            getUiState: () => settingsUiState,
            getSectionAliases: getSectionSearchAliases,
            isBasicWorkspaceSection: (section) => isBasicWorkspaceSection(section)
        });
        return cachedApi;
    };
})();
const tokenizeSettingsSearchQuery = (...args) => getSettingsSearchApi().tokenize(...args);
const invalidateSettingsSearchIndex = () => getSettingsSearchApi().invalidateIndex();
const refreshSettingsSearchAfterSourceChange = () => {
    invalidateSettingsSearchIndex();
    if (settingsUiState.query) {
        applySettingsSectionVisibility();
        syncSectionJumpOptions();
        refreshSectionHealthBadges();
    }
};
const invalidateSettingsSearchResults = () => getSettingsSearchApi().invalidateResults();
const getSettingsSearchEvaluation = () => getSettingsSearchApi().evaluate();
const syncSettingsSearchMatchPresentation = () => getSettingsSearchApi().syncPresentation();
const focusFirstSettingsSearchMatch = () => getSettingsSearchApi().focusFirstMatch();
const disposeSettingsSearch = () => getSettingsSearchApi().dispose();

const sectionContainsSelector = (section, selector) => {
    const nodes = Array.isArray(section?.nodes) ? section.nodes : [];
    for (const node of nodes) {
        if (!(node instanceof Element)) {
            continue;
        }
        if (typeof node.matches === 'function' && node.matches(selector)) {
            return true;
        }
        if (typeof node.querySelector === 'function' && node.querySelector(selector)) {
            return true;
        }
    }
    return false;
};

const isBasicWorkspaceSection = (section) => {
    const key = String(section?.key || '').trim().toLowerCase();
    if (BASIC_WORKSPACE_SECTION_KEYS.has(key)) {
        return true;
    }
    return sectionContainsSelector(section, 'tbody#docker, tbody#vms');
};

const getBasicWorkspaceSections = () => settingsUiState.sections.filter((section) => isBasicWorkspaceSection(section));

const getVisibleSections = () => settingsUiState.sections.filter((section) => {
    const modeVisible = settingsUiState.mode === 'advanced'
        ? !isBasicWorkspaceSection(section)
        : isBasicWorkspaceSection(section);
    if (!modeVisible) {
        return false;
    }
    const query = settingsUiState.query;
    const searchAcrossAllAdvanced = settingsUiState.searchAllAdvanced && Boolean(query);
    if (
        settingsUiState.mode === 'advanced'
        && section.advanced
        && !searchAcrossAllAdvanced
        && section.advancedGroup !== settingsUiState.advancedTab
    ) {
        return false;
    }
    if (!query) {
        return true;
    }
    return getSettingsSearchEvaluation().sectionKeys.has(section.key);
});

const renderAdvancedNav = () => {
    const container = $('#fv-advanced-nav');
    if (!container.length) {
        return;
    }
    if (settingsUiState.mode !== 'advanced') {
        container.hide();
        return;
    }

    const advancedSections = settingsUiState.sections.filter((section) => section.advanced);
    if (!advancedSections.length) {
        container.hide();
        return;
    }

    const available = new Set(advancedSections.map((section) => section.advancedGroup));
    const navigationGroups = [
        { key: 'workflows', label: surfaceT('settings.navigation.workflows', 'Workflows'), tabs: ['operations', 'automation', 'rules', 'startup'] },
        { key: 'appearance', label: surfaceT('settings.navigation.appearance', 'Appearance'), tabs: ['themes', 'appearance'] },
        { key: 'support', label: surfaceT('settings.navigation.support', 'Support'), tabs: ['recovery', 'diagnostics', 'logs'] }
    ].map((group) => ({ ...group, tabs: group.tabs.filter((tab) => available.has(tab)) }))
        .filter((group) => group.tabs.length > 0);
    const labels = Object.fromEntries(ADVANCED_GROUPS.map((group) => [group, ADVANCED_GROUP_LABELS[group] || group]));
    const signature = JSON.stringify(navigationGroups.map((group) => [
        group.key, group.label, ...group.tabs.map((tab) => `${tab}:${labels[tab]}`)
    ]));
    if (container.data('fvNavSignature') !== signature) {
        const icons = {
            automation: 'fa-tasks', rules: 'fa-balance-scale', recovery: 'fa-history',
            operations: 'fa-bolt', startup: 'fa-sort-amount-asc', themes: 'fa-picture-o', appearance: 'fa-paint-brush',
            diagnostics: 'fa-stethoscope', logs: 'fa-list-alt'
        };
        const groupsHtml = navigationGroups.map((group) => `
            <div class="fv-advanced-nav-group" role="group" aria-labelledby="fv-advanced-group-${group.key}">
                <div id="fv-advanced-group-${group.key}" class="fv-advanced-nav-label">${escapeHtml(group.label)}</div>
                <div class="fv-advanced-tabs">${group.tabs.map((tab) => `
                    <button type="button" class="fv-advanced-tab" data-fv-advanced-tab="${tab}" aria-controls="fv-advanced-content"><i class="fa ${icons[tab]}" aria-hidden="true"></i><span>${escapeHtml(labels[tab])}</span></button>
                `).join('')}</div>
            </div>
        `).join('');
        const optionsHtml = navigationGroups.map((group) => `
            <optgroup label="${escapeHtml(group.label)}">${group.tabs.map((tab) => `
                <option value="${tab}">${escapeHtml(labels[tab])}</option>
            `).join('')}</optgroup>
        `).join('');
        const pickerLabel = surfaceT('settings.navigation.sections', 'Advanced sections');
        container.html(`
            <div class="fv-advanced-nav-groups">${groupsHtml}</div>
            <label class="fv-advanced-mobile-picker" for="fv-advanced-section-picker">
                <span>${escapeHtml(pickerLabel)}</span>
                <select id="fv-advanced-section-picker" aria-controls="fv-advanced-content">${optionsHtml}</select>
            </label>
        `).data('fvNavSignature', signature);
    }
    container.find('.fv-advanced-tab').each((_, button) => {
        const active = button.dataset.fvAdvancedTab === settingsUiState.advancedTab;
        button.classList.toggle('is-active', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
    });
    container.find('#fv-advanced-section-picker').val(settingsUiState.advancedTab);
    container.show();
};

const applySettingsSectionVisibility = () => {
    $('#fv-settings-root').toggleClass('fv-advanced-mode', settingsUiState.mode === 'advanced');
    const visibleKeys = new Set(getVisibleSections().map((section) => section.key));
    if (!visibleKeys.size && settingsUiState.mode === 'basic' && !settingsUiState.query) {
        for (const section of getBasicWorkspaceSections()) {
            visibleKeys.add(section.key);
        }
    }
    for (const section of settingsUiState.sections) {
        const visible = visibleKeys.has(section.key);
        for (const node of section.nodes) {
            node.classList.toggle('fv-section-hidden', !visible);
        }
        section.heading.classList.toggle('fv-search-match', visible && Boolean(settingsUiState.query));
    }

    if (visibleKeys.has('bulk-assignment') && deferredBulk) void activateBulkWorkspace();
    renderAdvancedNav();
    const searchScopeSelect = $('#fv-settings-search-scope');
    if (searchScopeSelect.length) {
        const enabled = settingsUiState.mode === 'advanced';
        searchScopeSelect.prop('disabled', !enabled);
        searchScopeSelect.val(settingsUiState.searchAllAdvanced === true ? 'all' : 'current');
        searchScopeSelect.closest('.fv-search-scope').toggleClass('is-disabled', !enabled);
    }
    const modeButtons = $('.fv-mode-btn');
    modeButtons.removeClass('is-active');
    modeButtons.filter(`[data-mode="${settingsUiState.mode}"]`).addClass('is-active');
    $('#fv-settings-topbar').attr('data-fv-mode', settingsUiState.mode);
    syncSettingsSearchMatchPresentation();
    refreshSectionApplyModeBadges();
};

const syncSectionJumpOptions = () => {
    const visibleSections = getVisibleSections();
    if (!visibleSections.length) {
        settingsUiState.activeSectionKey = '';
        persistActiveAdvancedSection('');
        return;
    }
    const keep = settingsUiState.activeSectionKey && visibleSections.some((section) => section.key === settingsUiState.activeSectionKey);
    if (!keep) {
        settingsUiState.activeSectionKey = visibleSections[0]?.key || '';
    }
    const activeSection = settingsUiState.sections.find((section) => section.key === settingsUiState.activeSectionKey);
    if (activeSection?.advanced && activeSection.advancedGroup !== settingsUiState.advancedTab && !(settingsUiState.query && settingsUiState.searchAllAdvanced)) {
        setAdvancedTab(activeSection.advancedGroup);
    }
    persistActiveAdvancedSection(settingsUiState.activeSectionKey);

    const select = $('#fv-section-jump');
    if (!select.length) {
        return;
    }
    const options = visibleSections.map((section) => (
        `<option value="${escapeHtml(section.key)}">${escapeHtml(section.title)}</option>`
    ));
    select.html(options.join(''));
    if (settingsUiState.activeSectionKey) {
        select.val(settingsUiState.activeSectionKey);
    }
};

const scrollToSectionKey = (key) => {
    const section = settingsUiState.sections.find((entry) => entry.key === key);
    if (!section) {
        return;
    }
    settingsUiState.activeSectionKey = key;
    syncSectionJumpOptions();
    if (key === 'conflict-inspector') {
        document.getElementById('fv-rules-tester').open = true;
        document.querySelector('[data-rule-tester="open"]').setAttribute('aria-expanded', 'true');
    }
    section.heading.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth', block: 'start' });
};

const setSettingsMode = (mode, { persistServer = false } = {}) => {
    const previousMode = settingsUiState.mode === 'advanced' ? 'advanced' : 'basic';
    settingsUiState.mode = mode === 'advanced' ? 'advanced' : 'basic';
    recordFatalBannerAction(`Switch Settings mode to ${settingsUiState.mode}`);
    writeSettingsStorage(UI_MODE_STORAGE_KEY, settingsUiState.mode, { delayMs: 60, idle: true });
    if (settingsUiState.mode === 'advanced') {
        const activeSection = settingsUiState.sections.find((section) => section.key === settingsUiState.activeSectionKey);
        if (activeSection?.advanced) {
            setAdvancedTab(activeSection.advancedGroup);
        }
        settingsUiState.query = readActiveAdvancedSearchQuery();
        void ensureAdvancedDataLoaded();
    } else {
        settingsUiState.query = normalizedFilter(settingsUiState.basicSearchQuery);
    }
    const searchInput = $('#fv-settings-search');
    if (searchInput.length) {
        searchInput.val(settingsUiState.query);
    }
    persistTableUiState();
    applySettingsSectionVisibility();
    syncSectionJumpOptions();
    refreshSectionHealthBadges();
    hydrateActiveDiagnosticsPreview();
    if (persistServer === true && previousMode !== settingsUiState.mode) {
        void persistSetupPrefsToServer({ mode: settingsUiState.mode });
    }
};

const getServerSettingsMode = () => {
    const dockerMode = prefsByType?.docker?.settingsMode;
    const vmMode = prefsByType?.vm?.settingsMode;
    if (dockerMode === 'advanced' || dockerMode === 'basic') {
        return dockerMode;
    }
    if (vmMode === 'advanced' || vmMode === 'basic') {
        return vmMode;
    }
    return null;
};

const isWizardCompletedServerSide = () => (
    prefsByType?.docker?.setupWizardCompleted === true
    || prefsByType?.vm?.setupWizardCompleted === true
);

const hasExistingPluginData = () => {
    const dockerFolders = Object.keys(typeFolders('docker')).length;
    const vmFolders = Object.keys(typeFolders('vm')).length;
    if (dockerFolders > 0 || vmFolders > 0) {
        return true;
    }
    const hasRules = ((prefsByType?.docker?.autoRules || []).length + (prefsByType?.vm?.autoRules || []).length) > 0;
    const hasPinned = ((prefsByType?.docker?.pinnedFolderIds || []).length + (prefsByType?.vm?.pinnedFolderIds || []).length) > 0;
    return hasRules || hasPinned;
};

const persistSetupPrefsToServer = async ({ mode = null, completed = null, setupApply } = {}) => {
    if (['docker', 'vm'].some(isSettingsConfigurationUnavailable)) return;
    const nextMode = mode === 'advanced' ? 'advanced' : 'basic';
    const completedValue = completed === true;
    for (const type of ['docker', 'vm']) {
        const current = utils.normalizePrefs(prefsByType[type] || {});
        const next = {
            ...current,
            settingsMode: mode === null ? current.settingsMode : nextMode,
            setupWizardCompleted: completed === null ? current.setupWizardCompleted : completedValue
        };
        const unchanged = (
            current.settingsMode === next.settingsMode
            && current.setupWizardCompleted === next.setupWizardCompleted
        );
        if (unchanged) {
            continue;
        }
        try {
            prefsByType[type] = await postPrefs(type, next, { setupApply });
        } catch (error) {
            if (setupApply) throw error;
            // Keep UX responsive even if this persistence call fails.
        }
    }
};

const setSettingsSearchQuery = (query) => {
    settingsUiState.query = normalizedFilter(query);
    if (settingsUiState.mode === 'advanced') {
        writeActiveAdvancedSearchQuery(settingsUiState.query);
    } else {
        settingsUiState.basicSearchQuery = settingsUiState.query;
    }
    invalidateSettingsSearchResults();
    persistTableUiState();
    applySettingsSectionVisibility();
    syncSectionJumpOptions();
    refreshSectionHealthBadges();
};

const scheduleSettingsSearchQuery = (query, { immediate = false } = {}) => {
    if (settingsUiState.searchDebounceTimer !== null) {
        window.clearTimeout(settingsUiState.searchDebounceTimer);
        settingsUiState.searchDebounceTimer = null;
    }
    if (immediate) {
        setSettingsSearchQuery(query);
        return;
    }
    settingsUiState.searchDebounceTimer = window.setTimeout(() => {
        settingsUiState.searchDebounceTimer = null;
        setSettingsSearchQuery(query);
    }, SETTINGS_SEARCH_DEBOUNCE_MS);
};

const clearSettingsSearch = ({ focus = true } = {}) => {
    const input = document.getElementById('fv-settings-search');
    if (input instanceof HTMLInputElement) {
        input.value = '';
    }
    scheduleSettingsSearchQuery('', { immediate: true });
    if (focus && input instanceof HTMLInputElement) {
        input.focus();
    }
};

const setSearchAllAdvanced = (enabled) => {
    settingsUiState.searchAllAdvanced = enabled === true;
    invalidateSettingsSearchResults();
    writeSettingsStorage(SEARCH_ALL_ADVANCED_STORAGE_KEY, settingsUiState.searchAllAdvanced ? '1' : '0', { delayMs: 60, idle: true });
    persistTableUiState();
    if (settingsUiState.mode === 'advanced') {
        void ensureAdvancedDataLoaded();
    }
    applySettingsSectionVisibility();
    syncSectionJumpOptions();
    refreshSectionHealthBadges();
};

const refreshSectionHealthBadges = () => {
    for (const section of settingsUiState.sections) {
        if (!section.badge) {
            continue;
        }
        const inputs = [];
        for (const node of section.nodes) {
            if (!(node instanceof HTMLElement)) {
                continue;
            }
            inputs.push(...Array.from(node.querySelectorAll('input[id], select[id], textarea[id]')));
        }

        const uniqueInputs = Array
            .from(new Map(inputs.map((input) => [input.id, input])).values())
            .filter((input) => shouldTrackSettingsInput(input, section));
        let changedCount = 0;
        let invalidCount = 0;

        for (const input of uniqueInputs) {
            if (settingsUiState.baselineByInputId.has(input.id)) {
                if (settingsUiState.baselineByInputId.get(input.id) !== getInputSerializedValue(input)) {
                    changedCount += 1;
                }
            }
            if (isInputInvalidForUi(input)) {
                invalidCount += 1;
            }
        }

        const badge = section.badge;
        badge.classList.remove('is-ok', 'is-changed', 'is-invalid');
        if (invalidCount > 0) {
            badge.classList.add('is-invalid');
            badge.textContent = `${invalidCount} invalid`;
        } else if (changedCount > 0) {
            badge.classList.add('is-changed');
            badge.textContent = `${changedCount} changed`;
        } else {
            badge.classList.add('is-ok');
            badge.textContent = translateSettingsText("common.state.all-good", "all good");
        }
    }
};

const ensureRegexPresetUi = (type) => {
    const patternInput = $(`#${type}-rule-pattern`);
    if (!patternInput.length) {
        return;
    }
    const presetId = `${type}-rule-presets`;
    const hintId = `${type}-rule-live-match`;
    if (!$(`#${presetId}`).length) {
        $(`#${type}-rule-advanced`).append(`
            <div id="${presetId}" class="rule-presets">
                <span>Regex presets:</span>
                <button type="button" data-type="${type}" data-preset="starts_with">Starts with</button>
                <button type="button" data-type="${type}" data-preset="contains">Contains</button>
                <button type="button" data-type="${type}" data-preset="ends_with">Ends with</button>
                <button type="button" data-type="${type}" data-preset="exact">Exact</button>
            </div>
        `);
    }
    if (!$(`#${hintId}`).length) {
        $(`#${presetId}`).after(`<div id="${hintId}" class="rule-live-match">Live matches: 0</div>`);
    }
};

const escapeRegexLiteral = (value) => rulesWorkspaceModule.escapeLiteral(value);

const applyRegexPreset = (type, preset) => {
    const input = $(`#${type}-rule-pattern`);
    if (!input.length) {
        return;
    }
    const plainText = window.prompt(surfaceT("common.dialogs.plain-text", "Enter plain text for this preset:"));
    if (plainText === null) {
        return;
    }
    const escaped = escapeRegexLiteral(plainText);
    let pattern = escaped;
    if (preset === 'starts_with') {
        pattern = `^${escaped}`;
    } else if (preset === 'contains') {
        pattern = escaped;
    } else if (preset === 'ends_with') {
        pattern = `${escaped}$`;
    } else if (preset === 'exact') {
        pattern = `^${escaped}$`;
    }

    $(`#${type}-rule-field`).val('name');
    $(`#${type}-rule-regex`).prop('checked', true);
    toggleRuleKindFields(type);
    input.val(pattern);
    input.trigger('input');
    input.trigger('change');
};


const updateRuleLiveMatch = (type) => {
    const output = $(`#${type}-rule-live-match`);
    if (!output.length) return;
    const rule = normalizeRuleBuilderRuleInput({
        type, folderId: $(`#${type}-rule-folder`).val(), effect: $(`#${type}-rule-effect`).val(),
        kind: $(`#${type}-rule-kind`).val(), pattern: $(`#${type}-rule-pattern`).val(),
        labelKey: $(`#${type}-rule-label-key`).val(), labelValue: $(`#${type}-rule-label-value`).val()
    });
    const problems = getAutoRuleProblems(type, rule);
    const hasInvalidPredicate = problems.some(problem => problem !== 'Missing folder');
    const validation = getRulesWorkspaceApi().checkPredicate(type, hasInvalidPredicate ? null : rule);
    const invalid = hasInvalidPredicate || validation === 'invalid';
    const names = Object.keys(infoByType[type] || {});
    const count = invalid || validation !== 'valid' ? 0 : names.filter(name => utils.ruleMatchesItem(rule, name, infoByType[type] || {}, type)).length;
    const showInvalid = invalid && Boolean(rule.pattern || rule.labelKey || rule.labelValue);
    output.toggleClass('is-invalid', showInvalid || validation === 'unavailable').text(validation === 'pending' ? surfaceT('common.loading', 'Loading…')
        : validation === 'unavailable' ? surfaceT('diagnostics.cards.runtime-unavailable', 'Connection failed')
        : showInvalid ? surfaceT('settings.rules.enter-match', 'Enter a valid match value.')
        : (type === 'docker' ? surfaceT('settings.rules.matches-containers', 'Matches $1 containers', count) : surfaceT('settings.rules.matches-vms', 'Matches $1 VMs', count)));
    $(`[data-fv-onclick="addAutoRule('${type}')"]`).prop('disabled', problems.length > 0 || validation !== 'valid');
};

let wizardOpening = null;
const runQuickSetupWizard = (force = false, options = {}) => {
    if (settingsLoader?.disposed) return false;
    if (wizardOpening) return wizardOpening;
    wizardOpening = startQuickSetupWizard(force, options).finally(() => { wizardOpening = null; });
    return wizardOpening;
};

const startQuickSetupWizard = async (force, options) => {
    if (['docker', 'vm'].some(isSettingsConfigurationUnavailable)) {
        if (force) showError(surfaceT('wizard.title', 'Setup Assistant'), settingsConfigurationUnavailableMessage());
        return false;
    }
    const source = String(options?.source || (force === true ? 'manual' : 'auto')).trim() || 'auto';
    try {
        markSettingsBootstrapState({
            lastPhase: 'setup-assistant',
            lastAction: source === 'auto-first-run' ? 'Open first-run setup assistant' : 'Open setup assistant',
            lastStep: 'Starting setup assistant'
        });
        if (deferredWizard || deferredBulk) {
            const button = document.getElementById('fv-run-wizard');
            button?.setAttribute('aria-busy', 'true');
            try {
                await Promise.all([settingsLoader.loadFeature('wizard'), loadBulkDependencies()]);
                if (settingsLoader.disposed) return false;
                checkWizardDependencies(settingsLoader.verifyFeatureModule);
            } finally {
                if (!settingsLoader.disposed) button?.removeAttribute('aria-busy');
            }
            if (['docker', 'vm'].some(isSettingsConfigurationUnavailable)) {
                if (force) showError(surfaceT('wizard.title', 'Setup Assistant'), settingsConfigurationUnavailableMessage());
                return false;
            }
        }
        openSetupAssistant(force === true);
        markSettingsBootstrapState({
            lastPhase: 'setup-assistant',
            lastAction: source === 'auto-first-run' ? 'Opened first-run setup assistant' : 'Opened setup assistant',
            lastStep: 'Setup assistant opened'
        });
        return true;
    } catch (error) {
        if (settingsLoader?.disposed) return false;
        annotateFatalBannerError(error, {
            phase: 'setup-assistant',
            category: 'setup-assistant-failed',
            action: source === 'auto-first-run' ? 'Open first-run setup assistant' : 'Open setup assistant'
        });
        markSettingsBootstrapState({
            degraded: true,
            lastPhase: 'setup-assistant',
            lastAction: 'Setup assistant failed to open',
            lastStep: 'Settings stayed visible after setup assistant failure'
        });
        try {
            refreshSettingsUx();
        } catch (_ignored) {
            // Best effort only; keep reporting the setup assistant failure.
        }
        reportFatalBannerDegradedState(error, {
            context: 'Settings',
            hostSelector: '#fv-settings-root',
            title: 'Setup assistant could not open',
            message: 'FolderView Plus kept the Settings page visible, but the setup assistant failed to render.',
            code: 'FVPLUS-SET-WIZARD-001',
            phase: 'setup-assistant',
            category: 'setup-assistant-failed',
            detailLabel: 'Setup assistant error'
        });
        if (source !== 'auto-first-run') {
            showError('Setup assistant failed', error);
        }
        return false;
    }
};

const initSettingsControls = () => {
    if (settingsUiState.controlsInitialized) {
        return;
    }
    const controls = $('#fv-settings-topbar');
    if (!controls.length) {
        return;
    }

    const topbarHtml = settingsChrome && typeof settingsChrome.getTopbarHtml === 'function'
        ? settingsChrome.getTopbarHtml()
        : `
            <div class="fv-settings-inline">
                <div class="fv-settings-left" aria-label="Plugin settings title">
                    <h2 class="fv-settings-title">FolderView Plus</h2>
                    <div class="fv-settings-meta">
                        <span class="fv-settings-subtitle" data-i18n="settings.header.plugin-settings">Plugin settings</span>
                        <a id="fv-plugin-update-link" class="fv-plugin-update-link" href="/Plugins" hidden data-i18n="[aria-label]settings.update.open-plugins;[title]settings.update.open-plugins" aria-label="Update available. Open Plugins to install it." title="Update available. Open Plugins to install it.">
                            <svg class="fv-plugin-update-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
                            </svg>
                            <span data-i18n="settings.update.available">Update Available</span>
                        </a>
                    </div>
                </div>
                <div class="fv-settings-right">
                    <div class="fv-settings-search-block">
                        <div class="fv-settings-search-wrap">
                            <i class="fa fa-search fv-settings-search-icon" aria-hidden="true"></i>
                            <input type="search" id="fv-settings-search" placeholder="Search settings" aria-label="Search settings" data-i18n="[placeholder]settings.search.placeholder;[aria-label]settings.search.label" aria-controls="fv-settings-root" aria-describedby="fv-settings-search-status" autocomplete="off" spellcheck="false" enterkeyhint="search">
                            <button type="button" id="fv-settings-clear-search" class="fv-settings-clear-search" aria-label="Clear settings search" title="Clear search" data-i18n="[aria-label]settings.search.clear-label;[title]settings.search.clear-title" hidden><i class="fa fa-times" aria-hidden="true"></i></button>
                        </div>
                        <div class="fv-settings-search-meta">
                            <span id="fv-settings-search-status" class="fv-settings-search-status" role="status" aria-live="polite" aria-atomic="true"></span>
                            <label class="fv-search-scope" for="fv-settings-search-scope" title="Choose whether Advanced search covers this tab or every Advanced tab" data-i18n="[title]settings.search.scope-help">
                                <span data-i18n="settings.search.scope">Scope</span>
                                <select id="fv-settings-search-scope" aria-label="Advanced settings search scope" data-i18n="[aria-label]settings.search.scope-label">
                                    <option value="current" data-i18n="settings.search.scope-current">Current tab</option>
                                    <option value="all" data-i18n="settings.search.scope-all">All advanced</option>
                                </select>
                            </label>
                        </div>
                    </div>
                    <span class="fv-mode-toggle" title="Settings mode" data-i18n="[title]settings.mode.title">
                        <button type="button" class="fv-mode-btn" data-mode="basic" aria-label="Use basic settings mode" data-i18n="settings.tabs.basic;[aria-label]settings.mode.basic-label">Basic</button>
                        <button type="button" class="fv-mode-btn" data-mode="advanced" aria-label="Use advanced settings mode" data-i18n="settings.tabs.advanced;[aria-label]settings.mode.advanced-label">Advanced</button>
                    </span>
                    <button type="button" id="fv-run-wizard" title="Run setup assistant" data-i18n="[title]settings.wizard.title"><i class="fa fa-magic"></i> <span data-i18n="settings.tabs.wizard">Wizard</span></button>
                </div>
            </div>
        `;
    controls.html(topbarHtml);
    window.FolderViewPlusI18n?.translate(controls.get(0));

    if (diagnosticsPrefsCoordinator && controls.attr('data-fv-prefs-sync-listener-bound') !== '1') {
        controls.attr('data-fv-prefs-sync-listener-bound', '1');
        window.addEventListener('fvplus:prefs-save-state', (event) => {
            const type = normalizeManagedType(event?.detail?.type);
            const snapshot = diagnosticsPrefsCoordinator.getSnapshot(type);
            const previousRevision = Number(prefsByType[type]?._metadata?.prefsRevision || 0);
            const nextRevision = Number(snapshot?.prefs?._metadata?.prefsRevision || 0);
            if (snapshot?.prefs) {
                prefsByType[type] = utils.normalizePrefs(snapshot.prefs);
            }
            if (type === 'docker' && event?.detail?.dockerOrderSync) {
                dockerStartOrderSyncOutcome = event.detail.dockerOrderSync;
                renderDockerStartOrderSyncOutcome();
            }
            if (settingsUiState.initialized && nextRevision > previousRevision) {
                scheduleTableRender(type);
            }
            if (type === 'docker' && !dockerStartOrderPendingWrites && settingsUiState.initialized
                && settingsUiState.mode === 'advanced' && settingsUiState.advancedTab === 'startup'
                && reconcileDockerStartOrderWorkspace()) {
                scheduleDockerStartOrderPreviewRefresh();
            }
        });
    }

    $('.fv-mode-btn').off('click.fvui').on('click.fvui', (event) => {
        const mode = String($(event.currentTarget).attr('data-mode') || 'basic');
        setSettingsMode(mode, { persistServer: true });
    });
    $('#fv-settings-search')
        .off('input.fvui keydown.fvui')
        .on('input.fvui', (event) => {
            scheduleSettingsSearchQuery($(event.currentTarget).val());
        })
        .on('keydown.fvui', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                clearSettingsSearch();
                return;
            }
            const query = event.currentTarget.value;
            if (event.key === 'Enter' && !event.originalEvent?.isComposing && normalizedFilter(query)) {
                event.preventDefault();
                scheduleSettingsSearchQuery(query, { immediate: true });
                focusFirstSettingsSearchMatch();
            }
        });
    $('#fv-settings-clear-search').off('click.fvui').on('click.fvui', () => {
        clearSettingsSearch();
    });
    $(document).off('click.fvsettingssearchclear', '[data-fv-clear-settings-search]').on('click.fvsettingssearchclear', '[data-fv-clear-settings-search]', () => {
        clearSettingsSearch();
    });
    $('#fv-settings-search-scope').off('change.fvui').on('change.fvui', (event) => {
        setSearchAllAdvanced(String($(event.currentTarget).val() || '') === 'all');
    });
    $('#fv-run-wizard').off('click.fvui').on('click.fvui', () => {
        runQuickSetupWizard(true);
    });
    $(document).off('keydown.fvfoldersearch').on('keydown.fvfoldersearch', (event) => {
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || event.altKey || event.shiftKey
            || document.querySelector('.fv-ui-modal-backdrop, .ui-widget-overlay, .sweet-overlay[style*="display: block"]')) return;
        const fields = [...document.querySelectorAll('.fv-basic-search input')].filter(field => field.getClientRects().length);
        const current = event.target.closest?.('.folder-table')?.querySelector('.fv-basic-search input');
        const field = current || fields.find(field => field.getBoundingClientRect().bottom > 0) || fields[0];
        if (field) { event.preventDefault(); field.focus(); field.select(); }
    });
    $(window).off('pagehide.fvfoldercreation').on('pagehide.fvfoldercreation', () => folderCreationApi?.close());
    $(document).off('click.fvemptyactions', '[data-fv-empty-action]').on('click.fvemptyactions', '[data-fv-empty-action]', async (event) => {
        event.preventDefault();
        const action = String($(event.currentTarget).attr('data-fv-empty-action') || '').trim().toLowerCase();
        const type = String($(event.currentTarget).attr('data-fv-type') || '').trim().toLowerCase();
        if (action === 'create') {
            await quickCreateStarterFolder(type === 'vm' ? 'vm' : 'docker');
            return;
        }
        if (action === 'templates') {
            await quickCreateStarterTemplates(type === 'vm' ? 'vm' : 'docker');
            return;
        }
        if (action === 'import') {
            if (type === 'vm') {
                importVm();
                return;
            }
            importDocker();
            return;
        }
        if (action === 'wizard') {
            runQuickSetupWizard(true);
        }
    });

    $(document).off('input.fvhealth change.fvhealth', 'input,select,textarea').on('input.fvhealth change.fvhealth', 'input,select,textarea', () => {
        refreshInputInvalidStyles();
        refreshSectionHealthBadges();
    });

    $(document).off('click.fvpreset', '.rule-presets button').on('click.fvpreset', '.rule-presets button', (event) => {
        const type = String($(event.currentTarget).attr('data-type') || '');
        const preset = String($(event.currentTarget).attr('data-preset') || '');
        applyRegexPreset(type, preset);
    });

    const activateAdvancedTab = (tab) => {
        if (!ADVANCED_GROUPS.includes(tab)) return;
        setAdvancedTab(tab);
        applySettingsSectionVisibility();
        syncSectionJumpOptions();
        refreshSectionHealthBadges();
        scheduleActiveAdvancedSecondarySurfaces();
    };
    $(document).off('click.fvtab', '.fv-advanced-tab').on('click.fvtab', '.fv-advanced-tab', (event) => {
        activateAdvancedTab(String($(event.currentTarget).attr('data-fv-advanced-tab') || ''));
    });
    $(document).off('change.fvtab', '#fv-advanced-section-picker').on('change.fvtab', '#fv-advanced-section-picker', (event) => {
        activateAdvancedTab(String(event.currentTarget.value || ''));
    });
    $(document).off('keydown.fvtab', '.fv-advanced-tab').on('keydown.fvtab', '.fv-advanced-tab', (event) => {
        const buttons = [...document.querySelectorAll('#fv-advanced-nav .fv-advanced-tab')];
        const index = buttons.indexOf(event.currentTarget);
        if (index < 0) return;
        const nextIndex = ({ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 })[event.key];
        if (nextIndex === undefined) return;
        event.preventDefault();
        buttons[Math.max(0, Math.min(buttons.length - 1, nextIndex))]?.focus();
    });
    $(document).off('click.fvadvretry', '[data-fv-advanced-module-retry]').on('click.fvadvretry', '[data-fv-advanced-module-retry]', (event) => {
        event.preventDefault();
        const moduleKey = String($(event.currentTarget).attr('data-fv-advanced-module-retry') || '').trim().toLowerCase();
        if (!ADVANCED_MODULE_KEYS.includes(moduleKey)) {
            return;
        }
        void ensureAdvancedDataLoaded({
            force: true,
            modules: [moduleKey],
            quiet: false
        });
    });
    $('#docker-rule-test-name, #docker-rule-test-label-key, #docker-rule-test-label-value, #docker-rule-test-image, #docker-rule-test-compose')
        .off('input.fvrulehint change.fvrulehint')
        .on('input.fvrulehint change.fvrulehint', () => updateRuleValidationHint('docker'));
    $('#vm-rule-test-name')
        .off('input.fvrulehint change.fvrulehint')
        .on('input.fvrulehint change.fvrulehint', () => updateRuleValidationHint('vm'));
    $('#docker-template-name')
        .off('input.fvtemplatehint change.fvtemplatehint')
        .on('input.fvtemplatehint change.fvtemplatehint', () => {
            validateTemplateNameInput('docker', false);
        });
    $('#vm-template-name')
        .off('input.fvtemplatehint change.fvtemplatehint')
        .on('input.fvtemplatehint change.fvtemplatehint', () => {
            validateTemplateNameInput('vm', false);
        });
    $(document)
        .off('change.fvbulkitems', '.bulk-item-checkbox[data-fv-bulk-type]')
        .on('change.fvbulkitems', '.bulk-item-checkbox[data-fv-bulk-type]', (event) => {
            const target = event.currentTarget;
            const type = String(target?.getAttribute('data-fv-bulk-type') || '').trim().toLowerCase();
            const safeType = type === 'vm' ? 'vm' : 'docker';
            const checked = target instanceof HTMLInputElement ? target.checked : false;
            setBulkItemChecked(safeType, target?.value || '', checked);
        });
    $(document)
        .off('change.fvbulktarget', '#docker-bulk-folder, #vm-bulk-folder')
        .on('change.fvbulktarget', '#docker-bulk-folder, #vm-bulk-folder', (event) => {
            const target = event.currentTarget;
            const id = String(target?.id || '').trim().toLowerCase();
            const type = id.startsWith('vm-') ? 'vm' : 'docker';
            clearBulkExecutionState(type);
            renderBulkResultPanel(type, null);
            updateBulkResultActions(type);
            updateBulkPreviewPanel(type);
        });
    $('#fv-settings-search').val(settingsUiState.query || '');
    $('#fv-settings-search-scope').val(settingsUiState.searchAllAdvanced === true ? 'all' : 'current');
    updateRuleValidationHint('docker');
    updateRuleValidationHint('vm');
    validateTemplateNameInput('docker', false);
    validateTemplateNameInput('vm', false);

    settingsUiState.controlsInitialized = true;
};

const refreshSettingsUx = (options = {}) => {
    const renderSecondaryWorkspaces = options.renderSecondaryWorkspaces !== false;
    const sectionsRebuilt = buildSettingsSections({ force: options.rebuildSections === true });
    if (!sectionsRebuilt) {
        invalidateSettingsSearchIndex();
    }
    syncCompactMobileLayoutClass();
    refreshMobileTreeReorderModeClasses();
    const advancedSections = settingsUiState.sections.filter((section) => section.advanced);
    if (advancedSections.length) {
        const hasCurrentTab = advancedSections.some((section) => section.advancedGroup === settingsUiState.advancedTab);
        if (!hasCurrentTab) {
            setAdvancedTab(advancedSections[0].advancedGroup);
        }
        if (settingsUiState.activeSectionKey) {
            const activeSection = settingsUiState.sections.find((section) => section.key === settingsUiState.activeSectionKey);
            if (activeSection?.advanced && activeSection.advancedGroup !== settingsUiState.advancedTab) {
                setAdvancedTab(activeSection.advancedGroup);
            }
        }
    }
    applySettingsSectionVisibility();
    syncSectionJumpOptions();
    refreshInputInvalidStyles();
    refreshSectionHealthBadges();
    if (renderSecondaryWorkspaces) {
        renderOperationsWorkspace();
        syncRecoveryWorkspaceUi();
        syncRulesWorkspaceUi();
        ADVANCED_MODULE_KEYS.forEach((moduleKey) => {
            renderAdvancedModuleStatus(moduleKey);
        });
    }
};

const isVisibleSettingsElement = (node) => {
    return window.FolderViewPlusSettingsIsVisible?.(node) === true;
};

const hasVisibleSettingsSurface = () => {
    const root = document.getElementById('fv-settings-root');
    if (!isVisibleSettingsElement(root)) {
        return false;
    }
    const selectors = [
        '#fvplus-fatal-banner',
        '#fv-settings-search-empty:not([hidden])',
        'h2[data-fv-advanced="1"]:not(.fv-section-hidden)',
        '.settings-mini-card:not(.fv-section-hidden)',
        '.folder-table:not(.fv-section-hidden)',
        'tbody#docker tr:not(.fv-section-hidden)',
        'tbody#vms tr:not(.fv-section-hidden)',
        '#fv-setup-assistant-overlay',
        '#fv-setup-assistant-dialog',
        '#fv-first-run-panel:not([style*="display:none"])'
    ];
    for (const selector of selectors) {
        for (const node of root.querySelectorAll(selector)) {
            if (isVisibleSettingsElement(node)) {
                return true;
            }
        }
    }
    return false;
};

const recoverBlankSettingsSurface = (reason = 'post-bootstrap') => {
    if (hasVisibleSettingsSurface()) {
        return true;
    }
    const root = document.getElementById('fv-settings-root');
    if (!(root instanceof HTMLElement)) {
        return false;
    }

    settingsUiState.mode = 'basic';
    settingsUiState.query = '';
    settingsUiState.basicSearchQuery = '';
    settingsUiState.searchAllAdvanced = false;
    settingsUiState.activeSectionKey = 'docker';
    try {
        root.hidden = false;
        root.removeAttribute('aria-hidden');
        root.classList.remove('fv-settings-bootstrap-pending', 'fv-settings-bootstrap-failed');
        root.setAttribute('aria-busy', 'false');
        root.style.display = 'block';
        root.style.visibility = 'visible';
        root.style.opacity = '1';
        $('#fv-settings-topbar').show();
        $('#fv-settings-search').val('');
        $('#fv-settings-search-scope').val('current');
        removeSettingsStorage(SEARCH_ALL_ADVANCED_STORAGE_KEY, { idle: true });
        writeSettingsStorage(UI_MODE_STORAGE_KEY, 'basic', { delayMs: 20, idle: true });
        buildSettingsSections({ force: true });
        applySettingsSectionVisibility();
        syncSectionJumpOptions();
        refreshInputInvalidStyles();
        refreshSectionHealthBadges();
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'blank-recovery',
            category: 'blank-page',
            action: 'Recover blank Settings surface'
        });
        throw error;
    }

    const recovered = hasVisibleSettingsSurface();
    markSettingsBootstrapState({
        degraded: true,
        failed: recovered ? false : true,
        lastPhase: 'blank-recovery',
        lastAction: recovered ? 'Recovered blank Settings surface' : 'Blank Settings surface recovery failed',
        lastStep: String(reason || 'post-bootstrap')
    });
    const details = [
        `reason=${String(reason || 'post-bootstrap')}`,
        `mode=${settingsUiState.mode}`,
        `sections=${settingsUiState.sections.length}`,
        `basicSections=${getBasicWorkspaceSections().map((section) => section.key).join(',') || '(none)'}`,
        `rootChildren=${root.children.length}`,
        `topbarChildren=${document.getElementById('fv-settings-topbar')?.children.length || 0}`
    ];
    const error = new Error(
        recovered
            ? 'Settings page became blank after bootstrap and was recovered to basic mode.'
            : 'Settings page became blank after bootstrap and could not be recovered.'
    );
    if (recovered) {
        reportFatalBannerDegradedState(error, {
            context: 'Settings',
            hostSelector: '#fv-settings-root',
            title: 'Settings page recovered from blank state',
            message: 'FolderView Plus detected an empty Settings surface and restored the basic Settings view.',
            code: 'FVPLUS-SET-BLANK-RECOVERED',
            phase: 'blank-recovery',
            category: 'blank-page',
            detailLabel: 'Blank recovery diagnostics',
            details
        });
        return true;
    }
    if (fatalBanner && typeof fatalBanner.reportFatalError === 'function') {
        fatalBanner.reportFatalError(error, {
            context: 'Settings',
            hostSelector: '#fv-settings-root',
            title: 'Settings page is blank',
            message: 'FolderView Plus could not find visible Settings content after bootstrap.',
            code: 'FVPLUS-SET-BLANK-002',
            phase: 'blank-recovery',
            category: 'blank-page',
            detailLabel: 'Blank recovery diagnostics',
            details
        });
    }
    return false;
};

const revealSettingsBootstrapSurface = () => {
    const root = document.getElementById('fv-settings-root');
    if (!(root instanceof HTMLElement)) {
        return;
    }
    root.classList.remove('fv-settings-bootstrap-pending', 'fv-settings-bootstrap-failed');
    root.setAttribute('aria-busy', 'false');
    root.dataset.fvBootstrap = 'ready';
    const shell = document.getElementById('fv-settings-bootstrap-shell');
    if (shell instanceof HTMLElement) {
        shell.hidden = true;
    }
    if (!settingsRuntimePerformanceVisibleRecorded) {
        settingsRuntimePerformanceVisibleRecorded = true;
        settingsRuntimePerformanceTelemetry?.observe?.(root);
        settingsRuntimePerformanceTelemetry?.end?.('settingsBootstrap');
        settingsRuntimePerformanceTelemetry?.mark?.('settingsVisible');
        settingsRuntimePerformanceTelemetry?.sampleDom?.('settings-visible');
    }
};

const scheduleBlankSettingsRecoveryChecks = () => {
    window.setTimeout(() => recoverBlankSettingsSurface('post-ready-early'), 1200);
    window.setTimeout(() => recoverBlankSettingsSurface('post-ready-late'), 5000);
};

const toPrettyJson = (value) => `${JSON.stringify(value, null, 2)}\n`;
const normalizeImportMode = (value) => {
    const mode = String(value || '').trim().toLowerCase();
    if (mode === 'replace' || mode === 'skip') {
        return mode;
    }
    return 'merge';
};

const getImportPreviewFirstPreference = () => {
    try {
        const value = String(localStorage.getItem(IMPORT_PREVIEW_FIRST_STORAGE_KEY) || '').trim();
        if (value === '') {
            return true;
        }
        return value !== '0';
    } catch (_error) {
        return true;
    }
};

const setImportPreviewFirstPreference = (enabled) => {
    try {
        writeSettingsStorage(IMPORT_PREVIEW_FIRST_STORAGE_KEY, enabled === true ? '1' : '0', { delayMs: 60, idle: true });
    } catch (_error) {
        // Non-fatal in restricted browser contexts.
    }
};

const normalizeImportPresetDefinition = (value, fallbackId = '') => {
    const source = value && typeof value === 'object' ? value : {};
    const id = String(source.id || fallbackId || '').trim();
    if (!id) {
        return null;
    }
    const name = String(source.name || '').trim().slice(0, 64);
    if (!name) {
        return null;
    }
    return {
        id,
        name,
        mode: normalizeImportMode(source.mode),
        dryRunOnly: source.dryRunOnly === true
    };
};

const normalizeImportPresetStoreType = (entry) => {
    const normalizedPrefs = utils.normalizePrefs({
        importPresets: entry && typeof entry === 'object' ? entry : {}
    });
    const source = normalizedPrefs.importPresets && typeof normalizedPrefs.importPresets === 'object'
        ? normalizedPrefs.importPresets
        : { defaultId: IMPORT_PRESET_DEFAULT_ID, custom: [] };
    return {
        defaultId: String(source.defaultId || IMPORT_PRESET_DEFAULT_ID),
        custom: Array.isArray(source.custom) ? source.custom.map((row) => ({ ...row })) : []
    };
};

const getImportPresetStoreTypeFromPrefs = (type, prefsOverride = null) => {
    const resolvedType = normalizeManagedType(type);
    const sourcePrefs = prefsOverride ? utils.normalizePrefs(prefsOverride) : utils.normalizePrefs(prefsByType[resolvedType]);
    return normalizeImportPresetStoreType(sourcePrefs.importPresets || {});
};

const persistImportPresetStoreTypeToServer = async (type, nextStore) => {
    const resolvedType = normalizeManagedType(type);
    const currentPrefs = utils.normalizePrefs(prefsByType[resolvedType]);
    const nextPrefs = utils.normalizePrefs({
        ...currentPrefs,
        importPresets: normalizeImportPresetStoreType(nextStore)
    });
    prefsByType[resolvedType] = await postPrefs(resolvedType, nextPrefs);
    return getImportPresetStoreTypeFromPrefs(resolvedType, prefsByType[resolvedType]);
};

const getImportPresetsForType = (type) => {
    const resolvedType = normalizeManagedType(type);
    const store = getImportPresetStoreTypeFromPrefs(resolvedType);
    const custom = Array.isArray(store?.custom) ? store.custom : [];
    return [
        ...IMPORT_PRESET_BUILTINS.map((preset) => ({ ...preset })),
        ...custom.map((preset) => ({ ...preset }))
    ];
};

const findImportPresetById = (type, presetId) => {
    const id = String(presetId || '').trim();
    if (!id) {
        return null;
    }
    return getImportPresetsForType(type).find((preset) => preset.id === id) || null;
};

const findImportPresetByModeAndDryRun = (type, mode, dryRunOnly) => {
    const normalizedMode = normalizeImportMode(mode);
    const normalizedDryRun = dryRunOnly === true;
    return getImportPresetsForType(type).find((preset) => (
        normalizeImportMode(preset.mode) === normalizedMode
        && (preset.dryRunOnly === true) === normalizedDryRun
    )) || null;
};

const getDefaultImportPresetIdForType = (type) => {
    const resolvedType = normalizeManagedType(type);
    const store = getImportPresetStoreTypeFromPrefs(resolvedType);
    const defaultId = String(store?.defaultId || IMPORT_PRESET_DEFAULT_ID).trim();
    return defaultId || IMPORT_PRESET_DEFAULT_ID;
};

const getDefaultImportPresetForType = (type) => {
    const preferredId = getDefaultImportPresetIdForType(type);
    return (
        findImportPresetById(type, preferredId)
        || findImportPresetById(type, IMPORT_PRESET_DEFAULT_ID)
        || getImportPresetsForType(type)[0]
        || null
    );
};

const saveCustomImportPresetForType = async (type, preset) => {
    const resolvedType = normalizeManagedType(type);
    const source = preset && typeof preset === 'object' ? preset : {};
    const generatedId = `custom:${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const normalized = normalizeImportPresetDefinition(source, generatedId);
    if (!normalized) {
        throw new Error('Invalid preset.');
    }
    if (normalized.id.startsWith('builtin:')) {
        throw new Error('Built-in preset IDs are reserved.');
    }

    const store = getImportPresetStoreTypeFromPrefs(resolvedType);
    const current = Array.isArray(store?.custom) ? store.custom : [];
    const next = [normalized, ...current.filter((row) => row.id !== normalized.id)].slice(0, 30);
    await persistImportPresetStoreTypeToServer(resolvedType, {
        custom: next,
        defaultId: store?.defaultId || IMPORT_PRESET_DEFAULT_ID
    });
    return normalized;
};

const deleteCustomImportPresetForType = async (type, presetId) => {
    const resolvedType = normalizeManagedType(type);
    const id = String(presetId || '').trim();
    if (!id || id.startsWith('builtin:')) {
        return false;
    }
    const store = getImportPresetStoreTypeFromPrefs(resolvedType);
    const current = Array.isArray(store?.custom) ? store.custom : [];
    const next = current.filter((row) => row.id !== id);
    if (next.length === current.length) {
        return false;
    }
    const defaultId = String(store?.defaultId || IMPORT_PRESET_DEFAULT_ID).trim();
    await persistImportPresetStoreTypeToServer(resolvedType, {
        custom: next,
        defaultId: defaultId === id ? IMPORT_PRESET_DEFAULT_ID : defaultId
    });
    return true;
};

const setDefaultImportPresetIdForType = async (type, presetId) => {
    const resolvedType = normalizeManagedType(type);
    const id = String(presetId || '').trim();
    if (!id || !findImportPresetById(resolvedType, id)) {
        throw new Error('Preset not found.');
    }
    const store = getImportPresetStoreTypeFromPrefs(resolvedType);
    await persistImportPresetStoreTypeToServer(resolvedType, {
        custom: store.custom,
        defaultId: id
    });
};

const formatImportPresetLabel = (preset) => {
    const mode = normalizeImportMode(preset?.mode);
    const modeLabel = mode === 'replace' ? 'Replace' : mode === 'skip' ? 'Skip existing' : 'Merge';
    const dryRunSuffix = preset?.dryRunOnly === true ? ', dry run' : '';
    return `${String(preset?.name || 'Preset')} (${modeLabel}${dryRunSuffix})`;
};

const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getFolderMap = (type) => utils.normalizeFolderMap(typeFolders(type));

const folderNameForId = (type, id) => {
    const folders = getFolderMap(type);
    return folders[id]?.name || id;
};

const createEmptyFolderDefaultsRecord = () => ({
    sourceId: '',
    sourceName: '',
    profile: {
        icon: '',
        settings: {},
        actions: []
    }
});

const cloneFolderDefaultsRecord = (value) => {
    const source = value && typeof value === 'object' ? value : createEmptyFolderDefaultsRecord();
    const profile = source.profile && typeof source.profile === 'object' ? source.profile : {};
    return {
        sourceId: String(source.sourceId || '').trim(),
        sourceName: String(source.sourceName || '').trim(),
        profile: {
            icon: String(profile.icon || '').trim(),
            settings: profile.settings && typeof profile.settings === 'object'
                ? JSON.parse(JSON.stringify(profile.settings))
                : {},
            actions: Array.isArray(profile.actions)
                ? JSON.parse(JSON.stringify(profile.actions))
                : []
        }
    };
};

const folderDefaultsProfileHasContent = (folderDefaults) => {
    const profile = folderDefaults?.profile && typeof folderDefaults.profile === 'object' ? folderDefaults.profile : {};
    const settings = profile.settings && typeof profile.settings === 'object' ? profile.settings : {};
    const actions = Array.isArray(profile.actions) ? profile.actions : [];
    return Boolean(String(profile.icon || '').trim())
        || Object.keys(settings).length > 0
        || actions.length > 0;
};

const getFolderDefaultsForType = (type) => {
    const resolvedType = normalizeManagedType(type);
    const prefs = utils.normalizePrefs(prefsByType[resolvedType] || {});
    return cloneFolderDefaultsRecord(prefs.folderDefaults || {});
};

const buildFolderDefaultsSummary = (type) => {
    const resolvedType = normalizeManagedType(type);
    const defaults = getFolderDefaultsForType(resolvedType);
    if (!folderDefaultsProfileHasContent(defaults)) {
        return `No ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder defaults saved yet.`;
    }
    const parts = [];
    if (String(defaults.profile.icon || '').trim()) {
        parts.push('icon');
    }
    if (Object.keys(defaults.profile.settings || {}).length > 0) {
        parts.push('folder settings');
    }
    const actionCount = Array.isArray(defaults.profile.actions) ? defaults.profile.actions.length : 0;
    if (actionCount > 0) {
        parts.push(surfaceT("common.repair.script-actions-1-379e3d", "Script actions: $1", actionCount));
    }
    const sourceLabel = defaults.sourceName || defaults.sourceId || 'saved profile';
    return `Saved from "${sourceLabel}". Applies ${parts.join(', ')}.`;
};

const renderFolderDefaultsPanel = (type) => {
    const resolvedType = normalizeManagedType(type);
    const select = $(`#${resolvedType}-folder-defaults-source`);
    const summary = $(`#${resolvedType}-folder-defaults-summary`);
    if (!select.length || !summary.length) {
        return;
    }

    const folders = getFolderMap(resolvedType);
    const entries = Object.entries(folders).sort((left, right) => (
        compareLocalizedText(left?.[1]?.name || left?.[0] || '', right?.[1]?.name || right?.[0] || '')
    ));
    const defaults = getFolderDefaultsForType(resolvedType);
    const previousValue = String(select.val() || '').trim();
    const optionValues = new Set();
    const options = ['<option value="">Select a source folder</option>'];

    entries.forEach(([id, folder]) => {
        const safeId = String(id || '').trim();
        optionValues.add(safeId);
        options.push(`<option value="${escapeHtml(safeId)}" data-fvplus-user-content>${escapeHtml(folder?.name || safeId)}</option>`);
    });

    if (defaults.sourceId && !optionValues.has(defaults.sourceId) && folderDefaultsProfileHasContent(defaults)) {
        optionValues.add(defaults.sourceId);
        const label = surfaceT('legacy.surface.6052c44a676883b2', '$1 (saved profile)', defaults.sourceName || defaults.sourceId);
        options.push(`<option value="${escapeHtml(defaults.sourceId)}" data-fvplus-user-content>${escapeHtml(label)}</option>`);
    }

    select.html(options.join(''));
    select.prop('disabled', entries.length <= 0);

    const nextValue = previousValue && optionValues.has(previousValue)
        ? previousValue
        : (defaults.sourceId && optionValues.has(defaults.sourceId) ? defaults.sourceId : '');
    select.val(nextValue);
    summary.text(buildFolderDefaultsSummary(resolvedType));
};

const saveFolderDefaultsFromSelection = async (type) => {
    const resolvedType = normalizeManagedType(type);
    const transferApi = getFolderSettingsTransferApi();
    const sourceId = String($(`#${resolvedType}-folder-defaults-source`).val() || '').trim();
    const folder = getFolderMap(resolvedType)[sourceId];
    if (!folder || !sourceId) {
        showToastMessage({
            title: 'Select a source folder',
            message: `Choose a ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder first, then save its icon/settings profile as the default.`,
            level: 'info'
        });
        return false;
    }

    try {
        const current = utils.normalizePrefs(prefsByType[resolvedType] || {});
        const normalizedPayload = transferApi.normalizeFolderSettingsPayload(folder);
        const next = utils.normalizePrefs({
            ...current,
            folderDefaults: {
                sourceId,
                sourceName: String(folder?.name || sourceId).trim(),
                profile: normalizedPayload.payload
            }
        });
        prefsByType[resolvedType] = await postPrefs(resolvedType, next);
        renderFolderDefaultsPanel(resolvedType);
        refreshSectionHealthBadges();
        showToastMessage({
            title: 'Folder defaults saved',
            message: `New ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders will inherit the saved profile.`,
            level: 'success'
        });
        return true;
    } catch (error) {
        showError(surfaceT("common.repair.folder-defaults-save-failed-3f6e03", "Folder defaults save failed"), error);
        return false;
    }
};

const clearFolderDefaults = async (type) => {
    const resolvedType = normalizeManagedType(type);
    try {
        const current = utils.normalizePrefs(prefsByType[resolvedType] || {});
        prefsByType[resolvedType] = await postPrefs(resolvedType, utils.normalizePrefs({
            ...current,
            folderDefaults: createEmptyFolderDefaultsRecord()
        }));
        renderFolderDefaultsPanel(resolvedType);
        refreshSectionHealthBadges();
        showToastMessage({
            title: 'Folder defaults cleared',
            message: `Saved ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder defaults were removed.`,
            level: 'success'
        });
        return true;
    } catch (error) {
        showError(surfaceT("common.repair.folder-defaults-reset-failed-a1e07f", "Folder defaults reset failed"), error);
        return false;
    }
};

const applySavedFolderDefaultsToAll = async (type) => {
    const resolvedType = normalizeManagedType(type);
    const defaults = getFolderDefaultsForType(resolvedType);
    if (!folderDefaultsProfileHasContent(defaults)) {
        showToastMessage({
            title: 'No saved defaults',
            message: `Save a ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder profile first.`,
            level: 'info'
        });
        return false;
    }

    const targetIds = Object.keys(getFolderMap(resolvedType));
    if (targetIds.length <= 0) {
        showToastMessage({
            title: 'No folders available',
            message: `Create at least one ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder first.`,
            level: 'info'
        });
        return false;
    }

    try {
        const expectedRevision = readFolderConfigurationRevision(resolvedType);
        if (expectedRevision === null) throw new Error('The current folder configuration revision is unavailable.');
        const endpoint = '/plugins/folderview.plus/server/apply_folder_settings.php';
        const request = { type: resolvedType, targetIds: JSON.stringify(targetIds), settings: JSON.stringify(defaults.profile), expectedRevision };
        const preview = (await apiPostJson(endpoint, { ...request, preview: '1' })).result;
        const result = preview.updatedCount
            ? (await apiPostJson(endpoint, { ...request, expectedRevision: preview.folderRevision })).result : preview;
        await Promise.allSettled([
            refreshType(resolvedType),
            refreshBackups(resolvedType, { quiet: true })
        ]);
        showToastMessage({
            title: 'Defaults applied',
            message: surfaceT("common.counts.profile-applied", "Saved profile applied. Updated: $1. Unchanged: $2. Skipped: $3.",
                Math.max(0, Number(result.updatedCount) || 0),
                Math.max(0, Number(result.unchangedCount) || 0),
                Math.max(0, (Array.isArray(result.skippedIds) ? result.skippedIds.length : 0) - (Number(result.unchangedCount) || 0))),
            level: 'success'
        });
        return true;
    } catch (error) {
        showError(surfaceT("common.repair.apply-defaults-to-all-failed-742c8f", "Apply defaults to all failed"), error);
        return false;
    }
};

const importThemeWorkspaceGithub = async () => {
    const source = String($('#fv-theme-github-source').val() || '').trim();
    if (!source) {
        showToastMessage({
            title: 'Enter a GitHub source',
            message: 'Use owner/repo, owner/repo/tree/branch, or a direct GitHub CSS URL.',
            level: 'info'
        });
        return false;
    }
    const imported = await getThemeWorkspaceApi().importGithub(source);
    if (imported && String($('#fv-theme-github-source').val() || '').trim() === source) {
        $('#fv-theme-github-source').val('');
    }
    return Boolean(imported);
};

const scanThemeWorkspaceGithub = async () => {
    const source = String($('#fv-theme-github-source').val() || '').trim();
    if (!source) {
        showToastMessage({
            title: 'Enter a GitHub source',
            message: 'Use owner/repo, owner/repo/tree/branch, or a direct GitHub CSS URL.',
            level: 'info'
        });
        return false;
    }
    await getThemeWorkspaceApi().scanGithub(source);
    return true;
};

const activateThemeWorkspaceTheme = async (themeId) => getThemeWorkspaceApi().activateTheme(themeId);
const deactivateThemeWorkspaceTheme = async () => getThemeWorkspaceApi().deactivateTheme();
const deleteThemeWorkspaceTheme = async (themeId) => getThemeWorkspaceApi().deleteTheme(themeId);
const updateThemeWorkspaceTheme = async (themeId) => getThemeWorkspaceApi().updateTheme(themeId);
const saveThemeWorkspaceCustomize = async () => getThemeWorkspaceApi().saveCustomize();
const checkThemeWorkspaceUpdates = async () => getThemeWorkspaceApi().checkUpdates();
const resetThemeWorkspaceTokens = async () => getThemeWorkspaceApi().resetTokens();

const isFolderPinned = (type, folderId) => {
    const pinned = Array.isArray(prefsByType[type]?.pinnedFolderIds) ? prefsByType[type].pinnedFolderIds : [];
    return pinned.includes(String(folderId || ''));
};

const normalizeHealthPrefs = (type, prefsOverride = null) => getSettingsHealthApi().normalizeHealthPrefs(type, prefsOverride);

const normalizeStatusMode = (value) => (
    String(value || '').trim().toLowerCase() === 'dominant' ? 'dominant' : 'summary'
);

const normalizeStatusDisplayMode = (value) => {
    const mode = String(value || '').trim().toLowerCase();
    return ['simple', 'balanced', 'detailed'].includes(mode) ? mode : 'balanced';
};

const normalizeStatusPrefs = (type, prefsOverride = null) => {
    const source = prefsOverride ? utils.normalizePrefs(prefsOverride) : utils.normalizePrefs(prefsByType[type]);
    const incoming = source?.status && typeof source.status === 'object' ? source.status : {};
    const warnRaw = Number(incoming.warnStoppedPercent);
    const warnStoppedPercent = Number.isFinite(warnRaw) ? Math.min(100, Math.max(0, Math.round(warnRaw))) : 60;
    return {
        mode: normalizeStatusMode(incoming.mode),
        displayMode: normalizeStatusDisplayMode(incoming.displayMode),
        trendEnabled: incoming.trendEnabled !== false,
        attentionAccent: incoming.attentionAccent !== false,
        warnStoppedPercent
    };
};

// Local completion and draft cleanup are needed before the optional wizard opens.
const setupCompletion = window.FolderViewPlusFoundationModules.wizardPersistence.createApi({
    window, constants: {
        setupDoneStorageKey: SETUP_ASSISTANT_DONE_STORAGE_KEY,
        wizardDoneStorageKey: WIZARD_DONE_STORAGE_KEY,
        draftStorageKey: SETUP_ASSISTANT_DRAFT_STORAGE_KEY
    }
});
const isSetupAssistantCompletedLocal = () => setupCompletion.isCompleted();
const markSetupAssistantCompletedLocal = () => setupCompletion.markCompleted();

const normalizeStatusFilterMode = (value) => {
    const mode = String(value || 'all').trim().toLowerCase();
    return ['all', 'started', 'paused', 'stopped', 'mixed', 'empty', 'unknown'].includes(mode) ? mode : 'all';
};

const normalizeQuickFolderFilterMode = (value, type = 'docker') => {
    const mode = String(value || 'all').trim().toLowerCase();
    const allowed = type === 'docker'
        ? ['all', 'pinned', 'stopped', 'empty', 'no-rules', 'has-updates']
        : ['all', 'pinned', 'stopped', 'empty', 'no-rules'];
    return allowed.includes(mode) ? mode : 'all';
};

const setQuickFolderFilter = (type = 'docker', mode = 'all') => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalizedMode = normalizeQuickFolderFilterMode(mode, resolvedType);
    const current = normalizeQuickFolderFilterMode(quickFolderFilterByType[resolvedType], resolvedType);
    quickFolderFilterByType[resolvedType] = current === normalizedMode ? 'all' : normalizedMode;
    persistTableUiState();
    renderQuickFolderFilters(resolvedType);
    scheduleTableRender(resolvedType, { filterOnly: true });
};

const getStatusFilterLabel = (mode) => {
    if (mode === 'started') {
        return 'started folders';
    }
    if (mode === 'paused') {
        return 'paused folders';
    }
    if (mode === 'stopped') {
        return 'stopped folders';
    }
    if (mode === 'mixed') {
        return 'mixed folders';
    }
    if (mode === 'empty') {
        return 'empty folders';
    }
    return 'all folders';
};

const getItemRuntimeStateKind = (type, itemInfo) => {
    const model = window.FolderViewPlusFoundationModules.runtimeMemberModel;
    return type === 'vm' ? model.vmRuntimeStateMeta(itemInfo).key : model.dockerRuntimeStateMeta(itemInfo).key;
};

const valueIsTruthy = (value) => {
    if (typeof value === 'boolean') {
        return value;
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) && value !== 0;
    }
    const text = String(value || '').trim().toLowerCase();
    return text === 'true' || text === '1' || text === 'yes' || text === 'on' || text === 'enabled';
};

const deriveFolderStatusKey = (countsByState, totalMembers) => {
    const total = Number(totalMembers) || 0;
    if (total <= 0) {
        return 'empty';
    }
    const started = Number(countsByState?.started || 0);
    const paused = Number(countsByState?.paused || 0);
    const stopped = Number(countsByState?.stopped || 0);
    const nonZeroKinds = [started, paused, stopped, total - started - paused - stopped].filter((value) => value > 0).length;
    if (nonZeroKinds > 1) {
        return 'mixed';
    }
    if (started > 0) {
        return 'started';
    }
    if (paused > 0) {
        return 'paused';
    }
    return stopped > 0 ? 'stopped' : 'unknown';
};

const statusClassForKey = (statusKey) => {
    if (statusKey === 'started') {
        return 'is-started';
    }
    if (statusKey === 'paused') {
        return 'is-paused';
    }
    if (statusKey === 'stopped') {
        return 'is-stopped';
    }
    if (statusKey === 'mixed') {
        return 'is-mixed';
    }
    return 'is-empty';
};

const statusLabelForKey = (statusKey) => {
    if (statusKey === 'started') {
        return surfaceT('started', 'Running');
    }
    if (statusKey === 'paused') {
        return 'Paused';
    }
    if (statusKey === 'stopped') {
        return 'Stopped';
    }
    if (statusKey === 'mixed') {
        return 'Mixed';
    }
    if (statusKey === 'unknown') {
        return surfaceT('common.runtime.unknown', 'Unknown');
    }
    return 'Empty';
};

const formatStatusSummaryText = (countsByState, totalMembers) => {
    const total = Number(totalMembers) || 0;
    if (total <= 0) {
        return 'Empty';
    }
    const parts = [];
    if ((countsByState?.started || 0) > 0) {
        parts.push(`${countsByState.started} started`);
    }
    if ((countsByState?.paused || 0) > 0) {
        parts.push(`${countsByState.paused} paused`);
    }
    if ((countsByState?.stopped || 0) > 0) {
        parts.push(`${countsByState.stopped} stopped`);
    }
    const unknown = total - (countsByState.started + countsByState.paused + countsByState.stopped);
    if (unknown > 0) parts.push(`${statusLabelForKey('unknown')} ${unknown}`);
    return parts.join(' | ');
};

const formatStatusDominantText = (statusKey, countsByState, totalMembers) => {
    const total = Number(totalMembers) || 0;
    if (total <= 0) {
        return 'Empty';
    }
    const label = statusLabelForKey(statusKey);
    if (statusKey === 'mixed' || statusKey === 'unknown') return label;
    const count = statusKey === 'started'
        ? Number(countsByState?.started || 0)
        : (statusKey === 'paused' ? Number(countsByState?.paused || 0) : Number(countsByState?.stopped || 0));
    return `${label} ${count}/${total}`;
};

const folderMatchesStatusFilter = (statusFilterMode, countsByState, totalMembers) => {
    const mode = normalizeStatusFilterMode(statusFilterMode);
    if (mode === 'all') {
        return true;
    }
    const total = Number(totalMembers) || 0;
    if (mode === 'empty') {
        return total <= 0;
    }
    if (total <= 0) {
        return false;
    }
    const started = Number(countsByState?.started || 0);
    const paused = Number(countsByState?.paused || 0);
    const stopped = Number(countsByState?.stopped || 0);
    if (mode === 'started') {
        return started > 0;
    }
    if (mode === 'paused') {
        return paused > 0;
    }
    if (mode === 'stopped') {
        return stopped > 0;
    }
    if (mode === 'mixed') {
        return deriveFolderStatusKey(countsByState, total) === 'mixed';
    }
    if (mode === 'unknown') return started + paused + stopped < total;
    return true;
};

const folderMatchesQuickFilter = ({
    type,
    mode,
    pinned = false,
    ruleCount = 0,
    members = 0,
    countsByState = {},
    updateCount = 0
}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalizedMode = normalizeQuickFolderFilterMode(mode, resolvedType);
    if (normalizedMode === 'all') {
        return true;
    }
    if (normalizedMode === 'pinned') {
        return pinned === true;
    }
    if (normalizedMode === 'no-rules') {
        return Number(ruleCount) <= 0;
    }
    if (normalizedMode === 'empty') {
        return Number(members) <= 0;
    }
    if (normalizedMode === 'stopped') {
        const total = Number(members) || 0;
        return total > 0
            && Number(countsByState?.started || 0) <= 0
            && Number(countsByState?.paused || 0) <= 0
            && Number(countsByState?.stopped || 0) === total;
    }
    if (normalizedMode === 'has-updates') {
        return resolvedType === 'docker' && Number(updateCount) > 0;
    }
    return true;
};

const summarizeStatusMembers = (label, names, maxItems = 6) => {
    const list = Array.isArray(names) ? names : [];
    if (!list.length) {
        return `${label}: none`;
    }
    const preview = list.slice(0, maxItems).join(', ');
    const extra = list.length > maxItems ? ` (+${list.length - maxItems} more)` : '';
    return `${label}: ${preview}${extra}`;
};
const getRowDetailsApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = rowDetailsModule.createApi({
            swal,
            escapeHtml,
            translate: surfaceT,
            getFolderMap: (type) => getFolderMap(type),
            getEffectiveMemberSnapshot: (type, folders) => getEffectiveMemberSnapshot(type, folders),
            getInfoByType: (type) => infoByType[type === 'vm' ? 'vm' : 'docker'] || {},
            getItemRuntimeStateKind,
            getFolderMemberStatus: (...args) => getSettingsHealthApi().getFolderMemberStatus(...args),
            isDockerUpdateAvailable,
            normalizeHealthPrefs,
            evaluateDockerFolderHealth,
            toggleHealthSeverityFilter
        });
        return cachedApi;
    };
})();
const showFolderHealthBreakdown = (...args) => getRowDetailsApi().showFolderHealthBreakdown(...args);

const getSettingsHealthApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = settingsHealthModule.createApi({
            utils,
            surfaceT,
            formatBytesShort,
            getPrefsByType: (type) => prefsByType[type === 'vm' ? 'vm' : 'docker'] || {},
            getInfoByType: (type) => infoByType[type === 'vm' ? 'vm' : 'docker'] || {},
            getItemRuntimeStateKind,
            deriveFolderStatusKey,
            valueIsTruthy
        });
        return cachedApi;
    };
})();

const getFolderSettingsTransferApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = folderSettingsTransferModule.createApi({ window });
        return cachedApi;
    };
})();

const getThemeWorkspaceApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = themeWorkspaceModule.createApi({
            window,
            document,
            getThemeSnapshot: () => lastThemeResolverSnapshot,
            shouldRenderSummary: () => shouldRefreshSecondaryAdvancedGroup('themes'),
            $,
            escapeHtml,
            apiGetJson,
            apiPostJson,
            showError,
            recordActivity: (message) => addActivityEntry(message, 'success')
        });
        return cachedApi;
    };
})();

const flushRecoveryPreferenceSaves = async () => {
    const availableTypes = ['docker', 'vm'].filter(type => !isSettingsConfigurationUnavailable(type));
    await Promise.all(availableTypes.map((type) => (
        diagnosticsPrefsCoordinator?.getSnapshot?.(type)?.hydrated === false
            ? diagnosticsPrefsCoordinator.hydrateFromServer(type, { replay: false })
            : null
    )));
    await Promise.all(availableTypes.map(type => diagnosticsPrefsCoordinator?.flush?.(type)));
};

const getSettingsWorkspacesApi = (() => {
    let cachedApi = null;
    return () => {
        window.FolderViewPlusFoundationModules?.folderView3MigrationApi?.configureHooks?.({
            reveal: () => { setSettingsMode('advanced'); setAdvancedTab('recovery'); applySettingsSectionVisibility(); scrollToSectionKey('recovery'); },
            beforeApply: flushRecoveryPreferenceSaves,
            afterApply: () => getSettingsWorkspacesApi().refreshAfterMigration()
        });
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = settingsWorkspacesModule.createApi({
            window,
            document,
            $,
            utils,
            escapeHtml,
            getFolderMap: (type) => getFolderMap(type),
            getFolderNameForId: (type, id) => folderNameForId(type, id),
            getSortedBackupsForType: (type) => getSortedBackupsForType(type),
            prefsByType, backupScheduleByType,
            formatTimestamp,
            writeSettingsStorage,
            RECOVERY_WORKSPACE_STORAGE_KEY,
            RULES_WORKSPACE_STORAGE_KEY,
            OPERATIONS_WORKSPACE_STORAGE_KEY,
            getActiveRecoveryWorkspaceTypeValue: () => activeRecoveryWorkspaceType,
            setActiveRecoveryWorkspaceTypeValue: (value) => {
                activeRecoveryWorkspaceType = value;
            },
            recoverySelectedBackupByType,
            filtersByType,
            persistTableUiState,
            renderBackupRows,
            createManualBackup,
            restoreLatestBackup,
            restoreBackupEntry,
            globalRollbackApi,
            rollbackLatestCheckpoint,
            offerRecoveryDockerOrderRetry,
            flushRecoveryPreferenceSaves,
            downloadBackupEntry,
            deleteBackupEntry,
            deleteAllBackupEntries,
            runScheduledBackupNow,
            compareBackupSnapshots,
            changeBackupSchedulePref,
            undoLatestChange,
            getActiveRulesWorkspaceTypeValue: () => activeRulesWorkspaceType,
            setActiveRulesWorkspaceTypeValue: (value) => {
                activeRulesWorkspaceType = value;
            },
            renderRulesTable,
            updateRuleLiveMatch,
            updateRuleValidationHint,
            getActiveOperationsWorkspaceTypeValue: () => activeOperationsWorkspaceType,
            setActiveOperationsWorkspaceTypeValue: (value) => {
                activeOperationsWorkspaceType = value;
            },
            templatesByType,
            selectedOperationsTemplateIdByType,
            downloadFile,
            toPrettyJson,
            showError,
            swal,
            apiGetJson,
            apiPostJson,
            selectJsonFile,
            showToastMessage,
            claimAdvancedOperationLock,
            releaseAdvancedOperationLock,
            refreshType,
            refreshBackups,
            refreshThemeWorkspace: () => getThemeWorkspaceApi().readWorkspace(),
            onWorkspaceSourceChange: refreshSettingsSearchAfterSourceChange,
            openImportApplyProgressDialog,
            updateImportApplyProgressDialog,
            closeImportApplyProgressDialog,
            ensureRuntimeConflictActionAllowed
        });
        return cachedApi;
    };
})();

const getBulkAssignmentApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        const bulkAssignmentModule = window.FolderViewPlusBulkAssignment || null;
        const bulkAssignmentSharedModule = window.FolderViewPlusBulkAssignmentShared || null;
        cachedApi = bulkAssignmentModule.createApi({
            window,
            document,
            $,
            utils,
            sharedModule: bulkAssignmentSharedModule,
            swal,
            escapeHtml,
            normalizeManagedType,
            normalizedFilter,
            readFolderConfigurationRevision,
            getFolderMap: (type) => getFolderMap(type),
            getFolderNameForId: (type, id) => folderNameForId(type, id),
            getInfoByType: (type) => infoByType[type === 'vm' ? 'vm' : 'docker'] || {},
            filtersByType,
            persistTableUiState,
            apiPostJson,
            getItemRuntimeStateKind,
            assertRuntimeConflictActionAllowed,
            createBackup,
            refreshType,
            refreshBackups,
            claimAdvancedOperationLock,
            releaseAdvancedOperationLock,
            showActionSummaryToast,
            trackDiagnosticsEvent,
            offerUndoAction,
            showError,
            requestAnimationFrameRef: window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null
        });
        return cachedApi;
    };
})();

let folderCreationApi = null;
const openFolderCreation = (type) => {
    const resolvedType = normalizeManagedType(type);
    if (!ensureRuntimeConflictActionAllowed(surfaceT('settings.groups.add', 'Add folder/group'))) return;
    document.querySelector(`.fv-basic-add-btn[data-fv-onclick="openFolderCreation('${resolvedType}')"]`)?.focus();
    folderCreationApi ||= window.FolderViewPlusFoundationModules?.folderGroups?.createApi({
        window, document, ui: window.FolderViewPlusUI, utils, translate: surfaceT,
        getGroups: (type) => utils.normalizePrefs(prefsByType[type]).folderGroups,
        saveGroups: (type, groups) => updatePrefsPartial(type, { folderGroups: utils.normalizeFolderGroups(groups) }, { immediate: true }),
        getBlueprints: (type) => STARTER_TEMPLATE_BLUEPRINTS[type] || [],
        getSmartIndexes: resolveStarterTemplateSmartIndexes,
        categoryLabel: (category) => window.FolderViewPlusI18n?.message(STARTER_TEMPLATE_CATEGORY_META[category]?.label || category) || category,
        getIcons: (type) => Object.values(getFolderMap(type) || {}).map(folder => folder.icon),
        ensureAllowed: () => ensureRuntimeConflictActionAllowed(surfaceT('settings.groups.add', 'Add folder/group')),
        async createFolders(type, folders) {
            const { creates, skipped } = window.FolderViewPlusFoundationModules.folderGroups.planCreates(folders, getFolderMap(type));
            if (creates.length) await requestFolderBatchMutation(type, { creates: creates.map(folder => ({ folder: buildStarterFolderPayload(folder.name, folder.icon) })) }, { expectedRevision: readFolderConfigurationRevision(type) });
            let refreshFailed = false;
            if (creates.length) {
                try { const refreshed = await refreshType(type); refreshFailed = refreshed?.hasErrors === true; } catch (_) { refreshFailed = true; }
            }
            return { created: creates.length, skipped, refreshFailed };
        },
        onCreated(type, result) {
            const message = surfaceT('settings.groups.created-summary', 'Folders created: $1. Existing folders skipped: $2.', result.created, result.skipped);
            addActivityEntry(message, result.refreshFailed ? 'warning' : 'success');
            showActionSummaryToast({ title: surfaceT('settings.groups.add', 'Add folder/group'), message: result.refreshFailed ? `${message} ${surfaceT('settings.groups.refresh-needed', 'The folders were saved. Refresh the page to show the latest configuration.')}` : message, level: result.refreshFailed ? 'warning' : result.created ? 'success' : 'info', durationMs: 5000, type });
        }
    });
    if (!folderCreationApi) { showError(surfaceT('settings.groups.unavailable', 'Folder creation is unavailable. Refresh the page and try again.')); return; }
    return folderCreationApi.open(resolvedType);
};

const readSettingsFolderRevision = (metadata) => Number.isSafeInteger(metadata?.folderRevision) && metadata.folderRevision >= 0
    ? metadata.folderRevision : null;

const readFolderConfigurationRevision = (type) => {
    const resolvedType = normalizeManagedType(type);
    return !isSettingsConfigurationUnavailable(resolvedType) && optimisticFoldersByType[resolvedType] === null
        ? folderSnapshotsByType[resolvedType].revision
        : null;
};

const refreshTreeIntegrityState = async (type, { reason } = {}) => {
    const resolvedType = normalizeManagedType(type);
    if (reason === 'verify') {
        const result = await refreshType(resolvedType, { configOnly: true });
        if (result?.hasErrors) {
            throw new Error((result.degradedReasons || []).join(' ') || surfaceT('legacy.surface.d23addee127033e3', 'Unable to refresh the current folder configuration.'));
        }
    }
    const snapshot = await apiGetJson('/plugins/folderview.plus/server/read.php', {
        data: { type: resolvedType, treeIntegrity: '1' }
    });
    const expectedRevision = readSettingsFolderRevision(snapshot?.metadata);
    if (expectedRevision === null) {
        throw new Error('The current folder configuration revision is unavailable.');
    }
    return { expectedRevision, folders: utils.normalizeFolderMap(snapshot.folders) };
};

const setTreeIntegrityBusy = (type, busy, operation = 'scan') => {
    const resolvedType = normalizeManagedType(type);
    const isBusy = busy === true;
    const label = operation === 'repair' ? 'Tree repair in progress' : 'Tree scan in progress';
    $(`#${resolvedType}-tree-scan, #${resolvedType}-tree-repair`)
        .prop('disabled', isBusy)
        .toggleClass('is-busy', isBusy)
        .attr('aria-busy', isBusy ? 'true' : 'false')
        .each((_, button) => {
            if (isBusy) {
                button.setAttribute('aria-label', label);
            } else {
                button.removeAttribute('aria-label');
            }
        });
};

const getSettingsRuntimeActionsApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = settingsRuntimeActionsModule.createApi({
            window,
            $,
            swal,
            utils,
            escapeHtml,
            normalizeManagedType,
            getFolderMap: (type) => getFolderMap(type),
            getFolderNameForId: (type, id) => folderNameForId(type, id),
            buildFolderHierarchyMeta,
            getFolderBranchIds,
            prefsByType,
            postPrefs,
            createBackup,
            refreshType,
            refreshBackups,
            offerUndoAction,
            showToastMessage,
            showError,
            downloadFile,
            buildDownloadDiagnosticsEventDetails,
            toPrettyJson,
            trackDiagnosticsEvent,
            getPluginVersion: () => pluginVersion,
            selectJsonFile,
            fetchFolders,
            applyImportOperations,
            requestFolderBatchMutation,
            ensureRuntimeConflictActionAllowed,
            treeIntegrityModule,
            refreshTreeIntegrityState,
            setTreeIntegrityBusy,
            TREE_INTEGRITY_DEPTH_WARN_LEVEL,
            setRuntimePreviewOutput: (...args) => getSettingsWorkspacesApi().setRuntimePreviewOutput(...args),
            buildRuntimePreviewHtml: (...args) => getSettingsWorkspacesApi().buildRuntimePreviewHtml(...args),
            getRuntimePlanForFolder,
            getRuntimeInfo: (type) => infoByType[type] || {},
            executeFolderRuntimeAction
        });
        return cachedApi;
    };
})();

const setInlineValidationHint = (targetId, text = '', level = 'info') => {
    const hint = $(`#${targetId}`);
    if (!hint.length) {
        return;
    }
    const normalized = String(text || '').trim();
    const levelClass = String(level || 'info').trim().toLowerCase();
    hint.removeClass('is-info is-success is-warning is-error');
    if (!normalized) {
        hint.text('');
        return;
    }
    hint.text(normalized).addClass(`is-${['success', 'warning', 'error'].includes(levelClass) ? levelClass : 'info'}`);
};

const promptStarterFolderName = async (type, suggestedName) => {
    const resolvedType = normalizeManagedType(type);
    const folderTypeLabel = resolvedType === 'docker' ? 'Docker' : 'VM';
    const initialValue = String(suggestedName || '').trim() || `New ${folderTypeLabel} Folder`;
    if (typeof window.swal !== 'function') {
        const fallback = window.prompt(surfaceT("legacy.surface.cb9eb0da18927732", "Create $1 folder", folderTypeLabel), initialValue);
        return String(fallback || '').trim();
    }
    return new Promise((resolve) => {
        swal({
            title: `Create ${folderTypeLabel} folder`,
            text: 'Enter a folder name. You can change icon/settings after create.',
            type: 'input',
            inputValue: initialValue,
            showCancelButton: true,
            confirmButtonText: 'Create',
            cancelButtonText: 'Cancel',
            closeOnConfirm: false
        }, (value) => {
            if (value === false) {
                resolve('');
                return;
            }
            const name = String(value || '').trim();
            if (!name) {
                if (typeof swal.showInputError === 'function') {
                    swal.showInputError(surfaceT("common.runtime.folder-name-is-required", "Folder name is required."));
                }
                return false;
            }
            swal.close();
            resolve(name);
            return true;
        });
    });
};

const renderFirstRunQuickPathPanel = () => {
    const panel = $('#fv-first-run-panel');
    if (!panel.length) {
        return;
    }
    const dockerCount = Object.keys(typeFolders('docker') || {}).length;
    const vmCount = Object.keys(typeFolders('vm') || {}).length;
    const state = `${dockerCount > 0}:${vmCount > 0}`;
    if (panel.attr('data-fv-quick-path') === state) return;
    panel.attr('data-fv-quick-path', state);
    if (dockerCount > 0 && vmCount > 0) {
        panel.hide().empty();
        return;
    }

    const needsDocker = dockerCount <= 0;
    const needsVm = vmCount <= 0;
    const parts = [];
    if (needsDocker) {
        parts.push('Docker folders not set up yet');
    }
    if (needsVm) {
        parts.push('VM folders not set up yet');
    }
    const title = parts.length ? `Quick start: ${parts.join(' and ')}` : 'Quick start';
    const help = 'Use one of these shortcuts to get organized quickly. You can still adjust everything manually afterward.';
    const buttons = [];
    if (needsDocker) {
        buttons.push('<button type="button" data-fv-empty-action="create" data-fv-type="docker"><i class="fa fa-plus-circle"></i> Create Docker folder</button>');
        buttons.push('<button type="button" data-fv-empty-action="templates" data-fv-type="docker"><i class="fa fa-th-large"></i> Docker templates</button>');
        buttons.push('<button type="button" data-fv-empty-action="import" data-fv-type="docker"><i class="fa fa-upload"></i> Import Docker config</button>');
    }
    if (needsVm) {
        buttons.push('<button type="button" data-fv-empty-action="create" data-fv-type="vm"><i class="fa fa-plus-circle"></i> Create VM folder</button>');
        buttons.push('<button type="button" data-fv-empty-action="templates" data-fv-type="vm"><i class="fa fa-th-large"></i> VM templates</button>');
        buttons.push('<button type="button" data-fv-empty-action="import" data-fv-type="vm"><i class="fa fa-upload"></i> Import VM config</button>');
    }
    buttons.push('<button type="button" data-fv-empty-action="wizard"><i class="fa fa-magic"></i> Open setup wizard</button>');

    panel.html(`
        <div class="fv-first-run-title">${escapeHtml(title)}</div>
        <div class="fv-first-run-help">${escapeHtml(help)}</div>
        <div class="fv-first-run-actions">${buttons.join('')}</div>
    `).show();
};

const buildStatusSnapshot = (...args) => getSettingsHealthApi().buildStatusSnapshot(...args);
const isDockerUpdateAvailable = (...args) => getSettingsHealthApi().isDockerUpdateAvailable(...args);
const formatGiBFromKiB = (...args) => getSettingsHealthApi().formatGiBFromKiB(...args);
const formatVmMemoryLabel = (...args) => getSettingsHealthApi().formatVmMemoryLabel(...args);
const collectVmFolderResources = (...args) => getSettingsHealthApi().collectVmFolderResources(...args);
const evaluateVmResourceBadge = (...args) => getSettingsHealthApi().evaluateVmResourceBadge(...args);
const hasInvalidFolderRegex = (...args) => getSettingsHealthApi().hasInvalidFolderRegex(...args);
const buildTypeHealthMetrics = (...args) => getSettingsHealthApi().buildTypeHealthMetrics(...args);

const getSettingsMembership = (type, folders, displayFolderIds = []) => {
    const info = infoByType[type] || {};
    const names = Object.keys(info);
    const rules = prefsByType[type]?.autoRules || [];
    return utils.buildMembershipSnapshot({ type, folders: folders || {}, names, infoByName: info, rules, displayFolderIds });
};

const getEffectiveMemberSnapshot = (type, folders, displayFolderIds = []) => {
    const membership = getSettingsMembership(type, folders, displayFolderIds);
    const snapshot = {};
    for (const [folderId, folder] of Object.entries(folders || {})) {
        snapshot[String(folderId)] = utils.getEffectiveFolderMembers({ type, folderId, folder, folders, snapshot: membership });
    }
    return snapshot;
};

const getRuntimePlanForFolder = (type, folderId, action, info = infoByType[type] || {}) => {
    const folders = getFolderMap(type);
    const folder = folders[folderId];
    if (!folder) {
        return null;
    }
    return utils.planFolderRuntimeAction({
        type,
        folderId,
        folder,
        folders,
        names: Object.keys(info),
        infoByName: info,
        rules: prefsByType[type]?.autoRules || [],
        action
    });
};

const normalizedFilter = (value) => String(value || '').trim().toLowerCase();
const TABLE_COLUMN_SELECTOR_MAP = settingsTableModule.TABLE_COLUMN_SELECTOR_MAP;
const normalizeSettingsTableColumnWidthPreset = settingsTableModule.normalizeSettingsTableColumnWidthPreset;
const normalizeSettingsTablePreset = settingsTableModule.normalizeSettingsTablePreset;
const buildPresetColumnVisibilityForType = settingsTableModule.buildPresetColumnVisibilityForType;
const getSettingsTablePrefs = (type, prefsOverride = null) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const sourcePrefs = prefsOverride ? utils.normalizePrefs(prefsOverride) : utils.normalizePrefs(prefsByType[resolvedType]);
    const incoming = sourcePrefs && typeof sourcePrefs.settingsTable === 'object' ? sourcePrefs.settingsTable : {};
    const preset = normalizeSettingsTablePreset(incoming.preset);
    const columns = normalizeColumnVisibilityForType(
        resolvedType,
        incoming.columns && typeof incoming.columns === 'object'
            ? incoming.columns
            : buildPresetColumnVisibilityForType(resolvedType, preset)
    );
    return {
        preset,
        columns,
        nameWidth: normalizeSettingsTableColumnWidthPreset(incoming.nameWidth),
        actionsWidth: normalizeSettingsTableColumnWidthPreset(incoming.actionsWidth)
    };
};
const syncSettingsTableStateFromPrefs = (type, prefsOverride = null) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const settingsTable = getSettingsTablePrefs(resolvedType, prefsOverride);
    columnPresetByType[resolvedType] = settingsTable.preset;
    columnVisibilityByType[resolvedType] = settingsTable.columns;
    settingsTableWidthPresetByType[resolvedType] = {
        name: settingsTable.nameWidth,
        actions: settingsTable.actionsWidth
    };
    return settingsTable;
};
const buildNextSettingsTablePrefs = (type, patch = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const current = utils.normalizePrefs(prefsByType[resolvedType] || {});
    const currentSettingsTable = getSettingsTablePrefs(resolvedType, current);
    const nextPreset = normalizeSettingsTablePreset(
        Object.prototype.hasOwnProperty.call(patch, 'preset') ? patch.preset : currentSettingsTable.preset
    );
    const nextColumns = normalizeColumnVisibilityForType(
        resolvedType,
        Object.prototype.hasOwnProperty.call(patch, 'columns') ? patch.columns : currentSettingsTable.columns
    );
    return utils.normalizePrefs({
        ...current,
        settingsTable: {
            preset: nextPreset,
            columns: nextColumns,
            nameWidth: normalizeSettingsTableColumnWidthPreset(
                Object.prototype.hasOwnProperty.call(patch, 'nameWidth') ? patch.nameWidth : currentSettingsTable.nameWidth
            ),
            actionsWidth: normalizeSettingsTableColumnWidthPreset(
                Object.prototype.hasOwnProperty.call(patch, 'actionsWidth') ? patch.actionsWidth : currentSettingsTable.actionsWidth
            )
        }
    });
};
const normalizeColumnVisibilityForType = settingsTableModule.normalizeColumnVisibilityForType;

const TABLE_COLUMN_RESIZE_CONFIG_BY_TYPE = settingsTableModule.TABLE_COLUMN_RESIZE_CONFIG_BY_TYPE;

const TABLE_COLUMN_RESIZE_KEYS_BY_TYPE = settingsTableModule.TABLE_COLUMN_RESIZE_KEYS_BY_TYPE;

const getSettingsTableElement = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const tbodyId = tableIdByType[resolvedType];
    const tbody = document.querySelector(`tbody#${tbodyId}`);
    if (!tbody) {
        return null;
    }
    return tbody.closest('table');
};

const normalizeSingleColumnWidth = settingsTableModule.normalizeSingleColumnWidth;

const normalizeHealthSeverityFilterMode = (mode) => {
    const normalized = String(mode || '').trim().toLowerCase();
    if (normalized === 'good' || normalized === 'maintenance' || normalized === 'warn' || normalized === 'critical' || normalized === 'empty') {
        return normalized;
    }
    return 'all';
};

const buildTableUiStatePayload = () => ({
    filters: {
        docker: { ...(filtersByType.docker || {}) },
        vm: { ...(filtersByType.vm || {}) }
    },
    quick: {
        docker: normalizeQuickFolderFilterMode(quickFolderFilterByType.docker, 'docker'),
        vm: normalizeQuickFolderFilterMode(quickFolderFilterByType.vm, 'vm')
    },
    healthSeverity: {
        docker: normalizeHealthSeverityFilterMode(healthSeverityFilterByType.docker),
        vm: normalizeHealthSeverityFilterMode(healthSeverityFilterByType.vm)
    },
    dockerUpdatesOnlyFilter: dockerUpdatesOnlyFilter === true,
    treeCollapsed: {
        docker: Array.from(collapsedTreeParentsByType.docker || []),
        vm: Array.from(collapsedTreeParentsByType.vm || [])
    },
    treeReorderMode: {
        docker: mobileTreeReorderModeByType.docker === true,
        vm: mobileTreeReorderModeByType.vm === true
    },
    advancedSearch: {
        byTab: normalizeAdvancedSearchMap(settingsUiState.advancedSearchByTab),
        basicQuery: normalizedFilter(settingsUiState.basicSearchQuery),
        query: normalizedFilter(settingsUiState.query),
        searchAll: settingsUiState.searchAllAdvanced === true
    }
});

const viewSettingsUiStateStore = viewSettingsModule?.createUiStateStore?.({
    storage: settingsBrowserStorage,
    writer: settingsStorageWriter,
    storageKey: TABLE_UI_STATE_STORAGE_KEY,
    normalizers: {
        filter: normalizedFilter,
        quick: normalizeQuickFolderFilterMode,
        healthSeverity: normalizeHealthSeverityFilterMode,
        advancedSearchMap: normalizeAdvancedSearchMap
    }
})?.start?.() || null;

const persistTableUiState = () => {
    viewSettingsUiStateStore?.save?.(buildTableUiStatePayload());
};

const restoreTableUiState = () => {
    const source = viewSettingsUiStateStore?.restore?.();
    if (!source) {
        return;
    }
    ['docker', 'vm'].forEach((resolvedType) => {
        filtersByType[resolvedType] = { ...source.filters[resolvedType] };
        quickFolderFilterByType[resolvedType] = source.quick[resolvedType];
        healthSeverityFilterByType[resolvedType] = source.healthSeverity[resolvedType];
        // Status filters are intentionally session-only. Older Status Details
        // popups persisted this value and could make saved folders appear missing.
        statusFilterByType[resolvedType] = 'all';
        collapsedTreeParentsByType[resolvedType] = new Set(source.treeCollapsed[resolvedType]);
        mobileTreeReorderModeByType[resolvedType] = source.treeReorderMode[resolvedType] === true;
    });
    settingsUiState.advancedSearchByTab = source.advancedSearch.byTab;
    settingsUiState.basicSearchQuery = source.advancedSearch.basicQuery;
    if (typeof source.advancedSearch.query === 'string') {
        settingsUiState.query = source.advancedSearch.query;
    } else if (settingsUiState.mode === 'advanced') {
        settingsUiState.query = readActiveAdvancedSearchQuery();
    }
    settingsUiState.searchAllAdvanced = source.advancedSearch.searchAll === true;
    dockerUpdatesOnlyFilter = source.dockerUpdatesOnlyFilter === true;
};

const applyColumnVisibility = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const tbodyId = tableIdByType[resolvedType];
    const tbody = $(`tbody#${tbodyId}`);
    if (!tbody.length) {
        return;
    }
    const table = tbody.closest('table');
    const selectors = TABLE_COLUMN_SELECTOR_MAP[resolvedType] || {};
    const state = normalizeColumnVisibilityForType(resolvedType, columnVisibilityByType[resolvedType]);
    Object.entries(selectors).forEach(([key, target]) => {
        const visible = state[key] !== false;
        table.find(String(target.header || '')).toggleClass('fv-col-hidden', !visible);
        table.find(String(target.cell || '')).toggleClass('fv-col-hidden', !visible);
    });
};

const applySingleColumnWidth = (type, key, widthPx, compact) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const table = getSettingsTableElement(resolvedType);
    if (!table) {
        return;
    }
    const config = TABLE_COLUMN_RESIZE_CONFIG_BY_TYPE[resolvedType]?.[key];
    if (!config) {
        return;
    }
    const targets = table.querySelectorAll(`${config.header}, ${config.cell}`);
    const width = normalizeSingleColumnWidth(resolvedType, key, widthPx);
    targets.forEach((element) => {
        if (!width || compact) {
            element.style.removeProperty('width');
            element.style.removeProperty('min-width');
            element.style.removeProperty('max-width');
            return;
        }
        element.style.setProperty('width', `${width}px`, 'important');
        element.style.setProperty('min-width', `${width}px`, 'important');
        element.style.setProperty('max-width', `${width}px`, 'important');
    });
};

const buildEffectiveSettingsTableWidths = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    return settingsTableModule.buildEffectiveSettingsTableWidths(resolvedType, settingsTableWidthPresetByType[resolvedType] || {});
};

const applyColumnWidths = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const keys = TABLE_COLUMN_RESIZE_KEYS_BY_TYPE[resolvedType] || [];
    const widths = buildEffectiveSettingsTableWidths(resolvedType);
    const compact = shouldUseCompactMobileLayout();
    keys.forEach((key) => {
        applySingleColumnWidth(resolvedType, key, widths[key], compact);
    });
};

const persistSettingsTableState = async (type, patch = {}, options = {}) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const rerender = options.rerender === true;
    const currentPrefs = prefsByType[resolvedType] || utils.normalizePrefs({});
    const previousState = {
        preset: columnPresetByType[resolvedType],
        columns: { ...(columnVisibilityByType[resolvedType] || {}) }
    };
    try {
        const nextPrefs = buildNextSettingsTablePrefs(resolvedType, patch);
        prefsByType[resolvedType] = await postPrefs(resolvedType, nextPrefs);
        syncSettingsTableStateFromPrefs(resolvedType, prefsByType[resolvedType]);
        renderSettingsTableLayoutControls(resolvedType);
        renderColumnVisibilityControls(resolvedType);
        if (rerender) {
            scheduleTableRender(resolvedType);
        } else {
            applyColumnVisibility(resolvedType);
            applyColumnWidths(resolvedType);
        }
    } catch (error) {
        prefsByType[resolvedType] = currentPrefs;
        columnPresetByType[resolvedType] = previousState.preset;
        columnVisibilityByType[resolvedType] = previousState.columns;
        renderSettingsTableLayoutControls(resolvedType);
        renderColumnVisibilityControls(resolvedType);
        applyColumnVisibility(resolvedType);
        applyColumnWidths(resolvedType);
        showError(surfaceT("common.repair.settings-table-preferences-save-failed-5207c3", "Settings table preferences save failed"), error);
    }
};

const renderColumnVisibilityControls = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const state = normalizeColumnVisibilityForType(resolvedType, columnVisibilityByType[resolvedType]);
    const schema = SETTINGS_TABLE_COLUMN_SCHEMA_BY_TYPE[resolvedType] || [];
    schema.forEach((entry) => {
        if (!entry.fieldId) {
            return;
        }
        $(`#${entry.fieldId}`).prop('checked', state[entry.key] === true);
    });
};

const renderSettingsTableLayoutControls = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const preset = normalizeSettingsTablePreset(columnPresetByType[resolvedType]);
    const widthPresets = settingsTableWidthPresetByType[resolvedType] || {};
    $(`[data-fv-table-preset^="${resolvedType}:"]`).removeClass('is-active');
    $(`[data-fv-table-preset="${resolvedType}:${preset}"]`).addClass('is-active');
    $(`#${resolvedType}-table-name-width`).val(normalizeSettingsTableColumnWidthPreset(widthPresets.name));
    $(`#${resolvedType}-table-actions-width`).val(normalizeSettingsTableColumnWidthPreset(widthPresets.actions));
};

const setFilterQuery = (section, type, value) => {
    if (!filtersByType[type] || !Object.prototype.hasOwnProperty.call(filtersByType[type], section)) {
        return;
    }
    filtersByType[type][section] = normalizedFilter(value);
    persistTableUiState();
    if (section === 'folders') {
        scheduleTableRender(type, { filterOnly: true });
        return;
    }
    if (section === 'rules') {
        renderRulesTable(type);
        return;
    }
    if (section === 'backups') {
        renderBackupRows(type);
        return;
    }
    if (section === 'templates') {
        renderTemplateRows(type);
    }
};

const normalizeRecoveryWorkspaceType = (...args) => getSettingsWorkspacesApi().normalizeRecoveryWorkspaceType(...args);

const normalizeRulesWorkspaceType = (...args) => getSettingsWorkspacesApi().normalizeRulesWorkspaceType(...args);

const getActiveRecoveryWorkspaceType = (...args) => getSettingsWorkspacesApi().getActiveRecoveryWorkspaceType(...args);

const getSortedBackupsForType = (type) => {
    const resolvedType = normalizeRecoveryWorkspaceType(type);
    // The server orders snapshots with timestamps more precise than the display value.
    return Array.isArray(backupsByType[resolvedType]) ? backupsByType[resolvedType].slice() : [];
};

const buildRecoveryOverviewHtml = (...args) => getSettingsWorkspacesApi().buildRecoveryOverviewHtml(...args);
const buildRecoveryBackupHistoryHtml = (...args) => getSettingsWorkspacesApi().buildRecoveryBackupHistoryHtml(...args);
const syncVisibleRecoveryCompareControls = (...args) => getSettingsWorkspacesApi().syncVisibleRecoveryCompareControls(...args);
const syncHiddenRecoveryCompareControls = (...args) => getSettingsWorkspacesApi().syncHiddenRecoveryCompareControls(...args);
const renderRecoveryWorkspace = (...args) => getSettingsWorkspacesApi().renderRecoveryWorkspace(...args);
const syncRecoveryWorkspaceUi = (...args) => getSettingsWorkspacesApi().syncRecoveryWorkspaceUi(...args);
const setRecoveryWorkspaceType = (...args) => getSettingsWorkspacesApi().setRecoveryWorkspaceType(...args);
const selectActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().selectActiveRecoveryBackup(...args);
const toggleAllRecoverySnapshots = (...args) => getSettingsWorkspacesApi().toggleAllRecoverySnapshots(...args);
const toggleRecoveryDisclosure = (...args) => getSettingsWorkspacesApi().toggleRecoveryDisclosure(...args);
const filterActiveRecoveryBackups = (...args) => getSettingsWorkspacesApi().filterActiveRecoveryBackups(...args);
const createActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().createActiveRecoveryBackup(...args);
const restoreLatestActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().restoreLatestActiveRecoveryBackup(...args);
const restoreSelectedActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().restoreSelectedActiveRecoveryBackup(...args);
const downloadSelectedActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().downloadSelectedActiveRecoveryBackup(...args);
const deleteSelectedActiveRecoveryBackup = (...args) => getSettingsWorkspacesApi().deleteSelectedActiveRecoveryBackup(...args);
const deleteAllActiveRecoveryBackups = (...args) => getSettingsWorkspacesApi().deleteAllActiveRecoveryBackups(...args);
const runActiveRecoveryScheduler = (...args) => getSettingsWorkspacesApi().runActiveRecoveryScheduler(...args);
const compareActiveRecoverySnapshots = (...args) => getSettingsWorkspacesApi().compareActiveRecoverySnapshots(...args);
const openActiveRecoverySnapshotCompare = () => openBackupComparePicker(getActiveRecoveryWorkspaceType());
const setRulesWorkspaceType = (...args) => getSettingsWorkspacesApi().setRulesWorkspaceType(...args);
const changeActiveBackupSchedulePref = (...args) => getSettingsWorkspacesApi().changeActiveBackupSchedulePref(...args);
const undoActiveRecoveryChange = (...args) => getSettingsWorkspacesApi().undoActiveRecoveryChange(...args);
const syncRulesWorkspaceUi = (...args) => getSettingsWorkspacesApi().syncRulesWorkspaceUi(...args);
const exportEnvironmentSnapshot = (...args) => getSettingsWorkspacesApi().exportEnvironmentSnapshot(...args);
const importEnvironmentSnapshot = (...args) => getSettingsWorkspacesApi().importEnvironmentSnapshot(...args);

const getHealthSeverityFilterLabel = (mode) => {
    if (mode === 'good') {
        return 'good health';
    }
    if (mode === 'maintenance') {
        return 'maintenance health';
    }
    if (mode === 'warn') {
        return 'warn health';
    }
    if (mode === 'critical') {
        return 'critical health';
    }
    if (mode === 'empty') {
        return 'empty health';
    }
    return 'all health';
};

const applyHealthProfilePreset = (health, profile) => settingsHealthModule.applyHealthProfilePreset(health, profile);
const syncHealthSummaryVisibility = (host, enabled) => settingsHealthModule.syncHealthSummaryVisibility(host, enabled);
const resolveFolderHealthPolicy = (folder, fallbackThreshold) => getSettingsHealthApi().resolveFolderHealthPolicy(folder, fallbackThreshold);
const evaluateDockerFolderHealth = (folder, members, countsByState, updateCount, fallbackWarnThreshold) => getSettingsHealthApi().evaluateDockerFolderHealth(folder, members, countsByState, updateCount, fallbackWarnThreshold);

const toggleDockerUpdatesFilter = (hasUpdatesInRow = false) => {
    if (dockerUpdatesOnlyFilter) {
        dockerUpdatesOnlyFilter = false;
        persistTableUiState();
        scheduleTableRender('docker', { filterOnly: true });
        return;
    }
    if (hasUpdatesInRow) {
        dockerUpdatesOnlyFilter = true;
        persistTableUiState();
        scheduleTableRender('docker', { filterOnly: true });
        return;
    }
    swal({
        title: 'No updates in this folder',
        text: 'Choose a folder with updates to enable the updates-only filter.',
        type: 'info'
    });
};

const toggleHealthSeverityFilter = (type = 'docker', severity = 'all') => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const target = normalizeHealthSeverityFilterMode(severity);
    const current = normalizeHealthSeverityFilterMode(healthSeverityFilterByType[resolvedType]);
    healthSeverityFilterByType[resolvedType] = current === target ? 'all' : target;
    persistTableUiState();
    scheduleTableRender(resolvedType, { filterOnly: true });
};

const toggleStatusFilter = (type = 'docker', statusKey = 'all') => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const target = normalizeStatusFilterMode(statusKey);
    const current = normalizeStatusFilterMode(statusFilterByType[resolvedType]);
    statusFilterByType[resolvedType] = current === target ? 'all' : target;
    persistTableUiState();
    scheduleTableRender(resolvedType, { filterOnly: true });
};

const clearFolderTableFilters = (type = 'docker') => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    if (filtersByType[resolvedType]) {
        filtersByType[resolvedType].folders = '';
        $(`#${resolvedType}-folder-filter`).val('');
    }
    healthSeverityFilterByType[resolvedType] = 'all';
    statusFilterByType[resolvedType] = 'all';
    quickFolderFilterByType[resolvedType] = 'all';
    if (resolvedType === 'docker') {
        dockerUpdatesOnlyFilter = false;
    }
    persistTableUiState();
    renderQuickFolderFilters(resolvedType);
    scheduleTableRender(resolvedType, { filterOnly: true });
};

const recordFatalBannerRequestResult = (method, url, source, outcome, error = null) => {
    const message = trimFatalBannerDiagnosticString(error?.message || error);
    recordFatalBannerRequest({
        method,
        url,
        outcome,
        source,
        status: extractFatalBannerStatus(error),
        traceId: extractFatalBannerTraceId(error),
        category: error ? inferFatalBannerCategory(error, 'request-failed') : 'ok',
        detail: message,
        responseSnippet: extractFatalBannerResponseSnippet(error)
    });
};

const apiGetText = async (url, options = {}) => {
    try {
        const response = await requestClient.getText(url, options);
        recordFatalBannerRequestResult('GET', url, 'apiGetText', 'ok');
        return response;
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'request',
            category: inferFatalBannerCategory(error, 'request-failed'),
            action: `GET ${url}`
        });
        recordFatalBannerRequestResult('GET', url, 'apiGetText', 'error', error);
        recordRequestErrorTelemetry('GET', url, error, {
            source: 'apiGetText',
            retries: options?.retries,
            timeoutMs: options?.timeoutMs
        });
        throw error;
    }
};

const apiPostText = async (url, data = {}, options = {}) => {
    try {
        const response = await requestClient.postText(url, data, options);
        recordFatalBannerRequestResult('POST', url, 'apiPostText', 'ok');
        return response;
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'request',
            category: inferFatalBannerCategory(error, 'request-failed'),
            action: `POST ${url}`
        });
        recordFatalBannerRequestResult('POST', url, 'apiPostText', 'error', error);
        recordRequestErrorTelemetry('POST', url, error, {
            source: 'apiPostText',
            retries: options?.retries,
            timeoutMs: options?.timeoutMs
        });
        throw error;
    }
};

const apiGetJson = async (url, options = {}) => {
    try {
        const response = await requestClient.getJson(url, options);
        recordFatalBannerRequestResult('GET', url, 'apiGetJson', 'ok');
        return response;
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'request',
            category: inferFatalBannerCategory(error, 'request-failed'),
            action: `GET ${url}`
        });
        recordFatalBannerRequestResult('GET', url, 'apiGetJson', 'error', error);
        recordRequestErrorTelemetry('GET', url, error, {
            source: 'apiGetJson',
            retries: options?.retries,
            timeoutMs: options?.timeoutMs
        });
        throw error;
    }
};

const apiPostJson = async (url, data = {}, options = {}) => {
    try {
        const response = await requestClient.postJson(url, data, options);
        recordFatalBannerRequestResult('POST', url, 'apiPostJson', 'ok');
        return response;
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'request',
            category: inferFatalBannerCategory(error, 'request-failed'),
            action: `POST ${url}`
        });
        recordFatalBannerRequestResult('POST', url, 'apiPostJson', 'error', error);
        recordRequestErrorTelemetry('POST', url, error, {
            source: 'apiPostJson',
            retries: options?.retries,
            timeoutMs: options?.timeoutMs
        });
        throw error;
    }
};

const requestFolderBatchMutation = async (type, operations, options = {}) => {
    const resolvedType = normalizeManagedType(type);
    const safeOperations = operations && typeof operations === 'object' && !Array.isArray(operations)
        ? operations
        : {};
    const payload = {
        type: resolvedType,
        operations: JSON.stringify({
            deletes: Array.isArray(safeOperations.deletes) ? safeOperations.deletes : [],
            upserts: Array.isArray(safeOperations.upserts) ? safeOperations.upserts : [],
            creates: Array.isArray(safeOperations.creates) ? safeOperations.creates : [],
            ...(options.backupReason ? { backupReason: options.backupReason } : {}),
            ...(safeOperations.preserveParentLinks === true ? { preserveParentLinks: true } : {}),
            ...(Array.isArray(safeOperations.manualOrder) ? {
                manualOrder: safeOperations.manualOrder,
                expectedPrefsRevision: safeOperations.expectedPrefsRevision
            } : {})
        })
    };
    if (options?.expectedRevision !== null && options?.expectedRevision !== undefined && options?.expectedRevision !== '') {
        payload.expectedRevision = String(options.expectedRevision);
    }
    Object.assign(payload, options.setupApply?.fields());
    const response = await apiPostJson('/plugins/folderview.plus/server/batch.php', payload);
    if (!response?.ok || !response?.result) {
        throw new Error(response?.error || 'Folder batch transaction failed.');
    }
    options.setupApply?.acknowledge(response);
    return response.result;
};

const fetchPluginVersion = async () => {
    try {
        setFatalBannerPhase('version-fetch');
        recordFatalBannerAction('Fetch plugin version');
        pluginVersion = String(await apiGetText('/plugins/folderview.plus/server/version.php')).trim() || '0.0.0';
        setFatalBannerEnvironment({
            pluginVersion
        });
        markFatalBannerStep('Loaded plugin version');
    } catch (error) {
        annotateFatalBannerError(error, {
            phase: 'version-fetch',
            category: inferFatalBannerCategory(error, 'request-failed'),
            action: 'Fetch plugin version'
        });
        pluginVersion = '0.0.0';
        setFatalBannerEnvironment({
            pluginVersion
        });
    }
};

const fetchCurrentUpdateNotes = async () => apiGetJson('/plugins/folderview.plus/server/update_notes.php');
const UPDATE_NOTES_CATEGORY_META = {
    feature: {
        label: 'Feature Update',
        className: 'is-feature'
    },
    bugfix: {
        label: 'Bug Fix Update',
        className: 'is-bugfix'
    },
    security: {
        label: 'Security Update',
        className: 'is-security'
    },
    performance: {
        label: 'Performance Update',
        className: 'is-performance'
    },
    ui: {
        label: 'UI/UX Update',
        className: 'is-ui'
    },
    maintenance: {
        label: 'Maintenance Update',
        className: 'is-maintenance'
    },
    mixed: {
        label: 'Mixed Update',
        className: 'is-mixed'
    }
};

const normalizeUpdateNotesCategoryId = (value) => {
    const normalized = String(value || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(UPDATE_NOTES_CATEGORY_META, normalized)
        ? normalized
        : 'bugfix';
};

let updateNotesCategoryTags = [];
const normalizeReleaseNoteCategoryTags = (value) => {
    const seen = new Set();
    return (Array.isArray(value) ? value : [])
        .map((tag) => String(tag || '').trim())
        .filter((tag) => {
            const key = tag.toLowerCase();
            if (!/^[a-z][a-z0-9 /-]{0,39}$/i.test(tag) || seen.has(key)) {
                return false;
            }
            seen.add(key);
            return true;
        });
};

const stripUpdateNotesLineDecoration = (line) => {
    let cleaned = String(line || '')
        .trim()
        .replace(/^#{1,6}\s+/, '')
        .trim();
    const lowered = cleaned.toLowerCase();
    const matchedTag = updateNotesCategoryTags.find((tag) => lowered.startsWith(`${tag.toLowerCase()}:`));
    if (matchedTag) {
        cleaned = cleaned.slice(matchedTag.length + 1).trim();
    }
    return cleaned;
};

const buildUpdateNotesHeadline = (lines, version = '') => {
    const normalizedLines = Array.isArray(lines)
        ? lines.map((line) => String(line || '').trim()).filter((line) => line !== '' && line !== '...')
        : [];
    const heading = normalizedLines.find((line) => /^#{1,6}\s+\S/.test(line));
    if (heading) {
        return stripUpdateNotesLineDecoration(heading);
    }
    const preferredLine = normalizedLines.find((line) => !/^(?:Quality|Test|Maintenance):\s*/i.test(line));
    const actualLine = stripUpdateNotesLineDecoration(preferredLine || normalizedLines[0] || '');
    if (actualLine) {
        return actualLine;
    }
    const safeVersion = String(version || '').trim();
    return safeVersion
        ? `Release notes are unavailable for FolderView Plus ${safeVersion}.`
        : 'Release notes are unavailable for this installed version.';
};

const getUpdateNotesSeenVersion = () => {
    try {
        return String(localStorage.getItem(UPDATE_NOTES_SEEN_VERSION_STORAGE_KEY) || '').trim();
    } catch (_error) {
        return '';
    }
};

const setUpdateNotesSeenVersion = (version) => {
    try {
        writeSettingsStorage(UPDATE_NOTES_SEEN_VERSION_STORAGE_KEY, String(version || '').trim(), { delayMs: 50, idle: true });
    } catch (_error) {
        // Best effort only.
    }
};

const readSettingsStorage = (key) => {
    try {
        return String(settingsBrowserStorage?.getItem(key) || '').trim();
    } catch (_error) {
        return '';
    }
};

const writeConflictStorageValue = (key, value) => {
    const normalized = String(value || '').trim();
    try {
        if (normalized) {
            writeSettingsStorage(key, normalized, { delayMs: 50, idle: true });
        } else {
            removeSettingsStorage(key, { delayMs: 40, idle: true });
        }
    } catch (_error) {
        // Best effort only.
    }
};

const parseRuntimeConflictPluginList = (value) => String(value || '')
    .split('|')
    .map((item) => item.trim())
    .filter((item) => item !== '');

const getRuntimeConflictContext = () => {
    const activeBanner = document.querySelector('#fv-settings-root .fv-runtime-conflict-banner');
    if (activeBanner instanceof HTMLElement) {
        const key = String(activeBanner.getAttribute('data-conflict-key') || 'runtime-conflict').trim() || 'runtime-conflict';
        const plugins = parseRuntimeConflictPluginList(activeBanner.getAttribute('data-conflict-plugins') || '');
        return {
            active: true,
            key,
            plugins
        };
    }
    const key = readSettingsStorage(RUNTIME_CONFLICT_ACTIVE_STORAGE_KEY);
    return {
        active: key !== '',
        key,
        plugins: parseRuntimeConflictPluginList(key)
    };
};

const showRuntimeConflictBlockedDialog = (actionLabel = 'This action') => {
    const conflict = getRuntimeConflictContext();
    const pluginText = conflict.plugins.length
        ? conflict.plugins.join(', ')
        : 'another Folder View runtime plugin';
    const label = String(actionLabel || 'This action').trim() || 'This action';
    swal({
        title: 'Safe mode active',
        text: `${label} is blocked while a conflicting Folder View plugin is installed.\n\nConflicting plugin(s): ${pluginText}\n\nKeep FolderView Plus installed, remove only the conflicting plugin, then refresh.`,
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Open Plugins',
        cancelButtonText: 'Close'
    }, (confirmed) => {
        if (confirmed) {
            window.location.href = '/Plugins';
        }
    });
};

const ensureRuntimeConflictActionAllowed = (actionLabel = 'This action') => {
    if (!getRuntimeConflictContext().active) {
        return true;
    }
    showRuntimeConflictBlockedDialog(actionLabel);
    return false;
};

const RUNTIME_CONFLICT_BLOCK_ERROR = 'Safe mode active: remove the conflicting plugin and refresh before applying changes.';
const assertRuntimeConflictActionAllowed = (actionLabel = 'This action') => {
    if (!ensureRuntimeConflictActionAllowed(actionLabel)) {
        throw new Error(RUNTIME_CONFLICT_BLOCK_ERROR);
    }
};

const hideConflictResolvedPanel = () => {
    const panel = $('#fv-runtime-resolved-panel');
    if (!panel.length) {
        return;
    }
    panel.hide().empty();
};

const showConflictResolvedPanel = (conflictKey = '') => {
    const panel = $('#fv-runtime-resolved-panel');
    if (!panel.length) {
        return;
    }

    panel.html(`
        <div class="fv-runtime-resolved-head">
            <i class="fa fa-check-circle" aria-hidden="true"></i>
            <h3 class="fv-runtime-resolved-title">Conflict removed. FolderView Plus is active again.</h3>
        </div>
        <p class="fv-runtime-resolved-copy">
            Docker, VMs, and Dashboard folder rendering are now re-enabled.
            Refresh those tabs if they were already open.
        </p>
        <div class="fv-runtime-resolved-actions">
            <button type="button" id="fv-runtime-resolved-dismiss"><i class="fa fa-check"></i> Dismiss</button>
            <a href="${escapeHtml(SUPPORT_THREAD_URL)}" target="_blank" rel="noopener noreferrer">Support Thread</a>
        </div>
    `).show();

    $('#fv-runtime-resolved-dismiss').off('click').on('click', () => {
        if (readSettingsStorage(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY) === String(conflictKey || '').trim()) {
            writeConflictStorageValue(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY, '');
        } else if (!String(conflictKey || '').trim()) {
            writeConflictStorageValue(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY, '');
        }
        hideConflictResolvedPanel();
    });
};

const syncRuntimeConflictResolutionBanner = () => {
    const activeBanner = document.querySelector('#fv-settings-root .fv-runtime-conflict-banner');
    if (activeBanner) {
        const activeKey = String(activeBanner.getAttribute('data-conflict-key') || 'runtime-conflict').trim() || 'runtime-conflict';
        writeConflictStorageValue(RUNTIME_CONFLICT_ACTIVE_STORAGE_KEY, activeKey);
        writeConflictStorageValue(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY, '');
        hideConflictResolvedPanel();
        return;
    }

    const previousActiveKey = readSettingsStorage(RUNTIME_CONFLICT_ACTIVE_STORAGE_KEY);
    if (previousActiveKey) {
        writeConflictStorageValue(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY, previousActiveKey);
        writeConflictStorageValue(RUNTIME_CONFLICT_ACTIVE_STORAGE_KEY, '');
    }

    const pendingResolvedKey = readSettingsStorage(RUNTIME_CONFLICT_RESOLVED_PENDING_STORAGE_KEY);
    if (!pendingResolvedKey) {
        hideConflictResolvedPanel();
        return;
    }
    showConflictResolvedPanel(pendingResolvedKey);
};

const showUpdateNotesPanel = ({
    version,
    sourceVersion = '',
    usedFallback = false,
    category = 'bugfix',
    categoryLabel = '',
    headline = '',
    lines
}) => {
    const panel = $('#fv-update-notes-panel');
    if (!panel.length) {
        return;
    }

    const categoryId = normalizeUpdateNotesCategoryId(category);
    const categoryMeta = UPDATE_NOTES_CATEGORY_META[categoryId] || UPDATE_NOTES_CATEGORY_META.bugfix;
    const resolvedCategoryLabel = String(categoryLabel || '').trim() || categoryMeta.label;
    const normalizedSourceVersion = String(sourceVersion || '').trim();
    const fallbackNote = (
        usedFallback === true
        && normalizedSourceVersion !== ''
        && normalizedSourceVersion !== String(version || '').trim()
    )
        ? `Showing latest available changelog entry (${normalizedSourceVersion}) because notes for ${version} were not found on this install.`
        : '';

    const normalizedLines = Array.isArray(lines)
        ? lines
            .map((line) => String(line || '').trim())
            .filter((line) => line !== '' && line !== '...')
            .map((line) => line.replace(/^[-*]\s*/, ''))
        : [];
    const resolvedHeadline = String(headline || '').trim() || buildUpdateNotesHeadline(normalizedLines, version);
    const listHtml = normalizedLines.length
        ? normalizedLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')
        : `<li>${escapeHtml(resolvedHeadline)}</li>`;
    const fallbackHtml = fallbackNote
        ? `<div class="fv-update-notes-source">${escapeHtml(fallbackNote)}</div>`
        : '';

    panel.html(`
        <div class="fv-update-notes-head">
            <div class="fv-update-notes-title-wrap">
                <span class="fv-update-notes-kicker">What changed</span>
                <h3>FolderView Plus ${escapeHtml(version)}</h3>
            </div>
            <div class="fv-update-notes-actions">
                <button type="button" id="fv-update-notes-open-changelog"><i class="fa fa-external-link"></i> Changelog</button>
                <button type="button" id="fv-update-notes-hide"><i class="fa fa-times"></i> Hide for now</button>
                <button type="button" id="fv-update-notes-dismiss"><i class="fa fa-check"></i> Dismiss</button>
            </div>
        </div>
        <div class="fv-update-notes-summary">
            <span class="fv-update-notes-category ${categoryMeta.className}">${escapeHtml(resolvedCategoryLabel)}</span>
            <div class="fv-update-notes-headline">${escapeHtml(resolvedHeadline)}</div>
            ${fallbackHtml}
        </div>
        <ul class="fv-update-notes-list">${listHtml}</ul>
        <div class="fv-update-notes-foot">This panel remains visible after updates until you click Dismiss.</div>
    `).show();

    $('#fv-update-notes-open-changelog').off('click').on('click', () => {
        const popup = window.open(UPDATE_NOTES_CHANGELOG_URL, '_blank', 'noopener,noreferrer');
        if (popup) {
            popup.opener = null;
        }
    });
    $('#fv-update-notes-hide').off('click').on('click', () => {
        panel.slideUp(120);
    });
    $('#fv-update-notes-dismiss').off('click').on('click', () => {
        setUpdateNotesSeenVersion(version);
        panel.slideUp(120);
    });
};

const maybeShowUpdateNotesPanel = async () => {
    const currentVersion = String(pluginVersion || '').trim();
    if (!currentVersion || currentVersion === '0.0.0') {
        $('#fv-update-notes-panel').hide().empty();
        return;
    }

    const seenVersion = getUpdateNotesSeenVersion();
    if (seenVersion === currentVersion) {
        $('#fv-update-notes-panel').hide().empty();
        return;
    }

    let notes = [];
    let category = 'bugfix';
    let categoryLabel = '';
    let headline = '';
    let sourceVersion = '';
    let usedFallback = false;
    try {
        const response = await fetchCurrentUpdateNotes();
        const lines = Array.isArray(response?.lines)
            ? response.lines.map((line) => String(line || '').trim()).filter((line) => line !== '')
            : [];
        if (lines.length) {
            notes = lines;
        }
        updateNotesCategoryTags = normalizeReleaseNoteCategoryTags(response?.categoryTags);
        category = normalizeUpdateNotesCategoryId(response?.category);
        categoryLabel = String(response?.categoryLabel || '').trim();
        headline = String(response?.headline || '').trim();
        sourceVersion = String(response?.sourceVersion || '').trim();
        usedFallback = response?.usedFallback === true;
    } catch (_error) {
        // Non-fatal: keep fallback message.
    }
    showUpdateNotesPanel({
        version: currentVersion,
        sourceVersion,
        usedFallback,
        category,
        categoryLabel,
        headline,
        lines: notes
    });
};

const sanitizeTypeMapResponse = (response) => {
    if (!response || typeof response !== 'object' || Array.isArray(response)) {
        return {};
    }
    if (response.ok === false && typeof response.error === 'string') {
        return {};
    }
    return response;
};

const sanitizeTypeInfoMap = (value) => {
    const source = sanitizeTypeMapResponse(value);
    const output = {};
    for (const [name, item] of Object.entries(source)) {
        if (typeof name !== 'string' || !name.trim()) {
            continue;
        }
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            continue;
        }
        output[name] = item;
    }
    return output;
};

const fetchFolders = async (type) => {
    const response = await apiGetJson(`/plugins/folderview.plus/server/read.php?type=${type}&includeMetadata=1`);
    const snapshot = response?.ok === true && Object.prototype.hasOwnProperty.call(response, 'folders');
    return {
        folders: utils.normalizeFolderMap(sanitizeTypeMapResponse(snapshot ? response.folders : response)),
        folderRevision: snapshot ? readSettingsFolderRevision(response.metadata) : null
    };
};
const fetchTypeInfo = async (type, forceRuntimeRefresh = false) => sanitizeTypeInfoMap(await apiGetJson(
    `/plugins/folderview.plus/server/read_info.php?type=${type}&mode=state${forceRuntimeRefresh ? `&nocache=1&_=${Date.now()}` : ''}`
));

const fetchBackups = async (type) => {
    const resolvedType = normalizeManagedType(type);
    const response = await apiGetJson('/plugins/folderview.plus/server/backup.php', {
        data: {
            type: resolvedType,
            action: 'list'
        }
    });
    if (!response.ok) {
        throw new Error(response.error || 'Failed to fetch backups.');
    }
    return { backups: Array.isArray(response.backups) ? response.backups : [], backupSetHash: response.backupSetHash, schedule: response.schedule || {} };
};

const fetchBackupSnapshot = async (type, name) => {
    const resolvedType = normalizeManagedType(type);
    const response = await apiGetJson('/plugins/folderview.plus/server/backup.php', {
        data: {
            type: resolvedType,
            action: 'read',
            name
        }
    });
    if (!response.ok) {
        throw new Error(response.error || 'Failed to read backup snapshot.');
    }
    return response.snapshot || {};
};

const restoreBackupByName = async (type, name, createSafetyBackup, reviewHash, destinationHash, groups = []) => {
    const resolvedType = normalizeManagedType(type);
    assertRuntimeConflictActionAllowed(`Restore ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`);
    if (!isSettingsConfigurationUnavailable(resolvedType)) await diagnosticsPrefsCoordinator?.flush?.(resolvedType);
    const response = await apiPostJson('/plugins/folderview.plus/server/backup.php', {
        type: resolvedType,
        action: groups.length ? 'restore_settings' : 'restore',
        name, createSafetyBackup, reviewHash,
        ...(destinationHash ? { destinationHash } : {}),
        ...(groups.length ? { groups: JSON.stringify(groups) } : {})
    });
    if (!response.ok) {
        throw new Error(response.error || 'Restore failed.');
    }
    return response.restore;
};

const deleteBackupByName = async (type, name, backupSetHash) => {
    const resolvedType = normalizeManagedType(type);
    assertRuntimeConflictActionAllowed(`Delete ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`);
    const response = await apiPostJson('/plugins/folderview.plus/server/backup.php', {
        type: resolvedType,
        action: 'delete',
        name, backupSetHash
    });
    if (!response.ok) {
        throw new Error(response.error || 'Delete failed.');
    }
    return { backups: Array.isArray(response.backups) ? response.backups : [], backupSetHash: response.backupSetHash };
};

const deleteAllBackupsForType = async (type, backupSetHash) => {
    const resolvedType = normalizeManagedType(type);
    assertRuntimeConflictActionAllowed(`Delete all ${resolvedType === 'docker' ? 'Docker' : 'VM'} backups`);
    const response = await apiPostJson('/plugins/folderview.plus/server/backup.php', {
        type: resolvedType,
        action: 'delete_all', backupSetHash
    });
    if (!response.ok) {
        throw new Error(response.error || 'Delete all backups failed.');
    }
    return {
        result: response.deleted || {},
        backupSetHash: response.backupSetHash,
        backups: Array.isArray(response.backups) ? response.backups : []
    };
};

const fetchTemplates = async (type) => {
    const response = await apiGetJson('/plugins/folderview.plus/server/templates.php', {
        data: {
            type,
            action: 'list'
        }
    });
    if (!response.ok) {
        throw new Error(response.error || 'Failed to fetch templates.');
    }
    return Array.isArray(response.templates) ? response.templates : [];
};

const createTemplate = async (type, folderId, name) => {
    assertRuntimeConflictActionAllowed(`Create ${type === 'docker' ? 'Docker' : 'VM'} template`);
    const response = await apiPostJson('/plugins/folderview.plus/server/templates.php', {
        type,
        action: 'create',
        folderId,
        name
    });
    if (!response.ok) {
        throw new Error(response.error || 'Template create failed.');
    }
    return Array.isArray(response.templates) ? response.templates : [];
};

const deleteTemplate = async (type, templateId) => {
    assertRuntimeConflictActionAllowed(`Delete ${type === 'docker' ? 'Docker' : 'VM'} template`);
    const response = await apiPostJson('/plugins/folderview.plus/server/templates.php', {
        type,
        action: 'delete',
        templateId
    });
    if (!response.ok) {
        throw new Error(response.error || 'Template delete failed.');
    }
    return Array.isArray(response.templates) ? response.templates : [];
};

const applyTemplate = async (type, templateId, folderId, expectedRevision) => {
    assertRuntimeConflictActionAllowed(`Apply ${type === 'docker' ? 'Docker' : 'VM'} template`);
    const response = await apiPostJson('/plugins/folderview.plus/server/templates.php', {
        type,
        action: 'apply',
        templateId,
        folderId, expectedRevision
    });
    if (!response.ok) {
        throw new Error(response.error || 'Template apply failed.');
    }
    return response.apply || {};
};

const showToastMessage = ({
    title = '',
    message = '',
    level = 'info'
} = {}) => {
    if (['warning', 'error', 'danger'].includes(level) && (title || message)) {
        addActivityEntry([title, message].filter(Boolean).join(': '), level);
    }
    if (window.FolderViewPlusUI?.announce) {
        return window.FolderViewPlusUI.announce({
            title,
            message
        });
    }
    const logger = level === 'error' ? window.console?.error : window.console?.info;
    logger?.call(window.console, `[FolderView Plus] ${title}${title && message ? ': ' : ''}${message}`);
    return null;
};

const formatTimestamp = (isoString) => {
    if (!isoString) {
        return surfaceT("common.runtime.unknown", "Unknown");
    }
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
        return String(isoString);
    }
    return (globalThis.FolderViewPlusI18n?.formatDate?.(date, { dateStyle: 'short', timeStyle: 'medium' }) || date.toLocaleString('en'));
};

const buildModuleEmptyTableRow = (title, help, colspan = 1) => (
    `<tr><td colspan="${Number(colspan) || 1}" class="module-empty-note"><div class="module-empty-title">${escapeHtml(title || 'No data available.')}</div>${help ? `<div class="module-empty-help">${escapeHtml(help)}</div>` : ''}</td></tr>`
);

const normalizeFocusableFolderId = (type, folderId) => {
    try {
        const resolvedType = normalizeManagedType(type);
        const resolvedId = String(folderId || '').trim();
        if (!resolvedId) {
            return null;
        }
        return {
            type: resolvedType,
            id: resolvedId
        };
    } catch (_error) {
        return null;
    }
};

const expandAncestorChainForFolder = (type, folderId) => {
    const target = normalizeFocusableFolderId(type, folderId);
    if (!target) {
        return false;
    }
    const folders = getFolderMap(target.type);
    if (!Object.prototype.hasOwnProperty.call(folders, target.id)) {
        return false;
    }
    const hierarchyMeta = buildFolderHierarchyMeta(folders);
    const collapsed = syncCollapsedTreeParentsForType(target.type, folders, hierarchyMeta);
    if (collapsed.size <= 0) {
        return false;
    }
    let changed = false;
    const visited = new Set([target.id]);
    let cursor = String(hierarchyMeta.parentById?.[target.id] || '').trim();
    while (cursor) {
        if (collapsed.has(cursor)) {
            collapsed.delete(cursor);
            changed = true;
        }
        if (visited.has(cursor)) {
            break;
        }
        visited.add(cursor);
        cursor = String(hierarchyMeta.parentById?.[cursor] || '').trim();
    }
    if (changed) {
        collapsedTreeParentsByType[target.type] = collapsed;
        persistTableUiState();
        renderTable(target.type);
    }
    return changed;
};

const focusFolderRow = (type, folderId, { scroll = true } = {}) => {
    const target = normalizeFocusableFolderId(type, folderId);
    if (!target) {
        return false;
    }
    expandAncestorChainForFolder(target.type, target.id);
    const tbodyId = tableIdByType[target.type];
    const row = $(`tbody#${tbodyId} tr[data-folder-id]`).filter((_, element) => (
        String($(element).attr('data-folder-id') || '') === target.id
    )).first();
    if (!row.length) {
        return false;
    }
    const tbody = row.closest('tbody');
    tbody.find('tr.fv-row-focus').removeClass('fv-row-focus');
    row.addClass('fv-row-focus');
    if (rowFocusTimersByType[target.type]) {
        window.clearTimeout(rowFocusTimersByType[target.type]);
    }
    rowFocusTimersByType[target.type] = window.setTimeout(() => {
        row.removeClass('fv-row-focus');
        rowFocusTimersByType[target.type] = null;
    }, ROW_FOCUS_HIGHLIGHT_MS);

    const element = row.get(0);
    if (scroll && element && typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    return true;
};

const showActionSummaryToast = ({
    title = 'Action complete',
    message = '',
    level = 'success',
    type = null,
    focusFolderId = ''
} = {}) => {
    const target = normalizeFocusableFolderId(type, focusFolderId);
    showToastMessage({
        title,
        message,
        level
    });
    if (target && !focusFolderRow(target.type, target.id)) {
        showToastMessage({
            title: 'Folder not visible',
            message: 'Clear filters or refresh to locate this folder row.',
            level: 'warning'
        });
    }
};

const resolveFolderIdsByNames = (type, names = []) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (_error) {
        return [];
    }
    const folderMap = getFolderMap(resolvedType);
    const entries = Object.entries(folderMap || {});
    if (!entries.length || !Array.isArray(names) || names.length === 0) {
        return [];
    }
    const usedIds = new Set();
    const results = [];
    names.forEach((rawName) => {
        const expected = String(rawName || '').trim().toLowerCase();
        if (!expected) {
            return;
        }
        const match = entries.find(([id, folder]) => {
            if (usedIds.has(id)) {
                return false;
            }
            return String(folder?.name || '').trim().toLowerCase() === expected;
        });
        if (!match) {
            return;
        }
        usedIds.add(match[0]);
        results.push(String(match[0]));
    });
    return results;
};

const resolveAffectedFolderIdsFromOperations = (type, operations = null) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (_error) {
        return [];
    }
    const op = operations && typeof operations === 'object' ? operations : {};
    const seen = new Set();
    const ids = [];
    const addId = (value) => {
        const id = String(value || '').trim();
        if (!id || seen.has(id)) {
            return;
        }
        seen.add(id);
        ids.push(id);
    };
    const upserts = Array.isArray(op.upserts) ? op.upserts : [];
    upserts.forEach((item) => addId(item?.id));

    const creates = Array.isArray(op.creates) ? op.creates : [];
    const createdNames = creates.map((item) => String(item?.folder?.name || '').trim()).filter(Boolean);
    resolveFolderIdsByNames(resolvedType, createdNames).forEach((id) => addId(id));
    return ids;
};

const describeTrackedEvent = (eventType, type, details = {}) => {
    const kind = String(eventType || '').trim();
    const scope = type === 'vm' ? 'VM' : (type === 'docker' ? 'Docker' : 'Plugin');
    if (kind === 'export') {
        if (String(details.lifecycle || '') === 'synchronous-failure') {
            return `${scope} export download request failed`;
        }
        return `${scope} export download requested (browser save unconfirmed)`;
    }
    if (kind === 'export_download_missing') {
        return `${scope} export download reported missing`;
    }
    if (kind === 'import') {
        return `${scope} import applied (${details.creates || 0} create, ${details.updates || 0} update, ${details.deletes || 0} delete)`;
    }
    if (kind === 'import_dry_run') {
        return `${scope} import dry run completed`;
    }
    if (kind === 'delete_folder') {
        return `${scope} folder deleted`;
    }
    if (kind === 'clear_folders') {
        return `${scope} folders cleared`;
    }
    if (kind === 'runtime_bulk_action') {
        return `${scope} runtime action "${details.action || 'apply'}" completed`;
    }
    if (kind === 'bulk_assign') {
        return `${scope} bulk assignment completed`;
    }
    if (kind === 'rule_simulator') {
        return `${scope} rule simulator completed`;
    }
    if (kind === 'diagnostics_export') {
        return 'Diagnostics export generated';
    }
    if (kind === 'support_bundle_export') {
        return translateSettingsText("diagnostics.activity.exported", "Support bundle exported");
    }
    if (kind === 'conflict_scan') {
        return `${scope} conflict scan completed`;
    }
    return '';
};

const showError = (title, error) => {
    const message = window.FolderViewPlusI18n?.serverMessage?.(error?.response || error?.message || String(error), error?.message || String(error)) || error?.message || String(error);
    const safeTitle = String(title || 'Error');
    recordFatalBannerAction(`Error: ${safeTitle}`);
    annotateFatalBannerError(error, {
        phase: error?.fvplusPhase || 'runtime',
        category: error?.fvplusCategory || inferFatalBannerCategory(error, 'runtime-failed'),
        action: error?.fvplusAction || safeTitle
    });
    addActivityEntry(`${String(title || 'Error')}: ${message}`, 'error');
    if (window.FolderViewPlusUI?.alert) {
        window.FolderViewPlusUI.alert({
            title: safeTitle,
            message,
            tone: 'danger'
        });
        return;
    }
    swal({ title, text: message, type: 'error' });
};

const setImportantStyle = (element, property, value) => {
    if (!element || !element.style || typeof element.style.setProperty !== 'function') {
        return;
    }
    element.style.setProperty(property, value, 'important');
};

const enforceNoHorizontalOverflow = () => {
    const compact = shouldUseCompactMobileLayout();
    const tableTargets = document.querySelectorAll('.folder-table .table-wrap');
    tableTargets.forEach((target) => {
        setImportantStyle(target, 'max-width', '100%');
        setImportantStyle(target, 'min-width', '0');
        setImportantStyle(target, 'overflow-x', compact ? 'hidden' : 'auto');
        setImportantStyle(target, 'overflow-y', 'visible');
    });
};

const initOverflowGuard = () => {
    if (overflowGuardBound) {
        enforceNoHorizontalOverflow();
        return;
    }
    overflowGuardBound = true;
    enforceNoHorizontalOverflow();
    window.addEventListener('resize', enforceNoHorizontalOverflow);
    const observer = new MutationObserver(() => {
        enforceNoHorizontalOverflow();
    });
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
};

// folderviewplus.import.js provides import/backup workflow helpers.

const treeUndoBannerSelectorByType = Object.freeze({
    docker: '#docker-tree-undo-banner',
    vm: '#vm-tree-undo-banner'
});

const getTreeMoveHistoryState = (type) => {
    const resolvedType = normalizeManagedType(type);
    const state = treeMoveHistoryByType[resolvedType];
    if (!state || typeof state !== 'object') {
        treeMoveHistoryByType[resolvedType] = {
            undoStack: [],
            redoStack: []
        };
    }
    return treeMoveHistoryByType[resolvedType];
};

const pushTreeMoveHistoryEntry = (type, entry) => {
    const resolvedType = normalizeManagedType(type);
    const state = getTreeMoveHistoryState(resolvedType);
    const nextEntry = {
        kind: entry?.kind === 'order' ? 'order' : 'parent',
        folderId: String(entry?.folderId || '').trim(),
        beforeParentId: String(entry?.beforeParentId || '').trim(),
        afterParentId: String(entry?.afterParentId || '').trim(),
        beforeOrder: Array.isArray(entry?.beforeOrder) ? entry.beforeOrder.slice() : null,
        afterOrder: Array.isArray(entry?.afterOrder) ? entry.afterOrder.slice() : null,
        actionLabel: String(entry?.actionLabel || 'Tree move').trim(),
        focusFolderId: String(entry?.focusFolderId || '').trim(),
        createdAt: Date.now()
    };
    if (nextEntry.kind === 'order' && (!nextEntry.beforeOrder || !nextEntry.afterOrder)) return;
    if (nextEntry.kind === 'parent' && !nextEntry.folderId) return;
    state.undoStack.push(nextEntry);
    while (state.undoStack.length > TREE_MOVE_HISTORY_LIMIT) {
        state.undoStack.shift();
    }
    state.redoStack = [];
    queueTreeMoveUndoBanner(resolvedType, nextEntry);
    updateTreeMoveHistoryButtons(resolvedType);
};

const getTreeMoveHistoryDepth = (type) => {
    const resolvedType = normalizeManagedType(type);
    const state = getTreeMoveHistoryState(resolvedType);
    return {
        undo: Array.isArray(state.undoStack) ? state.undoStack.length : 0,
        redo: Array.isArray(state.redoStack) ? state.redoStack.length : 0
    };
};

const updateTreeMoveHistoryButtons = (type) => {
    const resolvedType = normalizeManagedType(type);
    const depth = getTreeMoveHistoryDepth(resolvedType);
    const undoBtn = $(`#${resolvedType}-tree-history-undo`);
    const redoBtn = $(`#${resolvedType}-tree-history-redo`);
    if (undoBtn.length) {
        undoBtn.prop('disabled', depth.undo <= 0);
        undoBtn.attr('title', depth.undo > 0 ? `Undo last ${depth.undo} tree change(s)` : 'No tree changes to undo');
    }
    if (redoBtn.length) {
        redoBtn.prop('disabled', depth.redo <= 0);
        redoBtn.attr('title', depth.redo > 0 ? `Redo ${depth.redo} tree change(s)` : 'No tree changes to redo');
    }
};

const clearTreeMoveUndoTimer = (type) => {
    const resolvedType = normalizeManagedType(type);
    if (treeMoveUndoTimersByType[resolvedType]) {
        window.clearTimeout(treeMoveUndoTimersByType[resolvedType]);
        treeMoveUndoTimersByType[resolvedType] = null;
    }
};

const dismissTreeMoveUndoBanner = (type) => {
    const resolvedType = normalizeManagedType(type);
    clearTreeMoveUndoTimer(resolvedType);
    treeMoveUndoNoticeByType[resolvedType] = null;
    renderTreeMoveUndoBanner(resolvedType);
};

const renderTreeMoveUndoBanner = (type) => {
    const resolvedType = normalizeManagedType(type);
    const selector = treeUndoBannerSelectorByType[resolvedType];
    const host = selector ? $(selector) : $();
    if (!host.length) {
        updateTreeMoveHistoryButtons(resolvedType);
        return;
    }
    const notice = treeMoveUndoNoticeByType[resolvedType];
    const historyDepth = getTreeMoveHistoryDepth(resolvedType);
    if (!notice || !notice.entry) {
        host.addClass('is-hidden').empty();
        updateTreeMoveHistoryButtons(resolvedType);
        return;
    }
    const actionLabel = String(notice.actionLabel || 'Tree change').trim();
    const expiresAt = Number(notice.expiresAt || 0);
    const remainingMs = Number.isFinite(expiresAt) ? Math.max(0, expiresAt - Date.now()) : 0;
    if (remainingMs <= 0) {
        dismissTreeMoveUndoBanner(resolvedType);
        return;
    }
    const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
    host
        .removeClass('is-hidden')
        .html(`
            <div class="fv-tree-undo-message">
                <strong>${escapeHtml(actionLabel)} applied.</strong>
                <span>Undo available for ${remainingSeconds}s. History: ${historyDepth.undo} undo / ${historyDepth.redo} redo.</span>
            </div>
            <div class="fv-tree-undo-actions">
                <button type="button" class="fv-tree-undo-btn" data-fv-tree-undo-type="${escapeHtml(resolvedType)}"><i class="fa fa-undo"></i> Undo</button>
                <button type="button" class="fv-tree-redo-btn" data-fv-tree-redo-type="${escapeHtml(resolvedType)}" ${historyDepth.redo > 0 ? '' : 'disabled'}><i class="fa fa-repeat"></i> Redo</button>
                <button type="button" class="fv-tree-undo-dismiss" data-fv-tree-dismiss-type="${escapeHtml(resolvedType)}"><i class="fa fa-times"></i> Dismiss</button>
            </div>
        `);

    host.find('[data-fv-tree-undo-type]')
        .off('click.fvtreeundo')
        .on('click.fvtreeundo', async (event) => {
            event.preventDefault();
            const targetType = String($(event.currentTarget).attr('data-fv-tree-undo-type') || '').trim();
            if (!targetType) {
                return;
            }
            await applyTreeMoveUndo(targetType);
        });
    host.find('[data-fv-tree-redo-type]')
        .off('click.fvtreeundo')
        .on('click.fvtreeundo', async (event) => {
            event.preventDefault();
            const targetType = String($(event.currentTarget).attr('data-fv-tree-redo-type') || '').trim();
            if (!targetType) {
                return;
            }
            await applyTreeMoveRedo(targetType);
        });
    host.find('[data-fv-tree-dismiss-type]')
        .off('click.fvtreeundo')
        .on('click.fvtreeundo', (event) => {
            event.preventDefault();
            const targetType = String($(event.currentTarget).attr('data-fv-tree-dismiss-type') || '').trim();
            if (!targetType) {
                return;
            }
            dismissTreeMoveUndoBanner(targetType);
        });
    host.attr('title', actionLabel);
    updateTreeMoveHistoryButtons(resolvedType);
};

const queueTreeMoveUndoBanner = (type, entry) => {
    const resolvedType = normalizeManagedType(type);
    if (!entry) return;
    clearTreeMoveUndoTimer(resolvedType);
    treeMoveUndoNoticeByType[resolvedType] = {
        entry,
        actionLabel: String(entry.actionLabel || 'Tree change').trim(),
        focusFolderId: String(entry.focusFolderId || '').trim(),
        expiresAt: Date.now() + UNDO_WINDOW_MS
    };
    treeMoveUndoTimersByType[resolvedType] = window.setTimeout(() => {
        dismissTreeMoveUndoBanner(resolvedType);
    }, UNDO_WINDOW_MS);
    renderTreeMoveUndoBanner(resolvedType);
};

const applyTreeMoveHistoryEntry = async (type, entry, direction) => {
    const resolvedType = normalizeManagedType(type);
    const restoringBefore = direction === 'undo';
    const order = restoringBefore ? entry.beforeOrder : entry.afterOrder;
    const expectedOrder = restoringBefore ? entry.afterOrder : entry.beforeOrder;
    const latest = await fetchSettingsCoreSnapshot(resolvedType, { configOnly: true });
    const expectedRevision = latest.folderRevision;
    const currentPrefs = utils.normalizePrefs(latest.prefs);
    const expectedPrefsRevision = currentPrefs?._metadata?.prefsRevision;
    if (expectedRevision === null || (order && !Number.isSafeInteger(expectedPrefsRevision))) {
        throw new Error(surfaceT('legacy.surface.84d5e5d264943e57', 'Unable to verify the current folder configuration revision. Refresh and try again.'));
    }
    const changed = () => new Error(surfaceT('docker.folder.move-reload', 'Folder configuration changed. Refresh before moving the folder again.'));
    if (order && (currentPrefs.sortMode !== 'manual' || JSON.stringify(currentPrefs.manualOrder) !== JSON.stringify(expectedOrder))) {
        throw changed();
    }
    if (entry.kind === 'order') {
        optimisticFoldersByType[resolvedType] = latest.folders;
        try {
            applyOptimisticManualOrder(resolvedType, order);
            const result = await persistManualOrder(resolvedType, order, { refresh: false, expectedRevision, expectedPrefsRevision });
            reportFolderReorderDockerSync(resolvedType, result.dockerOrderSync);
        } finally {
            optimisticFoldersByType[resolvedType] = null;
        }
    } else {
        const folderId = String(entry.folderId || '').trim();
        const folders = latest.folders;
        const folder = folders[folderId];
        if (!folder) throw new Error(surfaceT('legacy.surface.f5800c37a77aca60', 'Folder no longer exists.'));
        const parentId = restoringBefore ? entry.beforeParentId : entry.afterParentId;
        const expectedParentId = restoringBefore ? entry.afterParentId : entry.beforeParentId;
        if (String(folder.parentId || '') !== expectedParentId
            || (parentId && (!Object.hasOwn(folders, parentId) || (buildFolderHierarchyMeta(folders).descendantsById[folderId] || []).includes(parentId)))) {
            throw changed();
        }
        optimisticFoldersByType[resolvedType] = { ...folders, [folderId]: { ...folder, parentId } };
        try {
            if (order) applyOptimisticManualOrder(resolvedType, order); else renderTable(resolvedType);
            await requestFolderBatchMutation(resolvedType, {
                deletes: [], upserts: [{ id: folderId, folder: { ...folder, parentId } }], creates: [],
                ...(order ? { manualOrder: order, expectedPrefsRevision } : {})
            }, { expectedRevision });
        } finally {
            optimisticFoldersByType[resolvedType] = null;
        }
    }
    await refreshType(resolvedType, { configOnly: true, render: false });
};

const applyTreeMoveUndo = async (type) => {
    const resolvedType = normalizeManagedType(type);
    if (treeMoveHistoryBusyByType[resolvedType] || folderReorderQueueByType[resolvedType]?.active || pendingTreeMoveTypes.has(resolvedType)) return;
    const state = getTreeMoveHistoryState(resolvedType);
    if (!Array.isArray(state.undoStack) || state.undoStack.length <= 0) {
        dismissTreeMoveUndoBanner(resolvedType);
        updateTreeMoveHistoryButtons(resolvedType);
        return;
    }
    const entry = state.undoStack.pop();
    treeMoveHistoryBusyByType[resolvedType] = true;
    try {
        await applyTreeMoveHistoryEntry(resolvedType, entry, 'undo');
        state.redoStack.push(entry);
        while (state.redoStack.length > TREE_MOVE_HISTORY_LIMIT) {
            state.redoStack.shift();
        }
        showToastMessage({
            title: 'Undo complete',
            message: entry.actionLabel,
            level: 'success',
            durationMs: 3200
        });
    } catch (error) {
        state.undoStack.push(entry);
        try { await refreshType(resolvedType, { configOnly: true }); } catch (_refreshError) {}
        showError('Undo failed', error);
    } finally {
        treeMoveHistoryBusyByType[resolvedType] = false;
        const latestUndo = state.undoStack[state.undoStack.length - 1];
        if (latestUndo) {
            queueTreeMoveUndoBanner(resolvedType, latestUndo);
        } else {
            dismissTreeMoveUndoBanner(resolvedType);
        }
        updateTreeMoveHistoryButtons(resolvedType);
    }
};

const applyTreeMoveRedo = async (type) => {
    const resolvedType = normalizeManagedType(type);
    if (treeMoveHistoryBusyByType[resolvedType] || folderReorderQueueByType[resolvedType]?.active || pendingTreeMoveTypes.has(resolvedType)) return;
    const state = getTreeMoveHistoryState(resolvedType);
    if (!Array.isArray(state.redoStack) || state.redoStack.length <= 0) {
        updateTreeMoveHistoryButtons(resolvedType);
        return;
    }
    const entry = state.redoStack.pop();
    treeMoveHistoryBusyByType[resolvedType] = true;
    try {
        await applyTreeMoveHistoryEntry(resolvedType, entry, 'redo');
        state.undoStack.push(entry);
        while (state.undoStack.length > TREE_MOVE_HISTORY_LIMIT) {
            state.undoStack.shift();
        }
        showToastMessage({
            title: 'Redo complete',
            message: entry.actionLabel,
            level: 'success',
            durationMs: 3200
        });
    } catch (error) {
        state.redoStack.push(entry);
        try { await refreshType(resolvedType, { configOnly: true }); } catch (_refreshError) {}
        showError(surfaceT("common.repair.redo-failed-37647f", "Redo failed"), error);
    } finally {
        treeMoveHistoryBusyByType[resolvedType] = false;
        const latestUndo = state.undoStack[state.undoStack.length - 1];
        if (latestUndo) {
            queueTreeMoveUndoBanner(resolvedType, latestUndo);
        } else {
            dismissTreeMoveUndoBanner(resolvedType);
        }
        updateTreeMoveHistoryButtons(resolvedType);
    }
};

const folderTableViews = new Map();
const pendingTableFilters = new Set();

const scheduleTableRender = (type, { immediate = false, filterOnly = false } = {}) => {
    const resolvedType = normalizeManagedType(type);
    if (immediate) {
        renderTable(resolvedType);
        return;
    }
    // A full update always wins, regardless of the order of requests.
    if (!filterOnly) pendingTableFilters.delete(resolvedType);
    if (pendingTableRenderFrameByType[resolvedType] !== null) return;
    if (filterOnly) pendingTableFilters.add(resolvedType);
    pendingTableRenderFrameByType[resolvedType] = window.requestAnimationFrame(() => {
        pendingTableRenderFrameByType[resolvedType] = null;
        if (pendingTableFilters.delete(resolvedType) && renderFilteredTable(resolvedType)) return;
        renderTable(resolvedType);
    });
};

const getMobileTreeReorderApi = (() => {
    let cachedApi = null;
    return () => {
        if (cachedApi) {
            return cachedApi;
        }
        cachedApi = mobileReorderModule.createApi({
            document,
            normalizeManagedType,
            readMode: (type) => mobileTreeReorderModeByType[normalizeManagedType(type)] === true,
            writeMode: (type, enabled) => {
                mobileTreeReorderModeByType[normalizeManagedType(type)] = enabled === true;
            },
            persist: persistTableUiState,
            render: scheduleTableRender
        });
        return cachedApi;
    };
})();

const applyMobileTreeReorderModeClass = (type) => getMobileTreeReorderApi().apply(type);

const refreshMobileTreeReorderModeClasses = () => {
    getMobileTreeReorderApi().refresh();
};

const toggleMobileTreeReorderMode = (type) => getMobileTreeReorderApi().toggle(type);

const setFolderBranchPinned = (...args) => getSettingsRuntimeActionsApi().setFolderBranchPinned(...args);
const exportFolderBranch = (...args) => getSettingsRuntimeActionsApi().exportFolderBranch(...args);
const importFolderBranch = (...args) => getSettingsRuntimeActionsApi().importFolderBranch(...args);
const runTreeIntegrityCheck = (...args) => getSettingsRuntimeActionsApi().runTreeIntegrityCheck(...args);

const resolveFolderStatusWarnThresholdForId = ({
    type,
    folderId,
    folders,
    hierarchyMeta,
    fallbackThreshold
}) => {
    const resolvedType = normalizeManagedType(type);
    const folderMap = hierarchyMeta && folders ? folders : utils.normalizeFolderMap(folders || getFolderMap(resolvedType));
    const sourceId = String(folderId || '').trim();
    if (!sourceId || !Object.prototype.hasOwnProperty.call(folderMap, sourceId)) {
        return { value: Math.min(100, Math.max(0, Math.round(Number(fallbackThreshold) || 60))), source: 'global' };
    }
    const meta = hierarchyMeta || buildFolderHierarchyMeta(folderMap);
    const safeFallback = Number.isFinite(Number(fallbackThreshold))
        ? Math.min(100, Math.max(0, Math.round(Number(fallbackThreshold))))
        : 60;
    const resolveRawThreshold = (id, visited = new Set()) => {
        const safeId = String(id || '').trim();
        if (!safeId || visited.has(safeId) || !Object.prototype.hasOwnProperty.call(folderMap, safeId)) {
            return null;
        }
        const nextVisited = new Set(visited);
        nextVisited.add(safeId);
        const folder = folderMap[safeId];
        const settings = (folder && typeof folder.settings === 'object' && folder.settings !== null)
            ? folder.settings
            : {};
        const raw = settings.status_warn_stopped_percent;
        if (!(raw === '' || raw === null || raw === undefined)) {
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) {
                return {
                    parsed: Math.min(100, Math.max(0, Math.round(parsed))),
                    sourceId: safeId
                };
            }
        }
        const flags = getFolderInheritanceFlags(folder);
        if (!flags.status) {
            return null;
        }
        const parentId = String(meta.parentById?.[safeId] || '').trim();
        if (!parentId) {
            return null;
        }
        return resolveRawThreshold(parentId, nextVisited);
    };

    const resolved = resolveRawThreshold(sourceId, new Set());
    if (!resolved) {
        return { value: safeFallback, source: 'global' };
    }
    if (resolved.sourceId === sourceId) {
        return { value: resolved.parsed, source: 'folder' };
    }
    return { value: resolved.parsed, source: 'inherited' };
};

const escapeRegexForSearch = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const highlightSearchText = (text, query) => {
    const rawText = String(text || '');
    const rawQuery = String(query || '').trim();
    if (!rawQuery) {
        return escapeHtml(rawText);
    }
    const pattern = new RegExp(`(${escapeRegexForSearch(rawQuery)})`, 'igu');
    return rawText.split(pattern).map((part, index) => {
        const escaped = escapeHtml(part);
        return index % 2 === 0 ? escaped : `<mark class="fv-filter-hit">${escaped}</mark>`;
    }).join('');
};

const formatBasicSummaryPercent = (count, total) => {
    const safeTotal = Math.max(0, Number(total) || 0);
    if (safeTotal <= 0) {
        return '0% of total';
    }
    return `${Math.round((Math.max(0, Number(count) || 0) / safeTotal) * 100)}% of total`;
};

const buildBasicSummaryCardHtml = ({ icon, label, value, detail, tone = 'neutral' }) => `
    <div class="fv-basic-summary-card is-${escapeHtml(tone)}">
        <span class="fv-basic-summary-icon"><i class="fa ${escapeHtml(icon)}" aria-hidden="true"></i></span>
        <span class="fv-basic-summary-copy">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(String(value))}</strong>
            <small>${escapeHtml(detail)}</small>
        </span>
    </div>
`;

const renderBasicSummaryCards = (type, metrics) => {
    const resolvedType = normalizeManagedType(type);
    const host = document.getElementById(`${resolvedType}-basic-summary`);
    if (!host) {
        return;
    }
    if (!syncHealthSummaryVisibility(host, normalizeHealthPrefs(resolvedType).cardsEnabled === true)) {
        return;
    }
    const safeMetrics = metrics && typeof metrics === 'object' ? metrics : {};
    const folderCount = Math.max(0, Number(safeMetrics.folderCount) || 0);
    const emptyCount = Math.max(0, Number(safeMetrics.folderStatusTotals?.empty) || 0);
    const criticalCount = Math.max(0, Number(safeMetrics.healthSeverityTotals?.critical) || 0);
    const degradedCount = Math.max(0, Number(safeMetrics.healthSeverityTotals?.warn) || 0)
        + Math.max(0, Number(safeMetrics.healthSeverityTotals?.maintenance) || 0);
    const attentionCount = Math.max(0, Number(safeMetrics.attentionCount) || 0);
    const healthyCount = Math.max(0, folderCount - Math.max(emptyCount, 0) - Math.max(attentionCount, criticalCount + degradedCount));
    const ruleCount = Math.max(0, Number(safeMetrics.ruleCount) || 0);
    const label = resolvedType === 'vm' ? 'VM groups' : 'Folder groups';
    host.innerHTML = [
        buildBasicSummaryCardHtml({
            icon: 'fa-folder-o',
            label: 'Total Groups',
            value: folderCount,
            detail: label,
            tone: 'groups'
        }),
        buildBasicSummaryCardHtml({
            icon: 'fa-heartbeat',
            label: 'Healthy',
            value: healthyCount,
            detail: formatBasicSummaryPercent(healthyCount, folderCount),
            tone: 'healthy'
        }),
        buildBasicSummaryCardHtml({
            icon: 'fa-exclamation-triangle',
            label: 'Critical',
            value: criticalCount,
            detail: formatBasicSummaryPercent(criticalCount, folderCount),
            tone: 'critical'
        }),
        buildBasicSummaryCardHtml({
            icon: 'fa-exclamation-circle',
            label: 'Degraded',
            value: degradedCount,
            detail: formatBasicSummaryPercent(degradedCount, folderCount),
            tone: 'degraded'
        }),
        buildBasicSummaryCardHtml({
            icon: 'fa-folder-open-o',
            label: 'Empty',
            value: emptyCount,
            detail: formatBasicSummaryPercent(emptyCount, folderCount),
            tone: 'empty'
        }),
        buildBasicSummaryCardHtml({
            icon: 'fa-sliders',
            label: 'Total Rules',
            value: ruleCount,
            detail: 'Across all groups',
            tone: 'rules'
        })
    ].join('');
};

let basicFolderDragState = null;

const removeBasicFolderDragImage = () => {
    document.querySelectorAll('.fv-basic-row-drag-image').forEach((ghost) => {
        ghost.remove();
    });
};

const clearBasicFolderDragState = () => {
    document.querySelectorAll('.fv-row-drag-over-before, .fv-row-drag-over-inside, .fv-row-drag-over-after, .fv-row-drag-source').forEach((row) => {
        row.classList.remove('fv-row-drag-over-before', 'fv-row-drag-over-inside', 'fv-row-drag-over-after', 'fv-row-drag-source');
        row.querySelector('td:first-child')?.removeAttribute('data-fv-drop-label');
    });
    removeBasicFolderDragImage();
    basicFolderDragState = null;
};

const createBasicFolderDragImage = (row) => {
    if (!row || typeof row.getBoundingClientRect !== 'function') {
        return null;
    }
    const rowRect = row.getBoundingClientRect();
    if (!rowRect.width || !rowRect.height) {
        return null;
    }
    const ghost = document.createElement('div');
    ghost.className = 'fv-basic-row-drag-image folder-table';
    ghost.style.width = `${Math.ceil(rowRect.width)}px`;
    ghost.style.height = `${Math.ceil(rowRect.height)}px`;

    const table = document.createElement('table');
    table.style.width = `${Math.ceil(rowRect.width)}px`;
    const tbody = document.createElement('tbody');
    const clonedRow = row.cloneNode(true);
    clonedRow.removeAttribute('id');
    clonedRow.removeAttribute('tabindex');
    clonedRow.removeAttribute('onkeydown');
    clonedRow.classList.remove('fv-row-drag-source', 'fv-row-drag-over-before', 'fv-row-drag-over-inside', 'fv-row-drag-over-after');
    const sourceCells = Array.from(row.children || []);
    Array.from(clonedRow.children || []).forEach((cell, index) => {
        const sourceCellRect = sourceCells[index]?.getBoundingClientRect?.();
        if (sourceCellRect?.width) {
            cell.style.width = `${Math.ceil(sourceCellRect.width)}px`;
        }
    });
    tbody.appendChild(clonedRow);
    table.appendChild(tbody);
    ghost.appendChild(table);
    document.body.appendChild(ghost);
    return ghost;
};

const resolveBasicFolderDropPlacement = (row, clientY) => {
    const rect = row.getBoundingClientRect();
    const fraction = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
    return fraction < 0.3 ? 'before' : (fraction > 0.7 ? 'after' : 'inside');
};

const bindBasicFolderDragHandles = (type, addedRows = null) => {
    const resolvedType = normalizeManagedType(type);
    const tbody = document.querySelector(`tbody#${tableIdByType[resolvedType]}`);
    if (!tbody) {
        return;
    }
    const handles = addedRows ? addedRows.flatMap(row => Array.from(row.querySelectorAll('.folder-drag-handle')))
        : tbody.querySelectorAll('.folder-drag-handle');
    handles.forEach((handle) => {
        handle.addEventListener('dragstart', (event) => {
            const row = handle.closest('tr[data-folder-id]');
            const folderId = String(handle.getAttribute('data-fv-drag-id') || row?.getAttribute('data-folder-id') || '').trim();
            if (!row || !folderId) {
                event.preventDefault();
                return;
            }
            basicFolderDragState = {
                type: resolvedType,
                folderId,
                blockedIds: new Set([folderId, ...(buildFolderHierarchyMeta(getFolderMap(resolvedType)).descendantsById[folderId] || [])])
            };
            row.classList.add('fv-row-drag-source');
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', folderId);
                if (typeof event.dataTransfer.setDragImage === 'function') {
                    removeBasicFolderDragImage();
                    const dragImage = createBasicFolderDragImage(row);
                    if (dragImage) {
                        const rect = row.getBoundingClientRect();
                        const offsetX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
                        const offsetY = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
                        event.dataTransfer.setDragImage(dragImage, offsetX, offsetY);
                    }
                }
            }
        });
        handle.addEventListener('dragend', clearBasicFolderDragState);
    });
    (addedRows || tbody.querySelectorAll('tr[data-folder-id]')).forEach((row) => {
        row.addEventListener('dragover', (event) => {
            if (!basicFolderDragState || basicFolderDragState.type !== resolvedType) {
                return;
            }
            const targetId = String(row.getAttribute('data-folder-id') || '').trim();
            if (!targetId || basicFolderDragState.blockedIds.has(targetId)) {
                return;
            }
            event.preventDefault();
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = 'move';
            }
            tbody.querySelectorAll('.fv-row-drag-over-before, .fv-row-drag-over-inside, .fv-row-drag-over-after').forEach((activeRow) => {
                if (activeRow !== row) {
                    activeRow.classList.remove('fv-row-drag-over-before', 'fv-row-drag-over-inside', 'fv-row-drag-over-after');
                    activeRow.querySelector('td:first-child')?.removeAttribute('data-fv-drop-label');
                }
            });
            const placement = resolveBasicFolderDropPlacement(row, event.clientY);
            row.classList.toggle('fv-row-drag-over-before', placement === 'before');
            row.classList.toggle('fv-row-drag-over-inside', placement === 'inside');
            row.classList.toggle('fv-row-drag-over-after', placement === 'after');
            row.querySelector('td:first-child')?.setAttribute('data-fv-drop-label', placement === 'inside'
                ? surfaceT('common.repair.drop-inside-this-folder', 'Inside this folder')
                : (placement === 'before'
                    ? surfaceT('common.repair.drop-before-this-folder', 'Before this folder')
                    : surfaceT('common.repair.drop-after-this-folder', 'After this folder')));
        });
        row.addEventListener('dragleave', () => {
            row.classList.remove('fv-row-drag-over-before', 'fv-row-drag-over-inside', 'fv-row-drag-over-after');
            row.querySelector('td:first-child')?.removeAttribute('data-fv-drop-label');
        });
        row.addEventListener('drop', (event) => {
            if (!basicFolderDragState || basicFolderDragState.type !== resolvedType) {
                return;
            }
            const targetId = String(row.getAttribute('data-folder-id') || '').trim();
            if (!targetId || basicFolderDragState.blockedIds.has(targetId)) {
                clearBasicFolderDragState();
                return;
            }
            event.preventDefault();
            const placement = resolveBasicFolderDropPlacement(row, event.clientY);
            const draggedId = basicFolderDragState.folderId;
            clearBasicFolderDragState();
            if (typeof applyFolderTreeMove === 'function') {
                void applyFolderTreeMove(resolvedType, draggedId, targetId, placement);
            }
        });
    });
};

const NAME_CELL_METRIC_ICONS = Object.freeze({
    docker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13h15.3c1.5 0 2.7-.5 3.7-1.6-.2 4.3-3.4 7.1-8 7.1H8.4c-3.1 0-5.4-2.1-5.9-5.5zM18 11c.5-1.1 1.5-1.8 2.6-1.8"/><path d="M5 10h3v3H5zM8 10h3v3H8zM11 10h3v3h-3zM8 7h3v3H8zM11 7h3v3h-3z"/></svg>',
    vm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M9 21h6M12 18v3"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
});

const NAME_CELL_TREE_ICONS = Object.freeze({
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    root: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 8 8h-5v8H9v-8H4zM3 20h18v3H3z"/></svg>',
    move: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 2h8v6h-3v3h8v5h3v7h-7v-7h2v-3h-6v3h2v7H8v-7h3v-3H5v3h2v7H0v-7h3v-5h8V8H8z"/></svg>',
    nested: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v10h16m-5-5 5 5-5 5"/></svg>'
});

// Use the rendered rows so collapsed/filtered branches never leave dangling rails.
const buildNameCellTreeGuides = (visibleIds, hierarchyMeta) => {
    const paths = visibleIds.map(id => {
        const path = [];
        const seen = new Set([id]);
        let parent = hierarchyMeta.parentById?.[id];
        while (parent && !seen.has(parent) && path.length < 6) {
            seen.add(parent);
            path.unshift(parent);
            parent = hierarchyMeta.parentById?.[parent];
        }
        return path;
    });
    const lastBranch = new Map();
    paths.forEach((path, index) => {
        if (path.length) lastBranch.set(path[path.length - 1], index);
    });
    return paths.map((path, index) => path.map((parent, level) => {
        const branch = level === path.length - 1;
        const continues = lastBranch.get(parent) > index;
        if (!branch && !continues) return '';
        return `<span class="name-cell-tree-guide fv-folder-depth-${level}${branch ? ' is-branch' : ''}${continues ? ' is-continuing' : ''}" aria-hidden="true"></span>`;
    }).join(''));
};

const buildNameCellMetricsHtml = (type, memberCount, subfolderCount, membersTitle) => {
    const memberLabel = type === 'docker'
        ? surfaceT('common.repair.folder-containers-1', 'Containers: $1', memberCount)
        : surfaceT('common.repair.folder-vms-1', 'VMs: $1', memberCount);
    const memberIcon = type === 'docker' ? NAME_CELL_METRIC_ICONS.docker : NAME_CELL_METRIC_ICONS.vm;
    const subfolderHtml = subfolderCount > 0
        ? `<span class="name-cell-members-meta is-subfolder-count">${NAME_CELL_METRIC_ICONS.folder}<span>${escapeHtml(surfaceT('common.repair.folder-subfolders-1', 'Sub-folders: $1', subfolderCount))}</span></span>`
        : '';
    return `<span class="name-cell-metrics"><span class="name-cell-members-meta is-member-count" title="${escapeHtml(membersTitle)}">${memberIcon}<span>${escapeHtml(memberLabel)}</span></span>${subfolderHtml}</span>`;
};

const buildRowsHtml = (type, folders, statusContext) => {
    if (isSettingsConfigurationUnavailable(type)) return '';
    const isDockerType = type === 'docker';
    const runtimeState = ['ready', 'unavailable'].includes(String(statusContext?.runtimeState || ''))
        ? String(statusContext.runtimeState)
        : 'pending';
    const runtimeReady = runtimeState === 'ready';
    const TABLE_COLUMN_COUNT = SETTINGS_TABLE_COLUMN_COUNT;
    const folderCount = Object.keys(folders || {}).length;
    const { rowData, hideEmptyFolders, previousRows } = statusContext;
    const { rows, statusPrefs } = statusContext;
    const visibleFolderIds = [];
    const filter = normalizedFilter(filtersByType[type]?.folders);
    const healthSeverityFilterMode = normalizeHealthSeverityFilterMode(healthSeverityFilterByType[type]);
    const statusFilterMode = normalizeStatusFilterMode(statusFilterByType[type]);
    const quickFilterMode = normalizeQuickFolderFilterMode(quickFolderFilterByType[type], type);
    const renderedDiagnostics = { phase: runtimeState, runtimeReady, totalFolders: folderCount, displayedFolders: 0, hideEmpty: hideEmptyFolders === true, searchActive: !!filter, hiddenSearch: 0, hiddenCollapsed: 0, hiddenEmpty: 0, hiddenQuick: 0, hiddenStatus: 0, hiddenUpdates: 0, hiddenHealth: 0, parentsKeptByDescendants: 0 };
    const previousStatusSnapshot = statusContext?.previous && typeof statusContext.previous === 'object'
        ? statusContext.previous
        : {};
    const hierarchyMeta = statusContext?.hierarchyMeta && typeof statusContext.hierarchyMeta === 'object'
        ? statusContext.hierarchyMeta
        : buildFolderHierarchyMeta(folders);
    const collapsedParents = statusContext?.collapsedParents instanceof Set
        ? statusContext.collapsedParents
        : syncCollapsedTreeParentsForType(type, folders, hierarchyMeta);
    const treeErrors = folderTreeMoveErrorsByType[type] && typeof folderTreeMoveErrorsByType[type] === 'object'
        ? folderTreeMoveErrorsByType[type]
        : {};
    const chipFilters = [statusFilterMode, healthSeverityFilterMode, dockerUpdatesOnlyFilter].join(':');
    const unchangedChips = statusContext.chipFilters === chipFilters;
    statusContext.chipFilters = chipFilters;
    const filterVisibleIds = new Set();
    if (filter) {
        rowData.forEach(({ haystack }, id) => {
            if (!haystack.includes(filter)) {
                return;
            }
            filterVisibleIds.add(id);
            let cursor = String(hierarchyMeta.parentById?.[id] || '').trim();
            const visited = new Set([id]);
            while (cursor && !visited.has(cursor)) {
                visited.add(cursor);
                if (!Object.prototype.hasOwnProperty.call(folders, cursor)) {
                    break;
                }
                filterVisibleIds.add(cursor);
                cursor = String(hierarchyMeta.parentById?.[cursor] || '').trim();
            }
        });
    }
    const activeCollapsedParents = filter ? new Set() : collapsedParents;
    for (const id of hierarchyMeta.orderedIds || Object.keys(folders)) {
        const folder = folders[id];
        const data = rowData.get(id);
        const { pathLabel, members, countsByState, namesByState, dockerUpdateNames, folderRules } = data;
        if (filter && !filterVisibleIds.has(id)) {
            renderedDiagnostics.hiddenSearch += 1;
            continue;
        }
        if (!filter && isFolderHiddenByCollapsedAncestor(id, hierarchyMeta.parentById, activeCollapsedParents)) {
            renderedDiagnostics.hiddenCollapsed += 1;
            continue;
        }
        const directMemberCount = members.length;
        if (data.totalMemberCount === undefined) {
            const totalMembersSet = new Set(members);
            for (const descendantId of hierarchyMeta.descendantsById?.[id] || []) {
                for (const member of rowData.get(descendantId)?.members || []) totalMembersSet.add(String(member || ''));
            }
            data.totalMemberCount = totalMembersSet.size;
        }
        const { totalMemberCount, pinned } = data;
        if (hideEmptyFolders && totalMemberCount === 0) {
            renderedDiagnostics.hiddenEmpty += 1;
            continue;
        }
        if (runtimeReady && !folderMatchesQuickFilter({
            type,
            mode: quickFilterMode,
            pinned,
            ruleCount: folderRules.length,
            members: members.length,
            countsByState,
            updateCount: dockerUpdateNames.length
        })) {
            renderedDiagnostics.hiddenQuick += 1;
            continue;
        }
        const folderNameRaw = String(folder.name || id);
        const safeNameText = escapeHtml(folderNameRaw);
        const safeNameDisplayHtml = filter ? highlightSearchText(folderNameRaw, filter) : safeNameText;
        const folderDepth = Math.max(0, Math.min(6, Number(hierarchyMeta?.depthById?.[id] || 0)));
        const showBreadcrumb = folderDepth > 0 || Boolean(filter);
        const breadcrumbTitle = `Path: ${pathLabel}`;
        const breadcrumbHtml = showBreadcrumb
            ? `<span class="name-cell-breadcrumb" data-fvplus-user-content title="${escapeHtml(breadcrumbTitle)}">${highlightSearchText(pathLabel, filter)}</span>`
            : '';
        if (runtimeReady && !folderMatchesStatusFilter(statusFilterMode, countsByState, members.length)) {
            renderedDiagnostics.hiddenStatus += 1;
            continue;
        }
        const healthStatus = data.dockerHealth;
        if (runtimeReady && isDockerType) {
            if (dockerUpdatesOnlyFilter && !dockerUpdateNames.length) {
                renderedDiagnostics.hiddenUpdates += 1;
                continue;
            }
            if (healthSeverityFilterMode !== 'all' && healthStatus.filterSeverity !== healthSeverityFilterMode) {
                renderedDiagnostics.hiddenHealth += 1;
                continue;
            }
        }
        renderedDiagnostics.displayedFolders += 1;
        visibleFolderIds.push(id);
        if (hideEmptyFolders && directMemberCount === 0 && totalMemberCount > 0) renderedDiagnostics.parentsKeptByDescendants += 1;
        const retained = previousRows?.get(id);
        const row = { name: safeNameDisplayHtml, breadcrumb: breadcrumbHtml, chips: {}, html: '' };
        rows.set(id, row);
        if (retained && unchangedChips) {
            row.chips = retained.chips;
            continue;
        }
        const safeIcon = escapeHtml(resolveInheritedFolderIcon(type, id, folders, hierarchyMeta));
        const childFolderIds = Array.isArray(hierarchyMeta?.childrenById?.[id]) ? hierarchyMeta.childrenById[id] : [];
        const hasChildren = childFolderIds.length > 0;
        const isCollapsed = hasChildren && collapsedParents.has(id);
        const treeToggleTitle = isCollapsed
            ? `Expand nested folders in ${folderNameRaw}`
            : `Collapse nested folders in ${folderNameRaw}`;
        const treeToggleHtml = hasChildren
            ? `<button type="button" class="folder-tree-toggle ${isCollapsed ? 'is-collapsed' : 'is-expanded'}" title="${escapeHtml(treeToggleTitle)}" aria-label="${escapeHtml(treeToggleTitle)}" aria-expanded="${!isCollapsed}" data-fv-onclick="toggleFolderTreeCollapse('${type}','${escapeHtml(id)}')">${NAME_CELL_TREE_ICONS.chevron}</button>`
            : '<span class="folder-tree-toggle-spacer" aria-hidden="true"></span>';
        const parentFolderId = String(hierarchyMeta?.parentById?.[id] || '').trim();
        const parentFolderNameRaw = parentFolderId && Object.prototype.hasOwnProperty.call(folders, parentFolderId)
            ? String(folders[parentFolderId]?.name || parentFolderId)
            : '';
        const nestedMetaTitleRaw = folderDepth > 0
            ? (parentFolderNameRaw ? surfaceT('common.repair.nested-under', 'Nested level $1 under $2', folderDepth, parentFolderNameRaw) : surfaceT('common.repair.nested-level', 'Nested level $1', folderDepth))
            : surfaceT("common.runtime.root-folder", "Root folder");
        const nestedMetaTextRaw = parentFolderNameRaw
            ? `Nested under ${parentFolderNameRaw}`
            : surfaceT('common.repair.nested-level', 'Nested level $1', folderDepth);
        const nestedMetaHtml = folderDepth > 0
            ? `<span class="name-cell-nested-meta" title="${escapeHtml(nestedMetaTitleRaw)}">${NAME_CELL_TREE_ICONS.nested}<span>${escapeHtml(nestedMetaTextRaw)}</span></span>`
            : '';
        const nameCellClass = folderDepth > 0 ? 'name-cell-content is-nested' : 'name-cell-content is-root';
        const statusWarnThresholdInfo = resolveFolderStatusWarnThresholdForId({
            type,
            folderId: id,
            folders,
            hierarchyMeta,
            fallbackThreshold: statusPrefs.warnStoppedPercent
        });
        const statusWarnThreshold = statusWarnThresholdInfo.value;
        const statusDisplayMode = normalizeStatusDisplayMode(statusPrefs.displayMode);
        const stoppedPercent = members.length > 0 ? Math.round((countsByState.stopped / members.length) * 100) : 0;
        const allStopped = members.length > 0 && countsByState.stopped === members.length;
        const pausedOnly = members.length > 0
            && countsByState.started === 0
            && countsByState.paused === members.length
            && countsByState.stopped === 0;
        const stoppedAttention = statusPrefs.attentionAccent === true
            && countsByState.stopped > 0
            && (allStopped || stoppedPercent >= statusWarnThreshold);
        const pausedAttention = statusPrefs.attentionAccent === true
            && !stoppedAttention
            && pausedOnly;
        const statusThresholdLabel = statusWarnThresholdInfo.source === 'folder'
            ? `Status warn threshold: ${statusWarnThreshold}% stopped (folder override).`
            : (statusWarnThresholdInfo.source === 'inherited'
                ? `Status warn threshold: ${statusWarnThreshold}% stopped (inherited from parent).`
                : `Status warn threshold: ${statusWarnThreshold}% stopped (global default).`);
        const dominantStatusKey = deriveFolderStatusKey(countsByState, members.length);
        const statusPrimaryKey = dominantStatusKey === 'mixed' && countsByState.stopped > 0
            ? 'stopped'
            : dominantStatusKey;
        const fullStatusSummaryText = statusPrefs.mode === 'dominant'
            ? formatStatusDominantText(dominantStatusKey, countsByState, members.length)
            : formatStatusSummaryText(countsByState, members.length);
        const balancedPrimaryText = statusPrefs.mode === 'dominant'
            ? formatStatusDominantText(dominantStatusKey, countsByState, members.length)
            : statusLabelForKey(dominantStatusKey);
        const statusPrimaryText = statusDisplayMode === 'balanced'
            ? balancedPrimaryText
            : fullStatusSummaryText;
        const statusChipAttention = stoppedAttention || pausedAttention;
        const statusChipClass = statusClassForKey(statusPrimaryKey);
        const statusChipFilterActive = statusFilterMode === statusPrimaryKey;
        const statusChipHint = statusChipFilterActive
            ? 'Click to show all statuses.'
            : `Click to show folders with ${statusLabelForKey(statusPrimaryKey).toLowerCase()} members.`;
        const statusChipTitle = [
            `Status summary: ${fullStatusSummaryText}`,
            `Dominant status: ${statusLabelForKey(dominantStatusKey)}`,
            `Members: ${members.length} total`,
            `${countsByState.started} started, ${countsByState.paused} paused, ${countsByState.stopped} stopped`,
            summarizeStatusMembers('Started items', namesByState.started),
            summarizeStatusMembers('Paused items', namesByState.paused),
            summarizeStatusMembers('Stopped items', namesByState.stopped),
            summarizeStatusMembers(statusLabelForKey('unknown'), namesByState.unknown),
            `Stopped percentage: ${stoppedPercent}%`,
            statusThresholdLabel,
            statusChipHint
        ].filter(Boolean).join('\n');
        if (runtimeReady) row.chips['.status-chip'] = { active: statusChipFilterActive, title: statusChipTitle };
        const runtimePendingText = runtimeState === 'unavailable' ? 'Runtime unavailable' : 'Loading runtime…';
        const runtimePendingIcon = runtimeState === 'unavailable' ? 'fa-exclamation-circle' : 'fa-circle-o-notch fa-spin';
        const statusSummaryChipHtml = runtimeReady
            ? `<span class="status-chip-list"><button type="button" class="folder-runtime-status status-chip ${statusChipClass} ${statusChipAttention ? 'is-attention' : ''} ${statusChipFilterActive ? 'is-filter-active' : ''}" title="${escapeHtml(statusChipTitle)}" aria-label="${escapeHtml(statusChipTitle)}" data-fv-onclick="toggleStatusFilter('${type}','${escapeHtml(statusPrimaryKey)}')"><span>${escapeHtml(statusPrimaryText)}</span></button></span>`
            : `<span class="status-chip-list"><span class="folder-runtime-status status-chip is-runtime-pending ${runtimeState === 'unavailable' ? 'is-unavailable' : ''}" role="status"><i class="fa ${runtimePendingIcon}" aria-hidden="true"></i><span>${escapeHtml(runtimePendingText)}</span></span></span>`;
        const includeZeroBreakdown = statusDisplayMode === 'detailed';
        const breakdownEntries = [
            {
                key: 'started',
                count: Number(countsByState.started || 0),
                icon: 'fa-play',
                label: surfaceT('started', 'Running')
            },
            {
                key: 'paused',
                count: Number(countsByState.paused || 0),
                icon: 'fa-pause',
                label: 'Paused'
            },
            {
                key: 'stopped',
                count: Number(countsByState.stopped || 0),
                icon: 'fa-stop',
                label: 'Stopped'
            }
        ].filter((entry) => includeZeroBreakdown ? true : entry.count > 0);
        if (countsByState.unknown > 0) breakdownEntries.push({
            key: 'unknown', count: countsByState.unknown, icon: 'fa-question-circle', label: statusLabelForKey('unknown')
        });
        if (!breakdownEntries.length && members.length <= 0) {
            breakdownEntries.push({
                key: 'empty',
                count: 0,
                icon: 'fa-ban',
                label: 'Empty'
            });
        }
        const statusBreakdownHtml = !runtimeReady || statusDisplayMode === 'simple'
            ? ''
            : `<span class="status-breakdown-list">${breakdownEntries.map((entry) => {
                const title = surfaceT("common.repair.1-items-2-818040", "$1 - items: $2", entry.label, entry.count);
                return `<span class="status-breakdown-chip ${statusClassForKey(entry.key)}" title="${escapeHtml(title)}"><i class="fa ${entry.icon}" aria-hidden="true"></i><span class="count">${entry.count}</span></span>`;
            }).join('')}</span>`;
        const statusDisplayClass = `is-${statusDisplayMode}`;

        let statusTrendHtml = '';
        if (statusDisplayMode === 'detailed' && statusPrefs.trendEnabled === true) {
            const previousStatus = previousStatusSnapshot[String(id)] || null;
            if (previousStatus) {
                const deltaStarted = countsByState.started - Number(previousStatus.started || 0);
                const deltaPaused = countsByState.paused - Number(previousStatus.paused || 0);
                const deltaStopped = countsByState.stopped - Number(previousStatus.stopped || 0);
                let trendClass = '';
                let trendIcon = '';
                let trendText = '';
                if (deltaStarted > 0 && deltaStopped <= 0) {
                    trendClass = 'is-up';
                    trendIcon = 'fa-arrow-up';
                    trendText = `+${deltaStarted} started`;
                } else if (deltaStopped > 0 && deltaStarted <= 0) {
                    trendClass = 'is-down';
                    trendIcon = 'fa-arrow-down';
                    trendText = `+${deltaStopped} stopped`;
                } else if (deltaPaused !== 0 || deltaStarted !== 0 || deltaStopped !== 0) {
                    trendClass = deltaStopped > deltaStarted ? 'is-down' : 'is-up';
                    trendIcon = trendClass === 'is-down' ? 'fa-exchange' : 'fa-random';
                    trendText = `S:${deltaStarted >= 0 ? '+' : ''}${deltaStarted} P:${deltaPaused >= 0 ? '+' : ''}${deltaPaused} X:${deltaStopped >= 0 ? '+' : ''}${deltaStopped}`;
                }
                if (trendText) {
                    statusTrendHtml = `<span class="status-trend ${trendClass}" aria-label="${escapeHtml(`Status trend ${trendText}`)}"><i class="fa ${trendIcon}" aria-hidden="true"></i><span>${escapeHtml(trendText)}</span></span>`;
                }
            }
        }
        const lastChangedRaw = String(folder.updatedAt || folder.createdAt || '').trim();
        const lastChangedText = lastChangedRaw ? formatTimestamp(lastChangedRaw) : surfaceT("common.runtime.unknown", "Unknown");
        const pinnedText = pinned ? 'Pinned' : 'Not pinned';
        const pinnedClass = pinned ? 'is-pinned' : '';

        let typeSpecificColumns = '';
        if (!runtimeReady) {
            const runtimeSignalHtml = `<span class="folder-metric-chip is-runtime-pending ${runtimeState === 'unavailable' ? 'is-unavailable' : ''}"><i class="fa ${runtimePendingIcon}" aria-hidden="true"></i><span>${escapeHtml(runtimePendingText)}</span></span>`;
            typeSpecificColumns = isDockerType
                ? `<td class="updates-cell signals-cell"><span class="signals-cell-content">${runtimeSignalHtml}</span></td><td class="health-cell fv-col-hidden"></td>`
                : `<td class="autostart-cell">${runtimeSignalHtml}</td><td class="resources-cell">${runtimeSignalHtml}</td>`;
        } else if (isDockerType) {
            const updateNames = dockerUpdateNames;
            const updateCount = updateNames.length;
            let updateClass = 'is-ok';
            let updateIcon = 'fa-check-circle';
            if (updateCount > 0 && updateCount <= 9) {
                updateClass = 'is-warning';
                updateIcon = 'fa-exclamation-circle';
            } else if (updateCount > 9) {
                updateClass = 'is-danger';
                updateIcon = 'fa-exclamation-triangle';
            }
            const updatePreview = updateNames.slice(0, 5).join(', ');
            const updateExtra = updateNames.length > 5 ? ` (+${updateNames.length - 5} more)` : '';
            const updateTitle = updateNames.length
                ? (dockerUpdatesOnlyFilter ? surfaceT('common.repair.updates-show-all', 'Containers with updates: $1. Click to show all folders.', updatePreview + updateExtra) : surfaceT('common.repair.updates-show-matching', 'Containers with updates: $1. Click to show folders with updates only.', updatePreview + updateExtra))
                : `${members.length > 0 ? 'No updates in this folder' : 'Folder has no members'}\nClick to ${dockerUpdatesOnlyFilter ? 'show all folders' : 'show folders with updates only'}`;
            const healthFilterActive = healthSeverityFilterMode === healthStatus.filterSeverity;
            const healthToggleHint = healthFilterActive
                ? 'Click to show all folders.'
                : `Click to show ${healthStatus.text} folders only.`;
            const healthTitle = [...healthStatus.details, healthToggleHint].join('\n');
            row.chips['.health-chip'] = { active: healthFilterActive, title: healthTitle };
            if (updateCount) row.chips['.updates-chip'] = { active: dockerUpdatesOnlyFilter, title: updateTitle };
            const updateButtonHtml = updateCount > 0
                ? `<button type="button" class="folder-metric-chip updates-chip ${updateClass} ${dockerUpdatesOnlyFilter ? 'is-filter-active' : ''}" title="${escapeHtml(updateTitle)}" aria-label="${escapeHtml(updateTitle)}" data-fv-onclick="toggleDockerUpdatesFilter(true)"><i class="fa ${updateIcon}" aria-hidden="true"></i></button>`
                : '';
            typeSpecificColumns = ''
                + `<td class="updates-cell signals-cell"><span class="signals-cell-content">${updateButtonHtml}<button type="button" class="health-breakdown-btn" title="Open health details" aria-label="Open health details for ${safeNameText}" data-fv-onclick="showFolderHealthBreakdown('${type}','${escapeHtml(id)}')"><i class="fa fa-heartbeat" aria-hidden="true"></i></button><button type="button" class="folder-metric-chip health-chip ${healthStatus.className} ${healthFilterActive ? 'is-filter-active' : ''}" title="${escapeHtml(healthTitle)}" aria-label="${escapeHtml(healthTitle)}" data-fv-onclick="toggleHealthSeverityFilter('${type}','${escapeHtml(healthStatus.filterSeverity)}')"><span>${escapeHtml(healthStatus.text)}</span></button></span></td>`
                + '<td class="health-cell fv-col-hidden"></td>';
        } else {
            if (retained) continue;
            const vmResources = collectVmFolderResources(members, statusContext.info || {});
            const membersCount = vmResources.membersCount;
            const autostartCount = vmResources.autostartCount;
            const autostartMembers = vmResources.autostartMembers;
            const vcpusTotal = vmResources.vcpusTotal;
            const memoryKiBTotal = vmResources.memoryKiBTotal;
            const storageBytesTotal = vmResources.storageBytesTotal;
            const autostartRatio = `${autostartCount}/${membersCount}`;
            let autostartClass = 'is-empty';
            let autostartIcon = 'fa-circle-o';
            let autostartText = 'Empty';
            if (membersCount > 0 && autostartCount === membersCount) {
                autostartClass = 'is-ok';
                autostartIcon = 'fa-check-circle';
                autostartText = `All auto ${autostartRatio}`;
            } else if (membersCount > 0 && autostartCount > 0) {
                autostartClass = 'is-paused';
                autostartIcon = 'fa-adjust';
                autostartText = `Mixed ${autostartRatio}`;
            } else if (membersCount > 0) {
                autostartClass = 'is-warning';
                autostartIcon = 'fa-pause-circle';
                autostartText = `Manual ${autostartRatio}`;
            }
            const autostartMembersPreview = autostartMembers.slice(0, 5).join(', ');
            const autostartMembersExtra = autostartMembers.length > 5 ? ` (+${autostartMembers.length - 5} more)` : '';
            const autostartTitle = membersCount <= 0
                ? 'No VMs in this folder.'
                : [
                    `Autostart enabled: ${autostartCount}/${membersCount}`,
                    autostartMembers.length > 0
                        ? surfaceT('common.repair.autostart-vms', 'Autostart VMs: $1', autostartMembersPreview + autostartMembersExtra)
                        : 'Autostart VMs: none'
                ].join('\n');
            const vmHealthPrefs = normalizeHealthPrefs('vm');
            const resourcesBadge = evaluateVmResourceBadge(vmResources, vmHealthPrefs);
            const resourceChips = resourcesBadge.chips || {};
            const cpuChip = resourceChips.cpu || { text: '0 vCPU', className: 'is-empty', title: 'CPU total: 0 vCPU' };
            const memoryChip = resourceChips.memory || { text: '0 GB RAM', className: 'is-empty', title: 'Memory total: 0 GB' };
            const storageChip = resourceChips.storage || { text: '0 B Storage', className: 'is-empty', title: 'Storage total: 0 B' };
            const avgVcpus = membersCount > 0 ? (vcpusTotal / membersCount) : 0;
            const avgMemoryKiB = membersCount > 0 ? Math.round(memoryKiBTotal / membersCount) : 0;
            const avgStorageBytes = membersCount > 0 ? Math.round(storageBytesTotal / membersCount) : 0;
            const avgVcpusText = (globalThis.FolderViewPlusI18n?.formatNumber?.(avgVcpus, { maximumFractionDigits: 1 }) || (Number.isInteger(avgVcpus) ? String(avgVcpus) : avgVcpus.toFixed(1)));
            const avgMemoryText = formatGiBFromKiB(avgMemoryKiB);
            const avgStorageText = formatBytesShort(avgStorageBytes) || '0 B';
            const resourcesTitle = membersCount <= 0
                ? 'No VMs in this folder.'
                : [
                    `Total: ${resourcesBadge.text}`,
                    `Average per VM: ${avgVcpusText} vCPU | ${avgMemoryText} | ${avgStorageText} storage`
                ].join('\n') + `\n${resourcesBadge.title}`;
            typeSpecificColumns = ''
                + `<td class="autostart-cell"><span class="folder-metric-chip autostart-chip ${autostartClass}" title="${escapeHtml(autostartTitle)}"><i class="fa ${autostartIcon}" aria-hidden="true"></i><span>${escapeHtml(autostartText)}</span></span></td>`
                + `<td class="resources-cell"><span class="vm-resource-stack" title="${escapeHtml(resourcesTitle)}"><span class="folder-metric-chip vm-resource-chip is-cpu ${escapeHtml(String(cpuChip.className || 'is-empty'))}" title="${escapeHtml(String(cpuChip.title || ''))}"><i class="fa fa-microchip" aria-hidden="true"></i><span class="vm-resource-value">${escapeHtml(String(cpuChip.text || '0 vCPU'))}</span></span><span class="folder-metric-chip vm-resource-chip is-ram ${escapeHtml(String(memoryChip.className || 'is-empty'))}" title="${escapeHtml(String(memoryChip.title || ''))}"><i class="fa fa-hdd-o" aria-hidden="true"></i><span class="vm-resource-value">${escapeHtml(String(memoryChip.text || '0 GB RAM'))}</span></span><span class="folder-metric-chip vm-resource-chip is-storage ${escapeHtml(String(storageChip.className || 'is-empty'))}" title="${escapeHtml(String(storageChip.title || ''))}"><i class="fa fa-database" aria-hidden="true"></i><span class="vm-resource-value">${escapeHtml(String(storageChip.text || '0 B Storage'))}</span></span></span></td>`;
        }
        if (retained) continue;
        const pinTitle = pinned ? 'Unpin folder' : 'Pin folder to top';
        const activeRuleCount = folderRules.reduce((count, rule) => (rule?.enabled === false ? count : count + 1), 0);
        const ruleText = folderRules.length === 0 ? '0' : (activeRuleCount === folderRules.length ? String(folderRules.length) : `${activeRuleCount}/${folderRules.length}`);
        const ruleTitle = folderRules.length === 0
            ? 'No rules for this folder'
            : `${activeRuleCount} active of ${folderRules.length} total rules`;
        const treeErrorText = String(treeErrors[id] || '').trim();
        const membersTitle = totalMemberCount > directMemberCount
            ? `${directMemberCount} direct members | ${totalMemberCount} including nested folders`
            : `${directMemberCount} direct members`;
        const membersCellHtml = totalMemberCount > directMemberCount
            ? `<span class="folder-member-split" title="${escapeHtml(membersTitle)}"><strong>${directMemberCount}</strong><span class="folder-member-divider">/</span><span>${totalMemberCount}</span></span>`
            : `<span class="folder-member-split" title="${escapeHtml(membersTitle)}"><strong>${directMemberCount}</strong></span>`;
        const membersMetaHtml = buildNameCellMetricsHtml(type, directMemberCount, childFolderIds.length, membersTitle);
        const compactMobileLayout = shouldUseCompactMobileLayout();
        const mobileTreeReorderMode = compactMobileLayout && mobileTreeReorderModeByType[type] === true;
        const hideOrderControls = compactMobileLayout && !mobileTreeReorderMode;
        const canMoveUp = data.siblingIndex > 0;
        const canMoveDown = data.siblingIndex < data.siblings.length - 1;
        const mobileMoveStepHtml = mobileTreeReorderMode
            ? (''
                + `<button type="button" class="folder-tree-action fv-mobile-reorder-step" title="Move up within this level" aria-label="Move ${safeNameText} up within this level" data-fv-onclick="moveFolderRow('${type}','${escapeHtml(id)}',-1)" ${canMoveUp ? '' : 'disabled'}><i class="fa fa-arrow-up" aria-hidden="true"></i></button>`
                + `<button type="button" class="folder-tree-action fv-mobile-reorder-step" title="Move down within this level" aria-label="Move ${safeNameText} down within this level" data-fv-onclick="moveFolderRow('${type}','${escapeHtml(id)}',1)" ${canMoveDown ? '' : 'disabled'}><i class="fa fa-arrow-down" aria-hidden="true"></i></button>`)
            : '';
        const dragHandleHtml = (hideOrderControls || mobileTreeReorderMode)
            ? ''
            : `<button type="button" class="folder-drag-handle" draggable="true" data-fv-drag-type="${escapeHtml(type)}" data-fv-drag-id="${escapeHtml(id)}" title="Drag to move or reorder" aria-label="Drag ${safeNameText} to move or reorder"><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></button>`;
        const moveToRootButtonHtml = (!hideOrderControls && folderDepth > 0)
            ? `<button type="button" class="folder-tree-action" title="Move to root" aria-label="Move ${safeNameText} to root" data-fv-onclick="moveFolderToRootQuick('${type}','${escapeHtml(id)}')">${NAME_CELL_TREE_ICONS.root}</button>`
            : '';
        const descendantIds = hierarchyMeta.descendantsById?.[id] || [];
        const treeMoveAvailable = (folderCount - (descendantIds.length + 1)) > 0;
        const treeMoveTitle = treeMoveAvailable
            ? `Tree move ${folderNameRaw} (before/inside/after)`
            : 'Tree move unavailable: no valid target folders.';
        const treeMoveButtonHtml = hideOrderControls
            ? ''
            : `<button type="button" class="folder-tree-action" title="${escapeHtml(treeMoveTitle)}" aria-label="${escapeHtml(treeMoveTitle)}" data-fv-onclick="${treeMoveAvailable ? `openFolderTreeMoveDialog('${type}','${escapeHtml(id)}')` : ''}" ${treeMoveAvailable ? '' : 'disabled'}>${NAME_CELL_TREE_ICONS.move}</button>`;
        const orderCellHtml = hideOrderControls
            ? ''
            : (''
                + `<div class="row-order-stack">`
                + `<span class="row-order-actions">`
                + mobileMoveStepHtml
                + dragHandleHtml
                + (dragHandleHtml ? '<span class="folder-drag-divider" aria-hidden="true"></span>' : '')
                + moveToRootButtonHtml
                + treeMoveButtonHtml
                + `</span>`
                + (treeErrorText ? `<span class="row-order-error">${escapeHtml(treeErrorText)}</span>` : '')
                + `</div>`);
        row.html = (
            `<tr class="${folderDepth > 0 ? 'is-nested-row' : 'is-root-row'}" data-folder-depth="${folderDepth}" data-folder-parent="${escapeHtml(parentFolderId)}" data-folder-id="${escapeHtml(id)}" tabindex="0" data-fv-onkeydown="handleFolderRowKeydown('${type}','${escapeHtml(id)}',event)">`
            + `<td class="order-cell">${orderCellHtml}</td>`
            + `<td class="name-cell" title="${escapeHtml(id)}"><span class="${nameCellClass} fv-folder-depth-${folderDepth}">${treeToggleHtml}<img src="${safeIcon}" alt="" class="img" data-fv-onerror="this.src='/plugins/dynamix.docker.manager/images/question.png';"><span class="name-cell-text-wrap"><span class="name-cell-text" data-fvplus-user-content>${safeNameDisplayHtml}</span>${breadcrumbHtml}${membersMetaHtml}${nestedMetaHtml}</span></span></td>`
            + `<td class="members-cell fv-col-hidden">${membersCellHtml}</td>`
            + `<td class="status-cell"><span class="status-cell-content ${statusDisplayClass}">${statusSummaryChipHtml}${statusBreakdownHtml}${statusTrendHtml}</span></td>`
            + `<td class="rules-cell" title="${escapeHtml(ruleTitle)}">${escapeHtml(ruleText)}</td>`
            + `<td class="last-changed-cell" title="${escapeHtml(lastChangedRaw || '')}">${escapeHtml(lastChangedText)}</td>`
            + `<td class="pinned-cell"><button type="button" class="folder-pin-switch ${pinnedClass}" role="switch" aria-checked="${pinned ? 'true' : 'false'}" title="${escapeHtml(pinTitle)}" aria-label="${escapeHtml(pinTitle)}" data-fv-onclick="toggleFolderPin('${type}','${escapeHtml(id)}')"><span class="folder-pin-switch-track"><span class="folder-pin-switch-knob"></span></span><span class="folder-pin-switch-label">${escapeHtml(pinnedText)}</span></button></td>`
            + typeSpecificColumns
            + `<td class="actions-cell"><span class="folder-actions-group"><button type="button" class="folder-action-btn" title="Edit folder" aria-label="Edit ${safeNameText}" data-fv-onclick="openSettingsFolderEditor('${type}','${escapeHtml(id)}')"><i class="fa fa-cog"></i></button><button type="button" class="folder-action-btn folder-overflow-btn" title="More" aria-label="More actions for ${safeNameText}" data-fv-overflow-type="${escapeHtml(type)}" data-fv-overflow-id="${escapeHtml(id)}"><i class="fa fa-ellipsis-v"></i></button></span></td>`
            + '</tr>'
        );
    }
    window.FolderViewPlusUiStateDiagnostics?.record('settings', type, renderedDiagnostics);
    if (rows.size === 0) {
        const suffixes = [];
        if (isDockerType && dockerUpdatesOnlyFilter) {
            suffixes.push('updates only');
        }
        if (isDockerType && healthSeverityFilterMode !== 'all') {
            suffixes.push(getHealthSeverityFilterLabel(healthSeverityFilterMode));
        }
        if (statusFilterMode !== 'all') {
            suffixes.push(getStatusFilterLabel(statusFilterMode));
        }
        if (quickFilterMode !== 'all') {
            suffixes.push(`quick ${quickFilterMode} filter`);
        }
        const filterSuffix = suffixes.length ? ` (${suffixes.join(', ')})` : '';
        const showClearFilters = Boolean(
            filter
            || statusFilterMode !== 'all'
            || quickFilterMode !== 'all'
            || (isDockerType && (dockerUpdatesOnlyFilter || healthSeverityFilterMode !== 'all'))
        );
        const clearButton = showClearFilters
            ? `<button type="button" class="folder-empty-clear-filter" data-fv-onclick="clearFolderTableFilters('${type}')">Clear filters</button>`
            : '';
        if (folderCount <= 0 && !showClearFilters) {
            const title = isDockerType ? 'No Docker folders yet.' : 'No VM folders yet.';
            const help = isDockerType
                ? 'Start by creating your first folder, importing a JSON export, or running the setup wizard.'
                : 'Start by creating your first VM folder, importing a VM export, or running the setup wizard.';
            const typeValue = isDockerType ? 'docker' : 'vm';
            const createLabel = isDockerType ? 'Create folder' : 'Create VM folder';
            const templatesLabel = isDockerType ? 'Starter templates' : 'VM templates';
            const importLabel = isDockerType ? 'Import config' : 'Import VM config';
            const wizardLabel = isDockerType ? 'Open wizard' : 'Run wizard';
            return `<tr><td colspan="${TABLE_COLUMN_COUNT}" class="folder-empty-cell"><div class="fv-starter-empty"><div class="fv-starter-empty-title">${escapeHtml(title)}</div><div class="fv-starter-empty-help">${escapeHtml(help)}</div><div class="fv-starter-empty-actions"><button type="button" data-fv-empty-action="create" data-fv-type="${escapeHtml(typeValue)}"><i class="fa fa-plus-circle"></i> ${escapeHtml(createLabel)}</button><button type="button" data-fv-empty-action="templates" data-fv-type="${escapeHtml(typeValue)}"><i class="fa fa-th-large"></i> ${escapeHtml(templatesLabel)}</button><button type="button" data-fv-empty-action="import" data-fv-type="${escapeHtml(typeValue)}"><i class="fa fa-upload"></i> ${escapeHtml(importLabel)}</button><button type="button" data-fv-empty-action="wizard"><i class="fa fa-magic"></i> ${escapeHtml(wizardLabel)}</button></div></div></td></tr>`;
        }
        if (folderCount > 0 && hideEmptyFolders && !showClearFilters) {
            return `<tr><td colspan="${TABLE_COLUMN_COUNT}" class="folder-empty-cell">All folders are currently hidden by "Hide empty folders".</td></tr>`;
        }
        return `<tr><td colspan="${TABLE_COLUMN_COUNT}" class="folder-empty-cell">No folders match current filters${filterSuffix}. ${clearButton}</td></tr>`;
    }
    const treeGuides = buildNameCellTreeGuides(visibleFolderIds, hierarchyMeta);
    let html = '';
    visibleFolderIds.forEach((id, index) => {
        const row = rows.get(id);
        row.guides = treeGuides[index];
        if (row.html) row.html = row.html.replace(/(<td class="name-cell"[^>]*>)/, `$1${row.guides}`);
        if (!previousRows) {
            html += row.html;
            row.html = '';
        }
    });
    return html;
};

const currentOrderedIdsFromTable = (type) => {
    const tbodyId = tableIdByType[type];
    return $(`tbody#${tbodyId} tr[data-folder-id]`).map((_, row) => $(row).attr('data-folder-id')).get();
};

const sanitizeManualOrderList = (type, order) => {
    const resolvedType = normalizeManagedType(type);
    const folders = getFolderMap(resolvedType);
    const validIds = new Set(Object.keys(folders || {}));
    const out = [];
    const seen = new Set();
    for (const rawId of (Array.isArray(order) ? order : [])) {
        const id = String(rawId || '').trim();
        if (!id || seen.has(id) || !validIds.has(id)) {
            continue;
        }
        seen.add(id);
        out.push(id);
    }
    for (const id of validIds) {
        if (!seen.has(id)) {
            out.push(id);
        }
    }
    return out;
};

const persistManualOrder = async (type, order, { refresh = true, expectedRevision, expectedPrefsRevision } = {}) => {
    const resolvedType = normalizeManagedType(type);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0
        || !Number.isSafeInteger(expectedPrefsRevision) || expectedPrefsRevision < 0) {
        throw new Error(surfaceT('legacy.surface.84d5e5d264943e57', 'Unable to verify the current folder configuration revision. Refresh and try again.'));
    }
    const safeOrder = sanitizeManualOrderList(resolvedType, order);
    const reorderResponse = await apiPostJson('/plugins/folderview.plus/server/reorder.php', {
        type: resolvedType,
        order: JSON.stringify(safeOrder),
        forceManual: '1',
        expectedRevision,
        expectedPrefsRevision
    });

    if (!reorderResponse.ok) {
        throw new Error(reorderResponse.error || 'Failed to persist folder order.');
    }

    const { order: persistedOrder, metadata, prefs, dockerOrderSync } = reorderResponse;
    const revision = readSettingsFolderRevision(metadata);
    if (revision === null || revision < expectedRevision || !Number.isSafeInteger(metadata?.prefsRevision)
        || metadata.prefsRevision < expectedPrefsRevision || !Array.isArray(persistedOrder)
        || prefs?.sortMode !== 'manual') {
        throw new Error(surfaceT('legacy.surface.d23addee127033e3', 'Unable to refresh the current folder configuration.'));
    }
    const snapshot = folderSnapshotsByType[resolvedType];
    if (snapshot.revision === expectedRevision) {
        const folders = Object.fromEntries(persistedOrder
            .filter(id => Object.hasOwn(snapshot.folders, id))
            .map(id => [id, snapshot.folders[id]]));
        folderSnapshotsByType[resolvedType] = { ...snapshot, folders, revision };
    }
    const confirmedPrefs = utils.normalizePrefs({ ...prefs, _metadata: metadata });
    if (diagnosticsPrefsCoordinator) {
        prefsByType[resolvedType] = diagnosticsPrefsCoordinator.reconcile(resolvedType, confirmedPrefs, { restoreOutbox: false });
    } else if (metadata.prefsRevision >= Number(prefsByType[resolvedType]?._metadata?.prefsRevision ?? -1)) {
        prefsByType[resolvedType] = confirmedPrefs;
    }

    if (refresh) {
        renderTable(resolvedType);
    }
    return { order: persistedOrder, metadata, dockerOrderSync };
};

const reportFolderReorderDockerSync = (type, outcome, ruleOrder = false) => {
    if (type !== 'docker') return;
    dockerStartOrderSyncOutcome = outcome || 'failed';
    renderDockerStartOrderSyncOutcome();
    if (outcome === 'queued' || dockerStartOrderSyncOutcome === 'failed') {
        const message = ruleOrder ? (outcome === 'queued'
            ? surfaceT('settings.rules.sync-queued', 'Rule priority saved. Docker start order sync is queued.')
            : surfaceT('settings.rules.sync-failed', 'Rule priority saved. Docker start order sync failed.'))
            : outcome === 'queued'
            ? surfaceT('settings.order.saved-sync-queued', 'Folder order saved. Docker start order sync is queued.')
            : surfaceT('settings.order.saved-sync-failed', 'Folder order saved. Docker start order sync failed.');
        addActivityEntry(message, 'warning');
        showActionSummaryToast({ title: message, level: 'warning', type });
    }
};

const renderBadgeToggles = (type) => {
    const badges = prefsByType[type]?.badges || {};
    $(`#${type}-badge-running`).prop('checked', badges.running !== false);
    $(`#${type}-badge-stopped`).prop('checked', badges.stopped !== false);
    if (type === 'docker') {
        $('#docker-badge-updates').prop('checked', badges.updates !== false);
    }
};

const normalizeDashboardPrefsForType = (type, prefsOverride = null) => {
    const sourcePrefs = prefsOverride ? utils.normalizePrefs(prefsOverride) : utils.normalizePrefs(prefsByType[type]);
    const dashboard = sourcePrefs?.dashboard && typeof sourcePrefs.dashboard === 'object'
        ? sourcePrefs.dashboard
        : {};
    const normalizeLayout = typeof utils.normalizeDashboardLayout === 'function'
        ? utils.normalizeDashboardLayout
        : ((value) => {
            const normalized = String(value || '').trim().toLowerCase();
            return ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed'].includes(normalized) ? normalized : 'classic';
        });
    return {
        layout: normalizeLayout(dashboard.layout),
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
        privacyMaskExternalUrls: dashboard.privacyMaskExternalUrls !== false,
        previewContext: dashboard.previewContext === 'advanced' ? 'advanced' : 'native',
        previewTrigger: dashboard.previewTrigger === 'hover' ? 'hover' : 'click',
        previewGraph: dashboard.previewGraph,
        previewGraphTime: Math.max(5, Math.min(600, Number(dashboard.previewGraphTime) || 60))
    };
};

const readSettingsPrefsRevision = (prefs) => Math.max(
    0,
    Number.parseInt(String(prefs?._metadata?.prefsRevision ?? '0'), 10) || 0
);
const recordSettingsDashboardLayoutTransition = (type, event = {}) => (
    dashboardLayoutStateStore?.recordTransition?.(type, event) || null
);
const recordSettingsDashboardLayoutHydration = (type, prefs = {}) => {
    const committedLayout = normalizeDashboardPrefsForType(type, prefs).layout;
    const previousLayout = dashboardLayoutStateStore?.read?.(type)?.currentPreference || null;
    return recordSettingsDashboardLayoutTransition(type, {
        requestedLayout: null,
        previousLayout,
        committedLayout,
        source: 'hydration',
        preferenceRevision: readSettingsPrefsRevision(prefs),
        outcome: previousLayout === committedLayout ? 'reconciled' : 'hydrated'
    });
};

const syncDashboardDependentFields = (type) => {
    const prefs = normalizeDashboardPrefsForType(type);
    const showNonClassicControls = !['classic', 'legacy'].includes(prefs.layout);
    $(`#${type}-dashboard-expand-toggle-row`).toggleClass('is-hidden', !showNonClassicControls);
    $(`#${type}-dashboard-greyscale-row`).toggleClass('is-hidden', !showNonClassicControls);
    $(`#${type}-dashboard-folder-label-row`).toggleClass('is-hidden', !showNonClassicControls);
    if (type === 'docker') {
        const dashboardPreviewAdvanced = $(`#${type}-dashboard-preview-context`).val() === 'advanced';
        $(`#${type}-dashboard-preview-trigger-row`).toggleClass('is-hidden', !dashboardPreviewAdvanced);
        $(`#${type}-dashboard-preview-graph-row`).toggleClass('is-hidden', !dashboardPreviewAdvanced);
        $(`#${type}-dashboard-preview-graph-time-row`).toggleClass('is-hidden', !dashboardPreviewAdvanced);
    }
};

const syncRuntimeDependentFields = (type) => {
    const liveEnabled = $(`#${type}-live-refresh-enabled`).is(':checked');
    const lazyEnabled = $(`#${type}-lazy-preview-enabled`).is(':checked');
    $(`#${type}-live-refresh-seconds-row`).toggleClass('is-hidden', !liveEnabled);
    $(`#${type}-lazy-preview-threshold-row`).toggleClass('is-hidden', !lazyEnabled);
};

const renderPerformancePolicySummary = (type, prefs) => {
    const normalized = utils.normalizePrefs(prefs || {});
    const mode = typeof utils.normalizePerformanceProfile === 'function'
        ? utils.normalizePerformanceProfile(normalized.performanceProfile, normalized.performanceMode === true)
        : (normalized.performanceMode === true ? 'adaptive' : 'standard');
    const folders = typeFolders(type);
    const folderCount = Object.keys(folders || {}).length;
    const itemCount = Object.keys(infoByType[type] || {}).length;
    const largeLibrary = folderCount >= 34 || itemCount >= 220;
    let runtimePolicy = null;
    try {
        const candidate = JSON.parse(window.localStorage?.getItem(`fv.performancePolicy.${type}.v1`) || 'null');
        const capturedAt = Date.parse(String(candidate?.capturedAt || ''));
        if (candidate?.mode === mode && Number.isFinite(capturedAt) && (Date.now() - capturedAt) < 86400000) runtimePolicy = candidate;
    } catch (_error) {
        runtimePolicy = null;
    }
    const strict = runtimePolicy?.strict === true || mode === 'maximum' || (mode === 'adaptive' && largeLibrary);
    const requestedSeconds = Math.max(10, Math.min(300, Number(normalized.liveRefreshSeconds) || 20));
    const minimumSeconds = Number(runtimePolicy?.minLiveRefreshSeconds || (mode === 'maximum' ? 45 : (strict ? 30 : (mode === 'adaptive' ? 20 : 0))));
    const effectiveSeconds = Math.max(requestedSeconds, minimumSeconds);
    const expansionBudget = runtimePolicy?.expandRestoreLimit ?? (mode === 'maximum' ? 6 : (strict ? 8 : (mode === 'adaptive' ? 12 : null)));
    const label = mode === 'maximum' ? surfaceT("legacy.surface.6ae0aec4c1075dbd", 'Maximum performance')
        : (mode === 'adaptive' ? surfaceT('settings.performance.adaptive', 'Adaptive') : surfaceT("legacy.surface.ef6691545d2c5523", 'Standard'));
    const runtimeReason = String(runtimePolicy?.reason || '');
    const reason = runtimeReason === 'measured-render-cost'
        ? surfaceT('settings.performance.measured', 'Measured render cost: $1 ms', Math.round(Number(runtimePolicy?.renderMs || 0)))
        : (mode === 'maximum' ? surfaceT('settings.performance.fixed', 'Fixed maximum limits')
            : (strict ? surfaceT('settings.performance.large', 'Large library profile') : surfaceT("legacy.surface.63c4cf97dc3a36aa", '$1 folders / $2 items', folderCount, itemCount)));
    const parts = [`${label}: ${reason}`];
    if (normalized.liveRefreshEnabled === true) parts.push(surfaceT('settings.performance.refresh', 'Effective refresh: $1 s', effectiveSeconds));
    if (expansionBudget !== null) parts.push(surfaceT('settings.performance.restore', 'Restore up to $1 expanded folders', expansionBudget));
    parts.push(normalized.lazyPreviewEnabled === true || strict
        ? surfaceT('settings.performance.defer', 'Defer previews with $1 or more members', normalized.lazyPreviewThreshold)
        : surfaceT('settings.performance.immediate', 'Previews render immediately'));
    $(`#${type}-performance-policy-summary`).text(parts.join(' · '));
};

const renderDashboardControls = (type) => {
    const dashboard = normalizeDashboardPrefsForType(type);
    $(`#${type}-dashboard-layout`).val(dashboard.layout);
    $(`#${type}-dashboard-expand-toggle`).prop('checked', dashboard.expandToggle === true);
    $(`#${type}-dashboard-greyscale`).prop('checked', dashboard.greyscale === true);
    $(`#${type}-dashboard-folder-label`).prop('checked', dashboard.folderLabel !== false);
    $(`#${type}-dashboard-privacy-mask-names`).prop('checked', dashboard.privacyMaskNames !== false);
    if (type === 'docker') {
        $('#docker-dashboard-privacy-mask-lan-ips').prop('checked', dashboard.privacyMaskLocalIps !== false);
        $('#docker-dashboard-privacy-mask-ports').prop('checked', dashboard.privacyMaskPorts !== false);
        $('#docker-dashboard-privacy-mask-volume-paths').prop('checked', dashboard.privacyMaskVolumePaths !== false);
        $('#docker-dashboard-privacy-mask-image-registry').prop('checked', dashboard.privacyMaskImageRegistry !== false);
        $('#docker-dashboard-privacy-mask-public-ips').prop('checked', dashboard.privacyMaskPublicIps !== false);
        $('#docker-dashboard-privacy-mask-interfaces').prop('checked', dashboard.privacyMaskInterfaces !== false);
        $('#docker-dashboard-privacy-mask-external-urls').prop('checked', dashboard.privacyMaskExternalUrls !== false);
        $('#docker-dashboard-preview-context').val(dashboard.previewContext);
        $('#docker-dashboard-preview-trigger').val(dashboard.previewTrigger);
        $('#docker-dashboard-preview-graph').val(String(dashboard.previewGraph));
        setViewNumberValue('docker-dashboard-preview-graph-time', dashboard.previewGraphTime);
    } else {
        $('#vm-dashboard-privacy-mode').prop('checked', dashboard.privacyMode === true);
        $('#vm-dashboard-privacy-mask-disk-paths').prop('checked', dashboard.privacyMaskVmDiskPaths !== false);
        $('#vm-dashboard-privacy-mask-mac-addresses').prop('checked', dashboard.privacyMaskMacAddresses !== false);
        $('#vm-dashboard-privacy-mask-public-ips').prop('checked', dashboard.privacyMaskPublicIps !== false);
        $('#vm-dashboard-privacy-mask-interfaces').prop('checked', dashboard.privacyMaskInterfaces !== false);
        $('#vm-dashboard-privacy-mask-external-urls').prop('checked', dashboard.privacyMaskExternalUrls !== false);
    }
    syncDashboardDependentFields(type);
};

const renderRuntimeControls = (type) => {
    const prefs = utils.normalizePrefs(prefsByType[type]);
    $(`#${type}-live-refresh-enabled`).prop('checked', prefs.liveRefreshEnabled === true);
    setViewNumberValue(`${type}-live-refresh-seconds`, prefs.liveRefreshSeconds || 20);
    $(`#${type}-performance-profile`).val(prefs.performanceProfile || (prefs.performanceMode === true ? 'adaptive' : 'standard'));
    $(`#${type}-lazy-preview-enabled`).prop('checked', prefs.lazyPreviewEnabled === true);
    setViewNumberValue(`${type}-lazy-preview-threshold`, prefs.lazyPreviewThreshold || 30);
    $(`#${type}-page-view-mode`).val(
        typeof utils.normalizeRuntimePageViewMode === 'function'
            ? utils.normalizeRuntimePageViewMode(prefs.pageViewMode)
            : (String(prefs.pageViewMode || '').trim().toLowerCase() === 'host' ? 'host' : 'folderview')
    );
    $(`#${type}-theme-compat-mode`).val(resolveThemeCompatibilityMode(prefs.themeCompatibilityMode));
    syncRuntimeDependentFields(type);
    renderPerformancePolicySummary(type, prefs);
    applySettingsResolvedThemeTokens(`render-runtime-${type}`);
    if (type === 'docker') syncDockerPageTitleSettings();
};
const dockerPageTitleSettings = window.FolderViewPlusFoundationModules.pageTitle.createSettingsController({
    window, document, getPrefs: () => utils.normalizePrefs(prefsByType.docker).pageTitle,
    onChange: (key, value) => changePageTitlePref('docker', key, value), onReset: () => resetDockerPageTitleAppearance()
});
const syncDockerPageTitleSettings = () => {
    const previousFields = document.getElementById('docker-page-title-fields');
    const wasHidden = previousFields?.hidden;
    dockerPageTitleSettings.sync();
    const fields = document.getElementById('docker-page-title-fields');
    if (fields !== previousFields || fields?.hidden !== wasHidden) refreshSettingsSearchAfterSourceChange();
};
const viewSettingsRangeLifecycle = viewSettingsModule?.createRangeControlLifecycle?.({ window, document, $ }) || null;
const setViewNumberValue = (id, value) => viewSettingsRangeLifecycle?.setNumberValue ? viewSettingsRangeLifecycle.setNumberValue(id, value) : $(`#${id}`).val(String(value));
const syncViewSettingsRangeControls = (type = '') => viewSettingsRangeLifecycle?.refresh?.(type);
const bindViewSettingsRangeControls = () => viewSettingsRangeLifecycle?.start?.();
window.addEventListener('pagehide', function releaseSettingsPage(event) {
    if (event?.persisted) return;
    window.removeEventListener('pagehide', releaseSettingsPage);
    window.FolderViewPlusSettingsLoader?.dispose?.();
    window.FolderViewPlusFoundationModules?.folderView3MigrationApi?.disconnect?.();
    settingsStorageWriter?.flush?.();
    disposeSettingsSearch();
    dockerPageTitleSettings.dispose();
    viewSettingsRangeLifecycle?.destroy?.();
    viewSettingsUiStateStore?.destroy?.();
    viewSettingsChangeController?.destroy?.();
    window.FolderViewPlusCspEvents?.unregisterOwner?.('settings');
});
const renderStatusControls = (type) => {
    const status = normalizeStatusPrefs(type);
    $(`#${type}-status-mode`).val(status.mode);
    $(`#${type}-status-display-mode`).val(status.displayMode);
    $(`#${type}-status-trend-enabled`).prop('checked', status.trendEnabled === true);
    $(`#${type}-status-attention-accent`).prop('checked', status.attentionAccent === true);
    setViewNumberValue(`${type}-status-warn-threshold`, status.warnStoppedPercent);
    const showTrendControl = status.displayMode === 'detailed';
    $(`#${type}-status-trend-row`).toggleClass('is-hidden', !showTrendControl);
    bindViewSettingsRangeControls();
    syncViewSettingsRangeControls(type);
};

const renderHealthControls = (type) => {
    const health = normalizeHealthPrefs(type);
    $(`#${type}-health-cards-enabled`).prop('checked', health.cardsEnabled === true);
    $(`#${type}-health-runtime-badge-enabled`).prop('checked', health.runtimeBadgeEnabled === true);
    if (type === 'docker') {
        setViewNumberValue(`${type}-health-warn-threshold`, health.warnStoppedPercent);
        setViewNumberValue(`${type}-health-critical-threshold`, health.criticalStoppedPercent);
        $(`#${type}-health-profile`).val(health.profile);
        $(`#${type}-health-updates-mode`).val(health.updatesMode);
        $(`#${type}-health-all-stopped-mode`).val(health.allStoppedMode);
    }
    setViewNumberValue(`${type}-resource-warn-vcpu`, health.vmResourceWarnVcpus);
    setViewNumberValue(`${type}-resource-critical-vcpu`, health.vmResourceCriticalVcpus);
    setViewNumberValue(`${type}-resource-warn-gib`, health.vmResourceWarnGiB);
    setViewNumberValue(`${type}-resource-critical-gib`, health.vmResourceCriticalGiB);
    const summaryHost = document.getElementById(`${type}-basic-summary`);
    syncHealthSummaryVisibility(summaryHost, health.cardsEnabled === true);
    const showVmResourceThresholds = type === 'vm';
    $(`#${type}-resource-warn-vcpu-row`).toggleClass('is-hidden', !showVmResourceThresholds);
    $(`#${type}-resource-critical-vcpu-row`).toggleClass('is-hidden', !showVmResourceThresholds);
    $(`#${type}-resource-warn-gib-row`).toggleClass('is-hidden', !showVmResourceThresholds);
    $(`#${type}-resource-critical-gib-row`).toggleClass('is-hidden', !showVmResourceThresholds);
    bindViewSettingsRangeControls();
    syncViewSettingsRangeControls(type);
};

const renderVisibilityControls = (type) => {
    const prefs = utils.normalizePrefs(prefsByType[type]);
    $(`#${type}-hide-empty-folders`).prop('checked', prefs.hideEmptyFolders === true);
    $(`#${type}-group-unassigned-items`).prop('checked', prefs.groupUnassignedItems);
    if (type === 'docker') $('#docker-row-placement').val(prefs.dockerRowPlacement);
    const appColumnWidth = typeof utils.normalizeAppColumnWidth === 'function'
        ? utils.normalizeAppColumnWidth(prefs.appColumnWidth)
        : (['compact', 'wide'].includes(String(prefs.appColumnWidth || '').toLowerCase()) ? String(prefs.appColumnWidth || '').toLowerCase() : 'standard');
    $(`#${type}-app-column-width`).val(appColumnWidth);
};

const renderBackupScheduleControls = (type) => {
    const prefs = utils.normalizePrefs(prefsByType[type]);
    const schedule = { ...prefs.backupSchedule, lastRunAt: backupScheduleByType[type]?.lastRunAt || '' };
    $(`#${type}-backup-schedule-enabled`).prop('checked', schedule.enabled === true);
    $(`#${type}-backup-interval-hours`).val(String(schedule.intervalHours || 1));
    $(`#${type}-backup-retention`).val(String(schedule.retention || 25));
    const lastRunText = schedule.lastRunAt ? translateSettingsText("settings.recovery.last-scheduled", "Last scheduled run: $1", formatTimestamp(schedule.lastRunAt)) : translateSettingsText("settings.recovery.never-scheduled", "Last scheduled run: never");
    $(`#${type}-backup-last-run`).text(lastRunText);
    if (normalizeRecoveryWorkspaceType(activeRecoveryWorkspaceType) === normalizeRecoveryWorkspaceType(type)) {
        $('#recovery-backup-schedule-enabled').prop('checked', schedule.enabled === true);
        $('#recovery-backup-interval-hours').val(String(schedule.intervalHours || 1));
        $('#recovery-backup-retention').val(String(schedule.retention || 25));
        $('#recovery-backup-last-run').text(lastRunText);
    }
};

const renderFilterInputs = (type) => {
    const filterState = filtersByType[type] || {};
    const search = document.getElementById(`${type}-folder-filter`);
    if (search && (document.activeElement !== search || normalizedFilter(search.value) !== filterState.folders)) {
        search.value = filterState.folders || '';
    }
    $(`#${type}-rules-filter`).val(filterState.rules || '');
    $(`#${type}-backups-filter`).val(filterState.backups || '');
    $(`#${type}-templates-filter`).val(filterState.templates || '');
    $(`#${type}-bulk-filter`).val(filterState.bulk || '');
};

const renderQuickFolderFilters = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const active = normalizeQuickFolderFilterMode(quickFolderFilterByType[resolvedType], resolvedType);
    const root = $(`#${resolvedType}-quick-filters`);
    if (!root.length) {
        return;
    }
    root.find('button[data-filter]').each((_, button) => {
        const candidate = normalizeQuickFolderFilterMode($(button).attr('data-filter'), resolvedType);
        $(button).toggleClass('is-active', candidate === active);
    });
};

const VIEW_ORGANIZATION_SORT_DETAILS = Object.freeze({
    created: {
        label: 'Saved order',
        title: 'Saved order is active',
        description: 'Folders stay in the order stored in preferences. Use this when you want FolderView Plus to preserve your existing layout.'
    },
    created_newest: {
        label: 'Newest',
        title: 'Newest created folders first',
        description: 'Recently created folders move toward the top while older folders move lower.'
    },
    created_oldest: {
        label: 'Oldest',
        title: 'Oldest created folders first',
        description: 'Older folders move toward the top while newer folders move lower.'
    },
    updated_newest: {
        label: 'Recently changed',
        title: 'Recently changed folders first',
        description: 'Folders with the newest saved changes move toward the top.'
    },
    manual: {
        label: surfaceT("common.actions.manual-sort", "Manual order"),
        title: 'Manual order is active',
        description: 'Use the up, down, and tree-move controls in the Order column to place folders exactly where you want them.'
    },
    alpha: {
        label: 'A-Z',
        title: 'Alphabetical order is active',
        description: 'Folders are sorted by name from A to Z. Nested folders still remain inside their parent branch.'
    },
    name_desc: {
        label: 'Z-A',
        title: 'Reverse alphabetical order is active',
        description: 'Folders are sorted by name from Z to A. Nested folders still remain inside their parent branch.'
    }
});

const updateViewOrganizationGuidance = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const prefs = utils.normalizePrefs(getSettingsFolderOrderPrefs(resolvedType));
    const sortMode = prefs.sortMode || 'created';
    const details = VIEW_ORGANIZATION_SORT_DETAILS[sortMode] || VIEW_ORGANIZATION_SORT_DETAILS.created;
    const folders = getFolderMap(resolvedType);
    const folderCount = Object.keys(folders).length;
    const pinnedCount = Array.isArray(prefs.pinnedFolderIds) ? prefs.pinnedFolderIds.length : 0;
    const manualCount = Array.isArray(prefs.manualOrder) ? prefs.manualOrder.length : 0;
    const nestedCount = Object.values(folders).filter((folder) => String(folder?.parentId || folder?.parent_id || '').trim()).length;

    const guidance = $(`#${resolvedType}-sort-mode-explainer`);
    if (guidance.length) {
        const notes = [];
        if (pinnedCount > 0) {
            notes.push(`${pinnedCount} pinned ${pinnedCount === 1 ? 'folder stays' : 'folders stay'} above normal sorted folders.`);
        } else {
            notes.push('Pinned folders will stay above normal sorted folders when you pin them.');
        }
        if (nestedCount > 0) {
            notes.push(`${nestedCount} nested ${nestedCount === 1 ? 'folder remains' : 'folders remain'} inside their parent branch.`);
        }
        if (sortMode === 'manual') {
            notes.push(manualCount > 0 ? `${manualCount} saved manual positions are tracked.` : 'Manual order will be captured as you move folders.');
        }
        guidance.html(`
            <div class="fv-view-org-guidance-main">
                <strong>${escapeHtml(details.title)}</strong>
                <span>${escapeHtml(details.description)}</span>
            </div>
            <div class="fv-view-org-guidance-notes">
                ${notes.map((note) => `<span>${escapeHtml(note)}</span>`).join('')}
            </div>
        `);
    }

    const tabs = $(`#${resolvedType}-sort-mode-tabs`);
    if (tabs.length) {
        tabs.remove();
    }

    const hint = $(`#${resolvedType}-sort-mode-hint`);
    if (hint.length) {
        hint.text(`${folderCount} ${folderCount === 1 ? 'folder' : 'folders'} tracked`);
    }
};

const ensureExternalFolderFilterStrip = (type, details, searchInput, quickFilters) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    let strip = $(`#${resolvedType}-folder-filter-strip`);
    if (!strip.length) {
        strip = $(`
            <div id="${resolvedType}-folder-filter-strip" class="fv-folder-filter-strip">
                <div class="fv-folder-filter-search"></div>
                <div class="fv-folder-filter-quick"></div>
            </div>
        `);
        const undoBanner = $(`#${resolvedType}-tree-undo-banner`);
        (undoBanner.length ? undoBanner : details).after(strip);
    }

    const searchHost = strip.find('.fv-folder-filter-search');
    const quickHost = strip.find('.fv-folder-filter-quick');
    if (searchInput?.length) {
        searchHost.empty().append(searchInput);
    }
    if (quickFilters?.length) {
        quickHost.empty().append(quickFilters);
    }
};

const enhanceViewOrganizationWorkspace = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const sortSelect = $(`#${resolvedType}-sort-mode`);
    if (!sortSelect.length) {
        return;
    }
    const details = sortSelect.closest('.toolbar-sort');
    const body = details.find('> .toolbar-sort-body');
    if (!details.length || !body.length) {
        return;
    }

    details.addClass('fv-view-org');
    const typeLabel = resolvedType === 'vm' ? 'VM' : 'Docker';
    details.find('.toolbar-sort-toggle-main').html('<i class="fa fa-sliders" aria-hidden="true"></i> View & Organization');
    details.find('.toolbar-sort-toggle-note').text(`${typeLabel} folders, sorting, layout, and tools`);
    const searchInput = $(`#${resolvedType}-folder-filter`).detach();
    const quickFilters = $(`#${resolvedType}-quick-filters`).detach();
    ensureExternalFolderFilterStrip(resolvedType, details, searchInput, quickFilters);

    if (!body.children('.fv-view-org-layout').length) {
        const sortRow = body.children('.sort-row').first();
        const treeVisibilityControls = sortRow.children('.tree-visibility-controls').not('.tree-management-controls').detach();
        const treeManagementControls = sortRow.children('.tree-management-controls').detach();
        const settingsCards = body.children('.settings-cards-grid').first().detach();
        const sortHint = sortRow.find('.sort-hint-chip').detach();

        const layout = $(`
            <div class="fv-view-org-layout">
                <section class="fv-view-org-section fv-view-org-order">
                    <div class="fv-view-org-section-header">
                        <div>
                            <div class="fv-view-org-eyebrow">Order</div>
                            <h3>Choose how folders are sorted</h3>
                        </div>
                        <p>Manual and pinned folders control the visible order on Docker, VM, and Dashboard views.</p>
                    </div>
                    <div class="fv-view-org-section-body fv-view-org-order-body"></div>
                    <div class="fv-view-org-order-actions">
                        <button type="button" data-fv-onclick="saveCurrentFolderOrderAsManual('${resolvedType}')"><i class="fa fa-save" aria-hidden="true"></i> Use current visible order</button>
                    </div>
                    <div id="${resolvedType}-sort-mode-explainer" class="fv-view-org-guidance"></div>
                </section>
                <section class="fv-view-org-section fv-view-org-display">
                    <div class="fv-view-org-section-header">
                        <div>
                            <div class="fv-view-org-eyebrow">Display</div>
                            <h3>Table, badges, dashboard, and health</h3>
                        </div>
                        <p>Adjust what each folder row shows and how much space the table uses.</p>
                    </div>
                    <div class="fv-view-org-section-body fv-view-org-display-body"></div>
                </section>
                <details class="fv-view-org-section fv-view-org-tools">
                    <summary>
                        <span><i class="fa fa-wrench" aria-hidden="true"></i> Advanced tools</span>
                        <small>Expansion, undo, mobile reorder, and tree repair</small>
                    </summary>
                    <div class="fv-view-org-section-body fv-view-org-tools-body"></div>
                </details>
            </div>
        `);

        body.empty().append(layout);
        layout.find('.fv-view-org-order-body').append(sortRow);
        sortRow.find('.sort-label').text('Sort mode');
        sortRow.append(`<span id="${resolvedType}-sort-mode-hint" class="fv-view-org-count-chip"></span>`);
        if (sortHint.length) {
            sortHint.html('<i class="fa fa-info-circle" aria-hidden="true"></i> Use Manual when you want the Order column to control saved placement.');
            layout.find('.fv-view-org-order-body').append(sortHint);
        }
        layout.find('.fv-view-org-display-body').append(settingsCards);
        layout.find('.fv-view-org-tools-body').append(treeVisibilityControls, treeManagementControls);
    }

    updateViewOrganizationGuidance(resolvedType);
};

const RULE_REGEX_KINDS = Object.freeze(['name_regex', 'image_regex', 'compose_project_regex']);
const RULE_LABEL_KINDS = Object.freeze(['label', 'label_contains', 'label_starts_with']);
const RULE_SIMPLE_KINDS = Object.freeze(['name', 'image', 'compose_project'].flatMap(field => ['contains', 'starts_with', 'ends_with', 'exact', 'equals'].map(operator => `${field}_${operator}`)));

const normalizeRuleBuilderRuleInput = (input) => {
    const editingId = String($('#' + input.type + '-rule-editing').val() || '');
    const editingRule = (prefsByType[input.type]?.autoRules || []).find(rule => rule.id === editingId);
    return rulesWorkspaceModule.normalizeBuilderRule({ ...input, editingRule });
};
const getRulesWorkspaceApi = (() => {
    let api = null;
    return () => api ||= rulesWorkspaceModule.createApi({
        window, document, ui: window.FolderViewPlusUI, translate: surfaceT,
        createPredicateValidator: () => window.FolderViewPlusFoundationModules.rulePredicateValidation.create(requestClient, 180),
        getRules: type => prefsByType[type]?.autoRules || [], onDraftChange: updateRuleLiveMatch,
        requestClient, apiPostJson, getFolderMap, onCheck: type => runRuleSimulator(type),
        inputSignature: type => rulePreviewInputSignature(type),
        getRevision: type => prefsByType[type]?._metadata?.prefsRevision,
        flushPreferences: type => diagnosticsPrefsCoordinator?.flush(type),
        reloadPreferences: type => diagnosticsPrefsCoordinator?.hydrateFromServer(type, {
            restoreOutbox: false, replay: false, notifyPeers: true
        }),
        canReorder: (type, label) => type === activeRulesWorkspaceType && settingsUiState.mode === 'advanced'
            && settingsUiState.advancedTab === 'rules' && !isSettingsConfigurationUnavailable(type) && ensureRuntimeConflictActionAllowed(label),
        onMove: moveAutoRule, onReorder: reorderAutoRule,
        onAction: (type, id, action) => action === 'delete' ? deleteAutoRule(type, id) : toggleAutoRule(type, id)
    });
})();

const getRuleKindLabel = (rule) => {
    const kind = String(rule?.kind || 'name_regex').trim().toLowerCase();
    if (kind === 'label') {
        return 'Label equals';
    }
    if (kind === 'label_contains') {
        return 'Label contains';
    }
    if (kind === 'label_starts_with') {
        return 'Label starts with';
    }
    if (kind === 'image_regex') {
        return 'Image regex';
    }
    if (kind === 'compose_project_regex') {
        return 'Compose project regex';
    }
    return 'Name regex';
};

const getAutoRuleProblems = (type, rule) => {
    const issues = [];
    const folderId = String(rule?.folderId || '').trim();
    const folders = getFolderMap(type);
    const kind = String(rule?.kind || 'name_regex').trim().toLowerCase();
    const pattern = rule?.regexMode === 'legacy' ? String(rule.pattern || '') : String(rule?.pattern || '').trim();
    const labelKey = String(rule?.labelKey || '').trim();
    const labelValue = String(rule?.labelValue || '').trim();

    if (rule?.effect !== 'exclude' && (!folderId || !Object.prototype.hasOwnProperty.call(folders || {}, folderId))) {
        issues.push('Missing folder');
    }
    if (RULE_REGEX_KINDS.includes(kind)) {
        if (!pattern) {
            issues.push('Empty regex');
        } else if (!utils.ruleBackreferencesArePortable(pattern)) {
            issues.push('Invalid regex');
        } else {
            try {
                // eslint-disable-next-line no-new
                new RegExp(pattern, rule?.regexMode === 'legacy' ? '' : 'u');
            } catch (_error) {
                issues.push('Invalid regex');
            }
        }
    }
    if (RULE_LABEL_KINDS.includes(kind) && !labelKey) {
        issues.push('Missing label key');
    }
    if ((kind === 'label_contains' || kind === 'label_starts_with') && !labelValue) {
        issues.push('Missing label value');
    }
    return issues;
};

const ruleDescription = (rule) => {
    const effect = rule?.effect === 'exclude' ? 'Exclude' : 'Include';
    const kind = String(rule?.kind || 'name_regex').trim().toLowerCase();
    if (kind === 'label') {
        return `${effect} when label ${rule?.labelKey || '(missing key)'} ${rule?.labelValue ? `equals "${rule.labelValue}"` : 'exists'}`;
    }
    if (kind === 'label_contains') {
        return `${effect} when label ${rule?.labelKey || '(missing key)'} contains "${rule?.labelValue || ''}"`;
    }
    if (kind === 'label_starts_with') {
        return `${effect} when label ${rule?.labelKey || '(missing key)'} starts with "${rule?.labelValue || ''}"`;
    }
    if (kind === 'image_regex') {
        return `${effect} when image matches ${rule?.pattern || '(empty)'}`;
    }
    if (kind === 'compose_project_regex') {
        return `${effect} when compose project matches ${rule?.pattern || '(empty)'}`;
    }
    return `${effect} when name matches ${rule?.pattern || '(empty)'}`;
};


const buildRuleSummaryCopy = (type, rule, folderName) => {
    const targetLabel = type === 'docker' ? 'containers' : 'VMs';
    const effect = rule?.effect === 'exclude' ? 'Exclude' : 'Include';
    const kind = String(rule?.kind || 'name_regex').trim().toLowerCase();
    if (kind === 'label') {
        const labelKey = String(rule?.labelKey || '').trim() || '(missing key)';
        const qualifier = rule?.labelValue ? `equals "${rule.labelValue}"` : 'exists';
        return {
            summary: surfaceT("legacy.surface.f576d04517525a87", "$1 $2 when label $3 $4", effect, targetLabel, labelKey, qualifier),
            detail: `Target folder: ${folderName}`
        };
    }
    if (kind === 'label_contains') {
        const labelKey = String(rule?.labelKey || '').trim() || '(missing key)';
        return {
            summary: surfaceT("legacy.surface.1d1c4838aa8f4657", "$1 $2 when label $3 contains \"$4\"", effect, targetLabel, labelKey, String(rule?.labelValue || '').trim()),
            detail: `Target folder: ${folderName}`
        };
    }
    if (kind === 'label_starts_with') {
        const labelKey = String(rule?.labelKey || '').trim() || '(missing key)';
        return {
            summary: surfaceT("legacy.surface.3f5ddc07a8175c9e", "$1 $2 when label $3 starts with \"$4\"", effect, targetLabel, labelKey, String(rule?.labelValue || '').trim()),
            detail: `Target folder: ${folderName}`
        };
    }
    if (kind === 'image_regex') {
        return {
            summary: surfaceT("legacy.surface.aed5ef27f201c1d1", "$1 $2 when image matches $3", effect, targetLabel, String(rule?.pattern || '(empty)').trim() || '(empty)'),
            detail: `Target folder: ${folderName}`
        };
    }
    if (kind === 'compose_project_regex') {
        return {
            summary: surfaceT("legacy.surface.7c6eb147454e21bf", "$1 $2 when compose project matches $3", effect, targetLabel, String(rule?.pattern || '(empty)').trim() || '(empty)'),
            detail: `Target folder: ${folderName}`
        };
    }
    return {
        summary: surfaceT("legacy.surface.fcd15b6a2b5624e5", "$1 $2 when name matches $3", effect, targetLabel, String(rule?.pattern || '(empty)').trim() || '(empty)'),
        detail: `Target folder: ${folderName}`
    };
};

const normalizeSmartRuleToken = (value) => String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const getSmartRuleNameTokens = (value) => {
    const blocked = new Set(['app', 'apps', 'docker', 'folder', 'folders', 'server', 'service', 'stack', 'test', 'testing', 'the', 'and', 'with']);
    return Array.from(new Set(
        normalizeSmartRuleToken(value)
            .split(/\s+/)
            .map((token) => token.trim())
            .filter((token) => token.length >= 3 && !blocked.has(token))
    ));
};

const getDockerInfoLabelsForSmartRules = (entry) => {
    if (!entry || typeof entry !== 'object') {
        return {};
    }
    return entry.Labels
        || entry.labels
        || entry.info?.Config?.Labels
        || entry.info?.Labels
        || {};
};

const getDockerInfoImageForSmartRules = (entry) => String(
    entry?.image
    || entry?.Image
    || entry?.info?.Config?.Image
    || entry?.info?.Image
    || ''
).trim();

const getDockerInfoComposeForSmartRules = (entry) => {
    const labels = getDockerInfoLabelsForSmartRules(entry);
    if (typeof utils.getComposeProjectFromLabels === 'function') {
        return String(utils.getComposeProjectFromLabels(labels) || '').trim();
    }
    return String(
        labels?.['com.docker.compose.project']
        || labels?.['com.docker.compose.project.working_dir']
        || ''
    ).trim();
};

const smartRuleKey = (rule) => [
    String(rule?.folderId || '').trim(),
    String(rule?.effect || 'include').trim(),
    String(rule?.kind || 'name_regex').trim(),
    String(rule?.pattern || '').trim(),
    String(rule?.labelKey || '').trim(),
    String(rule?.labelValue || '').trim()
].join('|');

const getSmartRuleMatches = (type, rule) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const info = infoByType[resolvedType] || {};
    return Object.keys(info)
        .filter((name) => typeof utils.ruleMatchesItem === 'function'
            ? utils.ruleMatchesItem(rule, name, info, resolvedType)
            : false)
        .sort((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base', numeric: true }));
};

const buildSmartRuleSuggestion = (type, rule, reason, source) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalizedRule = utils.normalizePrefs({ autoRules: [rule] }).autoRules[0];
    if (!normalizedRule || getAutoRuleProblems(resolvedType, normalizedRule).length > 0) {
        return null;
    }
    const matches = getSmartRuleMatches(resolvedType, normalizedRule);
    if (!matches.length) {
        return null;
    }
    const folderName = folderNameForId(resolvedType, normalizedRule.folderId);
    const summary = buildRuleSummaryCopy(resolvedType, normalizedRule, folderName);
    const key = smartRuleKey(normalizedRule);
    return {
        id: `${resolvedType}-${key}`.replace(/[^a-zA-Z0-9_-]+/g, '-'),
        key,
        type: resolvedType,
        rule: normalizedRule,
        title: summary.summary,
        detail: reason || summary.detail,
        source: source || 'Detected pattern',
        folderName,
        matches
    };
};

const dedupeSmartRuleSuggestions = (type, suggestions) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const existingKeys = new Set((prefsByType[resolvedType]?.autoRules || []).map((rule) => smartRuleKey(rule)));
    const seen = new Set();
    const deduped = [];
    for (const suggestion of Array.isArray(suggestions) ? suggestions : []) {
        if (!suggestion || existingKeys.has(suggestion.key) || seen.has(suggestion.key)) {
            continue;
        }
        seen.add(suggestion.key);
        deduped.push(suggestion);
    }
    return deduped
        .sort((left, right) => right.matches.length - left.matches.length || left.title.localeCompare(right.title))
        .slice(0, 12);
};

const generateSmartRuleSuggestions = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const folders = getFolderMap(resolvedType);
    const info = infoByType[resolvedType] || {};
    const names = Object.keys(info);
    const suggestions = [];

    for (const [folderId, folder] of Object.entries(folders || {})) {
        const folderName = String(folder?.name || folderId || '').trim();
        const folderTokens = getSmartRuleNameTokens(folderName);
        const manualMembers = typeof utils.normalizeFolderMembers === 'function'
            ? utils.normalizeFolderMembers(folder?.containers || [])
            : (Array.isArray(folder?.containers) ? folder.containers.map((name) => String(name || '').trim()).filter(Boolean) : []);

        for (const token of folderTokens) {
            suggestions.push(buildSmartRuleSuggestion(resolvedType, {
                enabled: true,
                folderId,
                effect: 'include',
                kind: 'name_regex',
                pattern: escapeRegexLiteral(token)
            }, `Matches names containing "${token}" for ${folderName}.`, 'Folder name'));

            if (resolvedType === 'docker') {
                suggestions.push(buildSmartRuleSuggestion(resolvedType, {
                    enabled: true,
                    folderId,
                    effect: 'include',
                    kind: 'image_regex',
                    pattern: escapeRegexLiteral(token)
                }, `Matches Docker images containing "${token}" for ${folderName}.`, 'Folder name'));
            }
        }

        if (manualMembers.length >= 2) {
            const tokenCounts = new Map();
            for (const member of manualMembers) {
                const normalized = normalizeSmartRuleToken(member).replace(/\s+/g, '');
                const memberTokens = new Set();
                for (let length = 3; length <= Math.min(8, normalized.length); length += 1) {
                    for (let start = 0; start <= normalized.length - length; start += 1) {
                        const token = normalized.slice(start, start + length);
                        if (/^\d+$/.test(token)) {
                            continue;
                        }
                        memberTokens.add(token);
                    }
                }
                memberTokens.forEach((token) => tokenCounts.set(token, (tokenCounts.get(token) || 0) + 1));
            }
            const sharedToken = Array.from(tokenCounts.entries())
                .filter(([, count]) => count >= 2)
                .sort((left, right) => right[1] - left[1] || right[0].length - left[0].length)[0]?.[0];
            if (sharedToken) {
                suggestions.push(buildSmartRuleSuggestion(resolvedType, {
                    enabled: true,
                    folderId,
                    effect: 'include',
                    kind: 'name_regex',
                    pattern: escapeRegexLiteral(sharedToken)
                }, `Detected "${sharedToken}" in multiple current members of ${folderName}.`, 'Current members'));
            }
        }

        if (resolvedType === 'docker') {
            const composeProjects = new Set();
            for (const name of names) {
                const compose = getDockerInfoComposeForSmartRules(info[name]);
                if (compose) {
                    composeProjects.add(compose);
                }
            }
            for (const compose of composeProjects) {
                const composeToken = normalizeSmartRuleToken(compose).replace(/\s+/g, '');
                if (!composeToken || !folderTokens.some((token) => composeToken.includes(token) || token.includes(composeToken))) {
                    continue;
                }
                suggestions.push(buildSmartRuleSuggestion(resolvedType, {
                    enabled: true,
                    folderId,
                    effect: 'include',
                    kind: 'compose_project_regex',
                    pattern: `^${escapeRegexLiteral(compose)}$`
                }, `Compose project "${compose}" looks related to ${folderName}.`, 'Compose project'));
            }
        }
    }

    return dedupeSmartRuleSuggestions(resolvedType, suggestions.filter(Boolean));
};

const renderSmartRuleSuggestions = (type, suggestions = null) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const root = $(`#${resolvedType}-rule-suggestions`);
    if (!root.length) {
        return;
    }
    root.prop('hidden', false);
    const rows = Array.isArray(suggestions) ? suggestions : smartRuleSuggestionCacheByType[resolvedType] || [];
    if (!rows.length) {
        root.html(`<div class="fv-rule-list-empty"><strong>No suggestions found.</strong><span>Try creating folders or assigning a few current ${resolvedType === 'docker' ? 'containers' : 'VMs'} first so FolderView Plus has patterns to learn from.</span></div>`);
        getRulesWorkspaceApi().updateSuggestions(resolvedType);
        return;
    }
    root.html(rows.map((suggestion, index) => `
        <label class="fv-rule-suggestion-card">
            <input type="checkbox" data-smart-rule-index="${escapeHtml(String(index))}" checked>
            <span class="fv-rule-suggestion-main">
                <strong>${escapeHtml(suggestion.title)}</strong>
                <span>${escapeHtml(suggestion.detail)}</span>
                <small>${escapeHtml(suggestion.source)} | ${escapeHtml(suggestion.matches.slice(0, 5).join(', '))}${suggestion.matches.length > 5 ? escapeHtml(` + ${suggestion.matches.length - 5} more`) : ''}</small>
            </span>
            <span class="fv-rule-suggestion-count">${escapeHtml(surfaceT("common.runtime.matches-1", "Matches: $1", suggestion.matches.length))}</span>
        </label>
    `).join(''));
    getRulesWorkspaceApi().updateSuggestions(resolvedType);
};

const scanSmartRuleSuggestions = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const suggestions = generateSmartRuleSuggestions(resolvedType);
    smartRuleSuggestionCacheByType[resolvedType] = suggestions;
    renderSmartRuleSuggestions(resolvedType, suggestions);
    addActivityEntry(surfaceT("common.repair.1-smart-rule-scan-suggestions-found-2-f5de01", "$1 smart rule scan - suggestions found: $2.", resolvedType === "docker" ? "Docker" : "VM", suggestions.length), suggestions.length ? 'info' : 'warning');
};

const saveSelectedSmartRuleSuggestions = async (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const suggestions = smartRuleSuggestionCacheByType[resolvedType] || [];
    const selectedIndexes = new Set(
        $(`#${resolvedType}-rule-suggestions input[data-smart-rule-index]:checked`)
            .map((_, node) => Number($(node).attr('data-smart-rule-index')))
            .get()
            .filter((index) => Number.isInteger(index) && index >= 0)
    );
    const selected = suggestions.filter((_, index) => selectedIndexes.has(index));
    if (!selected.length) {
        swal({ title: 'No suggestions selected', text: 'Select one or more smart suggestions first.', type: 'info' });
        return;
    }
    const existingRules = prefsByType[resolvedType]?.autoRules || [];
    const timestamp = Date.now();
    const nextRules = selected.map((suggestion, index) => ({
        ...suggestion.rule,
        id: `smart-rule-${timestamp}-${index}-${Math.floor(Math.random() * 100000)}`,
        enabled: true
    }));
    try {
        prefsByType[resolvedType] = await postPrefs(resolvedType, utils.normalizePrefs({
            ...prefsByType[resolvedType],
            autoRules: ruleTemplatesModule?.insertBeforeCatchAll?.(existingRules, nextRules) || [...existingRules, ...nextRules]
        }));
        smartRuleSuggestionCacheByType[resolvedType] = generateSmartRuleSuggestions(resolvedType);
        renderSmartRuleSuggestions(resolvedType);
        renderRulesTable(resolvedType);
        addActivityEntry(surfaceT("common.repair.2-smart-rule-suggestions-saved-1-24da17", "$2 smart rule suggestions saved: $1.", nextRules.length, resolvedType === "docker" ? "Docker" : "VM"), 'success');
    } catch (error) {
        showError(surfaceT("common.repair.smart-suggestion-save-failed-dcdef2", "Smart suggestion save failed"), error);
    }
};

const renderRulePreviewRows = (type, rows) => {
    const root = document.getElementById(type + '-rule-sim-output');
    if (root) window.FolderViewPlusFoundationModules.ruleTester.render(root, rows, prefsByType[type]?.autoRules || [], surfaceT, ruleDescription);
};

const renderRulesOverview = (type, rules, filteredRules) => {
    getRulesWorkspaceApi().syncMaintenance(type);
    const counts = { total: rules.length, active: rules.filter(rule => rule.enabled !== false).length,
        exclude: rules.filter(rule => rule.effect === 'exclude').length,
        folders: new Set(rules.filter(rule => rule.effect !== 'exclude').map(rule => rule.folderId).filter(Boolean)).size };
    Object.entries(counts).forEach(([key, count]) => {
        const node = document.getElementById(`${type}-rules-${key}`);
        if (node) node.textContent = String(count);
    });
    document.getElementById(`${type}-rules-list-count`).textContent = String(rules.length);
    const selected = selectedRuleIdsByType[type] || new Set();
    const shown = filteredRules.filter(rule => selected.has(String(rule.id)));
    const selectAll = document.getElementById(`${type}-rules-select-all`);
    selectAll.checked = filteredRules.length > 0 && shown.length === filteredRules.length;
    selectAll.indeterminate = shown.length > 0 && shown.length < filteredRules.length;
    selectAll.disabled = filteredRules.length === 0;
    document.querySelectorAll(`[data-rule-bulk="${type}"]`).forEach(button => { button.disabled = selected.size === 0; });
    const issueRow = document.getElementById(`${type}-rules-issues`);
    const invalid = rules.filter(rule => getAutoRuleProblems(type, rule).length).length;
    issueRow.textContent = invalid ? surfaceT('settings.rules.need-review', '$1 rules need review. Use Actions to edit invalid rules.', invalid) : '';
    issueRow.hidden = invalid === 0;
};

const buildRuleRowHtml = (type, rule, globalIndex, isSelected) => {
    const condition = rulesWorkspaceModule.describeCondition(rule);
    const fields = { name: surfaceT('table-name', 'Name'), image: surfaceT('settings.rules.field-image', 'Image'),
        compose_project: surfaceT('legacy.surface.af1a83d99490b199', 'Compose project'), label: surfaceT('settings.rules.field-label', 'Label') };
    const operators = { contains: surfaceT('legacy.surface.2eaecb3d0cf1282f', 'Contains'), starts_with: surfaceT('legacy.surface.03277ef8ef2700bf', 'Starts with'),
        ends_with: surfaceT('legacy.surface.fc203569fa858e0e', 'Ends with'), exact: surfaceT('legacy.surface.b5aee780c3bf589d', 'Exact') };
    const conditionLabel = condition.regex ? `${fields[condition.field]} ${surfaceT('legacy.surface.0f2712521d504431', 'Regex')}`
        : `${fields[condition.field]} ${condition.field === 'label' && !condition.value ? surfaceT('settings.rules.key-exists', 'key exists') : operators[condition.operator]}`;
    const match = condition.field === 'label' ? `${condition.labelKey}${condition.value ? ` = ${condition.value}` : ''}` : condition.value;
    const issues = getAutoRuleProblems(type, rule);
    const svg = window.FolderViewPlusUI.svgIcon;
    const folderLabel = rule.effect === 'exclude' ? surfaceT('legacy.surface.226fd0e51f770b0b', 'All folders') : folderNameForId(type, rule.folderId);
    return `<tr data-fv-rule-id="${escapeHtml(rule.id)}" data-rule-type="${type}" class="${isSelected ? 'is-selected' : ''}${issues.length ? ' is-invalid' : ''}">
        <td class="fv-rule-select"><input type="checkbox" ${isSelected ? 'checked' : ''} data-fv-onchange="toggleRuleSelection('${type}','${escapeHtml(rule.id)}',this.checked)" aria-label="${escapeHtml(surfaceT('settings.rules.select-rule', 'Select rule $1', globalIndex + 1))}"><button type="button" draggable="true" data-rule-drag aria-label="${escapeHtml(surfaceT('settings.rules.move-rule', 'Move rule $1. Use Up or Down arrow keys.', globalIndex + 1))}">${svg('grip')}</button></td>
        <td>${globalIndex + 1}</td><td><span class="fv-rule-folder">${svg('folder')}${escapeHtml(folderLabel)}</span></td>
        <td><span class="fv-rule-chip ${rule.effect === 'exclude' ? 'is-invalid' : 'is-active'}">${escapeHtml(rule.effect === 'exclude' ? surfaceT('legacy.surface.5b76f62e1ba0401f', 'Exclude') : surfaceT('legacy.surface.7285576bdacf86fe', 'Include'))}</span></td>
        <td>${escapeHtml(conditionLabel)}</td><td class="fv-rule-match">${escapeHtml(match)}${issues.length ? `<small class="fv-rule-problems">${escapeHtml(issues.join(', '))}</small>` : ''}</td>
        <td><span class="fv-rule-status ${rule.enabled ? 'is-active' : ''}">${escapeHtml(rule.enabled ? surfaceT('legacy.surface.92340695899bd2d8', 'Active') : surfaceT('common.repair.inactive-ac7c94', 'Inactive'))}</span></td>
        <td><button type="button" data-rule-menu aria-haspopup="dialog" aria-label="${escapeHtml(surfaceT('settings.rules.actions-for', 'Actions for rule $1', globalIndex + 1))}">${svg('more')}</button></td>
    </tr>`;
};

const renderedRulesTableMarkup = new WeakMap();
const clearRulePreview = type => {
    lastRulePreviewRowsByType[type] = null;
    document.getElementById(type + '-rule-sim-output')?.replaceChildren();
    getRulesWorkspaceApi().clearMaintenance(type);
};
const renderRulesTable = (type) => {
    const prior = lastRulePreviewRowsByType[type];
    if (prior && prior.clientSignature !== rulePreviewInputSignature(type)) clearRulePreview(type);
    getRulesWorkspaceApi().hydrateIcons();
    const rulesBody = $(`#${type}-rules`);
    const rulesNode = rulesBody[0];
    if (!rulesNode) return;
    const active = document.activeElement;
    const activeRowId = rulesNode.contains(active) ? active.closest('[data-fv-rule-id]')?.dataset.fvRuleId : '';
    const focusSelector = active?.matches('[data-rule-drag]') ? '[data-rule-drag]' : 'input[type="checkbox"]';
    const rules = prefsByType[type]?.autoRules || [];
    const selected = selectedRuleIdsByType[type] || new Set();
    const validSelected = new Set(Array.from(selected).filter((id) => rules.some((rule) => String(rule.id) === id)));
    selectedRuleIdsByType[type] = validSelected;
    const filter = normalizedFilter(filtersByType[type]?.rules);

    const filteredRules = rules.filter((rule) => {
        const folderName = folderNameForId(type, rule.folderId);
        const haystack = `${folderName} ${ruleDescription(rule)} ${rule.id || ''} ${getRuleKindLabel(rule)}`.toLowerCase();
        return !filter || haystack.includes(filter);
    });

    renderRulesOverview(type, rules, filteredRules);

    const selectionSummary = document.getElementById(`${type}-rules-selection-summary`);
    if (selectionSummary instanceof HTMLElement) {
        const selectedShownCount = filteredRules.filter((rule) => validSelected.has(String(rule.id || ''))).length;
        selectionSummary.textContent = surfaceT('settings.rules.showing', 'Showing $1 of $2 rules', filteredRules.length, rules.length)
            + (validSelected.size ? surfaceT('settings.rules.selected', ' · $1 selected ($2 shown)', validSelected.size, selectedShownCount) : '');
    }

    let markup;
    if (!filteredRules.length) {
        const hasFilter = filter.length > 0;
        const title = hasFilter ? surfaceT("common.runtime.no-rules-match-your-search", "No rules match your search.") : surfaceT("common.runtime.no-rules-defined-yet", "No rules defined yet.");
        const help = hasFilter
            ? 'Try a different search term or clear the rule filter.'
            : (type === 'docker' ? surfaceT("common.runtime.create-your-first-docker-container-rule-above", "Create your first Docker container rule above.") : surfaceT("common.runtime.create-your-first-vm-rule-above", "Create your first VM rule above."));
        markup = buildModuleEmptyTableRow(title, help, 8);
    } else {
        markup = filteredRules.map((rule) => {
            const globalIndex = rules.findIndex((item) => item.id === rule.id);
            return buildRuleRowHtml(type, rule, globalIndex, validSelected.has(String(rule.id || '')));
        }).join('');
    }

    if (renderedRulesTableMarkup.get(rulesNode) === markup) return;
    getRulesWorkspaceApi().closeMenu(type);
    rulesBody.html(markup);
    renderedRulesTableMarkup.set(rulesNode, markup);
    if (activeRowId) {
        Array.from(rulesNode.querySelectorAll('[data-fv-rule-id]'))
            .find(row => row.dataset.fvRuleId === activeRowId)?.querySelector(focusSelector)?.focus({ preventScroll: true });
    }
};

const loadBulkDependencies = async () => {
    if (!deferredBulk) return;
    await settingsLoader.loadFeature('bulk');
    if (!settingsLoader.disposed) checkBulkDependencies(settingsLoader.verifyFeatureModule);
};

let bulkWorkspaceReady = !deferredBulk;
const activateBulkWorkspace = () => {
    if (bulkWorkspaceReady) return;
    return settingsLoader.activateWorkspace({
        host: document.querySelector('.fv-bulk-workspace'), heading: document.querySelector('.fv-bulk-hero'),
        surfaceT, load: loadBulkDependencies, render: () => {
            const api = getBulkAssignmentApi();
            api.renderBulkItemOptions('docker');
            api.renderBulkItemOptions('vm');
            bulkWorkspaceReady = true;
        }
    });
};

const getBulkAssignableNames = (...args) => getBulkAssignmentApi().getBulkAssignableNames(...args);
const clearBulkExecutionState = (...args) => getBulkAssignmentApi().clearBulkExecutionState(...args);

const renderBulkResultPanel = (...args) => getBulkAssignmentApi().renderBulkResultPanel(...args);
const updateBulkResultActions = (...args) => getBulkAssignmentApi().updateBulkResultActions(...args);

const updateBulkPreviewPanel = (...args) => getBulkAssignmentApi().updateBulkPreviewPanel(...args);
const updateBulkSelectedCount = (...args) => getBulkAssignmentApi().updateBulkSelectedCount(...args);
const renderBulkItemOptions = (...args) => bulkWorkspaceReady
    ? getBulkAssignmentApi().renderBulkItemOptions(...args)
    : activateBulkWorkspace();

const renderBackupRows = (type) => {
    const rowsEl = $(`#${type}-backups`);
    const filter = normalizedFilter(filtersByType[type]?.backups);
    const backups = (backupsByType[type] || []).filter((backup) => {
        if (!filter) {
            return true;
        }
        const haystack = `${String(backup.name || '')} ${String(backup.reason || '')}`.toLowerCase();
        return haystack.includes(filter);
    });
    if (!backups.length) {
        const hasFilter = filter.length > 0;
        const title = hasFilter ? 'No backups match your search.' : 'No backups yet.';
        const help = hasFilter
            ? 'Try another backup search term.'
            : 'Create a manual backup or run an import/change to generate snapshots.';
        rowsEl.html(buildModuleEmptyTableRow(title, help, 4));
        renderBackupCompareControls(type);
        if (normalizeRecoveryWorkspaceType(activeRecoveryWorkspaceType) === normalizeRecoveryWorkspaceType(type)) {
            renderRecoveryWorkspace(type);
        }
        return;
    }

    const rows = backups.map((backup) => {
        const name = String(backup.name || '');
        const count = Number.isSafeInteger(backup.count) && backup.count >= 0 ? backup.count : '-';
        const reason = backup.reason ? escapeHtml(backup.reason) : '-';
        return `<tr>
            <td>${escapeHtml(formatTimestamp(backup.createdAt))}</td>
            <td>${reason}</td>
            <td>${count}</td>
            <td>
                <button type="button" data-fv-onclick="restoreBackupEntry('${type}','${escapeHtml(name)}','${escapeHtml(backup.reviewHash || '')}')"><i class="fa fa-history"></i> Restore</button>
                <button type="button" data-fv-onclick="downloadBackupEntry('${type}','${escapeHtml(name)}')"><i class="fa fa-download"></i> Download</button>
                <button type="button" data-fv-onclick="deleteBackupEntry('${type}','${escapeHtml(name)}')"><i class="fa fa-trash"></i> Delete</button>
            </td>
        </tr>`;
    });

    rowsEl.html(rows.join(''));
    renderBackupCompareControls(type);
    if (normalizeRecoveryWorkspaceType(activeRecoveryWorkspaceType) === normalizeRecoveryWorkspaceType(type)) {
        renderRecoveryWorkspace(type);
    }
};

// folderviewplus.import.js provides backup comparison helpers.

const normalizeOperationsWorkspaceType = (...args) => getSettingsWorkspacesApi().normalizeOperationsWorkspaceType(...args);
const buildRuntimePreviewHtml = (...args) => getSettingsWorkspacesApi().buildRuntimePreviewHtml(...args);
const setRuntimePreviewOutput = (...args) => getSettingsWorkspacesApi().setRuntimePreviewOutput(...args);
const renderOperationsWorkspace = (...args) => getSettingsWorkspacesApi().renderOperationsWorkspace(...args);
const setOperationsWorkspaceType = (...args) => getSettingsWorkspacesApi().setOperationsWorkspaceType(...args);
const selectOperationsTemplate = (...args) => getSettingsWorkspacesApi().selectOperationsTemplate(...args);
const exportTemplateEntry = (...args) => getSettingsWorkspacesApi().exportTemplateEntry(...args);
const renderTemplateRows = (...args) => getSettingsWorkspacesApi().renderTemplateRows(...args);

const dockerStartOrderModel = window.FolderViewPlusFoundationModules?.startOrderModel;
if (!dockerStartOrderModel || typeof dockerStartOrderModel.normalizePlan !== 'function') throw new Error('FolderView Plus start-order model is unavailable.');
const dockerStartOrderView = window.FolderViewPlusFoundationModules?.startOrderView?.createApi({
    escapeHtml,
    translate: translateSettingsText
});
if (!dockerStartOrderView) throw new Error('FolderView Plus start-order view is unavailable.');
const dockerStartOrderWorkspaceModule = window.FolderViewPlusFoundationModules?.startOrderWorkspace;
const dockerStartOrderWorkspace = dockerStartOrderWorkspaceModule?.createApi({
    escapeHtml,
    getPlan: () => normalizeDockerStartOrderPrefsForUi(),
    getInfo: () => infoByType.docker || {},
    savePlan: (...args) => saveDockerStartOrderPlan(...args),
    refreshPreview: (...args) => refreshDockerStartOrderPreview(...args),
    writeAutostart: async (container, enabled) => {
        await flushDockerStartOrderSaveQueue();
        const result = await apiPostJson('/plugins/folderview.plus/server/docker_start_order.php', {
            action: 'autostart', container, enabled: enabled ? '1' : '0'
        });
        if (result?.enabled !== enabled) throw new Error('Docker autostart update failed');
    },
    showError,
    setStatus: setUpdateStatus
});
if (!dockerStartOrderWorkspace) throw new Error('FolderView Plus start-order workspace is unavailable.');
const dockerStartOrderPreviewActivation = dockerStartOrderWorkspaceModule.createPreviewActivation(() => refreshDockerStartOrderPreview());
const createDockerStartOrderId = (prefix = 'batch') => dockerStartOrderModel.createId(prefix);
const normalizeDockerStartOrderPrefsForUi = (prefs = null) => dockerStartOrderModel.normalizePlan(
    (prefs || (diagnosticsPrefsCoordinator?.getConfirmedPrefs('docker')
        ? diagnosticsPrefsCoordinator.getOptimisticPrefs('docker') : prefsByType.docker))?.dockerStartOrder
);

const getDockerStartOrderContainerNames = () => Object.keys(infoByType.docker || {})
    .map((name) => String(name || '').trim())
    .filter((name) => name !== '')
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

const getDockerStartOrderFolderOptions = () => {
    const folders = getFolderMap('docker');
    return utils.orderFolderIdsByPrefs(folders, prefsByType.docker).map((id) => ({
        id,
        name: String(folders[id]?.name || id)
    }));
};

let dockerStartOrderFolderOptionsCache = { signature: '', html: '', options: [], byId: new Map() };
let dockerStartOrderContainerOptionsCache = { signature: '', html: '', names: [] };

const getDockerStartOrderFolderOptionsCached = () => {
    const options = getDockerStartOrderFolderOptions();
    const signature = options.map((folder) => `${folder.id}:${folder.name}`).join('|');
    if (dockerStartOrderFolderOptionsCache.signature !== signature) {
        dockerStartOrderFolderOptionsCache = {
            signature,
            options,
            byId: new Map(options.map((folder) => [String(folder.id), folder])),
            html: options.length
                ? options.map((folder) => `<option value="${escapeHtml(folder.id)}" data-fvplus-user-content>${escapeHtml(folder.name)}</option>`).join('')
                : '<option value="">No folders available</option>'
        };
    }
    return dockerStartOrderFolderOptionsCache;
};

const getDockerStartOrderContainerOptionsCached = () => {
    const names = getDockerStartOrderContainerNames();
    const signature = names.join('|');
    if (dockerStartOrderContainerOptionsCache.signature !== signature) {
        dockerStartOrderContainerOptionsCache = {
            signature,
            names,
            html: names.length
                ? names.map((name) => `<option value="${escapeHtml(name)}" data-fvplus-user-content>${escapeHtml(name)}</option>`).join('')
                : '<option value="">No containers available</option>'
        };
    }
    return dockerStartOrderContainerOptionsCache;
};

const buildDockerStartOrderFolderSelectOptions = () => {
    return getDockerStartOrderFolderOptionsCached().html;
};

const buildDockerStartOrderContainerSelectOptions = () => {
    return getDockerStartOrderContainerOptionsCached().html;
};

let dockerStartOrderPreviewTimer = null;
let dockerStartOrderPreviewGeneration = 0;
let dockerStartOrderRenderedPlan = null;
let dockerStartOrderRenderedBatchSignature = '';
let dockerStartOrderPendingWrites = 0;
let dockerStartOrderEditGeneration = 0;
let dockerStartOrderSyncOutcome = '';
let dockerStartOrderSyncGeneration = 0;

const renderDockerStartOrderSyncOutcome = () => {
    const warning = dockerStartOrderSyncOutcome === 'failed'
        ? surfaceT('common.repair.docker-start-order-sync-failed-5c0ab5', 'Docker start order sync failed')
        : dockerStartOrderSyncOutcome === 'queued'
            ? surfaceT('common.server.folderview-plus-configuration-is-busy-please-retry-the-action-260891', 'FolderView Plus configuration is busy. Please retry the action.')
            : '';
    $('#docker-start-order-sync-status').text(warning).prop('hidden', !warning);
};

const flushDockerStartOrderSaveQueue = async () => {
    await diagnosticsPrefsCoordinator?.flush('docker');
};

const scheduleDockerStartOrderPreviewRefresh = (delay = 650) => {
    if (dockerStartOrderPreviewTimer) {
        window.clearTimeout(dockerStartOrderPreviewTimer);
    }
    dockerStartOrderPreviewTimer = window.setTimeout(() => {
        dockerStartOrderPreviewTimer = null;
        refreshDockerStartOrderPreview({ passive: true });
    }, delay);
};

const reconcileDockerStartOrderWorkspace = () => {
    const previousPlan = dockerStartOrderRenderedPlan;
    if (!previousPlan || JSON.stringify(previousPlan) === JSON.stringify(normalizeDockerStartOrderPrefsForUi())) return false;
    renderDockerStartOrderWorkspace({ preservePreview: true });
    return true;
};

const saveDockerStartOrderPlan = async (patch = {}, options = {}) => {
    const currentPlan = normalizeDockerStartOrderPrefsForUi();
    const nextPlan = dockerStartOrderModel.normalizePlan(
        prefsStoreModule.mergePatch({ dockerStartOrder: currentPlan }, { dockerStartOrder: patch }).dockerStartOrder
    );
    const changed = Object.fromEntries(Object.keys(patch).map((key) => [key, key === 'batchChanges' ? patch[key] : nextPlan[key]]));
    // Preserve explicitly edited waits (including zero), while leaving peer waits out of the patch.
    if (patch.containerWaits) {
        changed.containerWaits = Object.fromEntries(Object.keys(patch.containerWaits)
            .filter((name) => Object.hasOwn(nextPlan.containerWaits, name))
            .map((name) => [name, nextPlan.containerWaits[name]]));
        if (!Object.keys(changed.containerWaits).length) delete changed.containerWaits;
    }
    if (!Object.keys(changed).length) return;
    dockerStartOrderPendingWrites += 1;
    dockerStartOrderEditGeneration += 1;
    // postPrefs puts the edit in the durable outbox before the coordinator debounces I/O.
    void postPrefs('docker', { dockerStartOrder: changed }, {
        currentPrefs: prefsByType.docker,
        onCommitted: (response) => { if (response?.dockerOrderSync) dockerStartOrderSyncOutcome = response.dockerOrderSync; }
    }).then((savedPrefs) => {
        prefsByType.docker = savedPrefs;
    }).catch((error) => {
        showError(surfaceT("common.repair.docker-start-order-save-failed-76cf07", "Docker start order save failed"), error);
    }).finally(() => {
        dockerStartOrderPendingWrites -= 1;
        reconcileDockerStartOrderWorkspace();
        renderDockerStartOrderSyncOutcome();
    });
    renderDockerStartOrderWorkspace({ preservePreview: options.preservePreview !== false });
    if (options.refreshPreview === true) {
        scheduleDockerStartOrderPreviewRefresh();
    }
};

const updateDockerStartOrderMode = async (mode) => {
    const normalized = dockerStartOrderModel.MODES.includes(String(mode || '').trim()) ? String(mode || '').trim() : 'docker-page';
    dockerStartOrderPreviewGeneration += 1;
    try {
        await saveDockerStartOrderPlan({ mode: normalized }, { preservePreview: false, refreshPreview: true });
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-order-save-failed-76cf07", "Docker start order save failed"), error);
    }
};

const updateDockerStartOrderRemaining = async (value) => {
    const normalized = ['after', 'before', 'keep'].includes(String(value || '').trim()) ? String(value || '').trim() : 'after';
    try {
        await saveDockerStartOrderPlan({ remaining: normalized }, { preservePreview: true });
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-order-save-failed-76cf07", "Docker start order save failed"), error);
    }
};

const updateDockerStartOrderWait = (...args) => dockerStartOrderWorkspace.updateWait(...args);
const toggleDockerStartOrderAutostart = (...args) => dockerStartOrderWorkspace.toggleAutostart(...args);

const addDockerStartOrderBatch = async () => {
    const plan = normalizeDockerStartOrderPrefsForUi();
    if (plan.batches.length >= 100) return;
    const batch = {
        id: createDockerStartOrderId('batch'),
        name: `Start batch ${plan.batches.length + 1}`,
        delay: 0,
        parallel: false,
        useFolderOrder: true,
        items: []
    };
    try {
        await saveDockerStartOrderPlan({ mode: 'custom-batches', batchChanges: [{ action: 'add', id: batch.id, value: batch }] }, { preservePreview: true });
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-batch-add-failed-29b120", "Docker start batch add failed"), error);
    }
};

const saveDockerStartOrderBatchField = (batch, field, value, previous = batch[field]) => saveDockerStartOrderPlan({
    batchChanges: [{ action: 'set', id: batch.id, field, previous, value }]
}, { preservePreview: true });

const updateDockerStartOrderBatch = async (batchId, key, value, input) => {
    const batch = normalizeDockerStartOrderPrefsForUi().batches.find(entry => entry.id === batchId);
    if (!batch || !['name', 'delay', 'parallel', 'useFolderOrder'].includes(key)) return;
    let previous = batch[key];
    if (key === 'name') {
        value = dockerStartOrderModel.normalizeBatchName(value) || batch.name || 'Start batch';
        if (input) previous = input.defaultValue;
    }
    if (key === 'delay') value = Number.isFinite(Number(value)) ? Math.max(0, Math.min(3600, Math.round(Number(value)))) : 0;
    if (key === 'delay' && input) previous = Number(input.defaultValue);
    if (input && (key === 'name' || key === 'delay')) {
        input.value = input.defaultValue = String(value);
        dockerStartOrderRenderedBatchSignature = '';
    }
    if (key === 'parallel') value = value === true;
    if (key === 'useFolderOrder') value = value !== false;
    try {
        await saveDockerStartOrderBatchField(batch, key, value, previous);
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-batch-save-failed-9c32df", "Docker start batch save failed"), error);
    }
};

const moveDockerStartOrderBatch = async (batchId, direction) => {
    const { batches } = normalizeDockerStartOrderPrefsForUi();
    const index = batches.findIndex((batch) => batch.id === batchId);
    const offset = direction === 'up' ? -1 : 1;
    const neighbor = batches[index + offset]?.id;
    if (index < 0 || !neighbor) return;
    try {
        await saveDockerStartOrderPlan({ batchChanges: [{ action: 'move', id: batchId, offset, neighbor }] }, { preservePreview: true });
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-batch-move-failed-647a75", "Docker start batch move failed"), error);
    }
};

const removeDockerStartOrderBatch = async (batchId) => {
    try {
        await saveDockerStartOrderPlan({ batchChanges: [{ action: 'remove', id: batchId }] }, { preservePreview: true });
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-batch-remove-failed-110848", "Docker start batch remove failed"), error);
    }
};

const addDockerStartOrderItem = async (batchId, itemType) => {
    const type = itemType === 'folder' ? 'folder' : 'container';
    const selected = String(
        (
            type === 'folder'
                ? $('[data-fv-start-folder]').filter((_, el) => String(el.dataset.fvStartFolder || '') === String(batchId)).val()
                : $('[data-fv-start-container]').filter((_, el) => String(el.dataset.fvStartContainer || '') === String(batchId)).val()
        ) || ''
    ).trim();
    if (!selected) {
        return;
    }
    const batch = normalizeDockerStartOrderPrefsForUi().batches.find(entry => entry.id === batchId);
    if (!batch || batch.items.length >= 2000 || batch.items.some(item =>
        item.type === type && (type === 'folder' ? item.id : item.name) === selected
    )) return;
    const item = type === 'folder' ? { type: 'folder', id: selected } : { type: 'container', name: selected };
    try {
        await saveDockerStartOrderBatchField(batch, 'items', [...batch.items, item]);
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-item-add-failed-6dbbd5", "Docker start item add failed"), error);
    }
};

const moveDockerStartOrderItem = async (batchId, itemIndex, direction) => {
    const batch = normalizeDockerStartOrderPrefsForUi().batches.find(entry => entry.id === batchId);
    const index = Number(itemIndex);
    const nextIndex = index + (direction === 'up' ? -1 : 1);
    if (!batch || !Number.isInteger(index) || !batch.items[index] || !batch.items[nextIndex]) return;
    const items = [...batch.items];
    [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
    try {
        await saveDockerStartOrderBatchField(batch, 'items', items);
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-item-move-failed-fea5a2", "Docker start item move failed"), error);
    }
};

const removeDockerStartOrderItem = async (batchId, itemIndex) => {
    const batch = normalizeDockerStartOrderPrefsForUi().batches.find(entry => entry.id === batchId);
    const index = Number(itemIndex);
    if (!batch || !Number.isInteger(index) || !batch.items[index]) return;
    try {
        await saveDockerStartOrderBatchField(batch, 'items', batch.items.filter((_, position) => position !== index));
    } catch (error) {
        showError(surfaceT("common.repair.docker-start-item-remove-failed-8277f0", "Docker start item remove failed"), error);
    }
};

const renderDockerStartOrderWorkspace = (options = {}) => {
    const host = $('#docker-start-order-workspace');
    if (!host.length) {
        return;
    }
    const plan = normalizeDockerStartOrderPrefsForUi();
    const previous = dockerStartOrderRenderedPlan;
    dockerStartOrderRenderedPlan = plan;
    const batches = plan.batches;
    const containers = getDockerStartOrderContainerOptionsCached();
    const batchOptions = {
        folderOptionsCache: getDockerStartOrderFolderOptionsCached(),
        containerOptionsHtml: containers.html
    };
    const signature = JSON.stringify([batches, batchOptions.folderOptionsCache.signature, containers.signature]);
    $('#docker-start-order-summary').html(dockerStartOrderView.buildHeaderSummaryHtml(infoByType.docker || {}));
    const top = host.find('[data-fv-start-order-region="top"]');
    const batchRegion = host.find('[data-fv-start-order-region="batches"]');
    const preview = host.find('#docker-start-order-preview');
    if (!top.length || !batchRegion.length || !preview.length) {
        host.html([
            dockerStartOrderView.buildControlsHtml(plan),
            dockerStartOrderView.buildBatchesHtml(batches, batchOptions),
            dockerStartOrderView.buildPreviewPlaceholderHtml()
        ].join(''));
        dockerStartOrderRenderedBatchSignature = signature;
    } else {
        if (!previous || previous.mode !== plan.mode || previous.remaining !== plan.remaining) {
            const active = document.activeElement;
            const activeId = top[0]?.contains(active) ? active.id : '';
            top.replaceWith(dockerStartOrderView.buildControlsHtml(plan));
            if (activeId) document.getElementById(activeId)?.focus({ preventScroll: true });
        }
        if (options.preservePreview !== true) preview.replaceWith(dockerStartOrderView.buildPreviewPlaceholderHtml());
        if (dockerStartOrderRenderedBatchSignature !== signature) {
            const active = document.activeElement;
            if (batchRegion[0]?.contains(active) && active.matches('input[type="text"], input[type="number"]')) {
                // Removing a focused input can commit its draft and re-enter this renderer.
                $(active).off('focusout.fvplusStartOrder').one('focusout.fvplusStartOrder', () => {
                    window.setTimeout(() => renderDockerStartOrderWorkspace({ preservePreview: true }), 0);
                });
            } else {
                batchRegion.replaceWith(dockerStartOrderView.buildBatchesHtml(batches, batchOptions));
                dockerStartOrderRenderedBatchSignature = signature;
            }
        }
    }
    renderDockerStartOrderSyncOutcome();
};

const renderDockerStartOrderPreview = (preview) => {
    if (preview?.mode && preview.mode !== normalizeDockerStartOrderPrefsForUi().mode) return;
    const host = $('#docker-start-order-preview');
    if (!host.length) {
        return;
    }
    const infoByName = infoByType.docker || {};
    const activeNames = preview?.nativeAutostartReadable !== false && Array.isArray(preview?.autostartOrder)
        ? new Set(preview.autostartOrder.concat(Array.isArray(preview.staleAutostart) ? preview.staleAutostart : []))
        : null;
    const disabledNames = [];
    for (const [name, row] of Object.entries(infoByName)) {
        const enabled = activeNames ? activeNames.has(name) : dockerStartOrderWorkspace.rowAutostart(row);
        if (activeNames) dockerStartOrderWorkspace.setRowAutostart(row, enabled);
        if (!enabled) disabledNames.push(name);
    }
    disabledNames.sort((a, b) => a.localeCompare(b));
    host.html(dockerStartOrderView.buildPreviewHtml(preview, { disabledNames, infoByName }));
    $('#docker-start-order-summary').html(dockerStartOrderView.buildHeaderSummaryHtml(infoByName));
};

const refreshDockerStartOrderPreview = async (options = {}) => {
    const generation = ++dockerStartOrderPreviewGeneration;
    if (dockerStartOrderPreviewTimer) {
        window.clearTimeout(dockerStartOrderPreviewTimer);
        dockerStartOrderPreviewTimer = null;
    }
    if (options.flush !== false) {
        await flushDockerStartOrderSaveQueue().catch(() => {});
    }
    if (generation !== dockerStartOrderPreviewGeneration) return;
    const host = $('#docker-start-order-preview');
    if (host.length && !options.passive) {
        host.html('<div class="fv-recovery-empty-state"><strong>Loading Docker start order preview...</strong><span>Reading current folders, Docker autostart, and saved start batches.</span></div>');
    }
    try {
        const response = await apiGetJson(`/plugins/folderview.plus/server/docker_start_order.php?action=preview&_=${Date.now()}`);
        if (generation !== dockerStartOrderPreviewGeneration) return;
        const preview = response?.preview || {};
        if (!diagnosticsPrefsCoordinator?.getSnapshot('docker').pending && preview.mode && preview.mode !== normalizeDockerStartOrderPrefsForUi().mode) {
            const savedPrefs = await apiGetJson(`/plugins/folderview.plus/server/prefs.php?type=docker&_=${Date.now()}`);
            if (generation !== dockerStartOrderPreviewGeneration || diagnosticsPrefsCoordinator?.getSnapshot('docker').pending) return;
            if (!savedPrefs?.prefs) throw new Error('Failed to load preferences.');
            const confirmed = utils.normalizePrefs({ ...savedPrefs.prefs, _metadata: savedPrefs.metadata || {} });
            prefsByType.docker = diagnosticsPrefsCoordinator
                ? diagnosticsPrefsCoordinator.reconcile('docker', confirmed, { restoreOutbox: false })
                : confirmed;
            const matches = preview.mode === normalizeDockerStartOrderPrefsForUi().mode;
            renderDockerStartOrderWorkspace({ preservePreview: matches });
            if (!matches) return;
        }
        renderDockerStartOrderPreview(preview);
    } catch (error) {
        if (host.length && generation === dockerStartOrderPreviewGeneration) {
            host.html(`<div class="fv-recovery-empty-state is-warning"><strong>Preview failed.</strong><span>${escapeHtml(error?.message || error || 'Unable to load preview.')}</span></div>`);
        }
    }
};

const syncDockerStartOrderNow = async () => {
    setUpdateStatus('');
    const title = surfaceT("common.repair.docker-start-order-sync-failed-5c0ab5", "Docker start order sync failed");
    const syncGeneration = ++dockerStartOrderSyncGeneration;
    const previewGeneration = dockerStartOrderPreviewGeneration;
    const editGeneration = dockerStartOrderEditGeneration;
    const isCurrent = () => syncGeneration === dockerStartOrderSyncGeneration && editGeneration === dockerStartOrderEditGeneration;
    try {
        await flushDockerStartOrderSaveQueue();
        const response = await apiPostJson('/plugins/folderview.plus/server/docker_start_order.php', {
            action: 'sync'
        });
        if (!isCurrent()) return;
        dockerStartOrderSyncOutcome = response?.syncOutcome || 'failed';
        renderDockerStartOrderSyncOutcome();
        if (response?.syncOutcome === 'queued') {
            setUpdateStatus(surfaceT('common.server.folderview-plus-configuration-is-busy-please-retry-the-action-260891', 'FolderView Plus configuration is busy. Please retry the action.'));
        } else if (response?.syncOutcome === 'unmanaged') {
            setUpdateStatus(surfaceT('settings.start-order.unmanaged-heading', 'Unraid owns the start order.'));
        } else if (response?.syncOutcome === 'synced') {
            const preview = response.preview;
            if (previewGeneration === dockerStartOrderPreviewGeneration && preview
                && (!preview.mode || preview.mode === normalizeDockerStartOrderPrefsForUi().mode)) {
                dockerStartOrderPreviewGeneration += 1;
                renderDockerStartOrderPreview(preview);
            }
            setUpdateStatus(surfaceT("common.repair.docker-start-order-synced-f11013", "Docker start order synced."));
        } else {
            showError(title, response?.error || title);
        }
    } catch (error) {
        if (!isCurrent()) return;
        dockerStartOrderSyncOutcome = 'failed';
        renderDockerStartOrderSyncOutcome();
        showError(title, error);
    }
};

const reviewDockerAutostartCleanup = async (button) => {
    const endpoint = '/plugins/folderview.plus/server/docker_start_order.php';
    const title = surfaceT('settings.start-order.cleanup-review', 'Review unused autostart entries');
    button.disabled = true;
    try {
        await flushDockerStartOrderSaveQueue();
        const review = await apiPostJson(endpoint, { action: 'review_autostart_cleanup' });
        if (!review?.reviewToken || !Array.isArray(review.names) || review.names.length === 0) {
            await refreshDockerStartOrderPreview();
            setUpdateStatus(surfaceT('settings.start-order.cleanup-none', 'No unused autostart entries are eligible for removal.'));
            return;
        }
        const confirmed = await window.FolderViewPlusUI.confirm({
            title,
            message: surfaceT('settings.start-order.cleanup-confirm', 'Remove the listed entries from Docker autostart? Their saved wait times will also be removed.'),
            detail: review.names.map(name => `“${name}”`).join(', '),
            tone: 'danger',
            confirmLabel: surfaceT('settings.start-order.cleanup-remove', 'Remove entries')
        });
        if (!confirmed) return;
        await apiPostJson(endpoint, { action: 'cleanup_autostart', reviewToken: review.reviewToken });
        await refreshDockerStartOrderPreview();
        setUpdateStatus(surfaceT('settings.start-order.cleanup-complete', 'Unused Docker autostart entries removed.'));
    } catch (error) {
        showError(title, error);
    } finally {
        button.disabled = false;
    }
};

const normalizeSettingsTableRenderType = (type) => type === 'vm' ? 'vm' : 'docker';

const shouldRefreshSecondaryAdvancedGroup = (group) => {
    const normalizedGroup = normalizeAdvancedGroup(group);
    if (settingsUiState.mode !== 'advanced') {
        return false;
    }
    if (settingsUiState.query && settingsUiState.searchAllAdvanced === true) {
        return true;
    }
    return settingsUiState.advancedTab === normalizedGroup;
};

const renderSettingsSecondarySurfaces = (type) => {
    const resolvedType = normalizeSettingsTableRenderType(type);
    if (shouldRefreshSecondaryAdvancedGroup('rules')) {
        renderRulesTable(resolvedType);
        syncRulesWorkspaceUi();
        updateRuleLiveMatch(resolvedType);
    }
    if (shouldRefreshSecondaryAdvancedGroup('automation')) {
        renderBulkItemOptions(resolvedType);
    }
    if (shouldRefreshSecondaryAdvancedGroup('recovery')) {
        syncRecoveryWorkspaceUi();
    }
    if (shouldRefreshSecondaryAdvancedGroup('operations')) {
        renderTemplateRows(resolvedType);
        renderOperationsWorkspace();
    }
    if (resolvedType === 'docker') {
        const startOrderActive = shouldRefreshSecondaryAdvancedGroup('startup');
        dockerStartOrderPreviewActivation.setActive(startOrderActive);
        if (startOrderActive) {
            renderDockerStartOrderWorkspace({ preservePreview: true });
            if (runtimeHydrationStateByType.docker !== 'pending') dockerStartOrderPreviewActivation.hydrate();
        }
    }
    // The initial config pass paints both tables before refreshCoreData
    // performs the shared visibility, search and status work once.
    if (!settingsUiState.initialized) {
        if (resolvedType === 'vm') renderFirstRunQuickPathPanel();
        return;
    }
    renderFirstRunQuickPathPanel();
    refreshSettingsUx({ renderSecondaryWorkspaces: false });
    enforceNoHorizontalOverflow();
};

const renderActiveAdvancedSecondarySurfaces = () => {
    if (settingsUiState.mode !== 'advanced') {
        dockerStartOrderPreviewActivation.setActive(false);
        refreshSettingsUx({ renderSecondaryWorkspaces: false });
        return;
    }
    if (shouldRefreshSecondaryAdvancedGroup('themes')) getThemeWorkspaceApi().renderSummary();
    if (shouldRefreshSecondaryAdvancedGroup('rules')) {
        renderRulesTable('docker');
        renderRulesTable('vm');
        syncRulesWorkspaceUi();
        updateRuleLiveMatch('docker');
        updateRuleLiveMatch('vm');
    }
    if (shouldRefreshSecondaryAdvancedGroup('automation')) {
        renderBulkItemOptions('docker');
        renderBulkItemOptions('vm');
    }
    if (shouldRefreshSecondaryAdvancedGroup('recovery')) {
        syncRecoveryWorkspaceUi();
    }
    if (shouldRefreshSecondaryAdvancedGroup('operations')) {
        renderTemplateRows('docker');
        renderTemplateRows('vm');
        renderOperationsWorkspace();
    }
    const startOrderActive = shouldRefreshSecondaryAdvancedGroup('startup');
    dockerStartOrderPreviewActivation.setActive(startOrderActive);
    if (startOrderActive) {
        renderDockerStartOrderWorkspace({ preservePreview: true });
        if (runtimeHydrationStateByType.docker !== 'pending') dockerStartOrderPreviewActivation.hydrate();
    }
    renderFirstRunQuickPathPanel();
    refreshSettingsUx({ renderSecondaryWorkspaces: false });
    enforceNoHorizontalOverflow();
};

const scheduleSettingsSecondarySurfaces = (type, { immediate = false } = {}) => {
    const resolvedType = normalizeSettingsTableRenderType(type);
    if (immediate) {
        if (pendingSecondarySurfaceFrameByType[resolvedType] !== null) {
            window.cancelAnimationFrame(pendingSecondarySurfaceFrameByType[resolvedType]);
            pendingSecondarySurfaceFrameByType[resolvedType] = null;
        }
        renderSettingsSecondarySurfaces(resolvedType);
        return;
    }
    if (pendingSecondarySurfaceFrameByType[resolvedType] !== null) {
        return;
    }
    pendingSecondarySurfaceFrameByType[resolvedType] = window.requestAnimationFrame(() => {
        pendingSecondarySurfaceFrameByType[resolvedType] = null;
        renderSettingsSecondarySurfaces(resolvedType);
    });
};

const syncSettingsConfigurationAvailability = (type) => {
    const table = document.getElementById(tableIdByType[type])?.closest('.folder-table');
    if (!table) return;
    const unavailable = isSettingsConfigurationUnavailable(type);
    const notice = table.querySelector('[data-fv-config-unavailable]');
    if (unavailable && !notice) {
        const status = document.createElement('div');
        status.className = 'fv-recovery-empty-state';
        status.setAttribute('role', 'status');
        status.dataset.fvConfigUnavailable = '';
        status.textContent = settingsConfigurationUnavailableMessage();
        table.prepend(status);
    } else if (!unavailable) {
        notice?.remove();
    }
    for (const child of table.children) {
        if (unavailable && !child.hasAttribute('data-fv-config-unavailable') && !child.hasAttribute('inert')) {
            child.setAttribute('data-fv-config-blocked', '');
            child.setAttribute('inert', '');
        } else if (!unavailable && child.hasAttribute('data-fv-config-blocked')) {
            child.removeAttribute('data-fv-config-blocked');
            child.removeAttribute('inert');
        }
    }
};

const prepareSettingsFolderRows = (type, { folders, rowData, hierarchyMeta }) => {
    const siblings = new Map();
    const pinned = new Set(prefsByType[type]?.pinnedFolderIds || []);
    for (const id of hierarchyMeta.orderedIds) {
        const data = rowData.get(id);
        const parent = String(hierarchyMeta.parentById?.[id] || '').trim();
        if (!siblings.has(parent)) siblings.set(parent, []);
        data.siblings = siblings.get(parent);
        data.siblingIndex = data.siblings.push(id) - 1;
        data.folderRules = [];
        data.pinned = pinned.has(id);
        const name = String(folders[id]?.name || '');
        data.pathLabel = String(buildFolderPathLabel(type, id, folders, hierarchyMeta) || name || id);
        data.haystack = `${id} ${name} ${data.pathLabel}`.toLowerCase();
    }
    for (const rule of prefsByType[type]?.autoRules || []) {
        rowData.get(String(rule?.folderId || ''))?.folderRules.push(rule);
    }
};

const renderFilteredTable = (type) => {
    const view = folderTableViews.get(type);
    const tbody = document.querySelector(`tbody#${tableIdByType[type]}`);
    // A view lasts only until its input snapshots, layout or table change.
    if (!view || !tbody || isSettingsConfigurationUnavailable(type)
        || view.source !== typeFolders(type) || view.orderPrefs !== getSettingsFolderOrderPrefs(type)
        || view.info !== infoByType[type] || view.runtimeState !== runtimeHydrationStateByType[type]
        || view.compact !== shouldUseCompactMobileLayout() || view.collapsedParents !== collapsedTreeParentsByType[type]) return false;
    const existing = tbody.querySelectorAll('tr[data-folder-id]');
    let index = 0;
    if (existing.length !== view.rows.size) return false;
    for (const id of view.rows.keys()) {
        if (existing[index++].getAttribute('data-folder-id') !== id) return false;
    }
    const next = { ...view, previousRows: view.rows, rows: new Map() };
    const emptyHtml = buildRowsHtml(type, view.folders, next);
    const focused = document.activeElement;
    const hadFocus = tbody.contains(focused);
    const added = settingsTableModule.reconcileFolderRows(tbody, view.rows, next.rows, emptyHtml);
    view.rows = next.rows;
    view.chipFilters = next.chipFilters;
    if (added.length) {
        bindBasicFolderDragHandles(type, added);
        applyColumnVisibility(type);
        applyColumnWidths(type);
    }
    if (hadFocus && !focused.isConnected) document.getElementById(`${type}-folder-filter`)?.focus({ preventScroll: true });
    window.FolderViewPlusUiStateDiagnostics?.recordSettingsSurface(type);
    return true;
};

const renderTable = (type) => {
    const resolvedType = normalizeSettingsTableRenderType(type);
    if (pendingTableRenderFrameByType[resolvedType] !== null) {
        window.cancelAnimationFrame(pendingTableRenderFrameByType[resolvedType]);
        pendingTableRenderFrameByType[resolvedType] = null;
    }
    type = resolvedType;
    pendingTableFilters.delete(type);
    folderTableViews.delete(type);
    const ordered = getFolderMap(type);
    const orderPrefs = getSettingsFolderOrderPrefs(type);
    const hierarchyMeta = buildFolderHierarchyMeta(ordered, utils.orderFolderIdsByPrefs(ordered, orderPrefs));
    const collapsedParents = syncCollapsedTreeParentsForType(type, ordered, hierarchyMeta);
    const membership = getSettingsMembership(type, ordered, hierarchyMeta.orderedIds);
    const memberSnapshot = membership.byFolder;
    const previousStatusSnapshot = statusSnapshotByType[type] && typeof statusSnapshotByType[type] === 'object'
        ? statusSnapshotByType[type]
        : {};
    const rowData = new Map();
    const runtimeState = runtimeHydrationStateByType[type] || 'pending';
    const runtimeReady = runtimeState === 'ready';
    const nextStatusSnapshot = buildStatusSnapshot(type, ordered, memberSnapshot, infoByType[type] || {}, rowData, hierarchyMeta, runtimeReady);
    const healthMetrics = runtimeReady
        ? buildTypeHealthMetrics(type, ordered, memberSnapshot, prefsByType[type], rowData, membership)
        : null;
    const basicSummaryHost = document.getElementById(`${type}-basic-summary`);
    if (runtimeReady) {
        basicSummaryHost?.setAttribute('aria-busy', 'false');
        renderBasicSummaryCards(type, healthMetrics);
    } else if (basicSummaryHost) {
        basicSummaryHost.replaceChildren();
        basicSummaryHost.setAttribute('aria-busy', 'true');
    }
    // A config-only bootstrap knows the saved folder map but has not resolved
    // regex/rule members yet. Applying hide-empty at that point can make valid
    // folders disappear until runtime hydration completes.
    const hideEmptyFolders = runtimeReady
        && utils.normalizePrefs(prefsByType[type]).hideEmptyFolders === true;

    const sortMode = orderPrefs.sortMode || 'created';
    $(`#${type}-sort-mode`).val(sortMode);
    const tbodyId = tableIdByType[type];
    const view = {
        source: typeFolders(type), orderPrefs, info: infoByType[type], folders: ordered, rowData,
        hideEmptyFolders, previous: previousStatusSnapshot, runtimeState, hierarchyMeta, collapsedParents,
        compact: shouldUseCompactMobileLayout(), statusPrefs: normalizeStatusPrefs(type), rows: new Map()
    };
    prepareSettingsFolderRows(type, view);
    $(`tbody#${tbodyId}`).html(buildRowsHtml(type, ordered, view));
    if (!isSettingsConfigurationUnavailable(type)) folderTableViews.set(type, view);
    statusSnapshotByType[type] = nextStatusSnapshot;
    syncSettingsConfigurationAvailability(type);
    bindRowTouchQuickActions(type);
    bindBasicFolderDragHandles(type);
    syncSettingsTableStateFromPrefs(type);

    renderFolderSelectOptions(type);
    renderFolderDefaultsPanel(type);
    renderBadgeToggles(type);
    renderRuntimeControls(type);
    renderDashboardControls(type);
    renderStatusControls(type);
    renderHealthControls(type);
    renderVisibilityControls(type);
    renderBackupScheduleControls(type);
    renderFilterInputs(type);
    renderQuickFolderFilters(type);
    renderSettingsTableLayoutControls(type);
    renderColumnVisibilityControls(type);
    enhanceViewOrganizationWorkspace(type);
    applyColumnVisibility(type);
    applyColumnWidths(type);
    renderTreeMoveUndoBanner(type);
    applyMobileTreeReorderModeClass(type);
    scheduleSettingsSecondarySurfaces(type, { immediate: settingsUiState.initialized !== true });
    window.FolderViewPlusUiStateDiagnostics?.recordSettingsSurface(type);
};

const buildSettingsBootstrapDegradedReason = (type, area, error) => {
    const prefix = surfaceT("legacy.surface.a68d30b6fd7a95b3", "$1 $2 failed to load", String(type || '').toUpperCase(), String(area || '').trim());
    const message = trimFatalBannerDiagnosticString(error?.message || error);
    return message ? `${prefix}: ${message}` : prefix;
};

const fetchSettingsCoreSnapshot = async (type, options = {}) => {
    const resolvedType = normalizeManagedType(type);
    const configOnly = options?.configOnly === true;
    let snapshot = options?.snapshot || null;
    if (!snapshot) {
        const mode = configOnly ? 'config' : 'state';
        const requestOptions = { cacheBust: Date.now() };
        if (!configOnly) {
            requestOptions.ttl = 12;
            requestOptions.forceRefresh = options?.forceRuntimeRefresh === true;
        }
        const url = runtimeSnapshotApi.buildUrl(resolvedType, mode, requestOptions);
        snapshot = runtimeSnapshotApi.parsePayload(await apiGetJson(url));
    } else {
        snapshot = runtimeSnapshotApi.parsePayload(snapshot);
    }
    return {
        folders: utils.normalizeFolderMap(snapshot.folders || {}),
        folderRevision: readSettingsFolderRevision(snapshot.metadata),
        prefs: {
            ...(snapshot.prefs && typeof snapshot.prefs === 'object' ? snapshot.prefs : {}),
            _metadata: snapshot.metadata && typeof snapshot.metadata === 'object' ? snapshot.metadata : {}
        },
        info: sanitizeTypeInfoMap(snapshot.runtime || {}),
        runtimeIncluded: snapshot.runtimeIncluded === true,
        snapshotToken: String(snapshot.snapshotToken || '').trim()
    };
};

const fetchSettingsCombinedConfigSnapshots = async () => {
    if (!runtimeSnapshotApi || typeof runtimeSnapshotApi.buildConfigBootstrapUrl !== 'function' || typeof runtimeSnapshotApi.parseConfigBootstrapPayload !== 'function') {
        throw new Error('Combined Settings configuration bootstrap is unavailable.');
    }
    const url = runtimeSnapshotApi.buildConfigBootstrapUrl({ cacheBust: Date.now() });
    return runtimeSnapshotApi.parseConfigBootstrapPayload(await apiGetJson(url));
};

const refreshType = async (type, options = {}) => {
    const sequence = ++settingsRefreshSequence[type];
    const startedAt = perfNowMs();
    const coldLoad = settingsUiState.initialized !== true;
    const render = options?.render !== false;
    const configOnly = options?.configOnly === true;
    const forceRuntimeRefresh = !configOnly && options?.forceRuntimeRefresh === true;
    recordFatalBannerAction(`Refresh ${type.toUpperCase()} Settings data`);
    setFatalBannerPhase('prefs-fetch');
    markFatalBannerStep(`Fetching ${type} folders and preferences`);
    const degradedReasons = [];
    let folders = null;
    let folderRevision = null;
    let rawPrefs = {};
    let info = configOnly ? (infoByType[type] || {}) : {};
    let prefsFetched = false;
    let runtimeFetched = false;
    let configUnavailable = false;
    const suppliedSnapshot = forceRuntimeRefresh ? null : options?.snapshot || null;
    let dataSource = suppliedSnapshot ? 'combined-config-snapshot' : (configOnly ? 'config-snapshot' : 'runtime-snapshot');
    let requestCount = suppliedSnapshot ? 0 : 1;
    try {
        const snapshot = await fetchSettingsCoreSnapshot(type, { configOnly, snapshot: suppliedSnapshot, forceRuntimeRefresh });
        folders = snapshot.folders;
        folderRevision = snapshot.folderRevision;
        rawPrefs = snapshot.prefs;
        if (!configOnly) {
            info = snapshot.info;
            runtimeFetched = snapshot.runtimeIncluded === true;
        }
        prefsFetched = true;
    } catch (snapshotError) {
        dataSource = configOnly ? 'config-legacy-fallback' : 'runtime-legacy-fallback';
        requestCount = configOnly ? 3 : 4;
        recordFatalBannerAction(`${type.toUpperCase()} Settings snapshot unavailable; using compatibility requests`);
        const fallbackRequests = [fetchFolders(type), fetchPrefs(type, { requireVerified: true })];
        if (!configOnly) {
            fallbackRequests.push(fetchTypeInfo(type, forceRuntimeRefresh));
        }
        const results = await Promise.allSettled(fallbackRequests);
        const foldersResult = results[0];
        const prefsResult = results[1];
        const infoResult = configOnly ? null : results[2];
        if (foldersResult.status === 'fulfilled') {
            folders = foldersResult.value.folders;
            folderRevision = foldersResult.value.folderRevision;
        }
        rawPrefs = prefsResult.status === 'fulfilled' ? (prefsResult.value || {}) : {};
        if (!configOnly) {
            info = infoResult?.status === 'fulfilled' ? infoResult.value : {};
            runtimeFetched = infoResult?.status === 'fulfilled';
        }
        prefsFetched = prefsResult.status === 'fulfilled';
        const storageFailure = error => error?.reasonCode === 'config-unavailable' || error?.status === 503;
        configUnavailable = (folders === null || !prefsFetched)
            && [snapshotError, foldersResult.reason, prefsResult.reason].some(storageFailure);
        if (foldersResult.status !== 'fulfilled') {
            degradedReasons.push(buildSettingsBootstrapDegradedReason(type, 'folders', foldersResult.reason));
        }
        if (prefsResult.status !== 'fulfilled') {
            degradedReasons.push(buildSettingsBootstrapDegradedReason(type, 'preferences', prefsResult.reason));
        }
        if (!configOnly && infoResult?.status !== 'fulfilled') {
            degradedReasons.push(buildSettingsBootstrapDegradedReason(type, 'runtime info', infoResult.reason));
        }
    }
    const availability = settingsConfigAvailability[type];
    if (sequence >= availability.sequence && (configUnavailable || (folders !== null && prefsFetched))) {
        settingsConfigAvailability[type] = { unavailable: configUnavailable, sequence };
    }

    const currentFolderSnapshot = folderSnapshotsByType[type];
    // A configuration-only refresh may finish before runtime hydration. Fence the
    // folder map independently so either path can still deliver newer runtime data.
    const acceptsFolders = folders !== null && (folderRevision === currentFolderSnapshot.revision
        ? sequence >= currentFolderSnapshot.sequence
        : folderRevision !== null && (currentFolderSnapshot.revision === null || folderRevision > currentFolderSnapshot.revision));
    if (acceptsFolders) {
        folderSnapshotsByType[type] = { folders, revision: folderRevision, sequence };
    }
    let normalizedPrefs;
    let normalizeErrorMessage = '';
    try {
        normalizedPrefs = utils.normalizePrefs(rawPrefs || {});
        if (prefsFetched && !isSettingsConfigurationUnavailable(type) && typeof diagnosticsPrefsCoordinator?.reconcile === 'function') {
            normalizedPrefs = diagnosticsPrefsCoordinator.reconcile(type, normalizedPrefs, { force: true, restoreOutbox: true, replay: true });
        }
    } catch (error) {
        normalizeErrorMessage = error?.message || String(error);
        degradedReasons.push(buildSettingsBootstrapDegradedReason(type, 'preferences', error));
        recordFatalBannerAction(`Normalize ${type.toUpperCase()} preferences failed`);
        normalizedPrefs = utils.normalizePrefs({});
        annotateFatalBannerError(error, {
            phase: 'prefs-normalize',
            category: 'prefs-corrupt',
            action: `Normalize ${type.toUpperCase()} preferences`
        });
    }

    const previousPrefsRevision = Number(prefsByType[type]?._metadata?.prefsRevision ?? -1);
    const incomingPrefsRevision = Number(normalizedPrefs?._metadata?.prefsRevision ?? -1);
    if (prefsFetched && incomingPrefsRevision >= previousPrefsRevision) prefsByType[type] = normalizedPrefs;
    recordSettingsDashboardLayoutHydration(type, prefsByType[type]);
    setFatalBannerPrefsStatus({
        fetched: prefsFetched,
        normalized: true,
        sourceType: type,
        rawSchemaVersion: String(rawPrefs?.runtimePrefsSchema || 'unknown'),
        normalizedSchemaVersion: String(prefsByType[type]?.runtimePrefsSchema || 'unknown'),
        fallbackUsed: !prefsFetched || normalizeErrorMessage !== '',
        migrationApplied: String(rawPrefs?.runtimePrefsSchema || '') !== String(prefsByType[type]?.runtimePrefsSchema || ''),
        normalizeError: normalizeErrorMessage
    });
    setFatalBannerPhase('render');
    if (!configOnly && sequence >= settingsRuntimeRefreshSequence[type]) {
        settingsRuntimeRefreshSequence[type] = sequence;
        infoByType[type] = info && typeof info === 'object' ? info : {};
        runtimeHydrationStateByType[type] = runtimeFetched ? 'ready' : 'unavailable';
    }
    if (render) {
        renderTable(type);
        markFatalBannerStep(`Rendered ${type} settings table`);
    }
    if (!configOnly) {
        recordPerformanceDiagnosticsSample('runtimeHydration', type, perfNowMs() - startedAt, {
            folderCount: Object.keys(folderSnapshotsByType[type].folders).length,
            infoCount: Object.keys(info || {}).length,
            coldLoad,
            classificationVersion: 2,
            dataSource,
            requestCount
        });
    }
    return {
        hasErrors: degradedReasons.length > 0,
        runtimeFetched,
        ...(forceRuntimeRefresh && runtimeFetched ? { runtimeInfo: info } : {}),
        degradedReasons
    };
};

const backupRefreshSequence = { docker: 0, vm: 0 };
const backupRefreshRequests = { docker: null, vm: null };
const acceptBackupDeletion = (type, response) => {
    // A list requested before the mutation must never resurrect a deleted snapshot.
    backupRefreshSequence[type]++;
    backupRefreshRequests[type] = Promise.resolve(true);
    backupsByType[type] = response.backups;
    backupSetHashByType[type] = response.backupSetHash;
    markAdvancedModuleLoadSuccess(`${type}_backups`);
    renderBackupRows(type);
};
const refreshBackups = (type, { quiet = false } = {}) => {
    const resolvedType = normalizeManagedType(type);
    const sequence = ++backupRefreshSequence[resolvedType];
    const moduleKey = `${resolvedType}_backups`;
    setAdvancedModuleStatus(moduleKey, 'loading');
    const request = (async () => {
        let succeeded = true;
        try {
            const backups = await fetchBackups(resolvedType);
            if (sequence !== backupRefreshSequence[resolvedType]) return backupRefreshRequests[resolvedType];
            backupsByType[resolvedType] = backups.backups;
            backupSetHashByType[resolvedType] = backups.backupSetHash;
            backupScheduleByType[resolvedType] = backups.schedule;
            markAdvancedModuleLoadSuccess(moduleKey);
        } catch (error) {
            if (sequence !== backupRefreshSequence[resolvedType]) return backupRefreshRequests[resolvedType];
            succeeded = false;
            markAdvancedModuleLoadError(moduleKey, error);
            if (!quiet) {
                showError(surfaceT("legacy.surface.e383df7f2914879e", 'Failed to load $1 backups', resolvedType === 'docker' ? 'Docker' : 'VM'), error);
            }
        }
        renderBackupRows(resolvedType);
        renderBackupScheduleControls(resolvedType);
        refreshSettingsUx();
        return succeeded;
    })();
    backupRefreshRequests[resolvedType] = request;
    return request;
};

const templateRefreshRequests = { docker: null, vm: null };
const acceptTemplateMutation = (type, templates) => {
    templateRefreshRequests[type] = Promise.resolve(true);
    templatesByType[type] = templates;
    markAdvancedModuleLoadSuccess(`${type}_templates`);
};
const refreshTemplates = (type, { quiet = false } = {}) => {
    const resolvedType = normalizeManagedType(type);
    const moduleKey = `${resolvedType}_templates`;
    setAdvancedModuleStatus(moduleKey, 'loading');
    const request = Promise.resolve().then(async () => {
        let succeeded = true;
        try {
            const templates = await fetchTemplates(resolvedType);
            if (request !== templateRefreshRequests[resolvedType]) return templateRefreshRequests[resolvedType];
            templatesByType[resolvedType] = templates;
            markAdvancedModuleLoadSuccess(moduleKey);
        } catch (error) {
            if (request !== templateRefreshRequests[resolvedType]) return templateRefreshRequests[resolvedType];
            succeeded = false;
            templatesByType[resolvedType] = [];
            markAdvancedModuleLoadError(moduleKey, error);
            if (!quiet) showError(`Failed to load ${resolvedType.toUpperCase()} templates`, error);
        }
        renderTemplateRows(resolvedType);
        renderOperationsWorkspace();
        refreshSettingsUx();
        return succeeded;
    });
    templateRefreshRequests[resolvedType] = request;
    return request;
};

const { ensureAdvancedDataLoaded, scheduleActiveAdvancedSecondarySurfaces,
    markAdvancedModuleLoadSuccess, markAdvancedModuleLoadError } = window.FolderViewPlusSettingsSections.createAdvancedCoordinator({
    settingsUiState, normalizeAdvancedGroup, renderActiveAdvancedSecondarySurfaces,
    setAdvancedModuleStatus: (...args) => setAdvancedModuleStatus(...args),
    loaders: {
        docker_backups: options => refreshBackups('docker', options),
        vm_backups: options => refreshBackups('vm', options),
        docker_templates: options => refreshTemplates('docker', options),
        vm_templates: options => refreshTemplates('vm', options),
        change_history: options => refreshChangeHistory(options)
    }
});

let releaseInitialSettingsHydration = null;
const hydrateSettingsRuntime = async (initialBootstrap = false) => {
    if (initialBootstrap) {
        const ready = await new Promise(resolve => { releaseInitialSettingsHydration = resolve; });
        if (!ready) return [];
        // Cold catalog loading and the config-only surface get the first task.
        // Missing bootstrap data can leave localization pending indefinitely.
        // Bound that wait so English fallback still gets runtime discovery.
        await new Promise(resolve => {
            const finish = () => { window.clearTimeout(timeout); resolve(); };
            const timeout = window.setTimeout(finish, 5000);
            Promise.resolve(window.FolderViewPlusI18n?.ready).then(finish, finish);
        });
        await new Promise(resolve => window.setTimeout(resolve, 0));
    }
    return Promise.allSettled([refreshType('docker'), refreshType('vm')]);
};

const refreshCoreData = async (options = {}) => {
    const startedAt = perfNowMs();
    runtimeHydrationStateByType = { docker: 'pending', vm: 'pending' };
    let refreshResults;
    let configDataSource = 'combined-config-snapshot';
    let configRequestCount = 1;
    try {
        const combined = await fetchSettingsCombinedConfigSnapshots();
        refreshResults = await Promise.allSettled([
            refreshType('docker', { render: false, configOnly: true, snapshot: combined.snapshots.docker }),
            refreshType('vm', { render: false, configOnly: true, snapshot: combined.snapshots.vm })
        ]);
    } catch (combinedError) {
        configDataSource = 'per-type-config-fallback';
        configRequestCount = 2;
        recordFatalBannerAction('Combined Settings configuration unavailable; using per-type snapshots');
        refreshResults = await Promise.allSettled([
            refreshType('docker', { render: false, configOnly: true }),
            refreshType('vm', { render: false, configOnly: true })
        ]);
    }
    renderTable('docker');
    renderTable('vm');
    ensureRegexPresetUi('docker');
    ensureRegexPresetUi('vm');
    toggleRuleKindFields('docker');
    toggleRuleKindFields('vm');
    updateRuleLiveMatch('docker');
    updateRuleLiveMatch('vm');
    refreshSettingsUx();
    recordPerformanceDiagnosticsSample('settings', 'configBootstrap', perfNowMs() - startedAt, {
        dockerFolders: Object.keys(getFolderMap('docker')).length,
        vmFolders: Object.keys(getFolderMap('vm')).length,
        coldLoad: settingsUiState.initialized !== true,
        dataSource: configDataSource,
        requestCount: configRequestCount
    });
    const runtimeHydrationPromise = hydrateSettingsRuntime(options.initialBootstrap === true);
    window.FolderViewPlusSettingsRuntimeHydrationPromise = runtimeHydrationPromise;
    const degradedReasons = [];
    const dockerResult = refreshResults[0];
    const vmResult = refreshResults[1];
    if (dockerResult.status === 'fulfilled') {
        degradedReasons.push(...(Array.isArray(dockerResult.value?.degradedReasons) ? dockerResult.value.degradedReasons : []));
    } else {
        degradedReasons.push(buildSettingsBootstrapDegradedReason('docker', 'settings data', dockerResult.reason));
    }
    if (vmResult.status === 'fulfilled') {
        degradedReasons.push(...(Array.isArray(vmResult.value?.degradedReasons) ? vmResult.value.degradedReasons : []));
    } else {
        degradedReasons.push(buildSettingsBootstrapDegradedReason('vm', 'settings data', vmResult.reason));
    }
    recordPerformanceDiagnosticsSample('settings', 'bootstrap', perfNowMs() - startedAt, {
        dockerFolders: Object.keys(getFolderMap('docker')).length,
        vmFolders: Object.keys(getFolderMap('vm')).length,
        coldLoad: settingsUiState.initialized !== true
    });
    return {
        degradedReasons,
        runtimeHydrationPromise
    };
};

const refreshAll = async () => {
    const startedAt = perfNowMs();
    const coreResult = await refreshCoreData();
    // Explicit refresh/recovery workflows retain their historical completion
    // semantics even though first paint no longer waits for host discovery.
    const runtimeResults = await coreResult?.runtimeHydrationPromise;
    const advancedFailures = await ensureAdvancedDataLoaded({ force: true });
    refreshSettingsUx();
    recordPerformanceDiagnosticsSample('settings', 'manualRefresh', perfNowMs() - startedAt, {
        coldLoad: false,
        advancedReloaded: true
    });
    return {
        degradedReasons: [
            ...(Array.isArray(coreResult?.degradedReasons) ? coreResult.degradedReasons : []),
            ...(runtimeResults || []).flatMap(result => result.status === 'rejected' ? ['runtime'] : result.value?.degradedReasons || []),
            ...(Array.isArray(advancedFailures) ? advancedFailures : [])
        ]
    };
};

window.FolderViewPlusRefreshCoreData = async () => {
    const startedAt = perfNowMs();
    const result = await refreshCoreData();
    await result?.runtimeHydrationPromise;
    recordPerformanceDiagnosticsSample('settings', 'manualRefresh', perfNowMs() - startedAt, {
        coldLoad: false,
        advancedReloaded: false,
        source: 'diagnostics'
    });
    return result;
};

const downloadType = async (type, id) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Export failed', error);
        return;
    }

    const folders = getFolderMap(resolvedType);
    const progressTotal = 2;
    let progressOpen = false;
    const setProgress = (completed, label) => {
        updateImportApplyProgressDialog({
            completed: Math.max(0, Math.min(progressTotal, completed)),
            total: progressTotal,
            label
        });
    };

    try {
        openImportApplyProgressDialog(resolvedType, progressTotal);
        progressOpen = true;
        setProgress(0, `Preparing ${resolvedType === 'docker' ? 'Docker' : 'VM'} export...`);

        const folder = id ? folders[id] : null;
        if (id && !folder) throw new Error('Folder not found for export.');
        const payload = id
            ? utils.buildSingleExportPayload({ type: resolvedType, folderId: id, folder, pluginVersion })
            : utils.buildFullExportPayload({ type: resolvedType, folders, pluginVersion });
        const name = id ? folder.name : (resolvedType === 'docker' ? EXPORT_BASENAME : EXPORT_BASENAME + ' VM');
        const exportScope = {
            mode: id ? 'single' : 'full',
            folderCount: id ? 1 : Object.keys(folders).length,
            schemaVersion: utils.EXPORT_SCHEMA_VERSION
        };
        const downloadAttempt = downloadFile(name + '.json', toPrettyJson(payload), {
            type: resolvedType,
            surface: 'settings',
            ...exportScope
        });
        setProgress(progressTotal, surfaceT("common.repair.export-download-requested-0c4d2a", "Export download requested."));
        await trackDiagnosticsEvent({
            eventType: 'export',
            type: resolvedType,
            details: downloadAttempt
                ? buildDownloadDiagnosticsEventDetails(downloadAttempt)
                : {
                    ...exportScope,
                    lifecycle: 'download-dispatch-attempted',
                    verdict: 'indeterminate',
                    verdictCode: 'telemetry-module-unavailable'
                }
        });
        await new Promise((resolve) => setTimeout(resolve, 140));
    } catch (error) {
        if (error?.fvplusDownloadAttempt) {
            await trackDiagnosticsEvent({
                eventType: 'export',
                type: resolvedType,
                status: 'error',
                details: buildDownloadDiagnosticsEventDetails(error.fvplusDownloadAttempt)
            });
            window.FolderViewPlusFoundationModules.downloadStatus.render(error.fvplusDownloadAttempt);
        }
        showError('Export failed', error);
    } finally {
        if (progressOpen) {
            closeImportApplyProgressDialog();
        }
    }
};
const importType = async (type) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Error', error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Import ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders`)) {
        return;
    }

    let selected;
    try {
        selected = await selectJsonFile();
    } catch (error) {
        showError('Error', error);
        return;
    }

    if (!selected) {
        return;
    }

    let parsedFile;
    try {
        parsedFile = JSON.parse(selected.text);
    } catch (error) {
        swal({
            title: 'Error',
            text: 'Error parsing the input file, please select a valid JSON file.',
            type: 'error'
        });
        return;
    }

    const parsed = utils.parseImportPayload(parsedFile, resolvedType);
    if (parsed.migration) {
        getSettingsWorkspacesApi();
        try { await window.FolderViewPlusFoundationModules.folderView3MigrationApi.previewSelection(selected); }
        catch (error) { showError('FolderView3 migration preview failed', error); }
        return;
    }
    if (!parsed.ok) {
        swal({
            title: 'Error',
            text: parsed.error || 'Invalid import format.',
            type: 'error'
        });
        return;
    }

    let expectedRevision;
    let dialogResult;
    try {
        const snapshot = await apiGetJson('/plugins/folderview.plus/server/read.php', {
            data: { type: resolvedType, includeMetadata: '1' }
        });
        expectedRevision = snapshot?.metadata?.folderRevision;
        if (snapshot?.ok !== true || !snapshot.folders || typeof snapshot.folders !== 'object'
            || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
            throw new Error(surfaceT('legacy.surface.332e7fb224979d90', 'The current folder configuration revision is unavailable.'));
        }
        dialogResult = await showImportPreviewDialog(resolvedType, parsed, utils.normalizeFolderMap({ ...snapshot.folders }));
    } catch (error) {
        showError('Import failed', error);
        return;
    }
    if (!dialogResult) {
        return;
    }

    const operations = dialogResult.operations;
    if (!operations || countImportOperations(operations) === 0) {
        swal({
            title: 'No changes selected',
            text: 'Nothing was selected to import.',
            type: 'info'
        });
        return;
    }

    if (dialogResult.dryRunOnly) {
        await trackDiagnosticsEvent({
            eventType: 'import_dry_run',
            type: resolvedType,
            details: {
                mode: dialogResult.mode,
                creates: operations.creates.length,
                updates: operations.upserts.length,
                deletes: operations.deletes.length
            }
        });
        swal({
            title: 'Dry run complete',
            text: `No changes were applied.\nCreates: ${operations.creates.length}, Updates: ${operations.upserts.length}, Deletes: ${operations.deletes.length}`,
            type: 'success'
        });
        return;
    }

    const progressTotal = 3;
    let progressOpen = false;
    const setProgress = (completed, label) => {
        updateImportApplyProgressDialog({
            completed: Math.max(0, Math.min(progressTotal, completed)),
            total: progressTotal,
            label
        });
    };
    try {
        openImportApplyProgressDialog(resolvedType, progressTotal);
        progressOpen = true;
        setProgress(0, surfaceT("common.repair.creating-safety-backup-99eaaf", "Creating safety backup..."));

        const result = await applyImportOperations(resolvedType, operations, ({ completed, total, label }) => {
            const batchComplete = Number(total) > 0 && Number(completed) >= Number(total);
            setProgress(batchComplete ? 2 : 1, label || surfaceT("common.repair.applying-import-transaction-464c56", "Applying import transaction..."));
        }, { expectedRevision, backupReason: `before-import-transaction-${dialogResult.mode}` });

        setProgress(2, `Refreshing ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders...`);
        await Promise.all([refreshType(resolvedType), refreshBackups(resolvedType)]);
        setProgress(progressTotal, surfaceT("common.repair.import-complete-80e3a5", "Import complete."));
        closeImportApplyProgressDialog();
        progressOpen = false;

        await trackDiagnosticsEvent({
            eventType: 'import',
            type: resolvedType,
            details: {
                mode: dialogResult.mode,
                creates: operations.creates.length,
                updates: operations.upserts.length,
                deletes: operations.deletes.length
            }
        });
        const affectedFolderIds = resolveAffectedFolderIdsFromOperations(resolvedType, operations);
        const summaryBits = [
            surfaceT("common.repair.creates-1-353b67", "Creates: $1", operations.creates.length),
            surfaceT("common.repair.updates-1-27085d", "Updates: $1", operations.upserts.length),
            surfaceT("common.repair.deletes-1-a0fb91", "Deletes: $1", operations.deletes.length)
        ];
        showActionSummaryToast({
            title: `${resolvedType === 'docker' ? 'Docker' : 'VM'} import applied`,
            message: summaryBits.join(' | '),
            level: 'success',
            type: resolvedType,
            focusFolderId: affectedFolderIds[0] || ''
        });
        await offerUndoAction(resolvedType, result.backup, 'Import');
    } catch (error) {
        if (progressOpen) {
            closeImportApplyProgressDialog();
        }
        // The batch owns rollback under its mutation lock. Restoring an older
        // backup here could overwrite concurrent changes or a committed import.
        showError('Import failed', error);
    }
};

const clearType = (type, id) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Delete failed', error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(id ? 'Delete folder' : `Clear all ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders`)) {
        return;
    }
    const folders = getFolderMap(resolvedType);
    const expectedRevision = readFolderConfigurationRevision(resolvedType);
    const deleteIds = id ? [id] : Object.keys(folders);
    if (deleteIds.length > 0 && expectedRevision === null) {
        showError('Delete failed', new Error(surfaceT('legacy.surface.332e7fb224979d90', 'The current folder configuration revision is unavailable.')));
        return;
    }
    const folderName = id ? folders[id]?.name : null;
    const text = id ? `Remove folder: ${escapeHtml(folderName || id)}` : 'Remove ALL folders';

    swal({
        title: 'Are you sure?',
        text,
        type: 'warning',
        html: true,
        showCancelButton: true,
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }

        const progressTotal = 3;
        let progressOpen = false;
        const operationTitle = id
            ? `Deleting ${resolvedType === 'docker' ? 'Docker' : 'VM'} folder`
            : `Clearing ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders`;
        const setProgress = (completed, label, detail = {}) => {
            const safeCompleted = Math.max(0, Math.min(progressTotal, completed));
            const deletedCount = Number.isFinite(Number(detail.deletedCount))
                ? Math.max(0, Number(detail.deletedCount))
                : Math.max(0, Math.min(deleteIds.length, safeCompleted - 1));
            const remainingFolders = Math.max(0, deleteIds.length - deletedCount);
            updateImportApplyProgressDialog({
                completed: safeCompleted,
                total: progressTotal,
                label,
                title: operationTitle,
                kicker: resolvedType === 'docker' ? 'Docker cleanup' : 'VM cleanup',
                current: detail.current || label,
                state: detail.state || 'running',
                completedLabel: detail.completedLabel ?? deletedCount,
                remainingLabel: detail.remainingLabel ?? remainingFolders,
                note: detail.note || (id
                    ? 'Do not close this page until the folder delete finishes.'
                    : 'Do not close this page until all folders are cleared.')
            });
        };
        try {
            openImportApplyProgressDialog(resolvedType, progressTotal, {
                title: operationTitle,
                kicker: resolvedType === 'docker' ? 'Docker cleanup' : 'VM cleanup',
                current: 'Preparing cleanup...',
                note: id
                    ? 'Do not close this page until the folder delete finishes.'
                    : 'Do not close this page until all folders are cleared.'
            });
            progressOpen = true;
            setProgress(0, surfaceT("common.repair.creating-safety-backup-99eaaf", "Creating safety backup..."), {
                current: surfaceT("common.repair.creating-a-rollback-point-before-deleting-anything-affbe8", "Creating a rollback point before deleting anything."),
                deletedCount: 0
            });

            let backup = null;
            let deletedCount = 0;
            if (deleteIds.length > 0) {
                const currentLabel = id
                    ? `Removing folder: ${folderName || id}`
                    : `Removing ${deleteIds.length} folders in one transaction.`;
                setProgress(1, id ? `Deleting ${folderName || id}` : `Deleting ${deleteIds.length} folders`, {
                    current: currentLabel,
                    deletedCount: 0
                });
                const result = await requestFolderBatchMutation(resolvedType, {
                    deletes: deleteIds,
                    upserts: [],
                    creates: []
                }, { expectedRevision, backupReason: id ? `before-delete-${id}` : 'before-clear-all' });
                backup = result.backup;
                deletedCount = Array.isArray(result.deletedIds)
                    ? result.deletedIds.length
                    : deleteIds.length;
                setProgress(2, id ? `Deleted ${folderName || id}` : `Deleted ${deletedCount} folders`, {
                    current: result.dockerOrderSynced === true
                        ? 'Folder configuration and Docker order updated.'
                        : 'Folder configuration updated.',
                    deletedCount
                });
            }

            setProgress(2, `Refreshing ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders...`, {
                current: surfaceT("common.repair.refreshing-settings-table-and-backups-e72473", "Refreshing settings table and backups."),
                deletedCount
            });
            await Promise.all([refreshType(resolvedType), refreshBackups(resolvedType)]);
            setProgress(progressTotal, id ? surfaceT("common.repair.folder-deleted-048562", "Folder deleted.") : surfaceT("common.repair.all-folders-cleared-a7b85c", "All folders cleared."), {
                current: id ? surfaceT("common.repair.cleanup-complete-922445", "Cleanup complete.") : `${deletedCount} folders removed. Settings table refreshed.`,
                state: 'success',
                deletedCount,
                completedLabel: deletedCount,
                remainingLabel: 0,
                note: surfaceT("common.repair.cleanup-complete-the-settings-view-has-been-refreshed-be91cd", "Cleanup complete. The settings view has been refreshed.")
            });
            closeImportApplyProgressDialog();
            progressOpen = false;

            await trackDiagnosticsEvent({
                eventType: id ? 'delete_folder' : 'clear_folders',
                type: resolvedType,
                details: {
                    deletedCount,
                    singleFolder: Boolean(id)
                }
            });
            showActionSummaryToast({
                title: id ? 'Folder deleted' : 'Folders cleared',
                message: id
                    ? `Deleted ${folderName || id}.`
                    : surfaceT("common.repair.folders-deleted-1-846e55", "Folders deleted: $1.", deletedCount),
                level: 'success'
            });
            await offerUndoAction(resolvedType, backup, id ? 'Delete folder' : 'Clear folders');
        } catch (error) {
            if (progressOpen) {
                updateImportApplyProgressDialog({
                    completed: progressTotal,
                    total: progressTotal,
                    label: 'Cleanup stopped.',
                    title: operationTitle,
                    kicker: resolvedType === 'docker' ? 'Docker cleanup' : 'VM cleanup',
                    current: String(error?.message || 'Folder cleanup failed.'),
                    state: 'error',
                    note: 'Review the error message and try again.'
                });
                await new Promise((resolve) => setTimeout(resolve, 900));
                closeImportApplyProgressDialog();
            }
            showError('Delete failed', error);
        }
    });
};

const updatePrefsPartial = async (type, patch, options = {}) => {
    const resolvedType = normalizeManagedType(type);
    if (isSettingsConfigurationUnavailable(resolvedType)) throw new Error(settingsConfigurationUnavailableMessage());
    const current = utils.normalizePrefs(prefsByType[resolvedType] || {});
    const partial = typeof patch === 'function' ? patch(current) : patch;
    if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
        return current;
    }
    const next = utils.normalizePrefs(
        prefsStoreModule && typeof prefsStoreModule.mergePatch === 'function'
            ? prefsStoreModule.mergePatch(current, partial)
            : { ...current, ...partial }
    );
    const render = typeof options.render === 'function' ? options.render : null;
    const onCommitted = typeof options.onCommitted === 'function' ? options.onCommitted : null;
    prefsByType[resolvedType] = next;
    if (render) {
        render(next, current);
    }
    try {
        const savedPrefs = await postPrefs(resolvedType, partial, {
            currentPrefs: current,
            immediate: options.immediate === true
        });
        prefsByType[resolvedType] = utils.normalizePrefs(savedPrefs);
        if (render) {
            render(prefsByType[resolvedType], next);
        }
        if (onCommitted) {
            onCommitted(prefsByType[resolvedType], current);
        }
        return prefsByType[resolvedType];
    } catch (error) {
        prefsByType[resolvedType] = diagnosticsPrefsCoordinator
            ? utils.normalizePrefs(diagnosticsPrefsCoordinator.getOptimisticPrefs(resolvedType))
            : next;
        if (render) {
            render(prefsByType[resolvedType], next);
        }
        throw error;
    }
};

const broadcastPinnedFolderChange = (payload = {}) => {
    const eventPayload = {
        type: normalizeManagedType(payload.type),
        pinnedFolderIds: Array.isArray(payload.pinnedFolderIds) ? [...payload.pinnedFolderIds] : [],
        changedFolderId: String(payload.changedFolderId || ''),
        pinned: payload.pinned === true,
        timestamp: Number(payload.timestamp || Date.now())
    };
    try {
        localStorage.setItem(PINNED_FOLDER_CHANGE_STORAGE_KEY, JSON.stringify(eventPayload));
    } catch (_error) {
        // Cross-page refresh hints are best-effort; persistence already succeeded.
    }
    try {
        window.dispatchEvent(new CustomEvent(PINNED_FOLDER_CHANGE_EVENT, { detail: eventPayload }));
    } catch (_error) {
        // Same-window refresh hints are best-effort for older browsers.
    }
};

const changeSortMode = async (type, mode) => {
    const resolvedType = normalizeManagedType(type);
    await flushQueuedFolderReorderPersist(resolvedType);
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const patch = {
        sortMode: mode
    };
    if (mode === 'manual' && (!Array.isArray(current.manualOrder) || current.manualOrder.length === 0)) {
        patch.manualOrder = Object.keys(getFolderMap(resolvedType));
    }
    try {
        await updatePrefsPartial(resolvedType, patch, {
            render: () => renderTable(resolvedType)
        });
    } catch (error) {
        showError(surfaceT("common.repair.sort-mode-save-failed-048126", "Sort mode save failed"), error);
    }
};

const saveCurrentFolderOrderAsManual = async (type) => {
    const resolvedType = normalizeManagedType(type);
    await flushQueuedFolderReorderPersist(resolvedType);
    if (pendingTreeMoveTypes.has(resolvedType) || treeMoveHistoryBusyByType[resolvedType]) return;
    const folders = getFolderMap(resolvedType);
    const order = utils.orderFolderIdsByPrefs(folders, prefsByType[resolvedType]);
    if (!order.length) {
        addActivityEntry(`No ${resolvedType === 'vm' ? 'VM' : 'Docker'} folders are available to save as manual order.`, 'warning');
        return;
    }

    pendingTreeMoveTypes.add(resolvedType);
    pendingManualOrderTypes.add(resolvedType);
    window.addEventListener('beforeunload', warnPendingFolderReorder);
    try {
        const result = await persistManualOrder(resolvedType, order, {
            expectedRevision: readFolderConfigurationRevision(resolvedType),
            expectedPrefsRevision: prefsByType[resolvedType]?._metadata?.prefsRevision
        });
        reportFolderReorderDockerSync(resolvedType, result.dockerOrderSync);
        addActivityEntry(`Saved current ${resolvedType === 'vm' ? 'VM' : 'Docker'} folder order as Manual.`, 'success');
    } catch (error) {
        try { await refreshType(resolvedType, { configOnly: true }); } catch (_refreshError) {}
        showError(surfaceT("common.repair.manual-order-save-failed-dbf01d", "Manual order save failed"), error);
    } finally {
        pendingTreeMoveTypes.delete(resolvedType);
        pendingManualOrderTypes.delete(resolvedType);
        if (!pendingManualOrderTypes.size && !Object.values(folderReorderQueueByType).some(session => session.active)) {
            window.removeEventListener('beforeunload', warnPendingFolderReorder);
        }
    }
};

const changeBadgePref = async (type, badgeKey, checked) => {
    const resolvedType = normalizeManagedType(type);
    const change = resolveViewSettingsChange('changeBadgePref', resolvedType, badgeKey, checked);
    if (!change) {
        return;
    }
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const nextBadges = {
        ...current.badges,
        [change.storageKey]: change.value
    };
    try {
        await updatePrefsPartial(resolvedType, {
            badges: {
                ...nextBadges
            }
        }, {
            render: () => renderBadgeToggles(resolvedType)
        });
    } catch (error) {
        showError(surfaceT("common.repair.badge-preferences-save-failed-a772c1", "Badge preferences save failed"), error);
    }
};

const changeVisibilityPref = async (type, key, value) => {
    const resolvedType = normalizeManagedType(type);
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const change = resolveViewSettingsChange('changeVisibilityPref', resolvedType, key, value, current[key]);
    if (!change) {
        return;
    }
    try {
        await updatePrefsPartial(resolvedType, { [change.storageKey]: change.value }, {
            render: () => {
                renderVisibilityControls(resolvedType);
                scheduleTableRender(resolvedType);
            }
        });
    } catch (error) {
        renderVisibilityControls(resolvedType);
        showError(surfaceT("common.repair.visibility-preference-save-failed-5393c7", "Visibility preference save failed"), error);
    }
};

const changeStatusPref = async (type, key, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const currentStatus = normalizeStatusPrefs(resolvedType, current);
    const change = resolveViewSettingsChange('changeStatusPref', resolvedType, key, value, currentStatus[key]);
    if (!change) {
        return;
    }
    const nextStatus = {
        ...currentStatus
    };

    if (key === 'mode') {
        nextStatus.mode = change.value;
    } else if (key === 'displayMode') {
        nextStatus.displayMode = change.value;
    } else if (key === 'trendEnabled') {
        nextStatus.trendEnabled = change.value;
    } else if (key === 'attentionAccent') {
        nextStatus.attentionAccent = change.value;
    } else if (key === 'warnStoppedPercent') {
        nextStatus.warnStoppedPercent = change.value;
    } else {
        return;
    }

    try {
        await updatePrefsPartial(resolvedType, { status: nextStatus }, {
            render: () => {
                renderStatusControls(resolvedType);
                scheduleTableRender(resolvedType);
            }
        });
    } catch (error) {
        renderStatusControls(resolvedType);
        showError(surfaceT("common.repair.status-preferences-save-failed-ca7385", "Status preferences save failed"), error);
    }
};

const changeColumnVisibility = async (type, key, checked) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const normalized = normalizeColumnVisibilityForType(resolvedType, columnVisibilityByType[resolvedType]);
    if (!Object.prototype.hasOwnProperty.call(normalized, key)) {
        return;
    }
    normalized[key] = checked === true;
    columnVisibilityByType[resolvedType] = normalized;
    columnPresetByType[resolvedType] = 'custom';
    renderColumnVisibilityControls(resolvedType);
    applyColumnVisibility(resolvedType);
    applyColumnWidths(resolvedType);
    renderSettingsTableLayoutControls(resolvedType);
    await persistSettingsTableState(resolvedType, {
        preset: 'custom',
        columns: normalized
    });
};

const changeSettingsTableColumnWidthPreset = async (type, key, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const targetKey = String(key || '').trim().toLowerCase();
    if (targetKey !== 'name' && targetKey !== 'actions') {
        return;
    }
    if (!settingsTableWidthPresetByType[resolvedType] || typeof settingsTableWidthPresetByType[resolvedType] !== 'object') {
        settingsTableWidthPresetByType[resolvedType] = { name: 'standard', actions: 'standard' };
    }
    settingsTableWidthPresetByType[resolvedType][targetKey] = normalizeSettingsTableColumnWidthPreset(value);
    renderSettingsTableLayoutControls(resolvedType);
    applyColumnWidths(resolvedType);
    await persistSettingsTableState(resolvedType, {
        nameWidth: settingsTableWidthPresetByType[resolvedType].name,
        actionsWidth: settingsTableWidthPresetByType[resolvedType].actions
    });
};

const applySettingsTablePreset = async (type, preset) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const nextPreset = normalizeSettingsTablePreset(preset);
    const nextColumns = buildPresetColumnVisibilityForType(resolvedType, nextPreset);
    columnPresetByType[resolvedType] = nextPreset;
    columnVisibilityByType[resolvedType] = nextColumns;
    renderSettingsTableLayoutControls(resolvedType);
    renderColumnVisibilityControls(resolvedType);
    applyColumnVisibility(resolvedType);
    applyColumnWidths(resolvedType);
    await persistSettingsTableState(resolvedType, {
        preset: nextPreset,
        columns: nextColumns,
        nameWidth: settingsTableWidthPresetByType[resolvedType]?.name || 'standard',
        actionsWidth: settingsTableWidthPresetByType[resolvedType]?.actions || 'standard'
    });
};

const resetSettingsTableColumns = async (type, mode = 'visibility') => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    if (String(mode) === 'widths') {
        settingsTableWidthPresetByType[resolvedType] = { name: 'standard', actions: 'standard' };
        renderSettingsTableLayoutControls(resolvedType);
        applyColumnWidths(resolvedType);
        await persistSettingsTableState(resolvedType, {
            nameWidth: 'standard',
            actionsWidth: 'standard'
        });
        return;
    }
    const resetColumns = buildPresetColumnVisibilityForType(resolvedType, 'balanced');
    columnPresetByType[resolvedType] = 'balanced';
    columnVisibilityByType[resolvedType] = resetColumns;
    renderSettingsTableLayoutControls(resolvedType);
    renderColumnVisibilityControls(resolvedType);
    applyColumnVisibility(resolvedType);
    applyColumnWidths(resolvedType);
    await persistSettingsTableState(resolvedType, {
        preset: 'balanced',
        columns: resetColumns,
        nameWidth: settingsTableWidthPresetByType[resolvedType]?.name || 'standard',
        actionsWidth: settingsTableWidthPresetByType[resolvedType]?.actions || 'standard'
    });
};

const changeHealthPref = async (type, key, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const currentHealth = normalizeHealthPrefs(resolvedType, current);
    const healthFallback = currentHealth[settingsRegistry?.getDefinition?.('changeHealthPref', key, resolvedType)?.storageKey || key];
    const change = resolveViewSettingsChange('changeHealthPref', resolvedType, key, value, healthFallback);
    if (!change) {
        return;
    }
    const nextHealth = {
        ...currentHealth
    };

    if (key === 'cardsEnabled') {
        nextHealth.cardsEnabled = change.value;
    } else if (key === 'runtimeBadgeEnabled') {
        nextHealth.runtimeBadgeEnabled = change.value;
    } else if (key === 'warnStoppedPercent') {
        nextHealth.warnStoppedPercent = change.value;
    } else if (key === 'criticalStoppedPercent') {
        nextHealth.criticalStoppedPercent = change.value;
    } else if (key === 'profile') {
        Object.assign(nextHealth, applyHealthProfilePreset(nextHealth, change.value));
    } else if (key === 'updatesMode') {
        nextHealth.updatesMode = change.value;
    } else if (key === 'allStoppedMode') {
        nextHealth.allStoppedMode = change.value;
    } else if (key === 'resourceWarnVcpu') {
        nextHealth.vmResourceWarnVcpus = change.value;
    } else if (key === 'resourceCriticalVcpu') {
        nextHealth.vmResourceCriticalVcpus = change.value;
    } else if (key === 'resourceWarnGiB') {
        nextHealth.vmResourceWarnGiB = change.value;
    } else if (key === 'resourceCriticalGiB') {
        nextHealth.vmResourceCriticalGiB = change.value;
    } else {
        return;
    }
    if (nextHealth.vmResourceCriticalVcpus <= nextHealth.vmResourceWarnVcpus) {
        nextHealth.vmResourceWarnVcpus = Math.min(511, nextHealth.vmResourceWarnVcpus);
        nextHealth.vmResourceCriticalVcpus = Math.min(512, nextHealth.vmResourceWarnVcpus + 1);
    }
    if (nextHealth.vmResourceCriticalGiB <= nextHealth.vmResourceWarnGiB) {
        nextHealth.vmResourceWarnGiB = Math.min(1023, nextHealth.vmResourceWarnGiB);
        nextHealth.vmResourceCriticalGiB = Math.min(1024, nextHealth.vmResourceWarnGiB + 1);
    }

    try {
        await updatePrefsPartial(resolvedType, { health: nextHealth }, {
            render: () => {
                renderHealthControls(resolvedType);
                scheduleTableRender(resolvedType);
            }
        });
    } catch (error) {
        renderHealthControls(resolvedType);
        showError(surfaceT("common.repair.health-preferences-save-failed-675fe9", "Health preferences save failed"), error);
    }
};

const toggleFolderPin = async (type, folderId) => {
    const resolvedType = normalizeManagedType(type);
    if (!ensureRuntimeConflictActionAllowed('Pin/unpin folder')) {
        return;
    }
    const id = String(folderId || '');
    if (!id) {
        return;
    }
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const pinned = Array.isArray(current.pinnedFolderIds) ? [...current.pinnedFolderIds] : [];
    const exists = pinned.includes(id);
    const nextPinned = exists
        ? pinned.filter((item) => item !== id)
        : [...pinned, id];
    try {
        await updatePrefsPartial(resolvedType, { pinnedFolderIds: nextPinned }, {
            render: () => renderTable(resolvedType),
            onCommitted: (savedPrefs) => broadcastPinnedFolderChange({
                type: resolvedType,
                pinnedFolderIds: savedPrefs.pinnedFolderIds || nextPinned,
                changedFolderId: id,
                pinned: !exists,
                timestamp: Date.now()
            })
        });
    } catch (error) {
        showError(surfaceT("common.repair.pin-update-failed-cd5726", "Pin update failed"), error);
    }
};

const changeRuntimePref = async (type, key, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const change = resolveViewSettingsChange('changeRuntimePref', resolvedType, key, value, current[key]);
    if (!change) {
        return;
    }
    const next = {
        ...current
    };
    if (key === 'liveRefreshEnabled') {
        next.liveRefreshEnabled = change.value;
    } else if (key === 'liveRefreshSeconds') {
        next.liveRefreshSeconds = change.value;
    } else if (key === 'performanceProfile') {
        const profile = change.value;
        next.performanceProfile = profile;
        next.performanceMode = profile !== 'standard';
    } else if (key === 'lazyPreviewEnabled') {
        next.lazyPreviewEnabled = change.value;
    } else if (key === 'lazyPreviewThreshold') {
        next.lazyPreviewThreshold = change.value;
    } else if (key === 'pageViewMode') {
        next.pageViewMode = change.value;
    } else if (key === 'themeCompatibilityMode') {
        next.themeCompatibilityMode = change.value;
    } else {
        return;
    }

    if (key === 'liveRefreshEnabled' || key === 'lazyPreviewEnabled') {
        syncRuntimeDependentFields(resolvedType);
    }
    try {
        const patch = key === 'performanceProfile'
            ? { performanceProfile: next.performanceProfile, performanceMode: next.performanceMode }
            : { [key]: next[key] };
        await updatePrefsPartial(resolvedType, patch, {
            render: () => renderRuntimeControls(resolvedType),
            onCommitted: () => {
                if (key === 'themeCompatibilityMode') {
                    applySettingsResolvedThemeTokens(`pref-${resolvedType}`);
                    queueSettingsThemeAwareReflow(`theme-compat-${resolvedType}`);
                }
            }
        });
    } catch (error) {
        showError(surfaceT("common.repair.runtime-preference-sync-pending-fa357c", "Runtime preference sync pending"), error);
    }
};

const changePageTitlePref = async (type, key, value) => {
    const current = utils.normalizePrefs(prefsByType.docker).pageTitle;
    const change = resolveViewSettingsChange('changePageTitlePref', type, key, value, current[key]);
    if (!change || type !== 'docker') return;
    try {
        await updatePrefsPartial('docker', { pageTitle: { [change.storageKey]: change.value } }, { render: syncDockerPageTitleSettings });
    } catch (error) {
        showError(surfaceT('common.repair.runtime-preference-sync-pending-fa357c', 'Runtime preference sync pending'), error);
    }
};
const resetDockerPageTitleAppearance = async () => {
    const { font, size, bold, italic, underline, strikethrough, color } = utils.normalizePageTitle({});
    try {
        await updatePrefsPartial('docker', { pageTitle: { font, size, bold, italic, underline, strikethrough, color } }, { render: syncDockerPageTitleSettings });
    } catch (error) {
        showError(surfaceT('common.repair.runtime-preference-sync-pending-fa357c', 'Runtime preference sync pending'), error);
    }
};

const changeDashboardPref = async (type, key, value) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const current = utils.normalizePrefs(prefsByType[resolvedType]);
    const dashboard = normalizeDashboardPrefsForType(resolvedType, current);
    const change = resolveViewSettingsChange('changeDashboardPref', resolvedType, key, value, dashboard[key]);
    if (!change) {
        return;
    }
    const previousLayout = dashboard.layout;
    const nextDashboard = {
        ...dashboard
    };

    if (key === 'layout') {
        nextDashboard.layout = change.value;
    } else if (key === 'expandToggle') {
        nextDashboard.expandToggle = change.value;
    } else if (key === 'greyscale') {
        nextDashboard.greyscale = change.value;
    } else if (key === 'folderLabel') {
        nextDashboard.folderLabel = change.value;
    } else if (key.startsWith('preview')) {
        nextDashboard[key] = change.value;
    } else if (key === 'privacyMode') {
        nextDashboard.privacyMode = change.value;
    } else if (key.startsWith('privacyMask')) {
        nextDashboard[key] = change.value;
    } else {
        return;
    }

    if (key === 'layout' && nextDashboard.layout !== previousLayout) {
        recordSettingsDashboardLayoutTransition(resolvedType, {
            requestedLayout: nextDashboard.layout,
            previousLayout,
            committedLayout: null,
            source: 'settings',
            preferenceRevision: readSettingsPrefsRevision(current),
            outcome: 'requested'
        });
    }

    try {
        const savedPrefs = await updatePrefsPartial(resolvedType, {
            dashboard: {
                [key]: nextDashboard[key]
            }
        }, {
            render: () => renderDashboardControls(resolvedType),
            immediate: key === 'layout' || key === 'privacyMode' || key.startsWith('privacyMask') || key.startsWith('preview')
        });
        if (key === 'layout') {
            const committedLayout = normalizeDashboardPrefsForType(resolvedType, savedPrefs).layout;
            const outcome = committedLayout === nextDashboard.layout ? 'committed' : 'mismatch';
            recordSettingsDashboardLayoutTransition(resolvedType, {
                requestedLayout: nextDashboard.layout,
                previousLayout,
                committedLayout,
                source: 'settings',
                preferenceRevision: readSettingsPrefsRevision(savedPrefs),
                outcome
            });
            if (outcome === 'mismatch') {
                throw new Error(`Dashboard layout save mismatch: requested ${nextDashboard.layout}, received ${committedLayout}.`);
            }
        }
    } catch (error) {
        if (key === 'layout') {
            const reconciledPrefs = utils.normalizePrefs(prefsByType[resolvedType] || current);
            recordSettingsDashboardLayoutTransition(resolvedType, {
                requestedLayout: nextDashboard.layout,
                previousLayout,
                committedLayout: normalizeDashboardPrefsForType(resolvedType, reconciledPrefs).layout,
                source: 'settings',
                preferenceRevision: readSettingsPrefsRevision(reconciledPrefs),
                outcome: 'failed'
            });
        }
        renderDashboardControls(resolvedType);
        showError(surfaceT("common.repair.dashboard-preference-save-failed-1749a1", "Dashboard preference save failed"), error);
    }
};

const changeBackupSchedulePref = async (type, key, value) => {
    const current = utils.normalizePrefs(prefsByType[type]);
    const schedule = {
        ...(current.backupSchedule || {})
    };

    if (key === 'enabled') {
        schedule.enabled = value === true;
    } else if (key === 'intervalHours') {
        const parsed = Number(value);
        schedule.intervalHours = Number.isFinite(parsed) ? Math.min(168, Math.max(1, Math.round(parsed))) : schedule.intervalHours || 1;
    } else if (key === 'retention') {
        const parsed = Number(value);
        schedule.retention = Number.isFinite(parsed) ? Math.min(200, Math.max(1, Math.round(parsed))) : schedule.retention || 25;
    } else {
        return;
    }

    try {
        prefsByType[type] = await postPrefs(type, {
            ...current,
            backupSchedule: schedule
        });
        backupScheduleByType[type] = {};
        renderBackupScheduleControls(type);
        if (normalizeRecoveryWorkspaceType(activeRecoveryWorkspaceType) === normalizeRecoveryWorkspaceType(type)) {
            renderRecoveryWorkspace(type);
        }
    } catch (error) {
        showError(surfaceT("common.repair.backup-schedule-save-failed-c985ba", "Backup schedule save failed"), error);
    }
};

const addAutoRule = async (type) => {
    if (getRulesWorkspaceApi().isSaving(type)) return;
    getRulesWorkspaceApi().sync(type);
    const folderId = String($(`#${type}-rule-folder`).val() || '');
    const effect = String($(`#${type}-rule-effect`).val() || 'include');
    const kind = String($(`#${type}-rule-kind`).val() || 'name_regex');
    const pattern = String($(`#${type}-rule-pattern`).val() || '');
    const labelKey = String($(`#${type}-rule-label-key`).val() || '').trim();
    const labelValue = String($(`#${type}-rule-label-value`).val() || '').trim();
    const regexKinds = ['name_regex', 'image_regex', 'compose_project_regex'];
    const labelKinds = ['label', 'label_contains', 'label_starts_with'];
    if (!folderId && effect !== 'exclude') {
        swal({ title: 'Error', text: 'Select a folder before adding a rule.', type: 'error' });
        return;
    }
    if ((regexKinds.includes(kind) || RULE_SIMPLE_KINDS.includes(kind)) && !pattern) {
        swal({ title: 'Error', text: 'Match value cannot be empty.', type: 'error' });
        return;
    }

    if (labelKinds.includes(kind) && !labelKey) {
        swal({ title: 'Error', text: 'Label key cannot be empty for label rules.', type: 'error' });
        return;
    }
    if ((kind === 'label_contains' || kind === 'label_starts_with') && !labelValue) {
        swal({ title: 'Error', text: 'Label value cannot be empty for contains/starts-with rules.', type: 'error' });
        return;
    }

    const normalizedRule = normalizeRuleBuilderRuleInput({
        type,
        folderId,
        effect,
        kind,
        pattern,
        labelKey,
        labelValue
    });
    if (regexKinds.includes(normalizedRule.kind)) {
        if (!normalizedRule.pattern) {
            swal({ title: 'Error', text: 'Regex pattern cannot be empty.', type: 'error' });
            return;
        }
        try {
            new RegExp(normalizedRule.pattern, normalizedRule.regexMode === 'legacy' ? '' : 'u');
        } catch (error) {
            swal({ title: 'Error', text: `Invalid regex: ${error.message}`, type: 'error' });
            return;
        }
        if (getRulesWorkspaceApi().checkPredicate(type, normalizedRule) !== 'valid') return;
    }

    const editingId = String($(`#${type}-rule-editing`).val() || '');
    const editingRule = (prefsByType[type]?.autoRules || []).find(rule => rule.id === editingId);
    if (editingId && !editingRule) {
        showError(surfaceT('settings.rules.edit-missing', 'The rule being edited no longer exists. Cancel the edit and select another rule.'));
        return;
    }
    if (editingRule && !getRulesWorkspaceApi().matchesEditBaseline(type, editingRule)) {
        showError(surfaceT('common.repair.rule-save-failed-a631c5', 'Rule save failed'),
            new Error(surfaceT('settings.rules.edit-conflict', 'This rule changed while you were editing. Cancel and reopen it before saving again.')));
        return;
    }
    const nextRule = {
        ...normalizedRule,
        id: editingId || `rule-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        enabled: editingRule ? editingRule.enabled : true
    };

    getRulesWorkspaceApi().setSaving(type, true);
    try {
        const nextPrefs = utils.normalizePrefs({
            ...prefsByType[type],
            autoRules: editingId ? (prefsByType[type].autoRules || []).map(rule => rule.id === editingId ? nextRule : rule)
                : (ruleTemplatesModule?.insertBeforeCatchAll?.(prefsByType[type].autoRules || [], nextRule) || [...(prefsByType[type].autoRules || []), nextRule])
        });
        prefsByType[type] = await postPrefs(type, nextPrefs);
        if (diagnosticsPrefsCoordinator) prefsByType[type] = utils.normalizePrefs(await diagnosticsPrefsCoordinator.flush(type));
        getRulesWorkspaceApi().reset(type);
        renderRulesTable(type);
    } catch (error) {
        if (!editingId && (prefsByType[type]?.autoRules || []).some(rule => rule.id === nextRule.id)) {
            getRulesWorkspaceApi().edit(type, nextRule);
        }
        showError(surfaceT("common.repair.rule-save-failed-a631c5", "Rule save failed"), error);
    } finally {
        getRulesWorkspaceApi().setSaving(type, false);
    }
};

const toggleAutoRule = async (type, ruleId) => {
    const rules = [...(prefsByType[type].autoRules || [])];
    const index = rules.findIndex((rule) => rule.id === ruleId);
    if (index === -1) {
        return;
    }

    rules[index] = {
        ...rules[index],
        enabled: !rules[index].enabled
    };

    try {
        prefsByType[type] = await postPrefs(type, {
            ...prefsByType[type],
            autoRules: rules
        });
        renderRulesTable(type);
    } catch (error) {
        showError(surfaceT("common.repair.rule-update-failed-787ca0", "Rule update failed"), error);
    }
};

const deleteAutoRule = async (type, ruleId) => {
    const rules = (prefsByType[type].autoRules || []).filter((rule) => rule.id !== ruleId);
    try {
        prefsByType[type] = await postPrefs(type, {
            ...prefsByType[type],
            autoRules: rules
        });
        renderRulesTable(type);
    } catch (error) {
        showError(surfaceT("common.repair.rule-delete-failed-c92311", "Rule delete failed"), error);
    }
};

const reorderAutoRule = async (type, ruleId, targetId, after = false) => {
    const rules = rulesWorkspaceModule.reorderRules(prefsByType[type]?.autoRules || [], ruleId, targetId, after);
    if (!rules) return;
    const orderedRules = ruleTemplatesModule?.isExplicitCatchAll ? [...rules.filter(rule => !ruleTemplatesModule.isExplicitCatchAll(rule)), ...rules.filter(ruleTemplatesModule.isExplicitCatchAll)] : rules;
    try {
        const saved = await getRulesWorkspaceApi().reviewOrder(type, orderedRules, ruleId);
        if (!saved) return;
        const confirmed = utils.normalizePrefs({ ...saved.prefs, _metadata: saved.metadata });
        if (diagnosticsPrefsCoordinator) {
            prefsByType[type] = diagnosticsPrefsCoordinator.reconcile(type, confirmed, { restoreOutbox: false, notifyPeers: true });
        } else if (saved.metadata.prefsRevision >= readSettingsPrefsRevision(prefsByType[type])) {
            prefsByType[type] = confirmed;
        }
        clearRulePreview(type);
        if (type === 'docker' && saved.dockerOrderSync) {
            reportFolderReorderDockerSync(type, saved.dockerOrderSync, true);
        }
        if (!diagnosticsPrefsCoordinator) renderTable(type);
        renderRulesTable(type);
    } catch (error) {
        showError(surfaceT("common.repair.rule-reorder-failed-a25aec", "Rule reorder failed"), error);
    }
};
const moveAutoRule = (type, ruleId, direction) => {
    const rules = prefsByType[type]?.autoRules || [];
    const index = rules.findIndex(rule => rule.id === ruleId);
    const target = index + (direction < 0 ? -1 : 1);
    if (index < 0 || target < 0 || target >= rules.length) return Promise.resolve();
    return reorderAutoRule(type, ruleId, rules[target].id, direction > 0);
};

const toggleRuleKindFields = (type) => getRulesWorkspaceApi().sync(type === 'vm' ? 'vm' : 'docker');

const updateRuleValidationHint = (type, strict = false) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const testName = String($(`#${resolvedType}-rule-test-name`).val() || '').trim();
    if (!testName) {
        setInlineValidationHint(
            `${resolvedType}-rule-validation`,
            'Enter a test item name to simulate rule matching.',
            strict ? 'error' : 'info'
        );
        return strict ? false : true;
    }
    if (resolvedType === 'docker') {
        const labelKey = String($('#docker-rule-test-label-key').val() || '').trim();
        const labelValue = String($('#docker-rule-test-label-value').val() || '').trim();
        if (!labelKey && labelValue) {
            setInlineValidationHint('docker-rule-validation', 'Label value is set, but label key is empty.', 'warning');
            return strict ? false : true;
        }
    }
    setInlineValidationHint(`${resolvedType}-rule-validation`, 'Ready to run rule test.', 'success');
    return true;
};

const applyRuleTestSample = (type, sampleId) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const samples = resolvedType === 'docker'
        ? {
            media: {
                name: 'sonarr',
                labelKey: 'com.docker.compose.project',
                labelValue: 'media',
                image: 'linuxserver/sonarr',
                compose: 'media'
            },
            network: {
                name: 'nginx-proxy-manager',
                labelKey: 'com.docker.compose.project',
                labelValue: 'network',
                image: 'jc21/nginx-proxy-manager:latest',
                compose: 'networking'
            },
            database: {
                name: 'postgresql',
                labelKey: 'com.example.stack',
                labelValue: 'database',
                image: 'postgres:16',
                compose: 'data'
            }
        }
        : {
            production: { name: 'prod-db-01' },
            desktop: { name: 'desktop-win11' }
        };
    const sample = samples[String(sampleId || '').trim().toLowerCase()];
    if (!sample) {
        return;
    }
    $(`#${resolvedType}-rule-test-name`).val(sample.name || '');
    if (resolvedType === 'docker') {
        $('#docker-rule-test-label-key').val(sample.labelKey || '');
        $('#docker-rule-test-label-value').val(sample.labelValue || '');
        $('#docker-rule-test-image').val(sample.image || '');
        $('#docker-rule-test-compose').val(sample.compose || '');
    }
    updateRuleValidationHint(resolvedType);
    $(`#${resolvedType}-rule-test-output`).text('Sample loaded. Click "Test rule priority".');
};

const testAutoRule = (type) => {
    const rules = prefsByType[type]?.autoRules || [];
    const output = $(`#${type}-rule-test-output`);

    const hasValidInputs = updateRuleValidationHint(type, true);
    const testName = String($(`#${type}-rule-test-name`).val() || '').trim();
    if (!hasValidInputs) {
        output.text('Fix the highlighted test inputs first.');
        return;
    }
    if (!testName) {
        output.text('Enter a test name first.');
        return;
    }

    const info = {
        ...(infoByType[type] || {})
    };

    if (type === 'docker') {
        const key = String($('#docker-rule-test-label-key').val() || '').trim();
        const value = String($('#docker-rule-test-label-value').val() || '').trim();
        const image = String($('#docker-rule-test-image').val() || '').trim();
        const compose = String($('#docker-rule-test-compose').val() || '').trim();
        if (key) {
            const existing = info[testName] || {};
            const existingLabels = existing.Labels || existing.info?.Config?.Labels || {};
            info[testName] = {
                ...existing,
                Labels: {
                    ...existingLabels,
                    [key]: value || '1'
                }
            };
        }
        if (image) {
            const existing = info[testName] || {};
            info[testName] = { ...existing, image, Image: image };
        }
        if (compose) {
            const existing = info[testName] || {};
            const existingLabels = existing.Labels || existing.info?.Config?.Labels || {};
            info[testName] = {
                ...existing,
                Labels: {
                    ...existingLabels,
                    'com.docker.compose.project': compose
                }
            };
        }
    }

    const decision = utils.getAutoRuleDecision({
        rules,
        name: testName,
        infoByName: info,
        type, folders: getFolderMap(type)
    });
    const firstMatch = decision.assignedRule;

    if (decision.blockedBy) {
        const blockedPriority = rules.findIndex((rule) => rule.id === decision.blockedBy.id) + 1;
        output.text(`Final result: blocked by exclude rule #${blockedPriority}. ${ruleDescription(decision.blockedBy)}.`);
        return;
    }

    if (!firstMatch) {
        output.text('Final result: no rule matched. This item would stay unassigned.');
        return;
    }

    const priority = rules.findIndex((rule) => rule.id === firstMatch.id) + 1;
    output.text(`Final result: priority #${priority} sends this item to ${folderNameForId(type, firstMatch.folderId)}. ${ruleDescription(firstMatch)}.`);
};

const filterBulkItems = (...args) => getBulkAssignmentApi().filterBulkItems(...args);
const bulkItemSelectionAction = (...args) => getBulkAssignmentApi().bulkItemSelectionAction(...args);
const setBulkItemChecked = (...args) => getBulkAssignmentApi().setBulkItemChecked(...args);
const retryFailedBulkItems = (...args) => getBulkAssignmentApi().retryFailedBulkItems(...args);
const assignSelectedItems = (...args) => getBulkAssignmentApi().assignSelectedItems(...args);

const previewFolderRuntimeAction = (...args) => getSettingsRuntimeActionsApi().previewFolderRuntimeAction(...args);
const applyFolderRuntimeAction = (...args) => getSettingsRuntimeActionsApi().applyFolderRuntimeAction(...args);
const invalidateFolderRuntimePreview = (...args) => getSettingsRuntimeActionsApi().invalidateFolderRuntimePreview(...args);

const describeBackupRestore = (type, target, undo = false) => {
    const details = [(type === 'docker' ? 'Docker' : 'VM') + ' · ' + formatTimestamp(target.createdAt),
        surfaceT('legacy.surface.c4d6bb200f4c058a', 'Folders') + ' · ' + target.count];
    if (target.hasPrefs !== false) details.push(surfaceT('legacy.surface.66962f72a0888373', 'Preferences'));
    if (Number.isSafeInteger(target.templateCount)) {
        const label = type === 'docker' ? surfaceT('legacy.surface.7dc3b883bd969129', 'Docker templates')
            : surfaceT('legacy.surface.dd0cd068e29a63da', 'VM templates');
        details.push(surfaceT('legacy.surface.95e154398a4bc009', 'Replace') + ' · ' + label + ' · ' + target.templateCount);
    }
    if (!undo && !isSettingsConfigurationUnavailable(type) && target.hasPrefs !== false) {
        details.push(surfaceT('legacy.surface.170796299d00e8f9', 'Restore this snapshot’s folders and saved preferences? A safety backup is created first.'));
    }
    return details.join('\n');
};

const refreshRestoredConfiguration = async (type, restore, undo = false) => {
    const requests = [() => refreshType(type), () => refreshBackups(type, { quiet: true })];
    if (restore?.templatesRestored === true) requests.push(() => refreshTemplates(type, { quiet: true }));
    if (undo) requests.push(() => refreshChangeHistory({ quiet: true }));
    const results = await Promise.allSettled(requests.map(async request => request()));
    return results.every(({ status, value }) => status === 'fulfilled' && value !== false && !value?.hasErrors && !value?.degradedReasons?.length);
};

const showCommittedRestoreWarning = (restore) => {
    const warning = restore.groups ? surfaceT('settings.recovery.check', 'Refresh the page to verify the restored settings.')
        : surfaceT('settings.groups.refresh-needed', 'The folders were saved. Refresh the page to show the latest configuration.');
    const notice = { title: surfaceT('common.repair.restore-complete-8f83d9', 'Restore complete.'), type: 'warning',
        text: [warning, restore.backup?.name].filter(Boolean).join('\n') };
    if (['queued', 'failed'].includes(restore.dockerOrderSync)) return offerRecoveryDockerOrderRetry(restore.dockerOrderSync, notice);
    return window.FolderViewPlusUI.alert({ title: notice.title, message: notice.text, tone: notice.type });
};

const offerRecoveryDockerOrderRetry = async (status, { title, text } = {}) => {
    while (status === 'queued' || status === 'failed') {
        dockerStartOrderSyncOutcome = status;
        renderDockerStartOrderSyncOutcome();
        const message = status === 'queued'
            ? surfaceT('common.server.folderview-plus-configuration-is-busy-please-retry-the-action-260891', 'FolderView Plus configuration is busy. Please retry the action.')
            : surfaceT('common.repair.docker-start-order-sync-failed-5c0ab5', 'Docker start order sync failed');
        const retry = await window.FolderViewPlusUI.confirm({
            title: title || surfaceT('common.repair.restore-complete-8f83d9', 'Restore complete.'),
            message: text || message,
            detail: text ? message : '',
            confirmLabel: surfaceT('diagnostics.actions.retry', 'Retry'),
            cancelLabel: surfaceT('common.close', 'Close')
        });
        if (!retry) return;
        try {
            const response = await apiPostJson('/plugins/folderview.plus/server/sync_order.php', { type: 'docker' });
            status = response?.syncOutcome || 'failed';
        } catch (_error) {
            status = 'failed';
        }
    }
    if (status === 'synced' || status === 'unmanaged') {
        dockerStartOrderSyncOutcome = status;
        renderDockerStartOrderSyncOutcome();
    }
};

const undoLatestChange = async (type) => {
    let resolvedType, target;
    try {
        resolvedType = normalizeManagedType(type);
        const response = await apiGetJson('/plugins/folderview.plus/server/backup.php', {
            data: { type: resolvedType, action: 'preview_undo' }, cache: false
        });
        target = { ...response?.target };
        if (!response?.ok || !target?.name || !target?.reviewHash) throw new Error(response?.error || 'No undo-capable backups found.');
    } catch (error) {
        showError('Undo failed', error);
        return;
    }
    swal({
        title: 'Undo latest change?',
        text: describeBackupRestore(resolvedType, target, true),
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Undo',
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }
        await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} undo restore`, async () => {
            let restore;
            try {
                restore = await restoreLatestUndo(resolvedType, target);
                if (!await refreshRestoredConfiguration(resolvedType, restore, true)) return showCommittedRestoreWarning(restore);
                await offerRecoveryDockerOrderRetry(restore.dockerOrderSync);
                swal({
                    title: 'Undo complete',
                    text: `Restored ${restore.name || 'latest undo backup'}.`,
                    type: 'success'
                });
            } catch (error) {
                if (restore) return showCommittedRestoreWarning(restore);
                showError('Undo failed', error);
            }
        });
    });
};

const createManualBackup = async (type) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError(surfaceT("common.repair.backup-failed-0e7112", "Backup failed"), error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Create ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`)) {
        return;
    }
    await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} backup action`, async () => {
        try {
            const backup = await createBackup(resolvedType, 'manual');
            await refreshBackups(resolvedType);
            if (backup?.skipped === true) {
                swal({
                    title: 'Backup skipped',
                    text: 'There are no folders to back up yet.',
                    type: 'info'
                });
                return;
            }
            swal({
                title: 'Backup created',
                text: backup?.name || 'Backup ready.',
                type: 'success'
            });
            addActivityEntry(surfaceT('settings.activity.backup-created', '$1 backup created.', resolvedType === 'docker' ? 'Docker' : 'VM'), 'success');
        } catch (error) {
            showError(surfaceT("common.repair.backup-failed-0e7112", "Backup failed"), error);
        }
    });
};

// The destination digest binds the decision to the live files shown here, including native Docker order.
const reviewBackupRestore = async (type, target, latest, apply) => {
    const ui = window.FolderViewPlusUI;
    const unavailable = surfaceT('settings.operations.preview-unavailable', 'Unable to preview this action.');
    const title = latest ? surfaceT('legacy.surface.979ece705a34764c', 'Restore latest backup?')
        : surfaceT('legacy.surface.d3357dea7f97aaa5', 'Restore this backup?');
    const details = describeBackupRestore(type, target);
    try {
        // A damaged configuration must still be recoverable via the existing full restore.
        if (isSettingsConfigurationUnavailable(type)) {
            const message = details + '\n' + surfaceT('settings.recovery.no-comparison', 'The current configuration cannot be compared. Only a full restore is available.');
            if (await ui.confirm({ title, message, tone: 'danger' })) await apply(undefined, []);
            return;
        }
        const { name, reviewHash } = target;
        if (!latest) await diagnosticsPrefsCoordinator?.flush?.(type);
        const response = await apiPostJson('/plugins/folderview.plus/server/backup.php', {
            type, action: 'preview_restore', name, reviewHash
        });
        const preview = response?.preview;
        if (!response?.ok || !preview || preview.name !== name || preview.reviewHash !== reviewHash
            || !/^[a-f0-9]{64}$/.test(preview.destinationHash) || !Array.isArray(preview.folders)
            || !Array.isArray(preview.groups) || !Number.isSafeInteger(preview.unchangedCount)
            || preview.unchangedCount < 0) throw new Error(response?.error || unavailable);
        const changes = {
            added: surfaceT('legacy.surface.6b02e0d363a4af1c', 'Added'),
            changed: surfaceT('legacy.surface.2a6141e43be0c212', 'Changed'),
            removed: surfaceT('legacy.surface.4118fb4fed0ecec9', 'Removed')
        };
        const fields = {
            name: surfaceT('legacy.surface.dcd1d5223f73b3a9', 'Name'),
            parentId: surfaceT('legacy.surface.158f5a01ef8cfb1e', 'Parent folder'),
            containers: surfaceT('legacy.surface.1044a4c056d0d685', 'Members'),
            actions: surfaceT('legacy.surface.ff8059dc6752afdd', 'Actions'),
            settings: surfaceT('legacy.surface.74a883a037bc227f', 'Settings'),
            icon: surfaceT('legacy.surface.a35abcd6dac9a2e5', 'Icon'),
            other: surfaceT('settings.recovery.other', 'Other changes')
        };
        const labels = {
            view: surfaceT('legacy.surface.34e108c0896d0158', 'Display'),
            status: surfaceT('legacy.surface.920e413c7d411b61', 'Status'),
            dashboard: surfaceT('legacy.surface.67b696468610b879', 'Dashboard'),
            health: surfaceT('legacy.surface.55898449eb74fb2e', 'Health'),
            settingsTable: surfaceT('settings.recovery.table', 'Settings table')
        };
        const rows = preview.folders.map(folder => {
            if (!Object.hasOwn(changes, folder.change) || typeof folder.name !== 'string'
                || !Array.isArray(folder.fields) || !folder.fields.every(key => Object.hasOwn(fields, key))) throw new Error(unavailable);
            return '<li>' + escapeHtml([changes[folder.change], folder.name, ...folder.fields.map(key => fields[key])].join(' · ')) + '</li>';
        });
        const groups = latest ? [] : preview.groups.map(({ id }) => {
            if (!Object.hasOwn(labels, id)) throw new Error(unavailable);
            return id;
        });
        const full = surfaceT('settings.recovery.full', 'Restore full backup');
        const partial = surfaceT('settings.recovery.selected', 'Restore selected settings');
        const native = type === 'docker' ? surfaceT('settings.recovery.native', 'A full restore also synchronizes Docker start order.') : '';
        const settings = surfaceT('settings.recovery.scope', 'Select settings to restore only those groups. Folders, templates, privacy and native settings stay unchanged. A safety backup is created first.');
        const content = [
            `<div>${escapeHtml(details).replace(/\n/g, '<br>')}</div>`,
            native && `<p>${escapeHtml(native)}</p>`,
            `<p>${escapeHtml(surfaceT('legacy.surface.88b6f7429ce74e85', 'Unchanged'))} · ${preview.unchangedCount}</p>`,
            rows.length ? `<ul>${rows.join('')}</ul>` : '',
            groups.length ? `<p>${escapeHtml(settings)}</p>` : '',
            ...groups.map(id => `<label class="fv-ui-check"><input type="checkbox" data-fv-restore-group="${escapeHtml(id)}"><span>${escapeHtml(labels[id])}</span></label>`)
        ].join('');
        const modal = ui.openModal({ title, content, tone: 'warning', closeOnBackdrop: false,
            actions: ui.button({ label: surfaceT('common.cancel', 'Cancel'), action: 'restore-cancel' })
                + ui.button({ label: full, tone: 'danger', action: 'restore-apply' }) });
        if (!modal) throw new Error(unavailable);
        const submit = modal.footer.querySelector('[data-fv-ui-action="restore-apply"]');
        const selected = () => Array.from(modal.body.querySelectorAll('[data-fv-restore-group]:checked'), input => input.dataset.fvRestoreGroup);
        modal.body.addEventListener('change', () => {
            submit.textContent = selected().length ? partial : full;
        });
        modal.footer.querySelector('[data-fv-ui-action="restore-cancel"]').addEventListener('click', () => modal.close('cancel'));
        submit.addEventListener('click', () => modal.close('apply'));
        if (await modal.closed !== 'apply') return;
        const ids = selected();
        if (ids.some(id => !groups.includes(id))) throw new Error(unavailable);
        await apply(preview.destinationHash, ids);
    } catch (error) {
        showError('Restore failed', error);
    }
};

const restoreBackupEntry = async (type, name, reviewHash = '') => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Restore failed', error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Restore ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`)) {
        return;
    }
    const target = (backupsByType[resolvedType] || []).find(backup => backup.name === name);
    const reviewedHash = target?.reviewHash;
    if (!reviewedHash || (reviewHash && reviewHash !== reviewedHash)) {
        showError('Restore failed', 'The selected backup changed. Refresh and try again.');
        return;
    }
    return reviewBackupRestore(resolvedType, { ...target }, false, async (destinationHash, groups) => {
        await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} backup restore`, async () => {
            let restore;
            try {
                restore = await restoreBackupByName(resolvedType, name, true, reviewedHash, destinationHash, groups);
                if (groups.length) {
                    const refreshed = await refreshRestoredConfiguration(resolvedType, restore);
                    if (!refreshed || !restore?.verified || JSON.stringify(restore.groups) !== JSON.stringify(groups)) {
                        return showCommittedRestoreWarning(restore || { groups });
                    }
                    return;
                }
                if (!await refreshRestoredConfiguration(resolvedType, restore)) return showCommittedRestoreWarning(restore);
                await offerRecoveryDockerOrderRetry(restore.dockerOrderSync);
                await offerUndoAction(resolvedType, restore.backup, 'Backup restore');
            } catch (error) {
                if (restore) return showCommittedRestoreWarning(restore);
                showError('Restore failed', error);
            }
        });
    });
};

const restoreLatestBackup = async (type) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Restore failed', error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Restore latest ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`)) {
        return;
    }
    let target;
    try {
        if (!isSettingsConfigurationUnavailable(resolvedType)) await diagnosticsPrefsCoordinator?.flush?.(resolvedType);
        const { backups } = await fetchBackups(resolvedType);
        target = { ...backups.find((backup) => Number.isSafeInteger(backup?.count) && backup.count > 0) };
        if (!target?.name || !target.reviewHash) throw new Error('No non-empty backups available.');
    } catch (error) {
        showError('Restore failed', error);
        return;
    }
    return reviewBackupRestore(resolvedType, target, true, async (destinationHash) => {
        await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} latest-backup restore`, async () => {
            const progressTotal = 4;
            let progressOpen = false;
            let restore;
            const setProgress = (completed, label) => {
                updateImportApplyProgressDialog({
                    completed: Math.max(0, Math.min(progressTotal, completed)),
                    total: progressTotal,
                    label
                });
            };
            try {
                openImportApplyProgressDialog(resolvedType, progressTotal);
                progressOpen = true;
                if (!isSettingsConfigurationUnavailable(resolvedType)) {
                    setProgress(0, surfaceT("common.repair.creating-safety-backup-99eaaf", "Creating safety backup..."));
                }

                restore = await restoreLatest(resolvedType, target.name, target.reviewHash, destinationHash);
                const undoBackup = restore.backup;
                if (undoBackup?.name) setProgress(1, `Safety backup created: ${undoBackup.name}`);

                setProgress(2, 'Restored latest backup snapshot.');

                if (!await refreshRestoredConfiguration(resolvedType, restore)) {
                    closeImportApplyProgressDialog();
                    return showCommittedRestoreWarning(restore);
                }
                setProgress(3, `Refreshed ${resolvedType === 'docker' ? 'Docker' : 'VM'} folders.`);
                setProgress(progressTotal, surfaceT("common.repair.restore-complete-8f83d9", "Restore complete."));
                await new Promise((resolve) => setTimeout(resolve, 180));
                closeImportApplyProgressDialog();
                progressOpen = false;

                await offerRecoveryDockerOrderRetry(restore.dockerOrderSync);
                await offerUndoAction(resolvedType, undoBackup, 'Restore latest backup');
            } catch (error) {
                if (progressOpen) {
                    closeImportApplyProgressDialog();
                }
                if (restore) return showCommittedRestoreWarning(restore);
                showError('Restore failed', error);
            }
        });
    });
};

const downloadBackupEntry = async (type, name) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Download failed', error);
        return;
    }
    const resolvedName = String(name || '').trim();
    if (!resolvedName) {
        showError('Download failed', new Error(surfaceT("common.repair.backup-name-is-required-eefae5", "Backup name is required.")));
        return;
    }

    if (!requestClient || typeof requestClient.postBlob !== 'function') {
        showError('Download failed', new Error(surfaceT("common.repair.the-secured-download-client-is-unavailable-refresh-the-page-and-t-e1ff23", "The secured download client is unavailable. Refresh the page and try again.")));
        return;
    }
    try {
        const blob = await requestClient.postBlob('/plugins/folderview.plus/server/backup.php', {
            action: 'download_post',
            type: resolvedType,
            name: resolvedName
        }, {
            timeoutMs: 30000,
            expectJsonAttachment: true
        });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = resolvedName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        addActivityEntry(surfaceT('settings.activity.backup-download', '$1 backup download started. Check your browser downloads for the saved file.', resolvedType === 'docker' ? 'Docker' : 'VM'), 'success');
    } catch (error) {
        showError('Download failed', error);
    }
};

const deleteBackupEntry = (type, name) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError('Delete failed', error);
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Delete ${resolvedType === 'docker' ? 'Docker' : 'VM'} backup`)) {
        return;
    }
    const backupSetHash = backupSetHashByType[resolvedType];
    swal({
        title: 'Delete backup?',
        text: `Delete ${name}? This cannot be undone.`,
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Delete',
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }
        await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} backup delete`, async () => {
            try {
                const response = await deleteBackupByName(resolvedType, name, backupSetHash);
                acceptBackupDeletion(resolvedType, response);
                addActivityEntry(surfaceT('diagnostics.history.backup-deleted', 'Backup deleted'), 'success');
            } catch (error) {
                showError('Delete failed', error);
            }
        });
    });
};

const deleteAllBackupEntries = (type) => {
    let resolvedType;
    try {
        resolvedType = normalizeManagedType(type);
    } catch (error) {
        showError(surfaceT("common.repair.delete-all-backups-failed-0c0f29", "Delete all backups failed"), error);
        return;
    }
    const label = resolvedType === 'docker' ? 'Docker' : 'VM';
    const backupSetHash = backupSetHashByType[resolvedType];
    const count = Array.isArray(backupsByType[resolvedType]) ? backupsByType[resolvedType].length : 0;
    if (count < 1) {
        showError(surfaceT("common.repair.delete-all-backups-failed-0c0f29", "Delete all backups failed"), new Error(surfaceT("common.server.no-backups", "No backups available.")));
        return;
    }
    if (!ensureRuntimeConflictActionAllowed(`Delete all ${label} backups`)) {
        return;
    }
    swal({
        title: surfaceT("legacy.surface.8c3bcd3c9e28bb6f", "Delete all $1 backups?", label),
        text: surfaceT("common.counts.delete-backups", "Permanently delete $1 backup snapshots (count: $2)? This cannot be undone.", label, count),
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Continue',
        cancelButtonText: 'Cancel'
    }, (confirmed) => {
        if (!confirmed) {
            return;
        }
        swal({
            title: 'Confirm delete all',
            text: surfaceT("legacy.surface.1e98433fc8e58ec2", "Are you sure you want to delete every $1 backup snapshot?", label),
            type: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Yes, delete all',
            cancelButtonText: 'No',
            showLoaderOnConfirm: true
        }, async (secondConfirmed) => {
            if (!secondConfirmed) {
                return;
            }
            await withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} backup delete all`, async () => {
                try {
                    const response = await deleteAllBackupsForType(resolvedType, backupSetHash);
                    acceptBackupDeletion(resolvedType, response);
                    const deletedCount = Number(response.result?.deletedCount || 0);
                    const failedCount = Number(response.result?.failedCount || 0);
                    addActivityEntry(surfaceT("common.counts.backups-deleted", "Backup deletion ($1): deleted $2; failed $3.", label, deletedCount, failedCount), failedCount > 0 ? 'warning' : 'success');
                } catch (error) {
                    showError(surfaceT("common.repair.delete-all-backups-failed-0c0f29", "Delete all backups failed"), error);
                }
            });
        });
    });
};

const validateTemplateNameInput = (type, strict = false) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const raw = String($(`#${resolvedType}-template-name`).val() || '').trim();
    if (!raw) {
        const message = strict ? 'Enter a template name (3-64 characters).' : '';
        setInlineValidationHint(`${resolvedType}-template-validation`, message, strict ? 'error' : 'info');
        return { ok: !strict, value: raw, message };
    }
    if (raw.length < 3 || raw.length > 64) {
        const message = 'Template name must be between 3 and 64 characters.';
        setInlineValidationHint(`${resolvedType}-template-validation`, message, 'error');
        return { ok: false, value: raw, message };
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9 _().-]*$/.test(raw)) {
        const message = 'Use letters, numbers, spaces, and _ . ( ) - only.';
        setInlineValidationHint(`${resolvedType}-template-validation`, message, 'error');
        return { ok: false, value: raw, message };
    }
    setInlineValidationHint(`${resolvedType}-template-validation`, 'Template name looks good.', 'success');
    return { ok: true, value: raw, message: '' };
};

const createTemplateFromFolder = async (type) => {
    if (!ensureRuntimeConflictActionAllowed(`Create ${type === 'docker' ? 'Docker' : 'VM'} template`)) {
        return;
    }
    const folderId = String($(`#${type}-template-source-folder`).val() || '');
    const templateValidation = validateTemplateNameInput(type, true);
    const templateName = templateValidation.value;
    if (!folderId) {
        swal({ title: 'Error', text: 'Select a source folder first.', type: 'error' });
        return;
    }
    if (!templateValidation.ok) {
        swal({ title: 'Error', text: templateValidation.message || 'Enter a valid template name.', type: 'error' });
        return;
    }
    await withAdvancedOperationLock(type, 'templates', `${type.toUpperCase()} template create`, async () => {
        try {
            acceptTemplateMutation(type, await createTemplate(type, folderId, templateName));
            $(`#${type}-template-name`).val('');
            $(`#${type}-operations-template-search`).val('');
            selectedOperationsTemplateIdByType[type] = String(templatesByType[type][templatesByType[type].length - 1]?.id || '');
            setInlineValidationHint(`${type}-template-validation`, '', 'info');
            renderTemplateRows(type);
            renderOperationsWorkspace();
            swal({ title: 'Template saved', text: 'Template created successfully.', type: 'success' });
        } catch (error) {
            markAdvancedModuleLoadError(`${type}_templates`, error);
            showError(surfaceT("common.repair.template-create-failed-408a7a", "Template create failed"), error);
        }
    });
};

const applyTemplateToFolder = (type, templateId, selectId) => {
    if (!ensureRuntimeConflictActionAllowed(`Apply ${type === 'docker' ? 'Docker' : 'VM'} template`)) {
        return;
    }
    const folderId = String($(`#${selectId}`).val() || '');
    if (!folderId || !Object.prototype.hasOwnProperty.call(getFolderMap(type), folderId)) {
        swal({ title: 'Error', text: surfaceT('legacy.surface.c5d93c31d5193036', 'Select a target folder.'), type: 'error' });
        return;
    }
    const expectedRevision = readFolderConfigurationRevision(type);
    if (!expectedRevision) {
        swal({ title: 'Error', text: surfaceT('legacy.surface.332e7fb224979d90', 'The current folder configuration revision is unavailable.'), type: 'error' });
        return;
    }
    const targetFolderName = folderNameForId(type, folderId);
    swal({
        title: surfaceT('legacy.surface.4c184cff075e9309', 'Apply template?'),
        text: surfaceT('legacy.surface.471ab6fa269f5fa9', 'This overwrites icon/settings/actions/regex on the target folder.') + '\n' + targetFolderName,
        html: false,
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: surfaceT("common.actions.apply", "Apply"),
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }
        await withAdvancedOperationLock(type, 'templates', `${type.toUpperCase()} template apply`, async () => {
            try {
                const result = await applyTemplate(type, templateId, folderId, expectedRevision);
                await Promise.all([refreshType(type), refreshBackups(type)]);
                showActionSummaryToast({
                    title: 'Template applied',
                    message: `Updated ${targetFolderName} from saved template.`,
                    level: 'success',
                    type,
                    focusFolderId: folderId
                });
                await offerRecoveryDockerOrderRetry(result.dockerOrderSync, { title: 'Template applied' });
                await offerUndoAction(type, result.backup, 'Template apply');
            } catch (error) {
                showError(surfaceT("common.repair.template-apply-failed-e0f788", "Template apply failed"), error);
            }
        });
    });
};

const deleteTemplateEntry = (type, templateId) => {
    if (!ensureRuntimeConflictActionAllowed(`Delete ${type === 'docker' ? 'Docker' : 'VM'} template`)) {
        return;
    }
    swal({
        title: 'Delete template?',
        text: 'This cannot be undone.',
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Delete',
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }
        await withAdvancedOperationLock(type, 'templates', `${type.toUpperCase()} template delete`, async () => {
            try {
                acceptTemplateMutation(type, await deleteTemplate(type, templateId));
                renderTemplateRows(type);
                renderOperationsWorkspace();
            } catch (error) {
                markAdvancedModuleLoadError(`${type}_templates`, error);
                showError(surfaceT("common.repair.template-delete-failed-06bfa7", "Template delete failed"), error);
            }
        });
    });
};

const toggleRuleSelection = (type, ruleId, checked) => {
    const selected = selectedRuleIdsByType[type] || new Set();
    if (checked) {
        selected.add(String(ruleId || ''));
    } else {
        selected.delete(String(ruleId || ''));
    }
    selectedRuleIdsByType[type] = selected;
    renderRulesTable(type);
};

const toggleAllRuleSelections = (type, checked) => {
    const rules = prefsByType[type]?.autoRules || [];
    const selected = selectedRuleIdsByType[type] || new Set();
    const filter = normalizedFilter(filtersByType[type]?.rules);
    for (const rule of rules) {
        const haystack = `${folderNameForId(type, rule.folderId)} ${ruleDescription(rule)} ${rule.id || ''} ${getRuleKindLabel(rule)}`.toLowerCase();
        if (filter && !haystack.includes(filter)) {
            continue;
        }
        if (checked) {
            selected.add(String(rule.id || ''));
        } else {
            selected.delete(String(rule.id || ''));
        }
    }
    selectedRuleIdsByType[type] = selected;
    renderRulesTable(type);
};

const bulkRuleAction = async (type, action) => {
    const rules = prefsByType[type]?.autoRules || [];
    const selected = selectedRuleIdsByType[type] || new Set();
    const selectedIds = Array.from(selected).filter((id) => rules.some((rule) => String(rule.id) === id));
    if (!selectedIds.length) {
        swal({ title: 'Nothing selected', text: 'Select at least one rule first.', type: 'warning' });
        return;
    }

    if (action === 'export') {
        const selectedRules = rules.filter((rule) => selectedIds.includes(String(rule.id)));
        const payload = {
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            type,
            mode: 'rules',
            rules: selectedRules
        };
        downloadFile(`FolderView Plus ${type.toUpperCase()} Rules.json`, toPrettyJson(payload));
        return;
    }

    if (action === 'delete') {
        swal({
            title: 'Delete selected rules?',
            text: `Delete ${selectedIds.length} selected rule(s)?`,
            type: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Delete',
            cancelButtonText: 'Cancel',
            showLoaderOnConfirm: true
        }, async (confirmed) => {
            if (!confirmed) {
                return;
            }
            try {
                const nextRules = rules.filter((rule) => !selectedIds.includes(String(rule.id)));
                prefsByType[type] = await postPrefs(type, {
                    ...prefsByType[type],
                    autoRules: nextRules
                });
                selectedRuleIdsByType[type] = new Set();
                renderRulesTable(type);
            } catch (error) {
                showError(surfaceT("common.repair.rule-delete-failed-c92311", "Rule delete failed"), error);
            }
        });
        return;
    }

    const enabled = action === 'enable';
    try {
        const nextRules = rules.map((rule) => (
            selectedIds.includes(String(rule.id))
                ? { ...rule, enabled }
                : rule
        ));
        prefsByType[type] = await postPrefs(type, {
            ...prefsByType[type],
            autoRules: nextRules
        });
        renderRulesTable(type);
    } catch (error) {
        showError(surfaceT("common.repair.rule-bulk-update-failed-7a7db9", "Rule bulk update failed"), error);
    }
};

const rulePreviewInputSignature = (type) => utils.getMembershipSignature({
    type, folders: getFolderMap(type), rules: prefsByType[type]?.autoRules || [], infoByName: infoByType[type] || {}
});

const runRuleSimulator = async (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const pending = { clientSignature: rulePreviewInputSignature(resolvedType) };
    clearRulePreview(resolvedType);
    lastRulePreviewRowsByType[resolvedType] = pending;
    try {
        await diagnosticsPrefsCoordinator?.flush(resolvedType);
        if (lastRulePreviewRowsByType[resolvedType] !== pending) return;
        const response = await apiGetJson('/plugins/folderview.plus/server/rule_preview.php?type=' + resolvedType);
        if (lastRulePreviewRowsByType[resolvedType] !== pending) return;
        if (pending.clientSignature !== rulePreviewInputSignature(resolvedType)) {
            throw new Error(surfaceT("common.server.rules-preview-changed", "The preview changed. Run the preview again before applying."));
        }
        if (!response?.ok || !response?.preview || !Array.isArray(response.preview.rows)) throw new Error(response?.error || 'Rule preview assignment transaction failed.');
        const preview = response.preview;
        if (preview.prefsRevision != null && preview.prefsRevision !== readSettingsPrefsRevision(prefsByType[resolvedType])) {
            throw new Error(surfaceT("common.server.rules-preview-changed", "The preview changed. Run the preview again before applying."));
        }
        const rows = preview.rows;
        renderRulePreviewRows(resolvedType, rows);
        getRulesWorkspaceApi().setMaintenance(resolvedType, preview, pending.clientSignature);
        lastRulePreviewRowsByType[resolvedType] = { ...preview, rows, clientSignature: pending.clientSignature };
        await trackDiagnosticsEvent({ eventType: 'rule_simulator', type: resolvedType, details: {
            total: rows.length, assigned: rows.filter((row) => row.result === 'assigned').length,
            blocked: rows.filter((row) => row.result === 'blocked').length, unassigned: rows.filter((row) => row.result === 'unassigned').length
        } });
    } catch (error) {
        if (lastRulePreviewRowsByType[resolvedType] !== pending) return;
        clearRulePreview(resolvedType);
        showError(surfaceT("common.repair.rule-preview-assignment-failed-7eb267", "Rule preview assignment failed"), error);
    }
};

const applyRuleSimulatorAssignments = (type) => {
    const resolvedType = type === 'vm' ? 'vm' : 'docker';
    const preview = lastRulePreviewRowsByType[resolvedType];
    const assertCurrent = () => {
        if (!preview?.digest || lastRulePreviewRowsByType[resolvedType] !== preview || preview.clientSignature !== rulePreviewInputSignature(resolvedType)) {
            throw new Error(surfaceT("common.server.rules-preview-changed", "The preview changed. Run the preview again before applying."));
        }
    };
    try { assertCurrent(); } catch (error) {
        showError(surfaceT("common.repair.rule-preview-assignment-failed-7eb267", "Rule preview assignment failed"), error); return;
    }
    if (!preview.ready) {
        showError(surfaceT("common.repair.rule-preview-assignment-failed-7eb267", "Rule preview assignment failed"),
            new Error(surfaceT("common.server.rules-preview-invalid", "Correct invalid rules before applying the preview."))); return;
    }
    const targetRows = preview.rows.filter((row) => row.apply);
    if (!targetRows.length) {
        swal({ title: 'Nothing to apply', text: surfaceT("common.repair.rules-preview-no-changes", "No assignment changes are needed for this preview."), type: 'info' }); return;
    }
    const folderCount = preview.assignments.length;
    swal({
        title: 'Apply previewed assignments?',
        text: surfaceT("common.counts.assign-folders", "Items to assign: $1. Destination folders: $2. A backup will be created first.", targetRows.length, folderCount) + ' ' + surfaceT('common.repair.rules-preview-moves-manual', 'Existing manual assignments will be moved to the previewed folders.'),
        type: 'warning', showCancelButton: true, confirmButtonText: 'Apply assignments', cancelButtonText: 'Cancel', showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed || !ensureRuntimeConflictActionAllowed(`Apply ${resolvedType === 'docker' ? 'Docker' : 'VM'} rule preview assignments`)) return;
        await withAdvancedOperationLock(resolvedType, 'rule-preview-apply', `${resolvedType.toUpperCase()} rule preview assignment`, async () => {
            try {
                assertCurrent();
                const response = await apiPostJson('/plugins/folderview.plus/server/rule_preview.php', { type: resolvedType, expectedDigest: preview.digest });
                if (!response?.ok || !response?.result) throw new Error(response?.error || 'Rule preview assignment transaction failed.');
                const { assignedCount = 0, skippedInvalidCount = 0, backup } = response.result;
                lastRulePreviewRowsByType[resolvedType] = null;
                await Promise.allSettled([refreshType(resolvedType), refreshBackups(resolvedType)]);
                await runRuleSimulator(resolvedType);
                showActionSummaryToast({ title: 'Rule preview assignments complete', message: `${assignedCount} assigned | ${skippedInvalidCount} invalid | 0 failed`, level: 'success', type: resolvedType });
                addActivityEntry(surfaceT("common.repair.2-rule-preview-assignments-applied-1-91085b", "$2 rule preview assignments applied: $1.", assignedCount, resolvedType === "docker" ? "Docker" : "VM"), 'success');
                await trackDiagnosticsEvent({ eventType: 'rule_preview_apply', type: resolvedType, details: { folderCount, itemCount: targetRows.length, assignedCount, skippedInvalidCount, failedCount: 0 } });
                await offerUndoAction(resolvedType, backup, 'Rule preview assignment');
            } catch (error) {
                if (lastRulePreviewRowsByType[resolvedType] === preview) clearRulePreview(resolvedType);
                showError(surfaceT("common.repair.rule-preview-assignment-failed-7eb267", "Rule preview assignment failed"), error);
            }
        });
    });
};
const toggleTemplateSelection = (type, templateId, checked) => {
    const selected = selectedTemplateIdsByType[type] || new Set();
    if (checked) {
        selected.add(String(templateId || ''));
    } else {
        selected.delete(String(templateId || ''));
    }
    selectedTemplateIdsByType[type] = selected;
    renderTemplateRows(type);
};

const toggleAllTemplateSelections = (type, checked) => {
    const templates = templatesByType[type] || [];
    const selected = selectedTemplateIdsByType[type] || new Set();
    const filter = normalizedFilter(filtersByType[type]?.templates);
    for (const template of templates) {
        const templateId = String(template.id || '');
        const haystack = `${String(template.name || '')} ${templateId}`.toLowerCase();
        if (filter && !haystack.includes(filter)) {
            continue;
        }
        if (checked) {
            selected.add(templateId);
        } else {
            selected.delete(templateId);
        }
    }
    selectedTemplateIdsByType[type] = selected;
    renderTemplateRows(type);
};

const bulkTemplateAction = (type, action) => {
    const templates = templatesByType[type] || [];
    const selected = selectedTemplateIdsByType[type] || new Set();
    const selectedTemplates = templates.filter((template) => selected.has(String(template.id || '')));
    if (!selectedTemplates.length) {
        swal({ title: 'Nothing selected', text: 'Select at least one template first.', type: 'warning' });
        return;
    }

    if (action === 'export') {
        const payload = {
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            type,
            mode: 'templates',
            templates: selectedTemplates
        };
        downloadFile(`FolderView Plus ${type.toUpperCase()} Templates.json`, toPrettyJson(payload));
        return;
    }

    swal({
        title: 'Delete selected templates?',
        text: `Delete ${selectedTemplates.length} selected template(s)?`,
        type: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Delete',
        cancelButtonText: 'Cancel',
        showLoaderOnConfirm: true
    }, async (confirmed) => {
        if (!confirmed) {
            return;
        }
        await withAdvancedOperationLock(type, 'templates', `${type.toUpperCase()} template bulk delete`, async () => {
            try {
                let nextTemplates = templates;
                for (const template of selectedTemplates) {
                    nextTemplates = await deleteTemplate(type, String(template.id || ''));
                }
                acceptTemplateMutation(type, nextTemplates);
                selectedTemplateIdsByType[type] = new Set();
                renderTemplateRows(type);
            } catch (error) {
                markAdvancedModuleLoadError(`${type}_templates`, error);
                showError(surfaceT("common.repair.template-bulk-delete-failed-23b335", "Template bulk delete failed"), error);
            }
        });
    });
};

const updateTools = window.FolderViewPlusUpdateTools || null;
const setPluginUpdateIndicator = (response = null) => {
    const updateLink = document.getElementById('fv-plugin-update-link');
    if (!updateLink) {
        return false;
    }
    const updateAvailable = response?.ok === true && response?.updateAvailable === true;
    updateLink.hidden = !updateAvailable;
    return updateAvailable;
};
const refreshPluginUpdateIndicator = async () => {
    try {
        const response = await apiGetJson('/plugins/folderview.plus/server/update_check.php');
        setPluginUpdateIndicator(response);
        return response;
    } catch (_error) {
        // Update availability is informational and must not interrupt Settings.
        setPluginUpdateIndicator(null);
        return null;
    }
};
const settingsSupportActions = settingsActionSupportModule.createSupportActions({
    window,
    $,
    utils,
    ui: window.FolderViewPlusUI,
    swal,
    withAdvancedOperationLock,
    runScheduledBackup,
    refreshType,
    refreshBackups,
    getFolderMap,
    prefsByType,
    infoByType,
    toPrettyJson,
    trackDiagnosticsEvent,
    apiGetJson,
    setUpdateStatus,
    setRollbackStatus,
    showError,
    updateTools,
    globalRollbackApi,
    offerRecoveryDockerOrderRetry,
    refreshThemeWorkspace: () => getThemeWorkspaceApi().readWorkspace(),
    refreshAll,
    downloadType,
    importType,
    clearType
});
const {
    runScheduledBackupNow,
    runConflictInspector,
    checkForUpdatesNow,
    createRollbackCheckpoint,
    rollbackLatestCheckpoint,
    fileManager,
    downloadDocker,
    downloadVm,
    importDocker,
    importVm,
    clearDocker,
    clearVm
} = settingsSupportActions;
settingsActionSupportModule.registerActions(window, {
    downloadDocker,
    downloadVm,
    importDocker,
    importVm,
    clearDocker,
    clearVm,
    fileManager,
    createRollbackCheckpoint,
    rollbackLatestCheckpoint,
    changeSortMode,
    changeBadgePref,
    changeVisibilityPref,
    changeStatusPref,
    changeRuntimePref,
    changeDashboardPref,
    changeHealthPref,
    saveCurrentFolderOrderAsManual,
    changeBackupSchedulePref,
    changeActiveBackupSchedulePref,
    setFilterQuery,
    filterActiveRecoveryBackups,
    setRecoveryWorkspaceType,
    getActiveRecoveryWorkspaceType,
    setOperationsWorkspaceType,
    setRulesWorkspaceType,
    addAutoRule,
    toggleAutoRule,
    deleteAutoRule,
    moveAutoRule,
    toggleRuleSelection,
    toggleAllRuleSelections,
    bulkRuleAction,
    runRuleSimulator,
    applyRuleSimulatorAssignments,
    scanSmartRuleSuggestions,
    saveSelectedSmartRuleSuggestions,
    toggleRuleKindFields,
    testAutoRule,
    assignSelectedItems,
    retryFailedBulkItems,
    filterBulkItems,
    bulkItemSelectionAction,
    updateBulkSelectedCount,
    createManualBackup,
    createActiveRecoveryBackup,
    refreshBackups,
    refreshTemplates,
    runScheduledBackupNow,
    runActiveRecoveryScheduler,
    restoreLatestBackup,
    restoreLatestActiveRecoveryBackup,
    selectActiveRecoveryBackup,
    toggleAllRecoverySnapshots,
    toggleRecoveryDisclosure,
    restoreSelectedActiveRecoveryBackup,
    downloadSelectedActiveRecoveryBackup,
    deleteSelectedActiveRecoveryBackup,
    deleteAllActiveRecoveryBackups,
    compareBackupSnapshots,
    compareActiveRecoverySnapshots,
    openActiveRecoverySnapshotCompare,
    restoreBackupEntry,
    downloadBackupEntry,
    deleteBackupEntry,
    deleteAllBackupEntries,
    previewFolderRuntimeAction,
    applyFolderRuntimeAction,
    invalidateFolderRuntimePreview,
    refreshChangeHistory,
    undoLatestChange,
    undoActiveRecoveryChange,
    createTemplateFromFolder,
    selectOperationsTemplate,
    exportTemplateEntry,
    applyTemplateToFolder,
    deleteTemplateEntry,
    toggleTemplateSelection,
    toggleAllTemplateSelections,
    bulkTemplateAction,
    runDiagnostics,
    runThemeDiagnostics,
    runThemeSelfHeal,
    repairDiagnostics,
    exportDiagnostics,
    exportSupportBundle,
    runConflictInspector,
    checkForUpdatesNow,
    moveFolderRow,
    moveFolderRowBesideSibling,
    moveFolderToRootQuick,
    openFolderTreeMoveDialog,
    applyTreeMoveUndo,
    applyTreeMoveRedo,
    toggleFolderTreeCollapse,
    expandAllFolderTrees,
    collapseAllFolderTrees,
    toggleMobileTreeReorderMode,
    setFolderBranchCollapse,
    setFolderBranchPinned,
    exportFolderBranch,
    importFolderBranch,
    runTreeIntegrityCheck,
    handleFolderRowKeydown,
    toggleFolderPin,
    toggleDockerUpdatesFilter,
    toggleHealthSeverityFilter,
    toggleStatusFilter,
    clearFolderTableFilters,
    setQuickFolderFilter,
    changeColumnVisibility,
    changeSettingsTableColumnWidthPreset,
    applySettingsTablePreset,
    resetSettingsTableColumns,
    showFolderHealthBreakdown,
    openSettingsFolderEditor,
    openFolderRowQuickActions,
    quickCreateStarterFolder,
    openFolderCreation,
    quickCreateStarterTemplates,
    applyRuleTestSample,
    clearActivityFeed,
    refreshPerformanceDiagnostics: renderPerformanceDiagnostics,
    importThemeWorkspaceGithub,
    scanThemeWorkspaceGithub,
    activateThemeWorkspaceTheme,
    deactivateThemeWorkspaceTheme,
    deleteThemeWorkspaceTheme,
    updateThemeWorkspaceTheme,
    saveThemeWorkspaceCustomize,
    checkThemeWorkspaceUpdates,
    resetThemeWorkspaceTokens,
    saveFolderDefaultsFromSelection,
    applySavedFolderDefaultsToAll,
    clearFolderDefaults,
    updateDockerStartOrderMode,
    updateDockerStartOrderRemaining,
    updateDockerStartOrderWait,
    toggleDockerStartOrderAutostart,
    addDockerStartOrderBatch,
    updateDockerStartOrderBatch,
    moveDockerStartOrderBatch,
    removeDockerStartOrderBatch,
    addDockerStartOrderItem,
    moveDockerStartOrderItem,
    removeDockerStartOrderItem,
    refreshDockerStartOrderPreview,
    syncDockerStartOrderNow,
    reviewDockerAutostartCleanup,
    runQuickSetupWizard,
    setSettingsMode,
    exportEnvironmentSnapshot,
    importEnvironmentSnapshot,
}, { owner: 'settings' });

if (window.FolderViewPlusUI?.registerAction) {
    window.FolderViewPlusUI.registerAction('diagnostics-run', () => runDiagnostics());
    window.FolderViewPlusUI.registerAction('diagnostics-retest-performance', () => retestPerformanceDiagnostics());
    window.FolderViewPlusUI.registerAction('diagnostics-export-bundle', () => exportSupportBundle());
}

(async () => {
    try {
        await withFatalBannerPhase({
            phase: 'bootstrap-state',
            step: 'Restored local settings UI state',
            action: 'Restore local Settings UI state',
            category: 'bootstrap-state'
        }, async () => {
            settingsUiState.mode = readSettingsStorage(UI_MODE_STORAGE_KEY) === 'advanced' ? 'advanced' : 'basic';
            activeOperationsWorkspaceType = normalizeOperationsWorkspaceType(readSettingsStorage(OPERATIONS_WORKSPACE_STORAGE_KEY) || 'docker');
            activeRulesWorkspaceType = normalizeRulesWorkspaceType(readSettingsStorage(RULES_WORKSPACE_STORAGE_KEY) || 'docker');
            activeRecoveryWorkspaceType = normalizeRecoveryWorkspaceType(readSettingsStorage(RECOVERY_WORKSPACE_STORAGE_KEY) || 'docker');
            setAdvancedTab(readSettingsStorage(ADVANCED_TAB_STORAGE_KEY) || 'operations', false);
            settingsUiState.searchAllAdvanced = readSettingsStorage(SEARCH_ALL_ADVANCED_STORAGE_KEY) === '1';
            settingsUiState.activeSectionKey = readSettingsStorage(ADVANCED_SECTION_STORAGE_KEY);
            removeSettingsStorage('fv.settings.advancedExpanded.v2');
            removeSettingsStorage('fv.settings.advancedKnown.v1');
            restoreTableUiState();
            applySettingsLaunchOverrides({ persist: false });
        });
        await withFatalBannerPhase({
            phase: 'bootstrap-ui',
            step: 'Initialized settings controls',
            action: 'Initialize Settings controls',
            category: 'render-failed'
        }, async () => {
            initSettingsControls();
            initOverflowGuard();
            initCompactMobileLayoutGuard();
            initThemeAwareSettingsReflow();
            getThemeWorkspaceApi().bindEvents();
            renderPerformanceDiagnostics();
        });
        const pluginVersionPromise = fetchPluginVersion();
        let showUpdateNotesAfterReady = false;
        let bootstrapDegradedReasons = [];
        try {
            setFatalBannerPhase('bootstrap-data');
            recordFatalBannerAction('Start Settings core bootstrap');
            markFatalBannerStep('Starting Settings core bootstrap');
            const result = await refreshCoreData({ initialBootstrap: true });
            bootstrapDegradedReasons = Array.isArray(result?.degradedReasons) ? result.degradedReasons : [];
            if (bootstrapDegradedReasons.length > 0) {
                markSettingsBootstrapState({
                    degraded: true,
                    lastPhase: 'bootstrap-data',
                    lastAction: 'Settings bootstrap loaded with degraded data',
                    lastStep: 'Settings bootstrap degraded'
                });
                reportFatalBannerDegradedState(new Error('Some Settings data could not be loaded during bootstrap.'), {
                    context: 'Settings',
                    hostSelector: '#fv-settings-root',
                    title: 'Settings loaded in degraded mode',
                    message: 'FolderView Plus kept the Settings page open, but some data or advanced modules failed to load.',
                    code: 'FVPLUS-SET-BOOT-003',
                    phase: 'bootstrap-data',
                    category: 'degraded-mode',
                    detailLabel: 'Affected areas',
                    details: bootstrapDegradedReasons
                });
            }
        } catch (error) {
            // Keep initial settings sections visible on first-load API hiccups.
            refreshSettingsUx();
            revealSettingsBootstrapSurface();
            markSettingsBootstrapState({
                degraded: true,
                lastPhase: 'bootstrap-data',
                lastAction: 'Initial Settings data load failed',
                lastStep: 'Settings page kept visible after data load failure'
            });
            showError(surfaceT("common.repair.initial-data-load-failed-dbf943", "Initial data load failed"), error);
        }
        await withFatalBannerPhase({
            phase: 'finalize',
            action: 'Finalize Settings bootstrap',
            category: 'render-failed'
        }, async () => {
            const storedMode = readSettingsStorage(UI_MODE_STORAGE_KEY);
            const hasLocalModePreference = storedMode === 'advanced' || storedMode === 'basic';
            const serverMode = getServerSettingsMode();
            if (!hasLocalModePreference && serverMode && !settingsLaunchOverrides?.mode) {
                settingsUiState.mode = serverMode;
            }
            if (!settingsUiState.sections.length) refreshSettingsUx();
            captureSettingsBaseline();
            if (settingsUiState.mode) {
                setSettingsMode(settingsUiState.mode);
            }
            // Config-only Docker and VM data is painted and the saved mode/tab
            // has been applied. Runtime discovery continues independently.
            revealSettingsBootstrapSurface();
            if (settingsLaunchOverrides?.sectionKey) {
                window.requestAnimationFrame(() => {
                    scrollToSectionKey(settingsLaunchOverrides.sectionKey);
                });
            }
            if (hasLocalModePreference && serverMode && serverMode !== settingsUiState.mode) {
                void persistSetupPrefsToServer({ mode: settingsUiState.mode });
            }
            const canOfferWizard = !['docker', 'vm'].some(isSettingsConfigurationUnavailable);
            if (canOfferWizard && isWizardCompletedServerSide()) {
                markSetupAssistantCompletedLocal();
            } else if (canOfferWizard && hasExistingPluginData()) {
                markSetupAssistantCompletedLocal();
                await persistSetupPrefsToServer({
                    mode: settingsUiState.mode,
                    completed: true
                });
            }
            const shouldRunWizard = canOfferWizard && !isWizardCompletedServerSide() && !isSetupAssistantCompletedLocal();
            if (shouldRunWizard) {
                runQuickSetupWizard(false, { source: 'auto-first-run' });
            } else {
                showUpdateNotesAfterReady = true;
            }
            syncRuntimeConflictResolutionBanner();
        });
        settingsUiState.initialized = true;
        window.FolderViewPlusDiagnostics?.initialize?.();
        revealSettingsBootstrapSurface();
        void refreshPluginUpdateIndicator();
        hydrateActiveDiagnosticsPreview();
        const currentBootstrapState = window.FolderViewPlusSettingsBootstrapState || {};
        if (bootstrapDegradedReasons.length <= 0 && currentBootstrapState.degraded !== true) {
            clearFatalBannerResolvedState();
        }
        setFatalBannerPhase('ready');
        recordFatalBannerAction('Settings bootstrap completed');
        markFatalBannerStep('Settings bootstrap completed');
        const settingsSurfaceVisible = recoverBlankSettingsSurface('ready');
        if (settingsSurfaceVisible) {
            scheduleBlankSettingsRecoveryChecks();
        }
        markSettingsBootstrapState({
            ready: settingsSurfaceVisible,
            failed: !settingsSurfaceVisible,
            lastPhase: settingsSurfaceVisible ? 'ready' : 'blank-recovery',
            lastAction: settingsSurfaceVisible ? 'Settings bootstrap completed' : 'Settings bootstrap completed without visible content',
            lastStep: settingsSurfaceVisible ? 'Settings bootstrap completed' : 'Settings surface stayed blank'
        });
        void getThemeWorkspaceApi().readWorkspace()
            .then(() => {
                if (settingsUiState.mode === 'advanced' && ['themes', 'appearance'].includes(settingsUiState.advancedTab)) {
                    scheduleActiveAdvancedSecondarySurfaces({ immediate: true });
                }
            })
            .catch(() => {
                // Theme workspace data is optional and must not hold the core settings surface open.
            });
        if (showUpdateNotesAfterReady) {
            void pluginVersionPromise
                .then(() => maybeShowUpdateNotesPanel())
                .catch(() => {
                    // Update notes are informational and must not delay Settings readiness.
                });
        }
    } catch (error) {
        revealSettingsBootstrapSurface();
        try {
            refreshSettingsUx();
        } catch (_ignored) {
            // Best effort only; do not shadow the original initialization error.
        }
        markSettingsBootstrapState({
            failed: true,
            lastPhase: error?.fvplusPhase || 'bootstrap',
            lastAction: error?.fvplusAction || 'Settings bootstrap failed',
            lastStep: 'Settings bootstrap failed'
        });
        if (fatalBanner && typeof fatalBanner.reportFatalError === 'function') {
            fatalBanner.reportFatalError(error, {
                context: 'Settings',
                hostSelector: '#fv-settings-root',
                code: 'FVPLUS-SET-BOOT-002',
                phase: error?.fvplusPhase || 'bootstrap',
                category: error?.fvplusCategory || inferFatalBannerCategory(error, 'runtime-failed')
            });
        }
        showError(surfaceT("common.repair.initialization-failed-8dc5f7", "Initialization failed"), error);
    } finally {
        const release = releaseInitialSettingsHydration;
        releaseInitialSettingsHydration = null;
        const state = window.FolderViewPlusSettingsBootstrapState;
        release?.(state?.ready === true && state.failed !== true);
    }
})();
