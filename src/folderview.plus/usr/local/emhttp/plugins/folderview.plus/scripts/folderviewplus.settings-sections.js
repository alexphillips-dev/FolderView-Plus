/* Advanced settings section registry extracted from folderviewplus.js. */
(() => {
const ADVANCED_TAB_STORAGE_KEY = 'fv.settings.advancedTab.v1';
const ADVANCED_SECTION_STORAGE_KEY = 'fv.settings.advancedSection.v1';
const SEARCH_ALL_ADVANCED_STORAGE_KEY = 'fv.settings.searchAllAdvanced.v1';
const ADVANCED_SECTION_KEYS = new Set([
    'themes',
    'theme-workspace',
    'auto-assignment',
    'bulk-assignment',
    'runtime-actions',
    'docker-start-order',
    'backups',
    'logs',
    'diagnostics',
    'conflict-inspector'
]);
const ADVANCED_GROUPS = ['automation', 'rules', 'recovery', 'operations', 'startup', 'themes', 'appearance', 'diagnostics', 'logs'];
const translate = (key, fallback) => window.FolderViewPlusI18n?.t?.(key, fallback) || fallback;
const ADVANCED_GROUP_LABELS = {
    get automation() { return translate("settings.navigation.bulk-assignment", "Bulk assignment"); },
    get rules() { return translate("settings.navigation.rules", "Rules"); },
    get recovery() { return translate("settings.navigation.recovery", "Recovery"); },
    get operations() { return translate("settings.navigation.operations", "Operations"); },
    get startup() { return translate("settings.navigation.docker-start-order", "Docker start order"); },
    get themes() { return translate("settings.navigation.themes", "Themes"); },
    get appearance() { return translate("settings.navigation.appearance", "Appearance"); },
    get diagnostics() { return translate("diagnostics.title", "Diagnostics"); },
    get logs() { return translate('logs', 'Logs'); }
};
const SECTION_APPLY_BEHAVIOR = Object.freeze({
    customizations: 'instant',
    docker: 'instant',
    vms: 'instant',
    themes: 'instant',
    'theme-workspace': 'instant',
    'auto-assignment': 'instant',
    'conflict-inspector': 'instant',
    'bulk-assignment': 'instant',
    'runtime-actions': 'instant',
    'docker-start-order': 'instant',
    backups: 'instant',
    logs: 'instant',
    diagnostics: 'instant'
});
const ADVANCED_GROUP_BY_SECTION = {
    themes: 'themes',
    'theme-workspace': 'appearance',
    'auto-assignment': 'rules',
    'bulk-assignment': 'automation',
    'conflict-inspector': 'rules',
    'backups': 'recovery',
    'runtime-actions': 'operations',
    'docker-start-order': 'startup',
    logs: 'logs',
    'diagnostics': 'diagnostics'
};
const ADVANCED_MODULE_STALE_MS = 1000 * 60 * 2;
const ADVANCED_MODULE_KEYS = Object.freeze([
    'docker_backups',
    'vm_backups',
    'docker_templates',
    'vm_templates',
    'change_history'
]);
const ADVANCED_MODULE_KEYS_BY_TAB = Object.freeze({
    automation: Object.freeze([]),
    rules: Object.freeze([]),
    recovery: Object.freeze(['docker_backups', 'vm_backups']),
    operations: Object.freeze(['docker_templates', 'vm_templates']),
    startup: Object.freeze([]),
    themes: Object.freeze([]),
    appearance: Object.freeze([]),
    diagnostics: Object.freeze(['change_history']),
    logs: Object.freeze(['change_history'])
});
const BASIC_WORKSPACE_SECTION_KEYS = new Set(['docker', 'vms']);
const SETTINGS_SEARCH_ALIASES_BY_SECTION = Object.freeze({
    docker: Object.freeze([
        'docker dashboard preview',
        'advanced popup',
        'webui console logs',
        'hide status',
        'preview status',
        'only icon status',
        'folder field size',
        'name overflow',
        'dashboard overlap',
        'folder defaults',
        'lazy preview'
    ]),
    vms: Object.freeze([
        'vm dashboard preview',
        'hide status',
        'preview status',
        'only icon status',
        'folder field size',
        'name overflow',
        'folder defaults',
        'lazy preview'
    ]),
    'bulk-assignment': Object.freeze([
        'batch update',
        'apply update',
        'bulk update containers',
        'updating folder containers',
        'preview changes'
    ]),
    'runtime-actions': Object.freeze([
        'runtime actions',
        'bulk start stop restart pause resume'
    ]),
    'docker-start-order': Object.freeze([
        'docker start order',
        'docker startup order',
        'boot order',
        'autostart order',
        'startup batches',
        'container start sequence'
    ]),
    diagnostics: Object.freeze([
        'support bundle',
        'issue report',
        'health check',
        'copy diagnostics'
    ]),
    themes: Object.freeze(['host theme', 'Aurora', 'import theme', 'GitHub', 'managed themes', 'theme updates']),
    'theme-workspace': Object.freeze([
        'theme fallback',
        'custom css',
        'high contrast',
        'safe palette'
    ])
});

const createAdvancedCoordinator = ({ settingsUiState, normalizeAdvancedGroup, loaders,
    setAdvancedModuleStatus, renderActiveAdvancedSecondarySurfaces }) => {
    let pendingActiveAdvancedSurfaceFrame = null;
    const modules = new Map(ADVANCED_MODULE_KEYS.map(key => [key, {
        loaded: false, pending: null, lastLoadedAt: 0, lastErrorAt: 0, lastErrorMessage: ''
    }]));
    const getAdvancedModuleLoadEntry = key => modules.get(key);

    const normalizeAdvancedModuleKeys = (modulesInput = null) => {
        if (!Array.isArray(modulesInput)) {
            return [];
        }
        const deduped = new Set();
        for (const key of modulesInput) {
            const normalized = String(key || '').trim().toLowerCase();
            if (!normalized || !ADVANCED_MODULE_KEYS.includes(normalized)) {
                continue;
            }
            deduped.add(normalized);
        }
        return Array.from(deduped);
    };

    const getAdvancedModulesForTab = (tab, includeSearchAll = false) => {
        if (includeSearchAll) {
            return [...ADVANCED_MODULE_KEYS];
        }
        const group = normalizeAdvancedGroup(tab);
        return [...(ADVANCED_MODULE_KEYS_BY_TAB[group] || [])];
    };

    const getRequestedAdvancedModuleKeys = ({
        force = false,
        explicitModules = null,
        tab = null,
        includeSearchAll = false
    } = {}) => {
        const normalizedExplicit = normalizeAdvancedModuleKeys(explicitModules);
        if (normalizedExplicit.length > 0) {
            return normalizedExplicit;
        }
        if (force === true) {
            return [...ADVANCED_MODULE_KEYS];
        }
        if (settingsUiState.mode !== 'advanced') {
            return [];
        }
        const targetTab = tab === null ? settingsUiState.advancedTab : tab;
        return getAdvancedModulesForTab(targetTab, includeSearchAll);
    };

    const markAdvancedModuleLoadSuccess = (moduleKey) => {
        const state = getAdvancedModuleLoadEntry(moduleKey);
        if (!state) {
            return;
        }
        state.loaded = true;
        state.lastLoadedAt = Date.now();
        state.lastErrorAt = 0;
        state.lastErrorMessage = '';
        setAdvancedModuleStatus(moduleKey, 'idle', '');
    };

    const markAdvancedModuleLoadError = (moduleKey, error) => {
        const state = getAdvancedModuleLoadEntry(moduleKey);
        if (!state) {
            return;
        }
        const message = error?.message || String(error || 'Unknown error');
        state.loaded = false;
        state.lastErrorAt = Date.now();
        state.lastErrorMessage = message;
        setAdvancedModuleStatus(moduleKey, 'error', message);
    };

    const isAdvancedModuleStale = (moduleKey, force = false) => {
        if (force === true) {
            return true;
        }
        const state = getAdvancedModuleLoadEntry(moduleKey);
        if (!state || state.loaded !== true) {
            return true;
        }
        const age = Date.now() - Number(state.lastLoadedAt || 0);
        return !Number.isFinite(age) || age >= ADVANCED_MODULE_STALE_MS;
    };

    const scheduleActiveAdvancedSecondarySurfaces = ({ immediate = false } = {}) => {
        if (immediate) {
            if (pendingActiveAdvancedSurfaceFrame !== null) {
                window.cancelAnimationFrame(pendingActiveAdvancedSurfaceFrame);
                pendingActiveAdvancedSurfaceFrame = null;
            }
            renderActiveAdvancedSecondarySurfaces();
            return;
        }
        if (pendingActiveAdvancedSurfaceFrame !== null) {
            return;
        }
        pendingActiveAdvancedSurfaceFrame = window.requestAnimationFrame(() => {
            pendingActiveAdvancedSurfaceFrame = null;
            renderActiveAdvancedSecondarySurfaces();
        });
    };

    const ensureAdvancedDataLoaded = async (options = {}) => {
        const resolvedOptions = options && typeof options === 'object' ? options : {};
        const force = resolvedOptions.force === true;
        const requestedModules = getRequestedAdvancedModuleKeys({
            force,
            explicitModules: resolvedOptions.modules,
            tab: resolvedOptions.tab ?? null,
            includeSearchAll: resolvedOptions.includeSearchAll === true
                || (settingsUiState.searchAllAdvanced === true && Boolean(settingsUiState.query))
        });
        if (requestedModules.length <= 0) {
            return [];
        }
        const quiet = resolvedOptions.quiet !== false;

        let refreshed = false;
        const runModuleRefresh = async (moduleKey) => {
            const state = getAdvancedModuleLoadEntry(moduleKey);
            if (!state) {
                return;
            }
            if (state.pending && !force) return state.pending;
            if (!isAdvancedModuleStale(moduleKey, force === true)) return;
            refreshed = true;
            // A pre-restore read cannot satisfy a forced post-commit refresh.
            // Serialize it with the old request even if that request failed.
            const load = () => loaders[moduleKey]({ quiet });
            const request = Promise.resolve(state.pending).then(load, load);
            state.pending = request;
            try {
                return await request;
            } finally {
                if (state.pending === request) state.pending = null;
            }
        };

        const results = await Promise.allSettled(requestedModules.map((moduleKey) => runModuleRefresh(moduleKey)));
        if (refreshed) scheduleActiveAdvancedSecondarySurfaces({ immediate: settingsUiState.initialized !== true });
        return results.flatMap((result, index) => {
            const moduleKey = requestedModules[index];
            if (result.status === 'rejected') {
                return [`${moduleKey} failed to load`];
            }
            if (result.value === false) {
                return [`${moduleKey} returned an incomplete result`];
            }
            return [];
        });
    };

    return { ensureAdvancedDataLoaded, scheduleActiveAdvancedSecondarySurfaces,
        markAdvancedModuleLoadSuccess, markAdvancedModuleLoadError };
};

Object.assign(window, {
    ADVANCED_TAB_STORAGE_KEY,
    ADVANCED_SECTION_STORAGE_KEY,
    SEARCH_ALL_ADVANCED_STORAGE_KEY,
    ADVANCED_SECTION_KEYS,
    ADVANCED_GROUPS,
    ADVANCED_GROUP_LABELS,
    SECTION_APPLY_BEHAVIOR,
    ADVANCED_GROUP_BY_SECTION,
    ADVANCED_MODULE_STALE_MS,
    ADVANCED_MODULE_KEYS,
    ADVANCED_MODULE_KEYS_BY_TAB,
    BASIC_WORKSPACE_SECTION_KEYS,
    SETTINGS_SEARCH_ALIASES_BY_SECTION
});

window.FolderViewPlusSettingsSections = Object.freeze({
    createAdvancedCoordinator,
    ADVANCED_TAB_STORAGE_KEY,
    ADVANCED_SECTION_STORAGE_KEY,
    SEARCH_ALL_ADVANCED_STORAGE_KEY,
    ADVANCED_SECTION_KEYS,
    ADVANCED_GROUPS,
    ADVANCED_GROUP_LABELS,
    SECTION_APPLY_BEHAVIOR,
    ADVANCED_GROUP_BY_SECTION,
    ADVANCED_MODULE_STALE_MS,
    ADVANCED_MODULE_KEYS,
    ADVANCED_MODULE_KEYS_BY_TAB,
    BASIC_WORKSPACE_SECTION_KEYS,
    SETTINGS_SEARCH_ALIASES_BY_SECTION
});
window.FolderViewPlusSettingsSectionsModuleLoaded = true;
})();
