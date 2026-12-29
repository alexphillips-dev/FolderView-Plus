import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const repoRoot = path.resolve(process.cwd());
const pagePath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/FolderViewPlus.page');
const importScriptPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.import.js');
const backupPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/backup.php');
const libPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
const libPrefsPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.prefs.php');
const settingsCssPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/folderviewplus.css');
const settingsChromePath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.chrome.js');

const page = fs.readFileSync(pagePath, 'utf8');
const settingsWatchdog = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-watchdog.js'),
    'utf8'
);
const settingsScriptPaths = [
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.settings-transfer.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.view-settings.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.theme-workspace.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.runtime-parity.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-metadata.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-sections.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-search.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-table.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.setup-assistant.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.smart-detect-config.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.starter-templates.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.support-bundle-preview.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view-model.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-actions.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.activity-diagnostics.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.folder-editor.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-health.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-workspaces.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.bulk-assignment.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.runtime-actions.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-tree.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.tree-integrity.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.wizard-persistence.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.wizard-review.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.actions-support.js',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.js'
].map((relativePath) => path.join(repoRoot, relativePath));
const script = settingsScriptPaths.map((scriptPath) => fs.readFileSync(scriptPath, 'utf8')).join('\n');
const importScript = fs.readFileSync(importScriptPath, 'utf8');
const runtimeScript = `${script}\n${importScript}`;
const backupPhp = fs.readFileSync(backupPath, 'utf8');
const libPhp = `${fs.readFileSync(libPath, 'utf8')}\n${fs.readFileSync(path.join(path.dirname(libPath), 'lib.folder-rules.php'), 'utf8')}`;
const libPrefsPhp = fs.readFileSync(libPrefsPath, 'utf8');
const settingsCss = fs.readFileSync(settingsCssPath, 'utf8');
const treeMoveCss = fs.readFileSync(path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/folderviewplus.tree-move.css'), 'utf8');
const settingsChrome = fs.readFileSync(settingsChromePath, 'utf8');

test('settings topbar keeps search adjacent to mode controls without a save-status badge', () => {
    assert.doesNotMatch(settingsChrome, /fv-prefs-save-status/);
    assert.match(settingsChrome, /fv-settings-search-block[\s\S]*fv-mode-toggle/);
    assert.doesNotMatch(script, /renderPreferenceSaveStatus|fv-prefs-save-status/);
    assert.doesNotMatch(settingsCss, /\.fv-prefs-save-status|fvplus-pref-save-spin/);
    assert.match(script, /data-fv-prefs-sync-listener-bound/);
    assert.match(script, /window\.addEventListener\('fvplus:prefs-save-state'/);
});

test('settings page declarative handlers have registered or compatibility owners', () => {
    const handlers = [
        ...[...page.matchAll(/data-fv-onclick="([A-Za-z0-9_]+)\(/g)].map((m) => m[1]),
        ...[...page.matchAll(/data-fv-oninput="([A-Za-z0-9_]+)\(/g)].map((m) => m[1]),
        ...[...page.matchAll(/data-fv-onchange="([A-Za-z0-9_]+)\(/g)].map((m) => m[1])
    ];
    const onclickUnique = [...new Set(handlers)];
    const available = new Set([
        ...[...script.matchAll(/window\.([A-Za-z0-9_]+)\s*=/g)].map((m) => m[1]),
        ...[...script.matchAll(/Object\.assign\(window,\s*\{([\s\S]*?)\}\);/g)]
            .flatMap((match) => [...match[1].matchAll(/^\s*([A-Za-z0-9_]+)\s*(?::|,)/gm)].map((entry) => entry[1])),
        ...[...script.matchAll(/registerActions\(window,\s*\{([\s\S]*?)\}\s*,\s*\{\s*owner:\s*'settings'/g)]
            .flatMap((match) => [...match[1].matchAll(/^\s*([A-Za-z0-9_]+)\s*(?::|,)/gm)].map((entry) => entry[1]))
    ]);
    const missing = onclickUnique.filter((name) => !available.has(name));
    assert.deepEqual(missing, []);
    assert.match(script, /FolderViewPlusCspEvents\?\.unregisterOwner\?\.\('settings'\)/);
});

test('settings page loads extracted settings metadata before the main runtime', () => {
    assert.match(page, /folder\.settings-transfer\.js/);
    assert.match(page, /folderviewplus\.theme-workspace\.js/);
    assert.match(page, /folderviewplus\.runtime-parity\.js/);
    assert.match(page, /folderviewplus\.settings-metadata\.js/);
    assert.match(page, /folderviewplus\.settings-sections\.js/);
    assert.match(page, /folderviewplus\.settings-search\.js/);
    assert.match(page, /folderviewplus\.settings-table\.js/);
    assert.match(page, /folder\.settings-transfer\.js[\s\S]*folderviewplus\.theme-workspace\.js[\s\S]*folderviewplus\.chrome\.js/);
    assert.match(page, /folder\.settings-transfer\.js[\s\S]*folderviewplus\.theme-profiles\.js[\s\S]*folderviewplus\.theme-workspace\.js/);
    assert.match(page, /folderviewplus\.settings-tree\.js[\s\S]*folderviewplus\.folder-editor\.js[\s\S]*folderviewplus\.row-details\.js[\s\S]*folderviewplus\.settings-health\.js[\s\S]*folderviewplus\.settings-workspaces\.js[\s\S]*folderviewplus\.bulk-assignment\.js[\s\S]*folderviewplus\.runtime-actions\.js[\s\S]*folderviewplus\.wizard-persistence\.js[\s\S]*folderviewplus\.wizard-review\.js[\s\S]*folderviewplus\.actions-support\.js[\s\S]*folderviewplus\.js/);
    assert.match(script, /FolderViewPlusFolderSettingsTransferModuleLoaded = true/);
    assert.match(script, /FolderViewPlusThemeWorkspaceModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsMetadataModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsTableModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsHealthModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsWorkspacesModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsTreeModuleLoaded = true/);
    assert.match(script, /FolderViewPlusBulkAssignmentModuleLoaded = true/);
    assert.match(script, /FolderViewPlusSettingsRuntimeActionsModuleLoaded = true/);
    assert.match(script, /checkSettingsDependency\(\s*'folder\.settings-transfer\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.theme-workspace\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.settings-metadata\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.settings-table\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.settings-health\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.settings-workspaces\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.settings-tree\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.bulk-assignment\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.runtime-actions\.js',/);
    assert.match(script, /checkSettingsDependency\(\s*'folderviewplus\.actions-support\.js',/);
    assert.match(script, /const folderSettingsTransferModule = window\.FolderViewPlusFolderSettingsTransfer \|\| null;/);
    assert.match(script, /const themeWorkspaceModule = window\.FolderViewPlusThemeWorkspace \|\| null;/);
    assert.match(script, /const settingsTableModule = window\.FolderViewPlusSettingsTable \|\| null;/);
    assert.match(script, /const settingsHealthModule = window\.FolderViewPlusSettingsHealth \|\| null;/);
    assert.match(script, /const settingsWorkspacesModule = window\.FolderViewPlusSettingsWorkspaces \|\| null;/);
    assert.match(script, /const settingsTreeModule = window\.FolderViewPlusSettingsTree \|\| null;/);
    assert.match(script, /const bulkAssignmentModule = window\.FolderViewPlusBulkAssignment \|\| null;/);
    assert.match(script, /const settingsRuntimeActionsModule = window\.FolderViewPlusSettingsRuntimeActions \|\| null;/);
});

test('Settings dependency reporting handles a partially loaded preferences registry', () => {
    const start = script.indexOf('const bootstrapMissingModules =');
    const end = script.indexOf('checkSettingsDependency(', start);
    const registry = script.indexOf("'folderviewplus.settings-registry.js',", end);
    const call = script.slice(script.lastIndexOf('checkSettingsDependency(', registry), script.indexOf(');', registry) + 2);
    for (const [settingsRegistry, status, detail] of [
        [{ resolveChange() {} }, 'missing', 'Filter/View registry unavailable'],
        [{ resolveChange() {}, definitions: [{}, {}] }, 'ok', '2 settings registered']
    ]) {
        const recorded = [];
        const missing = vm.runInNewContext(script.slice(start, end) + call + '\nbootstrapMissingModules.includes("folderviewplus.settings-registry.js")', {
            settingsRegistry,
            fatalBanner: { setModuleStatus: (...args) => recorded.push(args) }
        });
        assert.equal(missing, status === 'missing');
        assert.deepEqual(recorded, [['folderviewplus.settings-registry.js', status, detail]]);
    }
});

test('Settings reports missing utilities before initializing browser storage', () => {
    const entry = fs.readFileSync(settingsScriptPaths.at(-1), 'utf8');
    const start = entry.slice(0, entry.indexOf('const folderSnapshotsByType ='));
    const cases = [undefined, { normalizePrefs() {} }];
    for (const FolderViewPlusUtils of cases) {
        const reported = [];
        const window = {
            FolderViewPlusUtils,
            FolderViewPlusFatalBanner: { reportMissingModules: (modules, options) => reported.push([Array.from(modules), options.code]) }
        };
        assert.throws(() => vm.runInNewContext(start, { window }), { fvplusBannerShown: true, fvplusCategory: 'missing-module' });
        assert.equal(reported.length, 1);
        assert.ok(reported[0][0].includes('folderviewplus.utils.js'));
        assert.equal(reported[0][1], 'FVPLUS-SET-BOOT-001');
    }
});

test('settings page exposes theme workspace and saved folder defaults controls', () => {
    assert.match(page, /<h2 data-fv-section="themes" data-fv-advanced="1" data-fv-advanced-group="themes"[^>]*>Themes<\/h2>/);
    assert.match(page, /<h2 data-fv-section="theme-workspace" data-fv-advanced="1" data-fv-advanced-group="appearance"[^>]*>Appearance<\/h2>/);
    assert.match(page, /id="fv-theme-workspace-panel"/);
    assert.match(page, /id="fv-theme-github-source"/);
    assert.match(page, /id="fv-theme-workspace-list"/);
    assert.match(page, /id="fv-theme-variable-grid"/);
    assert.match(page, /id="fv-theme-custom-css"/);
    assert.match(page, /id="docker-folder-defaults-source"/);
    assert.match(page, /id="vm-folder-defaults-source"/);
    assert.match(page, /data-fv-onclick="saveFolderDefaultsFromSelection\('docker'\)"/);
    assert.match(page, /data-fv-onclick="saveFolderDefaultsFromSelection\('vm'\)"/);
    assert.match(page, /data-fv-onclick="applySavedFolderDefaultsToAll\('docker'\)"/);
    assert.match(page, /data-fv-onclick="applySavedFolderDefaultsToAll\('vm'\)"/);
    assert.match(page, /data-fv-onclick="clearFolderDefaults\('docker'\)"/);
    assert.match(page, /data-fv-onclick="clearFolderDefaults\('vm'\)"/);
    assert.match(script, /const getThemeWorkspaceApi = \(\(\) => \{/);
    assert.match(script, /const renderFolderDefaultsPanel = \(type\) => \{/);
    assert.match(script, /const saveFolderDefaultsFromSelection = async \(type\) => \{/);
    assert.match(script, /const applySavedFolderDefaultsToAll = async \(type\) => \{/);
    assert.match(script, /const importThemeWorkspaceGithub = async \(\) => \{/);
    assert.match(script, /const scanThemeWorkspaceGithub = async \(\) => \{/);
    assert.match(script, /const updateThemeWorkspaceTheme = async \(themeId\) => getThemeWorkspaceApi\(\)\.updateTheme\(themeId\);/);
    assert.match(script, /const resetThemeWorkspaceTokens = async \(\) => getThemeWorkspaceApi\(\)\.resetTokens\(\);/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*importThemeWorkspaceGithub[\s\S]*saveFolderDefaultsFromSelection/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*scanThemeWorkspaceGithub[\s\S]*updateThemeWorkspaceTheme[\s\S]*resetThemeWorkspaceTokens/);
});

test('settings page exposes theme fallback controls and runtime self-heal action', () => {
    assert.match(page, /id="docker-page-view-mode"/);
    assert.doesNotMatch(page, /id="vm-page-view-mode"/);
    assert.match(page, /Docker page view/);
    const viewMenu = page.match(/<select id="docker-page-view-mode"[^>]*>([\s\S]*?)<\/select>/)?.[1] || '';
    assert.deepEqual([...viewMenu.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]), ['folderview', 'host']);
    assert.doesNotMatch(page, /<option value="tree-explorer">/);
    assert.doesNotMatch(page, /<option value="orbit">/);
    const dockerSortRowStart = page.indexOf('<div class="sort-row fv-view-settings-toolbar">');
    const dockerSortRowEnd = page.indexOf('<div id="docker-quick-filters"');
    assert.ok(dockerSortRowStart >= 0 && dockerSortRowEnd > dockerSortRowStart, 'docker sort row slice should be present');
    const dockerSortRow = page.slice(dockerSortRowStart, dockerSortRowEnd);
    assert.doesNotMatch(dockerSortRow, /id="docker-page-view-mode"/);
    assert.match(page, /<div class="fv-view-settings-card-title is-runtime">Runtime<\/div>[\s\S]*id="docker-page-view-mode"/);
    assert.match(page, /id="docker-theme-compat-mode"/);
    assert.match(page, /id="vm-theme-compat-mode"/);
    assert.match(page, /Theme fallback mode/);
    assert.match(page, /folderviewplus\.theme-resolver\.js/);
    assert.match(page, /changeRuntimePref\('docker', 'pageViewMode', this\.value\)/);
    assert.match(page, /changeRuntimePref\('docker', 'themeCompatibilityMode', this\.value\)/);
    assert.match(page, /changeRuntimePref\('vm', 'themeCompatibilityMode', this\.value\)/);
    assert.doesNotMatch(page, /onclick="runThemeSelfHeal\(\)"/);
    assert.match(script, /const resolveThemeCompatibilityMode = \(value\) =>/);
    assert.match(script, /const applyDiagnosticsThemeTokens = \(reason = 'runtime', options = \{\}\) =>/);
    assert.match(script, /const getEffectiveThemeCompatibilityMode = \(\) =>/);
    assert.match(script, /const runThemeSelfHeal = async \(\) =>/);
    assert.doesNotMatch(script, /run_theme_self_heal/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*runThemeSelfHeal/);
    assert.match(page, /folderviewplus\.prefs-store\.js/);
    assert.match(script, /const prefsStoreModule = window\.FolderViewPlusPrefsStore \|\| null;/);
    assert.match(script, /const patch = key === 'performanceProfile'[\s\S]*\? \{ performanceProfile: next\.performanceProfile, performanceMode: next\.performanceMode \}[\s\S]*: \{ \[key\]: next\[key\] \};/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, patch, \{/);
    assert.match(script, /showError\(surfaceT\("common\.repair\.runtime-preference-sync-pending-fa357c", "Runtime preference sync pending"\), error\);/);
    assert.match(script, /else if \(key === 'pageViewMode'\) \{/);
    assert.doesNotMatch(script, /runtimePrefsSaveStateByType/);
    assert.doesNotMatch(script, /requestRevision !== runtimeSaveState\.revision/);
    assert.match(script, /else if \(key === 'themeCompatibilityMode'\) \{/);
    assert.match(libPrefsPhp, /function normalizeRuntimePageViewMode\(\$value\): string \{[\s\S]*\['folderview', 'host'\]/);
});

test('settings runtime honors explicit launch overrides for advanced rules workspace deep links', () => {
    assert.match(script, /const readSettingsLaunchOverrides = \(\) => \{/);
    assert.match(script, /const params = new URLSearchParams\(window\.location\.search \|\| ''\);/);
    assert.match(script, /const settingsLaunchOverrides = readSettingsLaunchOverrides\(\);/);
    assert.match(script, /const applySettingsLaunchOverrides = \(\{ persist = false \} = \{\}\) => \{/);
    assert.match(script, /activeRulesWorkspaceType = normalizeRulesWorkspaceType\(settingsLaunchOverrides\.rulesType\);/);
    assert.match(script, /applySettingsLaunchOverrides\(\{ persist: false \}\);/);
    assert.match(script, /if \(!hasLocalModePreference && serverMode && !settingsLaunchOverrides\?\.mode\) \{/);
    assert.match(script, /window\.requestAnimationFrame\(\(\) => \{\s*scrollToSectionKey\(settingsLaunchOverrides\.sectionKey\);\s*\}\);/);
});

test('backup endpoint supports scheduler and rollback actions', () => {
    assert.match(backupPhp, /action\s*===\s*'run_schedule'/);
    assert.match(backupPhp, /runScheduledBackups/);
    assert.match(backupPhp, /action\s*===\s*'restore_latest_undo'/);
    assert.match(backupPhp, /action\s*===\s*'read'/);
    assert.match(backupPhp, /readBackupSnapshot/);
    assert.match(backupPhp, /action\s*===\s*'rollback_checkpoint'/);
    assert.match(backupPhp, /action\s*===\s*'rollback_restore_previous'/);
});

test('import preview defaults to apply mode (dry run OFF)', () => {
    assert.match(runtimeScript, /\$\('#import-dry-run-only'\)\.prop\('checked', false\)/);
    assert.match(runtimeScript, /const isImportDryRunOnly = \(\) =>/);
    assert.match(runtimeScript, /return checkbox\.length \? checkbox\.prop\('checked'\) === true : false;/);
    assert.doesNotMatch(runtimeScript, /\$\('#import-dry-run-only'\)\.prop\('checked', true\)/);
});

test('import preview dialog stays outside section-collapse visibility controls', () => {
    assert.match(script, /if \(cursor\.id === 'import-preview-dialog'\) \{/);
    assert.match(runtimeScript, /dialog\.removeClass\('fv-section-hidden fv-section-content-hidden'\);/);
});

test('import preview layout provides a compact progressive-disclosure flow', () => {
    assert.match(page, /class="import-primary-panel"/);
    assert.match(page, /data-import-mode-option="merge"/);
    assert.match(page, /data-import-mode-option="skip"/);
    assert.match(page, /data-import-mode-option="replace"/);
    assert.match(page, /id="import-preview-counts"/);
    assert.match(page, /class="import-disclosures"/);
    assert.match(page, /class="import-disclosure import-review-details"/);
    assert.match(page, /class="import-disclosure import-secondary-options"/);
    assert.match(page, /class="import-disclosure import-source-details"/);
    assert.match(page, /id="import-review-ack-row" class="import-review-ack"/);
    assert.match(page, /<strong[^>]*>Safety options<\/strong>/);
    assert.doesNotMatch(page, /id="import-preset-(?:select|save|default|delete)"/);
    assert.match(page, /id="import-summary-details"/);
    assert.doesNotMatch(page, /class="import-top-grid"/);
    assert.match(runtimeScript, /const counts = \$\('#import-preview-counts'\);/);
    assert.match(runtimeScript, /const modeChoices = dialog\.find\('\[data-import-mode-option\]'\);/);
    assert.match(runtimeScript, /const syncModeChoiceUi = \(\) => \{/);
    assert.match(runtimeScript, /changeDetailsLabel\.text\(selectedCount > 0/);
    assert.doesNotMatch(runtimeScript, /What happens when you continue/);
    assert.doesNotMatch(page, /class="import-preview-journey"/);
    assert.match(script, /saveCustomImportPresetForType/);
    assert.match(script, /setDefaultImportPresetIdForType/);
});

test('import preview requires acknowledgement for destructive or untrusted applies', () => {
    assert.match(runtimeScript, /const getImportRiskInfo = \(selectedOperations\) => \{/);
    assert.match(runtimeScript, /level:\s*'destructive'[\s\S]*requiresReview:\s*true/);
    assert.match(runtimeScript, /currentTrustInfo\.level && currentTrustInfo\.level !== 'trusted'/);
    assert.match(runtimeScript, /const requireAck = currentDryRunOnly !== true && \(previewFirstEnabled === true \|\| riskInfo\.requiresReview === true\);/);
    assert.match(runtimeScript, /class="is-risk"/);
    assert.match(runtimeScript, /const requireAck = dryRunOnly !== true && \(isPreviewFirstEnabled\(\) === true \|\| riskInfo\.requiresReview === true\);/);
    assert.match(settingsCss, /\.import-summary-breakdown \.is-risk/);
    assert.match(settingsCss, /\.import-review-ack\s*\{[\s\S]*?cursor:\s*pointer/);
});

test('import apply flow includes a dedicated progress dialog', () => {
    assert.match(page, /id="import-apply-progress-overlay" hidden aria-hidden="true"/);
    assert.match(page, /id="import-apply-progress-dialog" hidden role="dialog"[^>]+aria-hidden="true"/);
    assert.match(page, /id="import-apply-progress-bar"/);
    assert.match(importScript, /const openImportApplyProgressDialog = \(type, totalSteps, options = \{\}\) =>/);
    assert.match(importScript, /const updateImportApplyProgressDialog = \(\{[\s\S]*completed = 0,[\s\S]*total = 1,[\s\S]*label = ''/);
    assert.match(importScript, /current = ''/);
    assert.match(importScript, /note = ''/);
    assert.match(importScript, /overlay\.prop\('hidden', false\);/);
    assert.match(importScript, /overlay\.prop\('hidden', true\);/);
    assert.match(importScript, /dialog\.prop\('hidden', false\)\.attr\('aria-hidden', 'false'\);/);
    assert.match(importScript, /dialog\.prop\('hidden', true\)\.attr\('aria-hidden', 'true'\);/);
    assert.match(settingsCss, /#import-apply-progress-overlay\[hidden\],[\s\S]*#import-apply-progress-dialog\[hidden\]\s*\{[\s\S]*display:\s*none/);
    assert.match(runtimeScript, /await applyImportOperations\(resolvedType, operations, \(\{ completed, total, label \}\) =>/);
});

test('settings action dock tracks only explicit/manual fields and excludes instant or transient controls', () => {
    assert.match(script, /changebackupschedulepref\(/);
    assert.match(script, /changesettingstablecolumnwidthpreset\(/);
    assert.match(script, /togglerulekindfields\(/);
    assert.match(script, /toggleallruleselections\(/);
    assert.match(script, /togglealltemplateselections\(/);
    assert.match(script, /if \(!handler\) \{\s*\/\/ Inputs without an onchange handler[\s\S]*return true;\s*\}/);
    assert.match(script, /if \(String\(input\.dataset\.fvTrackSave \|\| ''\) === '1'\) \{\s*return false;\s*\}/);
    assert.doesNotMatch(script, /const cancelActionBarChanges = \(\) =>/);
    assert.doesNotMatch(script, /#fv-action-cancel/);
});

test('settings table width preset controls are wired as instant-persist inputs', () => {
    assert.match(page, /id="docker-table-name-width" data-fv-onchange="changeSettingsTableColumnWidthPreset\('docker', 'name', this\.value\)"/);
    assert.match(page, /id="docker-table-actions-width" data-fv-onchange="changeSettingsTableColumnWidthPreset\('docker', 'actions', this\.value\)"/);
    assert.match(page, /id="vm-table-name-width" data-fv-onchange="changeSettingsTableColumnWidthPreset\('vm', 'name', this\.value\)"/);
    assert.match(page, /id="vm-table-actions-width" data-fv-onchange="changeSettingsTableColumnWidthPreset\('vm', 'actions', this\.value\)"/);
});

test('settings sections only show section apply badges when save-required fields exist', () => {
    assert.match(script, /className = 'fv-section-mode is-instant'/);
    assert.match(script, /const getSectionApplyMode = \(section\) =>/);
    assert.match(script, /return \{ id: 'staged', label: 'Requires Save' \};/);
    assert.match(script, /return null;/);
    assert.match(script, /section\.modeBadge\.hidden = true;/);
    assert.match(script, /const refreshSectionApplyModeBadges = \(\) =>/);
});

test('recovery workspace remembers source and routes generic actions through the active type', () => {
    assert.match(script, /const RECOVERY_WORKSPACE_STORAGE_KEY = 'fv\.settings\.recoveryWorkspace\.v1';/);
    assert.match(script, /const getSettingsWorkspacesApi = \(\(\) => \{/);
    assert.match(script, /const getActiveRecoveryWorkspaceType = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.getActiveRecoveryWorkspaceType\(\.\.\.args\);/);
    assert.match(script, /writeSettingsStorage\(RECOVERY_WORKSPACE_STORAGE_KEY, resolvedType, \{ delayMs: 60, idle: true \}\);/);
    assert.match(script, /const createActiveRecoveryBackup = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.createActiveRecoveryBackup\(\.\.\.args\);/);
    assert.match(script, /const restoreLatestActiveRecoveryBackup = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.restoreLatestActiveRecoveryBackup\(\.\.\.args\);/);
    assert.match(script, /const selectActiveRecoveryBackup = \(name = ''\) => \{/);
    assert.match(script, /const restoreSelectedActiveRecoveryBackup = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.restoreSelectedActiveRecoveryBackup\(\.\.\.args\);/);
    assert.match(script, /const downloadSelectedActiveRecoveryBackup = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.downloadSelectedActiveRecoveryBackup\(\.\.\.args\);/);
    assert.match(script, /const deleteSelectedActiveRecoveryBackup = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.deleteSelectedActiveRecoveryBackup\(\.\.\.args\);/);
    assert.match(script, /const runActiveRecoveryScheduler = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.runActiveRecoveryScheduler\(\.\.\.args\);/);
    assert.match(script, /const compareActiveRecoverySnapshots = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.compareActiveRecoverySnapshots\(\.\.\.args\);/);
    assert.match(script, /const undoActiveRecoveryChange = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.undoActiveRecoveryChange\(\.\.\.args\);/);
});

test('operations workspace remembers source and exposes the shared runtime-template actions', () => {
    assert.match(script, /const OPERATIONS_WORKSPACE_STORAGE_KEY = 'fv\.settings\.operationsWorkspace\.v1';/);
    assert.match(script, /const normalizeOperationsWorkspaceType = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.normalizeOperationsWorkspaceType\(\.\.\.args\);/);
    assert.match(script, /writeSettingsStorage\(OPERATIONS_WORKSPACE_STORAGE_KEY, resolvedType, \{ delayMs: 60, idle: true \}\);/);
    assert.match(script, /activeOperationsWorkspaceType = normalizeOperationsWorkspaceType\(readSettingsStorage\(OPERATIONS_WORKSPACE_STORAGE_KEY\) \|\| 'docker'\)/);
    assert.match(script, /const renderOperationsWorkspace = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.renderOperationsWorkspace\(\.\.\.args\);/);
    assert.match(script, /const setOperationsWorkspaceType = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.setOperationsWorkspaceType\(\.\.\.args\);/);
    assert.match(script, /const selectOperationsTemplate = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.selectOperationsTemplate\(\.\.\.args\);/);
    assert.match(script, /const exportTemplateEntry = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.exportTemplateEntry\(\.\.\.args\);/);
    assert.match(script, /const renderTemplateRows = \(\.\.\.args\) => getSettingsWorkspacesApi\(\)\.renderTemplateRows\(\.\.\.args\);/);
    assert.match(script, /const invalidateFolderRuntimePreview = \(\.\.\.args\) => getSettingsRuntimeActionsApi\(\)\.invalidateFolderRuntimePreview\(\.\.\.args\);/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*setOperationsWorkspaceType[\s\S]*selectOperationsTemplate[\s\S]*exportTemplateEntry/);
});

test('runtime conflict safe mode blocks risky mutations with user-facing guard dialog', () => {
    assert.match(script, /const ensureRuntimeConflictActionAllowed = \(actionLabel = 'This action'\) =>/);
    assert.match(script, /if \(!ensureRuntimeConflictActionAllowed\(`Import \$\{resolvedType === 'docker' \? 'Docker' : 'VM'\} folders`\)\) \{/);
    assert.match(script, /if \(!ensureRuntimeConflictActionAllowed\('Pin\/unpin folder'\)\) \{/);
    assert.match(script, /if \(!ensureRuntimeConflictActionAllowed\(`Reorder \$\{resolvedType === 'docker' \? 'Docker' : 'VM'\} folders`\)\) \{/);
});

test('overflow row actions use delegated click/touch handlers for reliable mobile taps', () => {
    assert.match(script, /class=\"folder-action-btn folder-overflow-btn\"/);
    assert.match(script, /data-fv-overflow-type=/);
    assert.match(script, /const overflowSelector = `\$\{tbodySelector\} \.folder-overflow-btn`;/);
    assert.match(script, /on\(`click\$\{namespace\}`, overflowSelector/);
    assert.match(script, /on\(`touchend\$\{namespace\}`, overflowSelector/);
});

test('basic toolbar actions reuse compact progress overlay for docker and vm flows', () => {
    assert.match(script, /const downloadType = async \(type, id\) =>/);
    assert.match(script, /const clearType = \(type, id\) =>/);
    assert.match(script, /const restoreLatestBackup = async \(type\) =>/);
    assert.match(script, /openImportApplyProgressDialog\(resolvedType, progressTotal\);/);
    assert.match(script, /setProgress\(0, surfaceT\("common\.repair\.creating-safety-backup-99eaaf", "Creating safety backup\.\.\."\)\);/);
});

test('basic folder pin toggle persists quickly and broadcasts runtime refresh', () => {
    assert.match(script, /const PINNED_FOLDER_CHANGE_STORAGE_KEY = 'fv\.folderviewplus\.pinnedFolders\.changed\.v1';/);
    assert.match(script, /const PINNED_FOLDER_CHANGE_EVENT = 'fvplus:pinned-folders-changed';/);
    assert.match(script, /const updatePrefsPartial = async \(type, patch, options = \{\}\) => \{/);
    assert.match(script, /const savedPrefs = await postPrefs\(resolvedType, partial, \{\s*currentPrefs: current,\s*immediate: options\.immediate === true\s*\}\);/);
    assert.match(script, /const broadcastPinnedFolderChange = \(payload = \{\}\) => \{/);
    assert.match(script, /window\.dispatchEvent\(new CustomEvent\(PINNED_FOLDER_CHANGE_EVENT, \{ detail: eventPayload \}\)\);/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, \{ pinnedFolderIds: nextPinned \}, \{/);
    assert.match(script, /localStorage\.setItem\(PINNED_FOLDER_CHANGE_STORAGE_KEY, JSON\.stringify\(eventPayload\)\);/);
    assert.doesNotMatch(script, /latestPrefsBackupByType/);
    assert.doesNotMatch(script, /before-pin-branch-|before-unpin-branch-/);
    assert.doesNotMatch(script, /backup = await createBackup\(resolvedType, exists \? `before-unpin-\$\{id\}` : `before-pin-\$\{id\}`\);/);
});

test('instant settings controls use partial prefs updates', () => {
    assert.match(script, /await updatePrefsPartial\(resolvedType, patch, \{\s*render: \(\) => renderTable\(resolvedType\)\s*\}\);/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, \{\s*badges: \{/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, \{ status: nextStatus \}, \{/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, \{ health: nextHealth \}, \{/);
    assert.match(script, /await updatePrefsPartial\(resolvedType, patch, \{/);
});

test('settings action buttons are explicitly non-submit buttons', () => {
    const buttonWithoutTypePattern = /<button(?![^>]*\btype=)/;
    assert.doesNotMatch(page, buttonWithoutTypePattern);
});

test('fresh install guard keeps basic Docker/VM sections visible on startup failures', () => {
    assert.match(script, /const sectionContainsSelector = \(section, selector\) =>/);
    assert.match(script, /return sectionContainsSelector\(section, 'tbody#docker, tbody#vms'\);/);
    assert.match(script, /if \(!visibleKeys\.size && settingsUiState\.mode === 'basic' && !settingsUiState\.query\) \{/);
    assert.match(script, /for \(const section of getBasicWorkspaceSections\(\)\) \{/);
    assert.match(script, /visibleKeys\.add\(section\.key\);/);
    assert.match(script, /showError\(surfaceT\("common\.repair\.initial-data-load-failed-dbf943", "Initial data load failed"\), error\);/);
});

test('settings blank watchdog reports silent startup failures with diagnostics', () => {
    assert.match(page, /folderviewplus\.settings-watchdog\.js/);
    assert.match(settingsWatchdog, /FolderViewPlusSettingsBlankWatchdogInstalled/);
    assert.match(settingsWatchdog, /FolderViewPlusSettingsBootstrapState/);
    assert.match(settingsWatchdog, /FolderViewPlusMarkSettingsBootstrapState/);
    assert.match(settingsWatchdog, /FVPLUS-SET-BLANK-001/);
    assert.match(settingsWatchdog, /Settings page rendered no visible FolderView Plus content before bootstrap completed\./);
    assert.match(settingsWatchdog, /visibleSections=/);
    assert.match(settingsWatchdog, /hiddenSections=/);
    assert.match(settingsWatchdog, /wizardOverlayVisible=/);
    assert.match(settingsWatchdog, /win\.setTimeout\(\(\) => runCheck\('watchdog-early'\), 3500\);/);
    assert.match(settingsWatchdog, /win\.setTimeout\(\(\) => runCheck\('watchdog-late'\), 8500\);/);
    assert.match(script, /const markSettingsBootstrapState = \(patch = \{\}\) => \{/);
    assert.match(script, /FolderViewPlusMarkSettingsBootstrapState\(cleanPatch\)/);
    assert.match(script, /runtimeLoaded:\s*true/);
    assert.match(script, /const settingsSurfaceVisible = recoverBlankSettingsSurface\('ready'\);/);
    assert.match(script, /ready:\s*settingsSurfaceVisible/);
    assert.match(script, /failed:\s*!settingsSurfaceVisible/);
    assert.match(script, /lastPhase:\s*settingsSurfaceVisible \? 'ready' : 'blank-recovery'/);
    assert.match(script, /currentBootstrapState\.degraded !== true/);
});

test('setup assistant launch failures degrade instead of blanking settings', () => {
    assert.match(script, /const runQuickSetupWizard = \(force = false, options = \{\}\) => \{/);
    assert.match(script, /openSetupAssistant\(force === true\);/);
    assert.match(script, /category:\s*'setup-assistant-failed'/);
    assert.match(script, /code:\s*'FVPLUS-SET-WIZARD-001'/);
    assert.match(script, /Settings page visible, but the setup assistant failed to render\./);
    assert.match(script, /if \(source !== 'auto-first-run'\) \{/);
    assert.match(script, /showError\('Setup assistant failed', error\);/);
    assert.match(script, /runQuickSetupWizard\(false, \{ source: 'auto-first-run' \}\);/);
});

test('fresh install fallback sanitizes error-shaped API payloads and shows empty-state guidance', () => {
    assert.match(script, /const sanitizeTypeMapResponse = \(response\) =>/);
    assert.match(script, /if \(response\.ok === false && typeof response\.error === 'string'\) \{/);
    assert.match(script, /const sanitizeTypeInfoMap = \(value\) =>/);
    assert.match(script, /const fetchFolders = async \(type\) =>/);
    assert.match(script, /const fetchTypeInfo = async \(type, forceRuntimeRefresh = false\) => sanitizeTypeInfoMap\(await apiGetJson\(/);
    assert.match(script, /No Docker folders yet\./);
    assert.match(script, /No VM folders yet\./);
    assert.match(script, /All folders are currently hidden by "Hide empty folders"\./);
});

test('empty-state actions are delegated and create-folder uses modal input instead of plain prompt', () => {
    assert.match(script, /const promptStarterFolderName = async \(type, suggestedName\) =>/);
    assert.match(script, /const promptStarterTemplateSelection = async \(type, blueprints\) =>/);
    assert.match(script, /STARTER_TEMPLATE_CATEGORY_META = Object\.freeze/);
    assert.match(script, /normalizeStarterTemplateCategory = \(value\) =>/);
    assert.match(script, /fv-starter-template-category-select/);
    assert.match(script, /getCategoryLabel\(categoryId\)\} \(\$\{getCategoryCount\(categoryId\)\}\)/);
    assert.match(script, /Smart<\/strong> uses detected .* names to pre-pick relevant folders\./);
    assert.match(script, /fv-starter-template-option:visible \.fv-starter-template-checkbox:checked/);
    assert.match(script, /type:\s*'input'/);
    assert.match(script, /fv-starter-template-checkbox/);
    assert.match(script, /data-fv-starter-template-index/);
    assert.match(script, /confirmButtonText:\s*'Create selected'/);
    assert.match(script, /swal\.showInputError\(starterTemplateT\("common\.audit\.select-template"/);
    assert.match(script, /data-fv-empty-action="create"/);
    assert.match(script, /data-fv-empty-action="templates"/);
    assert.match(script, /data-fv-empty-action="import"/);
    assert.match(script, /data-fv-empty-action="wizard"/);
    assert.match(script, /off\('click\.fvemptyactions', '\[data-fv-empty-action\]'\)\.on\('click\.fvemptyactions', '\[data-fv-empty-action\]', async \(event\) =>/);
    assert.match(script, /const quickCreateStarterFolder = async \(type\) =>/);
    assert.match(script, /const quickCreateStarterTemplates = async \(type\) =>/);
    assert.match(script, /STARTER_TEMPLATE_BLUEPRINTS = Object\.freeze/);
    assert.match(script, /settings:\s*\{[\s\S]*preview:\s*1/);
    assert.match(script, /preview_border:\s*true/);
    assert.match(script, /status_color_started:\s*'#55b72d'/);
    assert.match(script, /status_color_text:\s*'#ffffff'/);
    assert.match(script, /status_color_text_explicit:\s*false/);
    assert.match(script, /dashboard_overflow:\s*'default'/);
    assert.doesNotMatch(script, /window\.prompt\('Folder name:'/);
});

test('nested tree settings expose collapse controls and inline undo hosts', () => {
    assert.match(page, /expandAllFolderTrees\('docker'\)/);
    assert.match(page, /collapseAllFolderTrees\('docker'\)/);
    assert.match(page, /expandAllFolderTrees\('vm'\)/);
    assert.match(page, /collapseAllFolderTrees\('vm'\)/);
    assert.match(page, /id="docker-tree-undo-banner"/);
    assert.match(page, /id="vm-tree-undo-banner"/);
    assert.match(page, /id="docker-tree-history-undo"/);
    assert.match(page, /id="docker-tree-history-redo"/);
    assert.match(page, /id="vm-tree-history-undo"/);
    assert.match(page, /id="vm-tree-history-redo"/);
    assert.match(page, /id="docker-tree-reorder-toggle"/);
    assert.match(page, /id="vm-tree-reorder-toggle"/);
    assert.doesNotMatch(page, /id="(?:docker|vm)-tree-path-hint"/);
    assert.match(page, /runTreeIntegrityCheck\('docker'/);
    assert.match(page, /runTreeIntegrityCheck\('vm'/);
});

test('tree runtime persists collapse state and guards tree operations', () => {
    assert.match(script, /const SETTINGS_TABLE_COLUMN_COUNT = 10;/);
    assert.match(script, /treeCollapsed:\s*\{/);
    assert.match(script, /collapsedTreeParentsByType\[resolvedType\] = new Set/);
    assert.match(script, /const canFolderUseTreeMove = \(type, sourceFolderId, hierarchyMeta = null\) =>/);
    assert.match(script, /const createFolderReorderQueueState = \(\) => \(\{/);
    assert.match(script, /const queueFolderReorderPersist = \(type, \{/);
    assert.match(script, /const flushQueuedFolderReorderPersist = async \(type\) => \{/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*applyTreeMoveUndo[\s\S]*applyTreeMoveRedo[\s\S]*toggleFolderTreeCollapse[\s\S]*expandAllFolderTrees[\s\S]*collapseAllFolderTrees[\s\S]*toggleMobileTreeReorderMode/);
    assert.match(script, /const applyTreeMoveHistoryEntry = async \(type, entry, direction\) =>/);
    assert.match(script, /pushTreeMoveHistoryEntry\(resolvedType,/);
    assert.match(script, /History: \$\{historyDepth\.undo\} undo \/ \$\{historyDepth\.redo\} redo\./);
    assert.doesNotMatch(script, /<td class="parent-cell">/);
    assert.match(script, /actionLabel: 'Tree move', focusFolderId: sourceId/);
    assert.match(script, /activityMessage: `Folder moved to root:/);
    assert.match(script, /queueFolderReorderPersist\(resolvedType, \{/);
    assert.match(script, /actionLabel: 'Reorder folders', focusFolderId/);
});

test('basic folder drag uses a full-row drag image', () => {
    assert.match(script, /const createBasicFolderDragImage = \(row\) => \{/);
    assert.match(script, /ghost\.className = 'fv-basic-row-drag-image folder-table';/);
    assert.match(script, /event\.dataTransfer\.setDragImage\(dragImage, offsetX, offsetY\);/);
    assert.match(settingsCss, /\.fv-basic-row-drag-image\s*\{[\s\S]*filter:\s*drop-shadow/);
    assert.match(settingsCss, /\.fv-basic-row-drag-image td\s*\{[\s\S]*background:\s*var\(--fvplus-settings-surface-strong\);/);
});

test('folder drag offers three drop zones and applies the highlighted move directly', () => {
    const helper = script.match(/const resolveBasicFolderDropPlacement = \(row, clientY\) => \{[\s\S]*?\n\};/)?.[0];
    assert.ok(helper);
    const placement = Function(`${helper}\nreturn resolveBasicFolderDropPlacement;`)();
    const row = { getBoundingClientRect: () => ({ top: 100, height: 100 }) };
    assert.equal(placement(row, 105), 'before');
    assert.equal(placement(row, 150), 'inside');
    assert.equal(placement(row, 195), 'after');
    assert.match(script, /void applyFolderTreeMove\(resolvedType, draggedId, targetId, placement\)/);
    assert.doesNotMatch(script, /openFolderTreeMoveDialog\(resolvedType, draggedId, \{ targetId, placement \}\)/);
    assert.match(script, /blockedIds\.has\(targetId\)/);
    assert.match(treeMoveCss, /\.fv-row-drag-over-inside > td\s*\{\s*border-color: var\(--fvplus-settings-accent\);/);
    assert.doesNotMatch(treeMoveCss, /fv-row-drag-over-inside > td\s*\{\s*box-shadow:/);
});

test('basic folder drag handle renders a compact six-dot grip', () => {
    const dragHandleMarkup = script.match(/const dragHandleHtml = [\s\S]*?;\n/)?.[0] || '';
    assert.equal([...dragHandleMarkup.matchAll(/<span aria-hidden="true"><\/span>/g)].length, 6);
    assert.match(settingsCss, /\.folder-drag-handle\s*\{[\s\S]*grid-template-columns:\s*repeat\(2, 4px\);[\s\S]*grid-auto-rows:\s*4px;[\s\S]*gap:\s*3px;/);
    assert.doesNotMatch(settingsCss, /\.folder-drag-handle::(?:before|after)/);
});

test('basic order column buttons remain unframed without affecting other settings actions', () => {
    assert.match(settingsCss, /#fv-settings-root \.folder-table table td\.order-cell \.row-order-actions button\s*\{[\s\S]*border:\s*0 !important;[\s\S]*border-radius:\s*0 !important;[\s\S]*outline:\s*none !important;[\s\S]*background:\s*transparent !important;[\s\S]*box-shadow:\s*none !important;/);
    const themedOrderBlocks = [...settingsCss.matchAll(/#fv-settings-root :is\(([\s\S]*?)\)(?::(?:hover|focus-visible))?\s*\{([\s\S]*?)\}/g)]
        .filter(([, selectors, declarations]) => selectors.includes('.row-order-actions button') && /(?:border|background|box-shadow):/.test(declarations));
    assert.equal(themedOrderBlocks.length, 0);
});

test('basic folder pin switch has compact track geometry', () => {
    assert.match(settingsCss, /\.folder-pin-switch\s*\{[\s\S]*gap:\s*0;[\s\S]*min-height:\s*20px;[\s\S]*line-height:\s*0;/);
    assert.match(settingsCss, /\.folder-pin-switch-track\s*\{[\s\S]*box-sizing:\s*border-box;[\s\S]*width:\s*38px;[\s\S]*height:\s*20px;/);
    assert.match(settingsCss, /\.folder-pin-switch-knob\s*\{[\s\S]*top:\s*50%;[\s\S]*transform:\s*translateY\(-50%\);/);
    assert.match(settingsCss, /\.folder-pin-switch\.is-pinned \.folder-pin-switch-knob\s*\{[\s\S]*transform:\s*translate\(18px,\s*-50%\);/);
});

test('nested folder rendering keeps highlighted display HTML isolated from aria/title text', () => {
    assert.match(script, /const safeNameText = escapeHtml\(folderNameRaw\);/);
    assert.match(script, /const safeNameDisplayHtml = filter \? highlightSearchText\(folderNameRaw, filter\) : safeNameText;/);
    assert.doesNotMatch(script, /Open status breakdown|Open status details/);
    assert.match(script, /<span class="name-cell-text" data-fvplus-user-content>\$\{safeNameDisplayHtml\}<\/span>/);
    assert.match(script, /const showBreadcrumb = folderDepth > 0 \|\| Boolean\(filter\);/);
    assert.match(settingsCss, /\.name-cell-tree-guide\.is-branch::before\s*\{[\s\S]*border-end-start-radius:\s*12px/);
    assert.match(settingsCss, /\.name-cell-tree-guide\.is-branch::after\s*\{[\s\S]*border-radius:\s*50%/);
});

test('nested folder branch actions stay context-aware while integrity tools remain in advanced settings', () => {
    assert.match(script, /id:\s*branchCollapsed \? 'branchExpand' : 'branchCollapse'/);
    assert.match(script, /id:\s*branchPinned \? 'branchUnpin' : 'branchPin'/);
    assert.match(script, /label:\s*isBranch \? 'Export branch\.\.\.' : 'Export folder\.\.\.'/);
    assert.match(script, /label:\s*'Import into this folder\.\.\.'/);
    assert.match(page, /runTreeIntegrityCheck\('docker'/);
    assert.match(page, /runTreeIntegrityCheck\('vm'/);
    assert.match(script, /const setFolderBranchPinned = async \(type, folderId, pinned = true\) =>/);
    assert.match(script, /const exportFolderBranch = async \(type, folderId\) =>/);
    assert.match(script, /const importFolderBranch = async \(type, targetFolderId\) =>/);
    assert.match(script, /const run = async \(type, options = \{\}\) =>/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*setFolderBranchCollapse[\s\S]*setFolderBranchPinned[\s\S]*exportFolderBranch[\s\S]*importFolderBranch[\s\S]*runTreeIntegrityCheck/);
});

test('settings table layout uses preset-driven widths instead of drag-resize controls', () => {
    assert.match(script, /const SETTINGS_TABLE_WIDTH_PRESET_VALUES = Object\.freeze\(\{/);
    assert.match(script, /const buildEffectiveSettingsTableWidths = \(type\) => \{/);
    assert.match(script, /changeSettingsTableColumnWidthPreset = async \(type, key, value\) => \{/);
    assert.match(script, /settingsTableWidthPresetByType\[resolvedType\]\[targetKey\] = normalizeSettingsTableColumnWidthPreset\(value\);/);
    assert.doesNotMatch(script, /const stopActiveTableColumnResize = \(persist = true\) =>/);
    assert.doesNotMatch(script, /const SETTINGS_TABLE_RESIZE_GUIDE_ID = 'fv-settings-col-resize-guide';/);
    assert.doesNotMatch(script, /(?:captureCurrentColumnWidths|syncResizableTableLayout|bindTableColumnResizers)/);
    assert.doesNotMatch(script, /(?:columnWidthsByType|columnWidthModeByType|normalizeSettingsTableWidthMode)/);
    assert.match(script, /\$\(`\[data-fv-table-preset\^="\$\{resolvedType\}:"\]`\)\.removeClass\('is-active'\);/);
    assert.match(page, /id="docker-table-name-width"/);
    assert.match(page, /id="docker-table-actions-width"/);
    assert.match(page, /id="vm-table-name-width"/);
    assert.match(page, /id="vm-table-actions-width"/);
    assert.match(settingsCss, /Desktop widths are JS-driven/);
    assert.match(settingsCss, /\.folder-table table th\.col-name \{\s*text-align:\s*center;/);
    assert.match(settingsCss, /\.folder-table table th\.col-signals \{\s*text-align:\s*center;/);
    assert.doesNotMatch(settingsCss, /\.folder-table table th:nth-child\(1\),[\s\S]*\.folder-table table td:nth-child\(10\) \{ width: 5%; \}/);
});

test('status detail controls support simple balanced and detailed modes', () => {
    assert.match(page, /id="docker-status-display-mode"/);
    assert.match(page, /id="vm-status-display-mode"/);
    assert.match(page, /id="docker-status-trend-row"/);
    assert.match(page, /id="vm-status-trend-row"/);
    assert.match(script, /const normalizeStatusDisplayMode = \(value\) =>/);
    assert.match(script, /displayMode: normalizeStatusDisplayMode\(incoming\.displayMode\)/);
    assert.match(script, /if \(key === 'mode'\) \{[\s\S]*\} else if \(key === 'displayMode'\) \{/);
    assert.match(script, /status-display-mode/);
    assert.match(script, /const showTrendControl = status\.displayMode === 'detailed';/);
});

test('filter and view settings use responsive cards with Docker scoring sliders and VM resource thresholds', () => {
    assert.match(page, /id="docker-view-settings" class="toolbar-sort toolbar-sort-wide fv-view-settings-panel"/);
    assert.match(page, /id="vm-view-settings" class="toolbar-sort toolbar-sort-wide fv-view-settings-panel"/);
    assert.match(page, /Customize folder views, defaults, and visibility\./);
    assert.match(page, /class="settings-cards-grid fv-view-settings-grid"/);
    assert.match(page, /class="settings-mini-card fv-settings-card-privacy"/);
    assert.match(page, /data-fv-number-target="docker-status-warn-threshold"/);
    assert.match(page, /data-fv-number-target="docker-health-critical-threshold"/);
    assert.doesNotMatch(page, /data-fv-number-target="vm-health-critical-threshold"/);
    assert.match(page, /id="vm-resource-warn-vcpu"/);
    assert.match(page, /id="vm-resource-critical-gib"/);
    assert.match(script, /const syncViewSettingsRangeControls = \(type = ''\) =>/);
    assert.match(script, /numberInput\?\.dispatchEvent\?\.\(new win\.Event\('change', \{ bubbles: true \}\)\)/);
    assert.match(settingsCss, /\.fv-view-settings-grid\s*\{[\s\S]*grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/);
    assert.match(settingsCss, /@media \(max-width: 1450px\)[\s\S]*\.fv-view-settings-grid\s*\{[\s\S]*repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(settingsCss, /@media \(max-width: 760px\)[\s\S]*\.fv-view-settings-grid\s*\{[\s\S]*minmax\(0, 1fr\)/);
});

test('settings mode switches persist the user basic or advanced view choice', () => {
    assert.match(script, /const setSettingsMode = \(mode, \{ persistServer = false \} = \{\}\) => \{/);
    assert.match(script, /const previousMode = settingsUiState\.mode === 'advanced' \? 'advanced' : 'basic';/);
    assert.match(script, /writeSettingsStorage\(UI_MODE_STORAGE_KEY, settingsUiState\.mode, \{ delayMs: 60, idle: true \}\);/);
    assert.match(script, /if \(persistServer === true && previousMode !== settingsUiState\.mode\) \{\s*void persistSetupPrefsToServer\(\{ mode: settingsUiState\.mode \}\);\s*\}/);
    assert.match(script, /const storedMode = readSettingsStorage\(UI_MODE_STORAGE_KEY\);/);
    assert.match(script, /const hasLocalModePreference = storedMode === 'advanced' \|\| storedMode === 'basic';/);
    assert.match(script, /if \(!hasLocalModePreference && serverMode && !settingsLaunchOverrides\?\.mode\) \{\s*settingsUiState\.mode = serverMode;\s*\}/);
    assert.match(script, /if \(hasLocalModePreference && serverMode && serverMode !== settingsUiState\.mode\) \{\s*void persistSetupPrefsToServer\(\{ mode: settingsUiState\.mode \}\);\s*\}/);
    assert.match(script, /setSettingsMode\(mode, \{ persistServer: true \}\);/);
});

test('bulk assignment advanced UX includes filtering, selection helpers, and compatibility-safe fallback', () => {
    assert.match(page, /class="rules-panel bulk-module" data-fv-bulk-type="docker"/);
    assert.match(page, /class="rules-panel bulk-module" data-fv-bulk-type="vm"/);
    assert.match(page, /class="bulk-step-strip"/);
    assert.match(page, /id="docker-bulk-target-summary"/);
    assert.match(page, /id="vm-bulk-target-summary"/);
    assert.match(page, /id="docker-bulk-available-summary"/);
    assert.match(page, /id="vm-bulk-available-summary"/);
    assert.match(page, /id="docker-bulk-selected-summary"/);
    assert.match(page, /id="vm-bulk-selected-summary"/);
    assert.match(page, /id="docker-bulk-action-summary"/);
    assert.match(page, /id="vm-bulk-action-summary"/);
    assert.match(page, /id="docker-bulk-filter"/);
    assert.match(page, /id="vm-bulk-filter"/);
    assert.match(page, /id="docker-bulk-folder" data-fv-track-save="0"/);
    assert.match(page, /id="vm-bulk-folder" data-fv-track-save="0"/);
    assert.match(page, /id="docker-bulk-filter" type="search" placeholder="Search containers\.\.\." data-fv-track-save="0"/);
    assert.match(page, /id="vm-bulk-filter" type="search" placeholder="Search VMs\.\.\." data-fv-track-save="0"/);
    assert.match(page, /id="docker-bulk-selected-count"/);
    assert.match(page, /id="vm-bulk-selected-count"/);
    assert.match(page, /id="docker-bulk-items-list"/);
    assert.match(page, /id="vm-bulk-items-list"/);
    assert.match(page, /id="docker-bulk-items" class="bulk-items-legacy" data-fv-track-save="0"/);
    assert.match(page, /id="vm-bulk-items" class="bulk-items-legacy" data-fv-track-save="0"/);
    assert.match(page, /id="docker-bulk-preview"/);
    assert.match(page, /id="vm-bulk-preview"/);
    assert.match(page, /id="docker-bulk-result"/);
    assert.match(page, /id="vm-bulk-result"/);
    assert.match(page, /id="docker-bulk-retry-failed"/);
    assert.match(page, /id="vm-bulk-retry-failed"/);
    assert.match(page, /id="docker-bulk-help"/);
    assert.match(page, /id="vm-bulk-help"/);
    assert.match(page, /id="docker-bulk-assign-btn"/);
    assert.match(page, /id="vm-bulk-assign-btn"/);
    assert.match(script, /const getBulkAssignableNames = \(type\) =>/);
    assert.match(script, /const buildBulkAssignmentPlan = \(type, folderId, namesInput = null\) =>/);
    assert.match(script, /const clearBulkExecutionState = \(type\) =>/);
    assert.match(script, /const syncBulkWorkflowUi = \(type, planInput = null\) =>/);
    assert.match(script, /const updateBulkPrimaryAction = \(type, plan\) =>/);
    assert.match(script, /const updateBulkPreviewPanel = \(type\) =>/);
    assert.match(script, /const renderBulkChecklist = \(type, visibleNames\) =>/);
    assert.match(script, /const retryFailedBulkItems = async \(type\) =>/);
    assert.doesNotMatch(script, /const BULK_ASSIGN_CHUNK_SIZE = 40;/);
    assert.match(script, /in one atomic request/);
    assert.match(script, /const BULK_LIST_RENDER_CHUNK_SIZE = 120;/);
    assert.match(script, /const filterBulkItems = \(type, value = ''\) =>/);
    assert.match(script, /const bulkItemSelectionAction = \(type, action = 'all'\) =>/);
    assert.match(script, /const updateBulkSelectedCount = \(type\) =>/);
    assert.match(script, /const getBulkAssignmentApi = \(\(\) => \{/);
    assert.match(script, /registerActions\(window,\s*\{[\s\S]*retryFailedBulkItems[\s\S]*filterBulkItems[\s\S]*bulkItemSelectionAction[\s\S]*updateBulkSelectedCount/);
    assert.match(script, /utils && typeof utils\.normalizeFolderMembers === 'function'/);
    assert.match(script, /utils\.normalizeFolderMembers\(folder\?\.containers \|\| \[\]\)/);
    assert.match(libPhp, /function bulkAssignItemsToFolders\(string \$type, array \$assignments, \?array \$verifiedInventory = null, \$expectedRevision = null,\s*bool \$createSafetyBackup = false, \?string \$safetyBackupReason = null\): array/);
    assert.match(libPhp, /withConfigMutationLock\(static function \(\) use \(\$type, \$normalizedByFolder/);
    assert.match(libPhp, /writeRawFolderMap\(\$type, \$nextFolders\)/);
    assert.match(libPhp, /'skippedInvalid' => \$skippedInvalid/);
});
