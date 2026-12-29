import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const lifecycle = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.runtime.lifecycle.js');

const source = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js', 'utf8');
const start = source.indexOf('const folderAutostart =');
const end = source.indexOf('const dropDownButton =', start);
assert.ok(start >= 0 && end > start);

test('VM detail adoption uses the first owner and follows replacement anchors on the next batch', () => {
    class Row { isConnected = true; }
    class Anchor {
        constructor(id, row) { this.id = id; this.row = row; }
        getAttribute() { return "toggle_id('" + this.id + "')"; }
        closest() { return this.row; }
    }
    const before = new Row(), replacement = new Row(), second = new Row();
    const anchors = [new Anchor('name-a', before), new Anchor('name-a', replacement), new Anchor('name-b', second)];
    const owners = [];
    const extract = (from, until) => source.slice(source.indexOf('const ' + from + ' ='), source.indexOf('const ' + until + ' ='));
    const adopt = new Function('document', 'Element', 'HTMLTableRowElement', 'placeVmNativeDetailRowForOwner', `
        const VM_NATIVE_TOGGLE_SELECTOR = 'a', vmLastNativeDetailRequest = { row: null };
        const isVmNativeDetailRow = row => Boolean(row.id), getVmNativeDetailRowId = row => row.id;
        const scheduleVmZebraRefresh = () => {};
        ${extract('extractVmNativeToggleDetailId', 'clearVmFolderElementOwnership')}
        ${extract('indexVmNativeToggleAnchors', 'collectExistingVmDetailRowsForVmRow')}
        ${extract('adoptVmNativeDetailRows', 'ensureVmNativeDetailRowObserver')}
        return adoptVmNativeDetailRows;
    `)({ querySelectorAll: () => anchors }, Anchor, Row, (_, owner) => owners.push(owner));
    adopt([{ id: 'name-a' }, { id: 'name-b' }]);
    anchors.shift();
    adopt([{ id: 'name-a' }]);
    assert.equal(owners[0], before);
    assert.equal(owners[1], second);
    assert.equal(owners[2], replacement);
});

function fixture(desired = true, withDetail = true) {
    const members = ['first', 'unchanged', 'last'];
    const folder = { containers: Object.fromEntries(members.map(name => [name, { id: name }])), status: { autostart: 1 } };
    const runtime = {}, writes = [], errors = [], refreshes = [];
    const rows = members.map(uuid => {
        const checked = uuid === 'unchanged' ? desired : !desired;
        runtime[uuid] = { uuid, autostart: checked };
        const input = { checked, getAttribute: key => key === 'uuid' ? uuid : null };
        return { owner: '123', input, trigger: { click() { writes.push(uuid); input.checked = !input.checked; } } };
    });
    const state = { locked: false, reads: 0, persist: true };
    const api = lifecycle.createApi({
        window: { setTimeout: fn => queueMicrotask(fn) },
        hostAdapter: { getAutostartControl: row => row.trigger ? row : null },
        queueNativeRefresh: () => refreshes.push('refresh'),
        refreshRuntimeStateInPlace: async ({ acceptRuntime }) => {
            state.reads++;
            if (state.persist && state.reads > 2) for (const name of writes) runtime[name].autostart = desired;
            if (!acceptRuntime(runtime, { type: 'vm', runtimeIncluded: true })) return false;
            folder.status.autostart = members.filter(name => runtime[name].autostart).length;
            return true;
        }
    });
    const target = { checked: desired, id: 'folder-123-auto', isConnected: true };
    const scope = {
        vmLifecycleApi: api, vmRuntimePageDisposed: false, vmFullRenderPending: false, globalFolders: { 123: folder },
        document: { querySelectorAll: () => [...rows, { owner: 'other' }, ...withDetail ? [{ owner: '123', detail: true }] : []] },
        isVmNativeDetailRow: row => row.detail, findVmFolderOwnerIdForRow: row => row.owner,
        ensureVmFolderUnlocked: () => !state.locked, isVmFolderLocked: () => state.locked,
        vmSafeUiActionRunner: { run: (_, action) => action() }, translateVmText: (_, text) => text,
        runVmGuardedAction: async (_, action, context) => { try { await action(); } catch { errors.push(context.userMessage); } },
        $: input => input, runtimeHostAdapters: { syncNativeSwitch: (input, checked) => { input.checked = checked; } }
    };
    const change = new Function(...Object.keys(scope), source.slice(start, end) + ';return folderAutostart;')(...Object.values(scope));
    return { rows, runtime, target, writes, errors, refreshes, state, change: () => change({ target }), api };
}

for (const desired of [true, false]) {
    for (const withDetail of [false, true]) {
        test(`VM folder autostart ${desired ? 'enables' : 'disables'} members ${withDetail ? 'around native detail rows' : 'without detail rows'}`, async () => {
            const f = fixture(desired, withDetail);
            await f.change();
            assert.deepEqual(f.writes, ['first', 'last']);
            assert.equal(f.target.checked, desired);
            assert.equal(f.state.reads, 3, 'wait for the authoritative state without retrying writes');
            assert.deepEqual(f.errors, []);
            assert.deepEqual(f.refreshes, []);
        });
    }
}

test('VM autostart preflights all rows, controls and guest identities before any native write', async () => {
    for (const invalidate of [
        f => f.rows.pop(), f => { f.rows[2].trigger = null; }, f => { f.rows[2] = f.rows[0]; },
        f => { f.rows[2].input.checked = false; }, f => { f.runtime.last.uuid = 'replacement'; },
        f => { delete f.runtime.last.autostart; }, f => { f.runtime.other = f.runtime.last; }, f => { f.state.locked = true; }
    ]) {
        const f = fixture(false);
        invalidate(f);
        await f.change();
        assert.deepEqual(f.writes, []);
        assert.equal(f.target.checked, true);
        assert.equal(f.errors.length, f.state.locked ? 0 : 1);
    }
});

test('VM autostart rolls back the aggregate when host writes are unconfirmed and requests native reconciliation', async () => {
    const f = fixture(false);
    f.state.persist = false;
    await f.change();
    assert.deepEqual(f.writes, ['first', 'last']);
    assert.equal(f.target.checked, true);
    assert.equal(f.errors.length, 1);
    assert.deepEqual(f.refreshes, ['refresh']);
});

test('VM autostart does not write after navigation or a replacement folder render', async () => {
    const f = fixture();
    const pending = f.change();
    f.target.isConnected = false;
    f.api.dispose();
    await pending;
    assert.deepEqual([f.writes, f.errors, f.refreshes], [[], [], []]);
});
