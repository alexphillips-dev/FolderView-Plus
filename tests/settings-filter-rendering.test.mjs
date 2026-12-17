import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const scripts = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const require = createRequire(import.meta.url);
const health = require(scripts + 'folderviewplus.settings-health.js');
const utils = require(scripts + 'folderviewplus.utils.js');
const main = fs.readFileSync(new URL(scripts + 'folderviewplus.js', import.meta.url), 'utf8');
const definition = name => {
    const start = main.indexOf('const ' + name + ' = ');
    const end = main.indexOf('\n};', start);
    assert.ok(start >= 0 && end > start);
    return main.slice(start, end + 3) + '\n' + name;
};

test('Settings reads viewport layout once per table pass and updates after resizing', () => {
    const writes = [], reads = [];
    const style = { setProperty: (key, value) => writes.push(value), removeProperty: () => writes.push(null) };
    const columns = { name: {}, status: {} };
    const single = vm.runInNewContext(definition('applySingleColumnWidth'), {
        TABLE_COLUMN_RESIZE_CONFIG_BY_TYPE: { docker: columns },
        getSettingsTableElement: () => ({ querySelectorAll: () => [{ style }, { style }] }),
        normalizeSingleColumnWidth: (type, key, width) => width
    });
    const apply = vm.runInNewContext(definition('applyColumnWidths'), {
        TABLE_COLUMN_RESIZE_KEYS_BY_TYPE: { docker: Object.keys(columns) },
        buildEffectiveSettingsTableWidths: () => ({ name: 140, status: 80 }), applySingleColumnWidth: single,
        shouldUseCompactMobileLayout: () => reads.push(writes.length) > 1
    });
    apply('docker');
    apply('docker');
    assert.deepEqual(reads, [0, 12]);
    assert.deepEqual(writes, [...Array(6).fill('140px'), ...Array(6).fill('80px'), ...Array(12).fill(null)]);
});

test('Settings filters never downgrade a queued full refresh in either order', () => {
    const frames = [], result = [];
    const schedule = vm.runInNewContext(definition('scheduleTableRender'), {
        normalizeManagedType: type => type, pendingTableFilters: new Set(),
        pendingTableRenderFrameByType: { docker: null, vm: null },
        window: { requestAnimationFrame: callback => frames.push(callback) },
        renderFilteredTable: type => { result.push('filter ' + type); return true; },
        renderTable: type => result.push('full ' + type)
    });
    const filter = { filterOnly: true };
    schedule('docker', filter);
    schedule('docker');
    schedule('vm', filter);
    schedule('vm', filter);
    frames.splice(0).forEach(render => render());
    schedule('vm');
    schedule('vm', filter);
    frames.splice(0).forEach(render => render());
    assert.deepEqual(result, ['full docker', 'filter vm', 'full vm']);
});

test('Settings rejects stale folder, preference, runtime and collapse snapshots before filtering', () => {
    const view = { source: {}, orderPrefs: {}, info: {}, runtimeState: 'ready', compact: false, collapsedParents: new Set() };
    const state = { ...view };
    const filter = vm.runInNewContext(definition('renderFilteredTable'), {
        folderTableViews: new Map([['vm', view]]), tableIdByType: { vm: 'vm' },
        document: { querySelector: () => ({}) }, isSettingsConfigurationUnavailable: () => false,
        typeFolders: () => state.source, getSettingsFolderOrderPrefs: () => state.orderPrefs,
        infoByType: { vm: state.info }, runtimeHydrationStateByType: { vm: state.runtimeState },
        shouldUseCompactMobileLayout: () => false, collapsedTreeParentsByType: { vm: state.collapsedParents }
    });
    for (const key of Object.keys(state)) {
        view[key] = {};
        assert.equal(filter('vm'), false, key);
        view[key] = state[key];
    }
});

test('Settings mobile sibling positions follow the displayed hierarchy and include filtered siblings', () => {
    const folders = { z: { name: 'Zulu' }, a: { name: 'Alpha' }, child: { name: 'Child', parentId: 'a' } };
    const rowData = new Map(Object.keys(folders).map(id => [id, {}]));
    const prepare = vm.runInNewContext(definition('prepareSettingsFolderRows'), {
        prefsByType: { docker: { pinnedFolderIds: ['a'], autoRules: [{ folderId: 'child' }] } },
        buildFolderPathLabel: (_type, id) => id === 'child' ? 'Alpha / Child' : folders[id].name
    });
    prepare('docker', { folders, rowData, hierarchyMeta: utils.buildFolderHierarchyModel(folders, { orderedIds: ['a', 'child', 'z'] }) });
    assert.deepEqual(Array.from(rowData.get('z').siblings), ['a', 'z']);
    assert.equal(rowData.get('z').siblingIndex, 1);
    assert.equal(rowData.get('a').siblingIndex, 0);
    assert.equal(rowData.get('a').pinned, true);
    assert.equal(rowData.get('child').siblings.length, 1);
    assert.equal(rowData.get('child').folderRules.length, 1);
    assert.match(rowData.get('child').haystack, /alpha \/ child/);
});

for (const type of ['docker', 'vm']) test('Settings shares ' + type + ' membership across conflicts, health and rows', () => {
    const folders = utils.normalizeFolderMap({
        z: { name: 'Zulu', containers: ['shared'] }, a: { name: 'Alpha', regex: '^shared$' },
        legacy: { name: 'Legacy', membershipPolicy: 'folderview3', containers: ['other'] }
    });
    const prefs = utils.normalizePrefs({ autoRules: [{ id: 'rule', folderId: 'a', kind: 'name_regex', pattern: '^rule-' }] });
    const infoByName = { shared: { state: 'started', update: true }, 'rule-item': { state: 'paused' }, other: { state: 'stopped' } };
    const api = health.createApi({ utils, getPrefsByType: () => prefs, getInfoByType: () => infoByName,
        getItemRuntimeStateKind: (_type, item) => item.state, deriveFolderStatusKey: () => 'fixture' });
    const getMembership = vm.runInNewContext(definition('getSettingsMembership'), {
        infoByType: { [type]: infoByName }, prefsByType: { [type]: prefs }, utils
    });
    const membership = getMembership(type, folders, ['a', 'legacy', 'z']);
    const fromRaw = utils.getConflictReport({ type, folders, prefs, infoByName });
    assert.deepEqual(utils.getConflictReport({ membership }), fromRaw);
    assert.equal(fromRaw.conflictingItems, 1);
    assert.equal(membership.primaryOwnerByName.shared, 'a');
    const rows = new Map();
    const status = api.buildStatusSnapshot(type, folders, membership.byFolder, infoByName, rows);
    const metrics = api.buildTypeHealthMetrics(type, folders, membership.byFolder, prefs, rows, membership);
    assert.deepEqual(metrics, api.buildTypeHealthMetrics(type, folders, membership.byFolder, prefs));
    assert.equal(status.a.started, 1);
    assert.deepEqual(rows.get('a').namesByState.paused, ['rule-item']);
    assert.deepEqual(rows.get('z').dockerUpdateNames, type === 'docker' ? ['shared'] : []);
    if (type === 'docker') assert.equal(rows.get('z').dockerHealth.filterSeverity, 'maintenance');
});
