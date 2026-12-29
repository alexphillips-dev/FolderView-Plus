import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const runtime = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.info.js');
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');
const source = fs.readFileSync(new URL('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.command-view.js', import.meta.url), 'utf8');

function fixture(display = '', deps = {}) {
    class Element {
        constructor() { this.style = { display }; this.dataset = {}; this.attributes = new Map(); this.children = []; }
        setAttribute(key, value) { this.attributes.set(key, value); }
        removeAttribute(key) { this.attributes.delete(key); }
        querySelectorAll() { return []; }
        insertBefore(child) { this.children.push(child); child.parentNode = this; }
        removeChild(child) { this.children = this.children.filter(node => node !== child); child.parentNode = null; }
        addEventListener() {}
        removeEventListener() {}
    }
    const parent = new Element(), table = new Element(), body = new Element();
    parent.insertBefore(table);
    const document = { body, querySelector: () => table, createElement: () => new Element(),
        getElementById: id => parent.children.find(node => node.id === id) };
    const window = { document };
    // The module attaches its browser API to the global object in this realm.
    const context = { document, HTMLElement: Element, Element,
        FolderViewPlusDockerContainerModel: require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.container-model.js') };
    vm.runInNewContext(source, context);
    const api = context.FolderViewPlusDockerCommandView.createApi({ window, document,
        resolveRequestBundle: () => ({ render: [{}, {}, {}, {}] }), ...deps });
    return { api, table };
}

test('command view resumes the raw pending order revision only after a current successful mount', async () => {
    const revisions = [];
    const { api } = fixture('', {
        resolveRequestBundle: () => ({ render: [{}, [], {}, { metadata: { pendingDockerOrderRevision: 9 } }] }),
        resumeDockerEditorOrder: revision => revisions.push(revision)
    });
    const stale = api.mount();
    api.unmount();
    assert.equal((await stale).stale, true);
    assert.deepEqual(revisions, []);
    assert.equal((await api.mount()).ok, true);
    assert.deepEqual(revisions, [9]);
    api.unmount();
});

test('command view counts repeated unsaved entries when inserting slots and preserves native folder-prefixed names', async () => {
    const folders = { native: {}, a: {}, b: {}, c: {} };
    const saved = ['folder-b', 'folder-a', 'folder-native', 'folder-c', 'folder-missing'];
    const inventory = { 'folder-native': {}, new: {} };
    const host = ['new', 'new', 'folder-a', 'new', 'folder-native'];
    for (const [order, expected] of [[host, ['a', 'b', 'c', 'native']], [[], ['b', 'a', 'c', 'native']]]) {
        const { api } = fixture('', {
            resolveRequestBundle: () => ({ render: [folders, saved, inventory, {}] }),
            readDockerHostOrderFromDom: () => order
        });
        const result = await api.mount();
        assert.equal(result.ok, true, result.error?.message);
        assert.deepEqual([...result.snapshot.orderedFolderIds], expected);
        api.unmount();
    }
});

test('command view enriches only matching identities and keeps accepted inventory on missing detail', async () => {
    const info = runtime.createApi({ window: {}, utils });
    const id = 'a'.repeat(64);
    const accepted = { one: { id, running: true }, two: { id: 'b'.repeat(64), running: false } };
    const detail = { Id: id, info: { Id: id, Name: 'one', State: { Running: false }, Shell: 'bash' } };
    const requests = [{}, null, () => Promise.reject(Error('optional')), { one: { ...detail, Id: 'c'.repeat(64), info: { ...detail.info, Id: 'c'.repeat(64) } } },
        { one: detail, extra: detail }];
    for (const fullInfo of requests) {
        let matched;
        const { api } = fixture('', {
            resolveRequestBundle: () => ({ render: [{}, [], accepted, {}], fullInfo }),
            normalizeDockerRuntimeInfoMap: info.normalizeDockerRuntimeInfoMap,
            mergeDockerRuntimeDetailInfoMap: info.mergeDockerRuntimeDetailInfoMap,
            buildFolderMatchCache: (_order, inventory) => { matched = inventory; return {}; }
        });
        const result = await api.mount();
        assert.equal(result.ok, true, result.error?.message);
        assert.equal(matched, result.snapshot.runtimeInfoByName);
        assert.deepEqual(Object.keys(matched), ['one', 'two']);
        assert.equal(matched.one.info.State.Running, true);
        assert.equal(matched.one.info.Shell === 'bash', fullInfo?.one === detail);
        api.unmount();
    }
});

for (const display of ['', 'table', 'none']) {
    test(`command view restores original ${JSON.stringify(display)} display after repeated mounts`, async () => {
        const f = fixture(display);
        assert.equal((await f.api.mount()).ok, true);
        assert.equal(f.table.style.display, 'none');
        assert.equal((await f.api.mount()).ok, true);
        f.api.unmount();
        assert.equal(f.table.style.display, display);
        assert.equal(f.table.dataset.fvplusCommandPrevDisplay, undefined);
        f.api.unmount();
        assert.equal(f.table.style.display, display);
        await f.api.mount();
        f.api.unmount();
        assert.equal(f.table.style.display, display);
    });
}
