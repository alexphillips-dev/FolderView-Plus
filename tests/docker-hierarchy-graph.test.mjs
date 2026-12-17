import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const scripts = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts');
const utils = require(path.join(scripts, 'folderviewplus.utils.js'));
const source = fs.readFileSync(path.join(scripts, 'docker.js'), 'utf8');
const begin = source.indexOf('const buildDockerFolderRuntimeOrderState =');
const end = source.indexOf('const normalizeDockerManualFolderOrder =', begin);
const readState = (folders, order) => vm.runInNewContext(source.slice(begin, end) + '\nbuildDockerFolderRuntimeOrderState()', {
    utils, globalFolders: folders, folderTypePrefs: { sortMode: 'manual', manualOrder: order },
    normalizeFolderParentId: value => String(value || '').trim()
});
const plain = value => JSON.parse(JSON.stringify(value));

function menuFixture({ reject = false, differentStoredOrder = false, nested = false, explicit = false } = {}) {
    const folders = { A: { name: 'A' }, child: { name: 'Child', parentId: 'A' }, B: { name: 'B' } };
    const originalOrder = ['A', 'child', 'B'];
    const prefs = { sortMode: 'manual', manualOrder: differentStoredOrder ? ['B', 'A', 'child'] : originalOrder };
    const row = (name, className) => ({ name, className });
    const original = [row('A', 'folder folder-id-A'), row('a', 'folder-A-element'),
        row('child', 'folder folder-id-child'), row('c', 'folder-child-element'),
        row('standalone', 'sortable'), row('B', 'folder folder-id-B'), row('b', 'folder-B-element')];
    if (nested) {
        folders.sibling = { name: 'Sibling', parentId: 'A' };
        originalOrder.splice(2, 0, 'sibling');
        if (explicit) folders.A.settings = { child_folder_order: ['sibling', 'child'] };
        original.splice(explicit ? 2 : 4, 0, row('sibling', 'folder folder-id-sibling'), row('s', 'folder-sibling-element'));
    }
    const tbody = { children: original.slice(), append(...rows) { this.children = rows; } };
    const names = () => tbody.children.map(entry => entry.name);
    const submitted = [];
    let refreshes = 0;
    const sandbox = {
        utils, globalFolders: folders, folderTypePrefs: prefs, dockerFolderHierarchy: utils.buildFolderHierarchyModel(folders),
        window: { FolderViewPlusFoundationModules: { utilityOrdering: require(path.join(scripts, 'folderviewplus.utils-ordering.js')) } },
        document: { querySelector: () => tbody },
        $: () => ({ get: () => tbody.children.filter(node => node.className.includes('folder-id-')) }),
        refreshDockerRuntimeSortableRows: () => refreshes++, forceFolderRowVerticalCenter() {},
        applyRuntimePrefs() {}, ensureDockerFolderUnlocked: () => true,
        dockerSafeUiActionRunner: { run: (_key, fn) => fn() },
        persistDockerFolderManualOrder: async order => {
            submitted.push({ order: plain(order), rows: names() });
            return reject ? { ok: false, error: 'Rejected preference save' } : { ok: true };
        }
    };
    const extract = (start, end) => source.slice(source.indexOf('const ' + start + ' ='), source.indexOf('const ' + end + ' ='));
    const run = vm.runInNewContext([
        extract('readFolderIdFromRow', 'buildDockerFolderPinnedIndicatorHtml'),
        extract('assertDockerPrefsSaveResponse', 'fetchDockerPinnedFolderPrefs'),
        extract('buildDockerFolderRuntimeOrderState', 'persistDockerFolderManualOrder'),
        extract('applyDockerFolderMenuOrderToDom', 'buildDockerFolderMoveTargetOptions'),
        extract('moveDockerFolderFromMenu', 'ensureDockerFolderUnlocked'),
        'moveDockerFolderFromMenu'
    ].join('\n'), sandbox);
    return { run, submitted, names, original, tbody, refreshes: () => refreshes,
        children: () => plain(sandbox.dockerFolderHierarchy.childrenById.A) };
}

test('Docker move up and down carry expanded subtrees through the existing folder slots', async () => {
    const f = menuFixture();
    await f.run('B', -1);
    assert.deepEqual(f.submitted[0], { order: ['B', 'A', 'child'], rows: ['B', 'b', 'standalone', 'A', 'a', 'child', 'c'] });
    assert.equal(f.tbody.children.every(node => f.original.includes(node)), true);
    await f.run('B', 1);
    assert.deepEqual(f.tbody.children, f.original);
    assert.equal(f.refreshes(), 2);
});

test('rejected same-level saves restore the actual displayed order including standalone and native rows', async () => {
    for (const differentStoredOrder of [false, true]) {
        const f = menuFixture({ reject: true, differentStoredOrder });
        await assert.rejects(f.run('B', differentStoredOrder ? 1 : -1), /Rejected preference save/);
        assert.deepEqual(f.tbody.children, f.original);
        assert.equal(f.original.every((node, index) => f.tbody.children[index] === node), true);
    }
});

test('Docker nested moves update the sibling order used for subsequent expansion and rollback', async () => {
    const f = menuFixture({ nested: true });
    await f.run('sibling', -1);
    assert.deepEqual(f.names(), ['A', 'a', 'sibling', 's', 'child', 'c', 'standalone', 'B', 'b']);
    assert.deepEqual(f.children(), ['sibling', 'child']);
    const rejected = menuFixture({ nested: true, reject: true });
    await assert.rejects(rejected.run('sibling', -1), /Rejected preference save/);
    assert.deepEqual(rejected.children(), ['child', 'sibling']);
    assert.deepEqual(rejected.tbody.children, rejected.original);
});

test('moving an expanded root honors its existing explicit child order', async () => {
    const f = menuFixture({ nested: true, explicit: true });
    await f.run('B', -1);
    assert.deepEqual(f.names(), ['B', 'b', 'standalone', 'A', 'a', 'sibling', 's', 'child', 'c']);
    await f.run('B', 1);
    assert.deepEqual(f.tbody.children, f.original);
});

test('Docker menu hierarchy keeps sibling order while using the shared parent graph', () => {
    const folders = { parent: { name: 'Parent' }, first: { name: 'First', parentId: 'parent' },
        second: { name: 'Second', parentId: 'parent' }, grandchild: { name: 'Grandchild', parentId: 'second' },
        legacy: { name: 'Legacy', parent_id: 'parent' }, orphan: { name: 'Orphan', parentId: 'gone' }, self: { name: 'Self', parentId: 'self' } };
    const order = ['parent', 'second', 'grandchild', 'legacy', 'first', 'orphan', 'self'];
    const state = readState(folders, order);
    assert.deepEqual(plain(state.fullOrder), order);
    assert.deepEqual(plain(state.childrenById.parent), ['second', 'legacy', 'first']);
    assert.deepEqual(plain(state.collectDescendants('parent')), ['second', 'grandchild', 'legacy', 'first']);
    assert.equal(state.parentById.orphan, ''); assert.equal(state.parentById.self, '');
    assert.deepEqual(plain(state.collectDescendants('parent', new Set(['second']))), ['second', 'legacy', 'first']);
});

test('Docker menu hierarchy retains its existing circular-parent and descendant traversal behavior', () => {
    const state = readState({ A: { name: 'A', parentId: 'B' }, B: { name: 'B', parentId: 'A' } }, ['B', 'A']);
    assert.equal(state.parentById.A, 'B'); assert.equal(state.parentById.B, 'A');
    assert.deepEqual(plain(state.collectDescendants('A')), ['B', 'A']);
    assert.deepEqual(plain(state.collectDescendants('B')), ['A', 'B']);
    assert.deepEqual(plain(state.collectDescendants('A', new Set(['A']))), []);
});

test('Docker menu hierarchy retains numeric identities and omitted ordered IDs', () => {
    const folders = { root: { name: 'Root' }, '1': { name: 'One', parentId: 'root' }, '2': { name: 'Two', parentId: 'root' }, last: { name: 'Last', parentId: 'root' } };
    const state = readState(folders, ['root', '2', '1']);
    assert.deepEqual(plain(state.fullOrder), ['root', '2', '1', 'last']);
    assert.deepEqual(plain(state.childrenById.root), ['2', '1', 'last']);
    assert.deepEqual(plain(state.collectDescendants('root')), ['2', '1', 'last']);
});
