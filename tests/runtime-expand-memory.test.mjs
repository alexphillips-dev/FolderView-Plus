import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
const dockerRuntimeHierarchyJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.hierarchy.js');
const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');
const runtimeStateObserverJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.runtime.state-observers.js');
const dashboardJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js');

test('Dashboard pagehide flushes its shared pending writer before lifecycle disposal', () => {
    const release = dashboardJs.match(/window\.addEventListener\('pagehide', function releaseDashboardPage\(event\) \{[\s\S]*?^\}\);/m)?.[0] || '';
    assert.match(release, /\{\s*dashboardStorageWriter\?\.flush\?\.\(\);\s*if \(event\?\.persisted\) return;/);
    assert.match(release, /dashboardQuickRailController\?\.dispose\?\.\(\);[\s\S]*dashboardAdvancedPreviewApi\?\.detachAll\(\);\s*Object\.values\(dashboardUnassignedGroups\)\.forEach\(group => group\?\.clear\(\)\);\s*dashboardLiveRefreshController\.dispose\(\);/);
});

test('docker runtime persists expanded/collapsed folder state and restores it during render', () => {
    assert.match(dockerJs, /DOCKER_EXPANDED_STATE_KEY/);
    assert.match(dockerJs, /readDockerServerExpandedStateMap/);
    assert.match(dockerJs, /const buildDockerExpandedStateMap = \(folders, previousFolders = \{\}, serverMap = \{\}\) =>/);
    assert.match(dockerJs, /const persistDockerExpandedStateFromGlobal = \([^)]*\) =>/);
    assert.match(dockerJs, /const persistDockerExpandedStateFromDom = \(\) =>/);
    assert.match(dockerJs, /const ensureDockerExpandedStateLifecycleHooks = \(\) =>/);
    assert.match(dockerJs, /createExpandedStateController\(/);
    assert.match(dockerJs, /syncDelayMs:\s*DOCKER_EXPANDED_STATE_SYNC_DELAY_MS,/);
    assert.match(runtimeStateObserverJs, /win\.addEventListener\('pagehide', persistStateFromDom,\s*\{\s*passive:\s*true\s*\}\)/);
    assert.match(dockerJs, /const expandedStateById = buildDockerExpandedStateMap\(\s*\{ \.\.\.dockerFolderRenderRecovery\.failedFolders\(\), \.\.\.foldersDone \},\s*previousFolders,\s*readDockerServerExpandedStateMap\(\)\s*\);/);
    assert.match(dockerJs, /const hasKnownParent = !!\(parentId && Object\.prototype\.hasOwnProperty\.call\(foldersDone, parentId\)\);/);
    assert.match(dockerJs, /dropDownButton\(id, false\);/);
    assert.match(dockerJs, /const dropDownButton = \(id, persistState = true\) =>/);
    assert.match(dockerJs, /hierarchyApi\.dropDownButton\(id,\s*persistState\);/);
    assert.match(dockerRuntimeHierarchyJs, /const dropDownButton = \(id,\s*persistState = true\) =>/);
    assert.match(dockerRuntimeHierarchyJs, /if \(persistState\) \{\s*persistExpandedStateFromGlobal\(\);\s*\}/);
});

test('vm runtime persists expanded/collapsed folder state and restores it during render', () => {
    assert.match(vmJs, /VM_EXPANDED_STATE_KEY/);
    assert.match(vmJs, /readVmServerExpandedStateMap/);
    assert.match(vmJs, /syncVmExpandedStateToServer/);
    assert.match(vmJs, /const readVmExpandedStateMap = \(\) =>/);
    assert.match(vmJs, /const buildVmExpandedStateMap = \(folders, previousFolders = \{\}, serverMap = \{\}\) =>/);
    assert.match(vmJs, /const persistVmExpandedStateFromGlobal = \([^)]*\) =>/);
    assert.match(vmJs, /const persistVmExpandedStateFromDom = \(\) =>/);
    assert.match(vmJs, /const ensureVmExpandedStateLifecycleHooks = \(\) =>/);
    assert.match(vmJs, /createExpandedStateController\(/);
    assert.match(runtimeStateObserverJs, /win\.addEventListener\('pagehide', persistStateFromDom,\s*\{\s*passive:\s*true\s*\}\)/);
    assert.match(vmJs, /const expandedStateById = buildVmExpandedStateMap\(\s*\{ \.\.\.vmFolderRenderRecovery\.failedFolders\(\), \.\.\.foldersDone \},\s*previousFolders,\s*readVmServerExpandedStateMap\(\)\s*\);/);
    assert.match(vmJs, /const hasKnownParent = !!\(parentId && Object\.prototype\.hasOwnProperty\.call\(foldersDone, parentId\)\);/);
    assert.match(vmJs, /dropDownButton\(id, false\);/);
    assert.match(vmJs, /const dropDownButton = \(id, persistState = true\) =>/);
    assert.match(vmJs, /if \(persistState\) \{\s*persistVmExpandedStateFromGlobal\(\);\s*\}/);
});
