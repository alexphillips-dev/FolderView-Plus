import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const dashboardJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js');
const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');
const require = createRequire(import.meta.url);
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');

test('Settings VM action eligibility matches graceful bulk Stop and preserves suspended-state resume', () => {
    const names = ['running', 'paused', 'unknown', 'incompatible-state', 'pmsuspended', 'stopped', 'shutdown', 'missing'];
    const infoByName = Object.fromEntries(names.map(name => [name, name === 'missing' ? {} : { state: name }]));
    const expected = { start: ['stopped'], stop: ['running'],
        pause: ['running'], resume: ['paused', 'pmsuspended'] };
    for (const action of Object.keys(expected)) {
        const plan = utils.planFolderRuntimeAction({ type: 'vm', folderId: 'vms', folder: { containers: names }, names, infoByName, rules: [], action });
        assert.deepEqual(plan.eligible.map(row => row.name).sort(), expected[action]);
        assert.deepEqual(plan.countsByState, { started: 1, paused: 2, stopped: 1, unknown: 4 });
    }
});

test('dashboard docker folder action keeps restart distinct from resume', () => {
    assert.doesNotMatch(dashboardJs, /actionFolderDocker\(/);
    assert.doesNotMatch(dashboardJs, /case "resume":/);
    assert.doesNotMatch(dashboardJs, /case "restart":/);
});

test('dashboard folder action errors do not trigger an immediate second reload', () => {
    assert.match(dashboardJs, /dashboardHostAdapterModule\.getOrCreate\(/);
    assert.match(dashboardJs, /runtimeHostAdapter: dashboardDockerHostAdapter/);
    assert.match(dashboardJs, /prepareFolderRequests: prepareDashboardFolderRequestsForType/);
    assert.match(dashboardJs, /renderFolders: renderDashboardWidget/);
    assert.match(dashboardJs, /dashboardHostAdapter\.bind\(\);/);
    assert.doesNotMatch(dashboardJs, /window\.loadlist\s*=(?!=)/);
    assert.doesNotMatch(dashboardJs, /\$\.ajaxPrefilter\(/);
    assert.doesNotMatch(dashboardJs, /if\(errors\.length > 0\) \{\s*swal\(\{/);
    assert.doesNotMatch(dashboardJs, /}, loadlist\);\s*}\s*loadlist\(\);\s*\$\('div\.spinner\.fixed'\)\.hide\('slow'\);/s);
});

test('vm pin persistence and folder action error handling avoid stale reloads', () => {
    assert.match(vmJs, /const toggleVmFolderPin = async \(folderId,\s*requestedPinned = !isVmFolderPinned\(folderId\)\) =>/);
    assert.match(vmJs, /toggleVmFolderPin\(id,\s*!pinned\);/);
    assert.match(vmJs, /queueIfBusy:\s*true,\s*onIntent:\s*\(\) => \{[\s\S]*applyVmPinnedFolderIds\(nextPinned\);[\s\S]*refreshVmFolderQuickActionStates\(\);/);
    assert.match(vmJs, /async \(intent\) => \{[\s\S]*if \(!intent\.isLatest\(\)\) \{\s*return;\s*\}/);
    assert.match(vmJs, /applyVmPinnedFolderIds\(Array\.isArray\(response\?\.prefs\?\.pinnedFolderIds\) \? response\.prefs\.pinnedFolderIds : nextPinned\);\s*refreshVmFolderQuickActionStates\(\);/s);
    assert.doesNotMatch(vmJs, /applyVmPinnedFolderIds\(Array\.isArray\(response\?\.prefs\?\.pinnedFolderIds\) \? response\.prefs\.pinnedFolderIds : nextPinned\);\s*refreshVmFolderQuickActionStates\(\);\s*queueLoadlistRefresh\(/s);
    assert.match(vmJs, /const assertVmPrefsSaveResponse = \(response, fallbackMessage = 'Failed to save VM preferences\.'\) => \{/);
    assert.match(vmJs, /const fetchVmPinnedFolderPrefs = async \(\) => \{/);
    assert.match(vmJs, /const confirmedPrefs = await fetchVmPinnedFolderPrefs\(\);/);
    assert.match(vmJs, /throw new Error\('VM pinned folders did not persist\.'\);/);
    assert.match(vmJs, /rememberVmPinnedFolderIdsOverride\(nextPinned\);/);
    assert.match(vmJs, /folderTypePrefs = applyVmPinnedFolderPrefsOverride\(normalizeVmPrefsResponse\(prefsResponse\)\);/);
    assert.match(vmJs, /const cacheBust = Date\.now\(\);[\s\S]*?const snapshotRequest = createVmRuntimeRequest\(runtimeSnapshotApi\.buildUrl\('vm', 'full', \{[\s\S]*?cacheBust[\s\S]*?\}\)/);
    assert.match(vmJs, /createProjectedBundle\([\s\S]*?\['folders', 'order', 'runtime', 'unraidOrder', 'prefsResponse'\]/);
    const settleActions = vmJs.slice(vmJs.indexOf('const settleVmFolderActions ='), vmJs.indexOf('const actionFolder ='));
    assert.match(settleActions, /nativeActions\.showNativeActionFailures\(results,/);
    assert.match(settleActions, /await vmLifecycleApi\.run\(accepted, \{ source \}\);/);
    assert.match(settleActions, /accepted\.length < results\.length[\s\S]*?await refreshVmRuntimeStateInPlace\(\);/);
    assert.doesNotMatch(settleActions, /queueLoadlistRefresh\(\)/);
});

test('vm page reloads when settings changes vm pinned folders', () => {
    assert.match(vmJs, /const PINNED_FOLDER_CHANGE_STORAGE_KEY = 'fv\.folderviewplus\.pinnedFolders\.changed\.v1';/);
    assert.match(vmJs, /const PINNED_FOLDER_CHANGE_EVENT = 'fvplus:pinned-folders-changed';/);
    assert.match(vmJs, /const applyVmSettingsPinSyncPayload = \(payload\) => \{/);
    assert.match(vmJs, /const bindVmSettingsPinSyncListener = \(\) => \{/);
    assert.match(vmJs, /window\.addEventListener\('storage', \(event\) => \{/);
    assert.match(vmJs, /window\.addEventListener\(PINNED_FOLDER_CHANGE_EVENT, \(event\) => \{/);
    assert.match(vmJs, /payload\.type !== 'vm'/);
    assert.match(vmJs, /clearVmPinnedFolderIdsOverride\(\);\s*queueLoadlistRefresh\(\);/s);
    assert.match(vmJs, /queueLoadlistRefresh\(\);/);
});
