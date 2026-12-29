import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const repoRoot = path.resolve(process.cwd());
const settingsScriptPaths = [
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.runtime-parity.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-metadata.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-sections.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-search.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-table.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.setup-assistant.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.smart-detect-config.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.starter-templates.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.support-bundle-preview.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.download-diagnostics.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.support-bundle-browser.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.support-bundle-telemetry.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view-model.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-actions.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.activity-diagnostics.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.folder-editor.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-health.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-workspaces.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.bulk-assignment.shared.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.bulk-assignment.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.runtime-actions.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-tree.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.actions-support.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.js'
].map((relativePath) => path.join(repoRoot, relativePath));
const settingsSectionsScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-sections.js'),
    'utf8'
);
const script = settingsScriptPaths.map((scriptPath) => fs.readFileSync(scriptPath, 'utf8')).join('\n');

const settingsFunctions = names => names.map(name => {
    const source = fs.readFileSync(settingsScriptPaths.at(-1), 'utf8');
    const start = source.indexOf('const ' + name + ' = ');
    const end = source.indexOf('\n};', start);
    assert.ok(start >= 0 && end > start, name);
    return source.slice(start, end + 3);
}).join('\n');

test('advanced tab renders settle and concurrent callers share incomplete results', async () => {
    const code = settingsFunctions(['setAdvancedTab', 'syncSectionJumpOptions', 'refreshSettingsUx',
        'renderActiveAdvancedSecondarySurfaces', 'shouldRefreshSecondaryAdvancedGroup']);
    for (const tab of ['operations', 'recovery', 'diagnostics', 'logs']) {
        const noop = () => {};
        const frames = [];
        const section = { key: 'selected', advanced: true, advancedGroup: tab };
        let requests = 0;
        const ctx = {
            window: { requestAnimationFrame: callback => frames.push(callback) },
            settingsUiState: { advancedTab: tab, mode: 'advanced', initialized: true, sections: [section], activeSectionKey: section.key },
            $: () => ({ length: 0 }), normalizeAdvancedGroup: value => value, getVisibleSections: () => [section],
            readActiveAdvancedSearchQuery: () => '',
            dockerStartOrderPreviewActivation: { setActive: noop }, setAdvancedModuleStatus: noop
        };
        for (const key of ['hydrateActiveDiagnosticsPreview', 'persistActiveAdvancedSection', 'syncRecoveryWorkspaceUi',
            'renderTemplateRows', 'renderOperationsWorkspace', 'renderFirstRunQuickPathPanel', 'enforceNoHorizontalOverflow',
            'buildSettingsSections', 'invalidateSettingsSearchIndex', 'syncCompactMobileLayoutClass', 'refreshMobileTreeReorderModeClasses',
            'applySettingsSectionVisibility', 'refreshInputInvalidStyles', 'refreshSectionHealthBadges']) ctx[key] = noop;
        vm.runInNewContext(settingsSectionsScript, ctx);
        const registry = ctx.window.FolderViewPlusSettingsSections;
        const keys = registry.ADVANCED_MODULE_KEYS_BY_TAB[tab];
        const surfaces = vm.runInNewContext(code + '\n({setAdvancedTab,renderActiveAdvancedSecondarySurfaces})', ctx);
        const api = registry.createAdvancedCoordinator({ ...ctx, ...surfaces,
            loaders: { [keys[0]]: async () => { requests++; return false; } } });
        Object.assign(ctx, api);
        for (const key of keys) api.markAdvancedModuleLoadSuccess(key);
        surfaces.setAdvancedTab(tab, false);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(frames.length, 0);
        api.markAdvancedModuleLoadError(keys[0], new Error('retry'));
        const results = await Promise.all([api.ensureAdvancedDataLoaded(), api.ensureAdvancedDataLoaded()]);
        for (const errors of results) assert.deepEqual([...errors], [keys[0] + ' returned an incomplete result']);
        assert.equal(requests, 1);
        assert.equal(frames.length, 1);
        frames.shift()();
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual([requests, frames.length], [1, 0], tab);
    }
});

test('forced Recovery refresh waits for a new read after an in-flight tab load, even when that load fails', async () => {
    for (const failFirst of [false, true]) {
        const frames = [], reads = [];
        const key = 'docker_templates';
        const state = {
            window: { requestAnimationFrame: fn => frames.push(fn) },
            settingsUiState: { mode: 'advanced', advancedTab: 'operations', initialized: true },
            normalizeAdvancedGroup: value => value, setAdvancedModuleStatus() {}, renderActiveAdvancedSecondarySurfaces() {},
            refreshCoreData: async () => ({ runtimeHydrationPromise: Promise.resolve([]) }),
            refreshSettingsUx() {}, perfNowMs: () => 0, recordPerformanceDiagnosticsSample() {}
        };
        vm.runInNewContext(settingsSectionsScript, state);
        const registry = state.window.FolderViewPlusSettingsSections;
        const loaders = Object.fromEntries(registry.ADVANCED_MODULE_KEYS.map(name => [name, async () => true]));
        loaders[key] = () => new Promise((resolve, reject) => reads.push({ resolve, reject }));
        const api = registry.createAdvancedCoordinator({ ...state, loaders });
        const refreshAll = vm.runInNewContext(settingsFunctions(['refreshAll']) + '\nrefreshAll', { ...state, ...api });
        const old = api.ensureAdvancedDataLoaded({ modules: [key] });
        await new Promise(setImmediate);
        const recovery = refreshAll();
        await new Promise(setImmediate);
        assert.equal(reads.length, 1);
        if (failFirst) reads[0].reject(new Error('previous request failed'));
        else reads[0].resolve(true);
        await old;
        await new Promise(setImmediate);
        assert.equal(reads.length, 2);
        const joined = api.ensureAdvancedDataLoaded({ modules: [key] });
        reads[1].resolve(failFirst);
        const expected = failFirst ? [] : [key + ' returned an incomplete result'];
        assert.deepEqual([...(await recovery).degradedReasons], expected);
        assert.deepEqual([...await joined], expected);
        assert.equal(reads.length, 2);
        assert.equal(frames.length, 1);
        frames.shift()();
        await new Promise(setImmediate);
        assert.equal(frames.length, 0);
    }
});

test('restored template lists and mutation receipts survive delayed reads and errors', async () => {
    const requests = [], renders = [], errors = [];
    const state = {
        templateRefreshRequests: {}, templatesByType: {}, normalizeManagedType: value => value,
        fetchTemplates: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
        refreshType: async () => true, refreshBackups: async () => true, refreshChangeHistory: async () => true,
        setAdvancedModuleStatus() {}, markAdvancedModuleLoadSuccess() {}, markAdvancedModuleLoadError: key => errors.push(key),
        renderTemplateRows: type => renders.push(type), renderOperationsWorkspace() {}, refreshSettingsUx() {}
    };
    const api = vm.runInNewContext(settingsFunctions(['refreshTemplates', 'acceptTemplateMutation', 'refreshRestoredConfiguration'])
        + '\n({refreshTemplates,acceptTemplateMutation,refreshRestoredConfiguration})', state);
    for (const type of ['docker', 'vm']) {
        const old = api.refreshTemplates(type);
        const restored = api.refreshRestoredConfiguration(type, { templatesRestored: true }, true);
        await new Promise(setImmediate);
        requests[1].resolve([{ id: 'restored' }]);
        assert.equal(await restored, true);
        if (type === 'docker') requests[0].resolve([{ id: 'obsolete' }]);
        else requests[0].reject(new Error('obsolete'));
        assert.equal(await old, true);
        assert.deepEqual(state.templatesByType[type], [{ id: 'restored' }]);
        const delayed = api.refreshTemplates(type);
        await new Promise(setImmediate);
        api.acceptTemplateMutation(type, []);
        requests[2].resolve([{ id: 'deleted' }]);
        assert.equal(await delayed, true);
        assert.deepEqual(state.templatesByType[type], []);
        requests.length = 0;
    }
    assert.deepEqual(renders, ['docker', 'vm']);
    assert.deepEqual(errors, []);
});

test('a delayed list cannot restore deleted rows or their review hash', async () => {
    let resolveList;
    const state = {
        backupRefreshSequence: { vm: 0 }, backupRefreshRequests: {}, backupsByType: {}, backupSetHashByType: {},
        normalizeManagedType: value => value, setAdvancedModuleStatus() {}, markAdvancedModuleLoadSuccess() {},
        renderBackupRows() {}, fetchBackups: () => new Promise(resolve => { resolveList = resolve; })
    };
    const api = vm.runInNewContext(settingsFunctions(['acceptBackupDeletion', 'refreshBackups'])
        + '\n({refreshBackups,acceptBackupDeletion})', state);
    const pending = api.refreshBackups('vm');
    api.acceptBackupDeletion('vm', { backups: [], backupSetHash: 'current' });
    resolveList({ backups: [{ name: 'gone' }], backupSetHash: 'obsolete' });
    assert.equal(await pending, true);
    assert.deepEqual(state.backupsByType.vm, []);
    assert.equal(state.backupSetHashByType.vm, 'current');
});

test('advanced module loader uses per-module stale state with scoped tab targeting', () => {
    assert.match(script, /const ADVANCED_MODULE_STALE_MS = 1000 \* 60 \* 2;/);
    assert.match(script, /const ADVANCED_MODULE_KEYS = Object\.freeze\(\[/);
    assert.match(script, /const ADVANCED_MODULE_KEYS_BY_TAB = Object\.freeze\(\{/);
    assert.match(settingsSectionsScript, /const modules = new Map\(ADVANCED_MODULE_KEYS\.map/);
    assert.match(script, /window\.FolderViewPlusSettingsSections\.createAdvancedCoordinator\(\{/);
    assert.match(script, /const getRequestedAdvancedModuleKeys = \(\{/);
    assert.match(script, /const ensureAdvancedDataLoaded = async \(options = \{\}\) =>/);
    assert.match(script, /Promise\.allSettled\(requestedModules\.map\(\(moduleKey\) => runModuleRefresh\(moduleKey\)\)\)/);
    assert.match(script, /const isAdvancedModuleStale = \(moduleKey, force = false\) =>/);
});

test('advanced search and bulk filter state are persisted as part of table ui state', () => {
    assert.match(script, /advancedSearch:\s*\{\s*byTab:\s*normalizeAdvancedSearchMap\(settingsUiState\.advancedSearchByTab\)/);
    assert.match(script, /viewSettingsModule\?\.createUiStateStore\?\.\(/);
    assert.match(script, /viewSettingsUiStateStore\?\.save\?\.\(buildTableUiStatePayload\(\)\)/);
    assert.match(script, /const source = viewSettingsUiStateStore\?\.restore\?\.\(\)/);
    assert.match(script, /filtersByType\[resolvedType\] = \{ \.\.\.source\.filters\[resolvedType\] \}/);
    assert.match(script, /const setSettingsSearchQuery = \(query\) => \{\s*settingsUiState\.query = normalizedFilter\(query\);/);
    assert.match(script, /writeActiveAdvancedSearchQuery\(settingsUiState\.query\);/);
    assert.match(script, /const setAdvancedTab = \(tab, persist = true\) => \{\s*settingsUiState\.advancedTab = normalizeAdvancedGroup\(tab\);[\s\S]*const nextQuery = readActiveAdvancedSearchQuery\(\);/);
    assert.match(script, /const filterBulkItems = \(type, value = ''\) => \{[\s\S]*filtersByType\[resolvedType\]\.bulk = normalized;/);
});

test('settings search includes user-facing aliases for recent support terms', () => {
    assert.match(settingsSectionsScript, /^\s*\/\* Advanced settings section registry extracted from folderviewplus\.js\. \*\/\s*\(\(\) => \{/);
    assert.match(script, /const SETTINGS_SEARCH_ALIASES_BY_SECTION = Object\.freeze\(\{/);
    assert.match(script, /docker:\s*Object\.freeze\(\[[\s\S]*'webui console logs'[\s\S]*'hide status'[\s\S]*'dashboard overlap'/);
    assert.match(script, /'bulk-assignment':\s*Object\.freeze\(\[[\s\S]*'apply update'[\s\S]*'updating folder containers'/);
    assert.match(script, /diagnostics:\s*Object\.freeze\(\[[\s\S]*'support bundle'/);
    assert.match(script, /const getSectionSearchAliases = \(section\) => \{/);
    assert.match(script, /const buildIndex = \(\) => \{/);
    assert.match(script, /getPrivacySafeText\(target\)/);
    assert.match(script, /matchesTokens\(entry\.text, tokens\)/);
    assert.doesNotMatch(script, /getSectionSearchHaystack/);
});

test('advanced backup and template mutations are lock-guarded', () => {
    assert.match(script, /const withAdvancedOperationLock = async \(type, scope, actionLabel, callback\) =>/);
    assert.match(script, /const createManualBackup = async \(type\) => \{[\s\S]*withAdvancedOperationLock\(resolvedType, 'backups'/);
    assert.match(script, /const restoreBackupEntry = async \(type, name, reviewHash = ''\) => \{[\s\S]*withAdvancedOperationLock\(resolvedType, 'backups'/);
    assert.match(script, /const runScheduledBackupNow = async \(type\) => \{[\s\S]*withAdvancedOperationLock\(resolvedType, 'backups'/);
    assert.match(script, /const createTemplateFromFolder = async \(type\) => \{[\s\S]*withAdvancedOperationLock\(type, 'templates'/);
    assert.match(script, /const bulkTemplateAction = \(type, action\) => \{[\s\S]*withAdvancedOperationLock\(type, 'templates'/);
    assert.match(script, /const assignSelectedItems = async \(type, namesOverride = null\) => \{[\s\S]*executeBulkAssignmentPlan\(resolvedType, plan/);
});

test('split settings modules publish globals for cross-script browser compatibility', () => {
    assert.match(script, /FolderViewPlusSettingsMetadataModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsMetadata = factory\(\)/);
    assert.match(script, /FolderViewPlusSettingsTableModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsTable = factory\(\)/);
    assert.match(script, /FolderViewPlusSettingsHealthModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsHealth = factory\(\)/);
    assert.match(script, /FolderViewPlusSettingsWorkspacesModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsWorkspaces = factory\(root\.FolderViewPlusFoundationModules\?\.environment\)/);
    assert.match(script, /FolderViewPlusBulkAssignmentSharedModuleLoaded = true/);
    assert.match(script, /FolderViewPlusBulkAssignmentShared = factory\(\)/);
    assert.match(script, /FolderViewPlusBulkAssignmentModuleLoaded = true/);
    assert.match(script, /FolderViewPlusBulkAssignment = factory\(\)/);
    assert.match(script, /FolderViewPlusSettingsRuntimeActionsModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsRuntimeActions = factory\(root\.FolderViewPlusFoundationModules\?\.runtimeMemberModel\)/);
    assert.match(script, /FolderViewPlusSettingsTreeModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsTree = Object\.freeze\(\{/);
    assert.match(script, /FolderViewPlusSupportBundlePreviewModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSupportBundlePreview = factory\(\)/);
    assert.match(script, /FolderViewPlusSupportBundleBrowserModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSupportBundleBrowser = factory\(root\)/);
    assert.match(script, /FolderViewPlusDownloadDiagnostics = factory\(root\)/);
    assert.match(script, /FolderViewPlusSupportBundleTelemetryModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSupportBundleTelemetry = factory\(root, root\.FolderViewPlusFoundationModules\?\.themeIntegration\)/);
    assert.match(script, /FolderViewPlusDiagnosticsViewModelModuleLoaded = true/);
    assert.match(script, /FolderViewPlusDiagnosticsViewModel = factory\(\)/);
    assert.match(script, /FolderViewPlusDiagnosticsViewModuleLoaded = true/);
    assert.match(script, /FolderViewPlusFoundationModules\.diagnosticsActions = factory\(\)/);
    assert.match(script, /FolderViewPlusDiagnosticsView = factory\(root\.FolderViewPlusFoundationModules\?\.diagnosticsActions, root\.FolderViewPlusDiagnosticsViewModel\)/);
    assert.match(script, /SETTINGS_TABLE_COLUMN_SCHEMA_BY_TYPE/);
    assert.match(script, /TABLE_COLUMN_SELECTOR_MAP/);
    assert.match(script, /buildEffectiveSettingsTableWidths/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*tableIdByType/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*ADVANCED_TAB_STORAGE_KEY/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*SECTION_APPLY_BEHAVIOR/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*SETUP_ASSISTANT_DONE_STORAGE_KEY/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*FVPLUS_SMART_DETECT_MATCH_THRESHOLD/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*STARTER_TEMPLATE_BLUEPRINTS/);
    assert.match(script, /Object\.assign\(window,\s*\{[\s\S]*postPrefs/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*openFolderRowQuickActions/);
    assert.match(script, /FolderViewPlusSettingsActionSupportModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsActionSupport = factory\(\)/);
    assert.match(script, /createSupportActions = \(deps = \{\}\) =>/);
    assert.match(script, /registerActions = \(target, actions = \{\}, options = \{\}\) =>/);
});
