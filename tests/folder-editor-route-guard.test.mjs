import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const folderJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.js');
const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
const dockerRuntimeActionsJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.actions.js');
const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');
const dashboardJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js');
const folderPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/Folder.page');
const folderRuntimeBootstrapJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.runtime-bootstrap.js');
const folderDiagnosticsBootstrapJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.diagnostics-bootstrap.js');
const folderEditorChromeJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.chrome.js');

test('folder editor runtime accepts query and hash bootstrap identity fallbacks', () => {
    assert.match(folderJs, /const readFolderEditorBootstrapSeed = \(\) =>/);
    assert.match(folderJs, /const readWindowNameFolderEditorBootstrapSeed = \(\) =>/);
    assert.match(folderJs, /const readCookieFolderEditorBootstrapSeed = \(\) =>/);
    assert.match(folderJs, /const EDITOR_DEBUG_BOOTSTRAP_STORAGE_KEY = 'fv\.folder\.editor\.debug\.bootstrap\.v1';/);
    assert.match(folderJs, /const recordFolderEditorBootstrapDebug = \(details = \{\}\) =>/);
    assert.match(folderJs, /const buildFolderEditorRefCandidates = \(\.\.\.values\) => Array\.from\(new Set/);
    assert.match(folderJs, /folderEditorBootstrapSeed\?\.type/);
    assert.match(folderJs, /folderEditorBootstrapSeed\?\.id/);
    assert.match(folderJs, /folderEditorBootstrapSeed\?\.folder/);
    assert.match(folderJs, /const folderEditorCookieBootstrap = readCookieFolderEditorBootstrapSeed\(\);/);
    assert.match(folderJs, /const folderEditorBootstrapSeed = editingFolderDefaults \? null : \(folderEditorWindowNameBootstrap \|\| folderEditorStorageBootstrap \|\| folderEditorCookieBootstrap\);/);
    assert.match(folderJs, /routeTargetRecovered: details\.routeTargetRecovered === true,/);
    assert.match(folderJs, /routeTargetMismatch: details\.routeTargetMismatch === true/);
    assert.match(folderJs, /const folderEditorHashParams = new URLSearchParams/);
    assert.match(folderJs, /const normalizedExpectedType = String\(expectedType \|\| ''\)\.trim\(\);/);
    assert.match(folderJs, /if \(normalizedExpectedType && normalizedType !== normalizedExpectedType\) \{/);
    assert.match(folderJs, /folderEditorHashParams\.get\('type'\)/);
    assert.match(folderJs, /folderEditorHashParams\.get\('id'\)/);
    assert.match(folderJs, /folderThemeSurfaceBinding\?\.runApply\('chrome-ready'\)/);
    assert.match(folderJs, /sampleRoot:\s*'body'/);
    assert.match(folderJs, /windowNameSeed=/);
    assert.match(folderJs, /storageSeedSummary=/);
    assert.match(folderJs, /windowNameSeedSummary=/);
    assert.match(folderJs, /cookieSeed=/);
    assert.match(folderJs, /navigationPrefillId=/);
    assert.match(folderJs, /foldersLoaded=/);
    assert.match(folderJs, /membersLoaded=/);
    assert.match(folderJs, /resolvedBy=/);
    assert.match(folderJs, /return safeType && safeId \? \{ type: safeType, id: safeId, folder \} : null;/);
    assert.match(folderJs, /folder:\s*payload\?\.folder && typeof payload\.folder === 'object'/);
    assert.match(folderJs, /window\.FolderViewPlusFolderEditorRuntimeLoaded = true;/);
    assert.match(folderJs, /window\.FolderViewPlusFolderEditorRuntimeBootStage = 'script-evaluated';/);
    assert.match(folderJs, /window\.FolderViewPlusFolderEditorRuntimeBootStage = 'runtime-ready';/);
    assert.match(folderJs, /const requestedFolderRefs = buildFolderEditorRefCandidates\(/);
    assert.match(folderJs, /for \(const candidateRef of requestedFolderRefs\) \{/);
    assert.match(folderJs, /currentEditFolderId = String\(resolvedEditFolder\?\.id \|\| ''\)\.trim\(\);/);
    assert.match(folderPage, /\$_COOKIE\['fv_folder_editor_bootstrap'\]/);
    assert.match(folderPage, /\$folderEditorPageMode = 'modern';/);
    assert.match(folderPage, /\$folderEditorPageModeSource = 'modern-only';/);
    assert.match(folderRuntimeBootstrapJs, /const runtimeMode = 'modern';/);
    assert.match(folderRuntimeBootstrapJs, /const scriptQueue = \[[\s\S]*folder\.editor\.hierarchy\.js[\s\S]*folder\.editor\.chrome\.js[\s\S]*folder\.editor\.parent-picker\.js[\s\S]*folder\.editor\.rules\.js[\s\S]*folder\.editor\.type-docker\.js[\s\S]*folder\.editor\.type-vm\.js[\s\S]*folder\.js/);
    assert.doesNotMatch(folderPage, /folder\.legacy\.js/);
    assert.match(folderDiagnosticsBootstrapJs, /win\.FolderViewPlusCopyFolderEditorBootstrapDiagnostics = async function copyFolderEditorBootstrapDiagnostics\(\)/);
    assert.match(folderDiagnosticsBootstrapJs, /const EDITOR_DEBUG_SURFACE_STORAGE_KEY = 'fv\.folder\.editor\.debug\.surface\.v1';/);
    assert.match(folderDiagnosticsBootstrapJs, /const buildDiagnosticsSnapshot = \(\) => \(\{/);
    assert.match(folderDiagnosticsBootstrapJs, /win\.FolderViewPlusCollectFolderEditorBootstrapDiagnostics = function collectFolderEditorBootstrapDiagnostics\(\)/);
    assert.match(folderDiagnosticsBootstrapJs, /win\.localStorage\.setItem\(EDITOR_DEBUG_SURFACE_STORAGE_KEY,\s*JSON\.stringify\(buildDiagnosticsSnapshot\(\)\)\);/);
    assert.match(folderDiagnosticsBootstrapJs, /win\.FolderViewPlusReportFolderEditorBootstrap = function reportFolderEditorBootstrap\(\{/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapBanner"/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapSummary"/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapDetailsText"/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapDebug"/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapCopy"/);
    assert.match(folderPage, /id="fvFolderEditorBootstrapDisclosure"/);
    assert.doesNotMatch(folderPage, /data-default-html=/);
    assert.match(folderDiagnosticsBootstrapJs, /button\.replaceChildren\(doc\.createTextNode/);
    assert.match(folderDiagnosticsBootstrapJs, /button\.replaceChildren\(\.\.\.template\.map/);
    assert.doesNotMatch(folderDiagnosticsBootstrapJs, /\.innerHTML\s*=/);
    assert.match(folderDiagnosticsBootstrapJs, /syncSurfaceState\(\);/);
    assert.match(folderEditorChromeJs, /root\.FolderViewPlusReportFolderEditorBootstrap =/);
    assert.match(folderEditorChromeJs, /const pageReportFolderEditorBootstrap = typeof root\.FolderViewPlusReportFolderEditorBootstrap === 'function'/);
    assert.match(folderEditorChromeJs, /pageReportFolderEditorBootstrap\(\{\s*summary,\s*details,\s*debug,\s*tone,\s*stage: String\(root\.FolderViewPlusFolderEditorRuntimeBootStage \|\| ''\)\s*\}\);/);
    assert.match(folderEditorChromeJs, /Folder editor runtime stalled during bootstrap\./);
    assert.match(folderEditorChromeJs, /<details id="fvEditorBootstrapDetails" class="fv-editor-bootstrap-disclosure">/);
    assert.match(folderEditorChromeJs, /<summary id="fvEditorBootstrapSummary" class="fv-editor-bootstrap-summary">Bootstrap diagnostics<\/summary>/);
    assert.match(folderEditorChromeJs, /root\.addEventListener\('error'/);
    assert.match(folderEditorChromeJs, /root\.addEventListener\('unhandledrejection'/);
});

function editorReads() {
    const block = (first, after) => {
        const start = folderJs.indexOf(first);
        const end = folderJs.indexOf(after, start);
        assert.ok(start >= 0 && end > start, first);
        return folderJs.slice(start, end);
    };
    const run = new Function('window', 'requestClient', `
        const reviewingDraft = false, folderThemeSurfaceBinding = null, folderEditorRegexSelectionApi = null,
            folderEditorMemberListApi = null, folderEditorMembersApi = null, folderWebuiProfilesApi = null;
        ${block('const registerFolderEditorModuleTeardown =', 'const resetStatusColorDefaults')}
        const setValidationBannerState = message => { window.failure = message; };
        const startFolderEditorRuntime = async () => {
            registerFolderEditorModuleTeardown();
            const type = 'vm', cacheBust = 42, review = null, utils = { normalizeFolderMap: value => value };
            const createFolderMap = () => ({}), normalizeFolderRecordForEditor = folder => folder;
            const setFolderMapEntry = (map, id, folder) => { map[id] = folder; };
            let allFoldersById = { cached: { name: 'Stale' } }, folderEditorExpectedFolderRevision = 1;
            ${block('const { signal } = editorStartup;', 'let currentEditFolder = null;')}
            ${block('const result = await inventoryRequest;', 'choose = Object.values(memberInventory)')}
            return { allFoldersById, folderEditorExpectedFolderRevision, memberInventory };
        };
        return ${block('startFolderEditorRuntime().catch((error)', '})(window, window.jQuery')}
    `);
    const window = new EventTarget();
    const requests = [];
    const done = run(window, { getJson(url, options) {
        const { promise, resolve, reject } = Promise.withResolvers();
        requests.push({ url, options, resolve, reject });
        return promise;
    } });
    assert.equal(requests.length, 2, 'both reads must start before either response arrives');
    const hide = persisted => window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }));
    return { window, done, hide, config: requests[0], members: requests[1] };
}

test('editor loads members concurrently while publishing the authoritative folder map and revision together', async () => {
    const { window, done, hide, config, members } = editorReads();
    const folders = { canonical: { name: 'Latest', icon: '/new.png' } };
    const inventory = { member: { Name: 'example' } };
    const { signal } = config.options;
    assert.equal(config.url, '/plugins/folderview.plus/server/read.php');
    assert.deepEqual(config.options, { data: { type: 'vm', includeMetadata: 1, nocache: 1, _: 42 }, cache: false, signal });
    assert.equal(members.url, '/plugins/folderview.plus/server/read_info.php');
    assert.deepEqual(members.options, { data: { type: 'vm', mode: 'state', _: 42 }, cache: false, signal });
    hide(true);
    assert.equal(signal.aborted, false);
    config.resolve({ folders, metadata: { folderRevision: 2 } });
    await Promise.resolve();
    assert.equal(window.FolderViewPlusFolderEditorRuntimeBootStage, 'folders-loaded');
    members.resolve(inventory);
    assert.deepEqual(await done, { allFoldersById: folders, folderEditorExpectedFolderRevision: 2, memberInventory: inventory });
});

test('editor observes an early inventory failure and rejects invalid configuration without waiting for inventory', async () => {
    const early = editorReads();
    early.members.reject(new Error('inventory unavailable'));
    await new Promise(setImmediate);
    early.config.resolve({ folders: {}, metadata: { folderRevision: 0 } });
    await assert.rejects(early.done, /inventory unavailable/);
    const invalid = editorReads();
    invalid.config.resolve({ folders: {} });
    await assert.rejects(invalid.done, /Folder configuration snapshot is invalid/);
    assert.equal(invalid.members.options.signal.aborted, true);
    invalid.members.reject(new Error('aborted'));
});

test('editor ignores late startup responses and abort errors after navigation', async () => {
    for (const configReady of [false, true]) {
        const { hide, config, members, window, done } = editorReads();
        const snapshot = { folders: {}, metadata: { folderRevision: 1 } };
        if (configReady) { config.resolve(snapshot); await Promise.resolve(); }
        hide(false);
        assert.equal(config.options.signal.aborted, true);
        assert.equal(members.options.signal.aborted, true);
        if (configReady) members.reject(new Error('aborted'));
        else { config.resolve(snapshot); members.resolve({}); }
        assert.equal(await done, undefined);
        assert.equal(window.failure, undefined);
        assert.equal(window.FolderViewPlusFolderEditorRuntimeBootStage, configReady ? 'folders-loaded' : undefined);
    }
});

test('folder editor URLs duplicate folder identity into the hash for navigation-safe fallback', () => {
    assert.match(dockerRuntimeActionsJs, /const EDITOR_WINDOW_NAME_PREFIX = 'fv\.folder\.editor\.v1:'/);
    assert.match(dockerRuntimeActionsJs, /const EDITOR_BOOTSTRAP_COOKIE_NAME = 'fv_folder_editor_bootstrap';/);
    assert.match(dockerRuntimeActionsJs, /const EDITOR_DEBUG_LAUNCH_STORAGE_KEY = 'fv\.folder\.editor\.debug\.launch\.v1';/);
    assert.match(dockerRuntimeActionsJs, /const recordFolderEditorLaunchDebug = \(sourcePage, folderType, id, targetUrl\) =>/);
    assert.match(dockerRuntimeActionsJs, /win\.name = `\$\{EDITOR_WINDOW_NAME_PREFIX\}\$\{payload\}`;/);
    assert.match(dockerJs, /const editFolder = \(id, options = \{\}\) => getDockerRuntimeActionsApi\(\)\?\.editFolder\?\.\(id, options\);/);
    assert.match(vmJs, /const EDITOR_WINDOW_NAME_PREFIX = 'fv\.folder\.editor\.v1:'/);
    assert.match(vmJs, /const EDITOR_BOOTSTRAP_COOKIE_NAME = 'fv_folder_editor_bootstrap';/);
    assert.match(vmJs, /const EDITOR_DEBUG_LAUNCH_STORAGE_KEY = 'fv\.folder\.editor\.debug\.launch\.v1';/);
    assert.match(vmJs, /const recordFolderEditorLaunchDebug = \(sourcePage, folderType, id, targetUrl\) =>/);
    assert.match(vmJs, /window\.name = `\$\{EDITOR_WINDOW_NAME_PREFIX\}\$\{payload\}`;/);
    assert.doesNotMatch(dashboardJs, /const EDITOR_WINDOW_NAME_PREFIX = 'fv\.folder\.editor\.v1:'/);
    assert.doesNotMatch(dashboardJs, /const EDITOR_BOOTSTRAP_COOKIE_NAME = 'fv_folder_editor_bootstrap';/);
    assert.doesNotMatch(dashboardJs, /const EDITOR_DEBUG_LAUNCH_STORAGE_KEY = 'fv\.folder\.editor\.debug\.launch\.v1';/);
    assert.doesNotMatch(dashboardJs, /window\.name = `\$\{EDITOR_WINDOW_NAME_PREFIX\}\$\{payload\}`;/);
    assert.match(dockerRuntimeActionsJs, /return `\/Docker\/Folder\?\$\{params\.toString\(\)\}#\$\{hashParams\.toString\(\)\}`;/);
    assert.match(dockerRuntimeActionsJs, /const buildDockerFolderEditorUrl = \(id = '', options = \{\}\) => \{/);
    assert.match(dockerRuntimeActionsJs, /params\.set\('parentId', parentId\);/);
    assert.match(dockerRuntimeActionsJs, /hashParams\.set\('parentId', parentId\);/);
    assert.match(dockerJs, /const buildDockerFolderEditorUrl = \(id = '', options = \{\}\) => \{[\s\S]*actionsApi\.buildDockerFolderEditorUrl\(id, options\)/);
    assert.match(vmJs, /return `\/VMs\/Folder\?\$\{params\.toString\(\)\}#\$\{hashParams\.toString\(\)\}`;/);
    assert.doesNotMatch(dashboardJs, /return `\$\{location\.pathname\}\/Folder\?\$\{params\.toString\(\)\}#\$\{hashParams\.toString\(\)\}`;/);
});

test('docker folder context can create a new child folder with parent preselected', () => {
    assert.match(folderJs, /const requestedCreateParentId = editingFolderDefaults \? '' : String\(/);
    assert.match(folderJs, /folderEditorQueryParams\.get\('parentId'\)/);
    assert.match(folderJs, /folderEditorHashParams\.get\('parentId'\)/);
    assert.match(folderJs, /const applyRequestedCreateParentToNewFolder = async \(foldersMap = \{\}\) => \{/);
    assert.match(folderJs, /refreshParentFolderChooser\(foldersMap, parentId, new Set\(\)\);/);
    assert.match(folderJs, /await applySmartDefaultsFromParent\(parentId, \{ force: true \}\);/);
    assert.match(folderJs, /const appliedRequestedParent = await applyRequestedCreateParentToNewFolder\(folders\);/);
    assert.match(dockerRuntimeActionsJs, /const createChildFolder = \(parentId\) => \{/);
    assert.match(dockerRuntimeActionsJs, /buildDockerFolderEditorUrl\('', \{ parentId: safeParentId \}\)/);
    assert.match(dockerJs, /const createChildFolder = \(id\) => \{/);
    assert.match(dockerJs, /actionsApi\.createChildFolder\(id\);/);
    assert.match(dockerJs, /text:\s*'Add child folder'/);
    assert.match(dockerJs, /createChildFolder\(id\);/);
});
