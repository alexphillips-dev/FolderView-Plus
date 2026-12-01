(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(root);
        return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.runtimeMenuDiagnostics = factory(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function(defaultWindow) {
    'use strict';

    const STORAGE_KEY = 'fv.support.bundle.runtime.menus.v1';
    const TTL_MS = 30 * 60 * 1000;
    const DOCKER_MENU_SOURCES = ['native-row', 'native-preview', 'plugin-preview'];
    const FOLDER_MENU_OUTCOMES = ['visible', 'trigger-missing', 'menu-missing', 'menu-hidden', 'unknown'];
    let nativePreviewMenu = false;
    let memory = [];

    const observedBoolean = (value) => typeof value === 'boolean' ? value : null;
    const normalizeMenuAction = (value, now) => {
        const { surface, source } = value || {};
        const folderRow = source === 'folder-row' && (surface === 'docker' || surface === 'vm');
        if (!folderRow && !(surface === 'docker' && DOCKER_MENU_SOURCES.includes(source))) return null;
        const time = typeof value.capturedAt === 'string' ? Date.parse(value.capturedAt) : NaN;
        if (!Number.isFinite(time) || time < now - TTL_MS || time > now + 1000) return null;
        const common = { surface, source, capturedAt: new Date(time).toISOString() };
        if (folderRow) return {
            ...common,
            outcome: FOLDER_MENU_OUTCOMES.includes(value.outcome) ? value.outcome : 'unknown',
            triggerResolved: observedBoolean(value.triggerResolved),
            menuCreated: observedBoolean(value.menuCreated),
            menuVisible: observedBoolean(value.menuVisible)
        };
        return {
            ...common,
            nativeTemplatePresent: observedBoolean(value.nativeTemplatePresent),
            pluginTemplatePresent: observedBoolean(value.pluginTemplatePresent),
            editOffered: observedBoolean(value.editOffered)
        };
    };

    const normalizeMenuActions = (actions, now = Date.now()) => {
        const latest = new Map();
        for (const candidate of Array.isArray(actions) ? actions.slice(-10) : []) {
            const action = normalizeMenuAction(candidate, now);
            if (!action) continue;
            const key = action.surface + ':' + action.source;
            if (!latest.has(key) || latest.get(key).capturedAt <= action.capturedAt) latest.set(key, action);
        }
        return [...latest.values()];
    };

    const read = ({ window: win = defaultWindow, now = Date.now } = {}) => {
        let saved = null;
        try {
            const text = win?.localStorage?.getItem(STORAGE_KEY);
            if (text && text.length <= 8192) saved = JSON.parse(text);
        } catch (_error) { /* Keep current-page evidence when browser storage is blocked. */ }
        const time = now();
        return normalizeMenuActions([...normalizeMenuActions(saved, time), ...memory], time);
    };

    const recordMenuAction = (action, { window: win = defaultWindow, now = Date.now } = {}) => {
        const time = now();
        const entry = normalizeMenuAction({ ...action, capturedAt: new Date(time).toISOString() }, time);
        if (!entry) return null;
        memory = normalizeMenuActions([...read({ window: win, now: () => time }), entry], time);
        try {
            if (win?.localStorage) {
                win.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
                memory = [];
            }
        } catch (_error) { /* Recording must not affect the menu action. */ }
        return entry;
    };

    const withNativePreviewMenu = (dispatch) => {
        const previous = nativePreviewMenu;
        nativePreviewMenu = true;
        try { return dispatch(); } finally { nativePreviewMenu = previous; }
    };

    const dockerTemplatePresent = (entry) => {
        if (!Object.hasOwn(entry?.info || {}, 'template')) return null;
        const path = entry.info.template?.path;
        return typeof path === 'string' && path.trim() !== '';
    };

    const recordDockerPreviewEdit = (tooltip, entry) => recordMenuAction({
        surface: 'docker', source: 'plugin-preview', pluginTemplatePresent: dockerTemplatePresent(entry),
        editOffered: Boolean(tooltip?.querySelector?.('[data-action="edit"]'))
    });

    return Object.freeze({
        STORAGE_KEY, TTL_MS, read, normalizeMenuActions, recordMenuAction, withNativePreviewMenu,
        nativeDockerMenuSource: () => nativePreviewMenu ? 'native-preview' : 'native-row',
        dockerTemplatePresent, recordDockerPreviewEdit
    });
}));
