import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const scripts = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const { runtimeMemberModel } = createRequire(import.meta.url)(scripts + 'folderviewplus.membership.js');
const read = name => readFileSync(new URL(scripts + name, import.meta.url), 'utf8');
const source = read('vm.js');
const updates = source.slice(source.indexOf('const findVmRuntimeRowsByName ='), source.indexOf('const refreshVmRuntimeStateInPlace ='));

function fixture() {
    const previews = [], folders = [], surfaces = [], switches = [], layout = [], health = [], diagnostics = [];
    const guest = (name, state) => ({ name, uuid: 'id-' + name, state, autostart: false });
    const runtime = { one: guest('one', 'running'), two: guest('two', 'shutoff'), free: guest('free', 'running') };
    const folder = names => ({ containers: Object.fromEntries(names.map(name => [name, {}])),
        status: { started: 1, stopped: names.length - 1, expanded: true } });
    const globalFolders = { parent: folder([]), child: { ...folder(['one', 'two']), parentId: 'parent' }, other: folder([]) };
    const preview = name => ({ name, getAttribute: key => key === 'data-fv-runtime-name' ? name : null });
    const each = items => ({ each: callback => items.forEach((item, index) => callback(index, item)) });
    const chain = { removeClass() { return this; }, addClass() { return this; }, removeAttr() { return this; } };
    const rows = {};
    for (const id of Object.keys(globalFolders)) {
        const label = { textContent: '1/2 Running' };
        rows[id] = {
            ...chain, label, members: Object.keys(globalFolders[id].containers).map(preview), hidden: false,
            is() { return this.hidden; },
            find(selector) {
                if (selector.includes('data-fv-runtime-name')) { previews.push(id); return each(this.members); }
                if (selector === 'span.folder-state') return { ...chain, 0: label, length: 1,
                    text(value) { label.textContent = value; } };
                return chain;
            }
        };
    }
    const $ = selector => {
        if (Array.isArray(selector)) return each(selector);
        if (typeof selector !== 'string' || selector.startsWith('native-')) return selector;
        if (selector === '#kvm_list [data-fv-runtime-name]') {
            previews.push('fallback');
            return each(Object.values(rows).flatMap(row => row.members));
        }
        const id = selector.match(/^tr\[class~="folder-id-(.+)"\]$/)?.[1];
        if (id) { folders.push(id); return rows[id]; }
        if (selector.includes('-auto')) return selector;
        assert.fail('Unexpected page-wide selector ' + selector);
    };
    const context = vm.createContext({
        $, window: {}, globalFolders, vmRuntimeInfoByName: runtime, vmRuntimePageDisposed: false,
        vmMemberModel: runtimeMemberModel, getVmRuntimeStateMeta: runtimeMemberModel.vmRuntimeStateMeta,
        translateVmText: (_key, fallback, count, total) => fallback.replace('$1', count).replace('$2', total),
        vmQuickFinderAdapter: {
            findVmRows: (_doc, name) => ['native-' + name],
            indexVmRows: () => name => ['native-' + name]
        },
        document: { querySelectorAll: selector => { assert.equal(selector, '#kvm_list tr'); return []; } },
        syncVmRuntimeStateSurface: (node, entry) => surfaces.push([node.name || node, entry.state, entry.autostart]),
        folderTypePrefs: { health: { runtimeBadgeEnabled: true } }, folderBadgeApi: { applyStatus() {} },
        runtimeHostAdapters: { syncNativeSwitch: (element, checked) => switches.push([element, checked]) },
        vmRuntimeStateStore: { set: value => diagnostics.push(value.rowReconciliation) },
        scheduleVmRuntimeWidthReflow: reason => layout.push(reason),
        renderRuntimeHealthBadge: () => health.push('refresh'),
        scheduleVmZebraRefresh: () => assert.fail('status changes do not move rows')
    });
    vm.runInContext(read('folderviewplus.runtime-snapshot.js'), context);
    context.runtimeSnapshotApi = context.window.FolderViewPlusRuntimeSnapshot;
    const api = vm.runInContext(updates + '\n({ sync: syncVmRuntimeRows, lifecycle: getVmLifecycleSurfaces })', context);
    return { ...api, context, runtime, globalFolders, rows, preview, folders, previews, surfaces, switches, layout, health, diagnostics };
}

test('VM updates only the direct folder and its changed preview without relayout for autostart', () => {
    const f = fixture();
    f.runtime.one.autostart = true;
    f.sync(new Set(['one']));
    assert.deepEqual(f.surfaces, [['native-one', 'running', true], ['one', 'running', true]]);
    assert.deepEqual(f.folders, ['child']);
    assert.deepEqual(f.previews, ['child']);
    assert.deepEqual(f.switches, [['[id="folder-child-auto"]', true]]);
    assert.equal(f.globalFolders.child.status.expanded, true);
    assert.equal(f.globalFolders.child.status.autostartStarted, 1);
    assert.equal(f.diagnostics.at(-1).patchedFolders, 1);
    assert.deepEqual(f.layout, []);
    assert.deepEqual(f.health, []);
    f.sync(['free']);
    assert.equal(f.diagnostics.at(-1).patchedFolders, 0);
    assert.deepEqual(f.previews, ['child']);
    assert.deepEqual(f.surfaces.at(-1), ['native-free', 'running', false]);
});

test('VM visible label changes reflow once and health follows aggregate state, including paused and unknown', () => {
    const f = fixture();
    Object.assign(f.runtime.one, { state: 'pmsuspended', autostart: true });
    f.runtime.two.state = 'unknown';
    f.sync(['one', 'two', 'one']);
    assert.equal(f.rows.child.label.textContent, '1/2 paused');
    assert.equal(f.globalFolders.child.status.autostartStarted, 1);
    assert.equal(f.globalFolders.child.status.unknown, 1);
    assert.deepEqual(f.layout, ['folder-status']);
    assert.deepEqual(f.health, ['refresh']);
    f.runtime.two.state = 'paused';
    f.sync(['two']);
    assert.equal(f.rows.child.label.textContent, '2/2 paused');
    assert.equal(f.layout.length, 2);
    assert.equal(f.health.length, 1);
    f.runtime.one.state = 'unknown';
    f.runtime.two.state = 'stopped';
    f.rows.child.hidden = true;
    f.sync(['one', 'two']);
    assert.equal(f.rows.child.label.textContent, '1/2 unknown');
    assert.equal(f.globalFolders.child.status.autostartStarted, 0);
    assert.equal(f.layout.length, 2);
    assert.equal(f.health.length, 2);
});

test('VM lifecycle sees deferred previews and new ownership after regrouping', () => {
    const f = fixture();
    f.rows.child.members = [];
    assert.deepEqual([...f.lifecycle({ uuid: 'id-one' })], ['native-one']);
    const later = f.preview('one');
    f.rows.child.members.push(later);
    assert.deepEqual([...f.lifecycle({ uuid: 'id-one' })], ['native-one', later]);
    f.context.globalFolders = { other: f.globalFolders.child };
    f.rows.other.members = [f.preview('one')];
    f.sync(['one']);
    assert.deepEqual(f.previews, ['child', 'child', 'other']);
    f.context.vmRuntimePageDisposed = true;
    f.sync(['one']);
    assert.deepEqual([...f.lifecycle({ uuid: 'id-one' })], []);
    assert.deepEqual(f.previews, ['child', 'child', 'other']);
});

test('VM missing membership index falls back to direct owners and keeps disabled health badges idle', () => {
    const f = fixture();
    f.context.runtimeSnapshotApi = { lookupRuntimeFolders: () => null };
    f.context.folderTypePrefs.health.runtimeBadgeEnabled = false;
    f.runtime.one.state = 'shutoff';
    f.sync(['one']);
    assert.deepEqual(f.previews, ['fallback']);
    assert.deepEqual(f.folders, ['child']);
    assert.deepEqual(f.surfaces.at(-1), ['one', 'shutoff', false]);
    assert.equal(f.rows.child.label.textContent, '2/2 stopped');
    assert.deepEqual(f.health, []);
    assert.deepEqual(f.layout, ['folder-status']);
});
