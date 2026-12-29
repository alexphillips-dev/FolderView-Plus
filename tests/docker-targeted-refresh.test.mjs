import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const read = name => fs.readFileSync(new URL(root + name, import.meta.url), 'utf8');
const dockerRuntimeInfoModule = require(root + 'docker.runtime.info.js');
const utils = require(root + 'folderviewplus.utils.js');
const docker = read('docker.js');
const block = (start, end) => docker.slice(docker.indexOf(start), docker.indexOf(end, docker.indexOf(start)));
const memberId = 'a'.repeat(64);
const state = { member: { id: memberId, running: true }, sibling: { id: 'b'.repeat(64), running: false },
    outside: { id: 'c'.repeat(64), running: true } };

function fixture(unrendered = false) {
    const folders = {
        parent: { name: 'Parent', containers: unrendered ? [] : {}, status: { expanded: true } },
        child: { name: 'Child', parentId: 'parent', containers: unrendered ? [] : { member: {} }, regex: '^member$' },
        other: { name: 'Other', containers: unrendered ? ['sibling'] : { sibling: {} } }
    };
    const maps = [], statuses = [], full = [], events = {}, window = { FolderViewPlusFoundationModules: require(root + 'folderviewplus.membership.js') };
    vm.runInNewContext(read('folderviewplus.runtime-snapshot.js'), { window, Set });
    const context = vm.createContext({
        window, document: {}, $: null, utils, dockerRuntimeInfoModule, dockerFolderGroupingModule: null,
        runtimeSnapshotApi: window.FolderViewPlusRuntimeSnapshot, dockerRuntimeInfoApi: null,
        getFolderLabelValue() {}, FOLDER_LABEL_KEYS: [], folderTypePrefs: {}, globalFolders: folders,
        resolvePreferredWebuiValue: () => '', isDockerHostUpdateSyncSuspended: () => false,
        folderHasChildren: id => id === 'parent', getFolderDescendants: id => id === 'parent' ? ['child'] : [],
        getFolderAncestors: id => id === 'child' ? ['parent'] : [],
        getDockerPreviewActionsApi: () => ({ syncDockerRuntimeRows: rows => { events.rows = Object.keys(rows); } }),
        getFolderRuntimeContainers: folder => { maps.push(folder.name); return api.getFolderRuntimeContainers(folder); },
        buildRuntimeContainerMapForFolder: (id, nested) => {
            maps.push(folders[id].name);
            return api.buildRuntimeContainerMapForFolder(id, nested);
        },
        syncDockerFolderMemberRows() {}, syncParentFolderVisualState: (id, expanded) => { events.parent = [id, expanded]; },
        syncDockerLeafFolderPreviewActions: id => { events.leaf = id; },
        updateFolderRowStatusFromContainers: (id, folder, entries) => statuses.push([id, Object.keys(entries)]),
        renderRuntimeHealthBadge: () => { events.health = true; }, resolveDockerPageViewMode: () => 'folderview',
        dockerRuntimeActionBarApi: { sync: (mode, ids) => { events.toolbar = [mode, ...ids]; } },
        dockerQuickFinderApi: { refresh: () => { events.finder = true; } },
        refreshDockerPreviewTooltipContent: names => { events.tooltips = names && [...names]; },
        refreshDockerFolderQuickActionStates: () => full.push('quick'), applyDockerFocusedFolderState: () => full.push('focus'),
        dockerHiddenFoldersApi: { applyVisibility: () => full.push('visibility') },
        applyDockerRuntimeToolbarFilterState: () => full.push('filters'), renderDockerRuntimeActionBar: () => full.push('toolbar'),
        dockerRuntimeStateStore: { set: data => { events.reconciliation = data.rowReconciliation; } },
        queueDockerSupportBundlePageSnapshot() {}, queueLoadlistRefresh: opts => { events.reload = opts.reloadSource; }
    });
    vm.runInContext([
        block('const getDockerRuntimeInfoApi =', 'const getDockerPreviewActionsApi ='),
        block('const syncDockerVisibleFoldersFromRuntimeCache =', 'const readDockerListViewMode ='),
        'globalThis.sync = syncDockerVisibleFoldersFromRuntimeCache;'
    ].join('\n'), context);
    const api = vm.runInContext('getDockerRuntimeInfoApi()', context);
    context.dockerRuntimeInfoByName = api.normalizeDockerRuntimeInfoMap(state, {});
    return { context, api, folders, maps, statuses, full, events };
}

test('Docker patches a nested member, its parent summary and active filters without rebuilding unrelated maps', () => {
    const { context, maps, statuses, full, events } = fixture();
    context.sync(['member', 'member']);
    assert.deepEqual(maps, ['Child', 'Parent']);
    assert.deepEqual(statuses, [['child', ['member']], ['parent', ['member']]]);
    assert.deepEqual(events.parent, ['parent', true]);
    assert.equal(events.leaf, 'child');
    assert.deepEqual(events.toolbar, ['folderview', 'child', 'parent']);
    assert.deepEqual(events.rows, ['member']);
    assert.deepEqual(events.tooltips, ['member']);
    assert.ok(events.health && events.finder);
    assert.deepEqual(full, []);
    assert.equal(events.reconciliation.patchedFolders, 2);
    assert.doesNotMatch(JSON.stringify(events.reconciliation), /member|child|parent/);
});

test('Unassigned Docker changes patch native rows without refreshing any folder', () => {
    const { context, maps, full, events } = fixture();
    context.sync(new Set(['outside']));
    assert.deepEqual(events.rows, ['outside']);
    assert.deepEqual(events.tooltips, ['outside']);
    assert.deepEqual(events.toolbar, ['folderview']);
    assert.deepEqual(maps, []);
    assert.deepEqual(full, []);
});

test('Unresolved saved arrays and explicit full refreshes retain the full Docker reconciliation path', () => {
    for (const [unrendered, names] of [[true, ['member']], [false, null]]) {
        const { context, maps, full, events } = fixture(unrendered);
        context.sync(names);
        assert.deepEqual(maps, ['Parent', 'Child', 'Other']);
        assert.deepEqual(events.rows, Object.keys(state));
        assert.deepEqual(full, ['quick', 'focus', 'visibility', 'filters', 'toolbar']);
        assert.equal(events.reconciliation.mode, 'full-cache-sync');
    }
});

test('Docker requests regrouping on an identity change even after a targeted refresh', () => {
    const { context, api, maps, events } = fixture();
    const folders = { child: { name: 'Child', containers: ['member'] } };
    api.setMembershipSnapshot(utils.buildMembershipSnapshot({ type: 'docker', folders,
        infoByName: context.dockerRuntimeInfoByName, names: Object.keys(state) }));
    context.sync(['member']);
    assert.deepEqual(maps, ['Child', 'Parent']);
    maps.length = 0;
    context.dockerRuntimeInfoByName = api.normalizeDockerRuntimeInfoMap({ ...state, member: { id: 'd'.repeat(64) } });
    context.sync(['member']);
    assert.deepEqual(maps, []);
    assert.equal(events.reload, 'plugin-config-revision');
});

test('Partial detail responses target only accepted identities and keep names out of diagnostics', () => {
    const { context, api, maps, events } = fixture();
    const detail = { Id: memberId, info: { Id: memberId, State: {}, Shell: 'bash' } };
    const result = api.mergeDockerRuntimeDetailInfoMap({ member: detail, sibling: detail, extra: detail });
    assert.deepEqual(result.enrichedNames, ['member']);
    assert.equal(result.diagnostics.enrichedCount, 1);
    assert.ok(Object.values(result.diagnostics).every(value => typeof value === 'number'));
    context.dockerRuntimeInfoByName = result.runtimeMap;
    context.sync(result.enrichedNames);
    assert.deepEqual(maps, ['Child', 'Parent']);
    assert.deepEqual(events.rows, ['member']);
});
