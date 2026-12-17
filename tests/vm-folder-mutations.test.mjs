import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const scripts = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const source = fs.readFileSync(new URL(scripts + 'vm.js', import.meta.url), 'utf8');
const utils = createRequire(import.meta.url)(scripts + 'folderviewplus.utils.js');
const extract = (name, next) => {
    const start = source.indexOf('const ' + name + ' =');
    const end = source.indexOf('const ' + next + ' =', start);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
};

function fixture({ rejectRead = false, rejectWrite = false, prompt = 'Copy' } = {}) {
    const saved = {
        name: 'Saved', parentId: 'parent', containers: ['manual', 'offline'], regex: '^derived',
        memberIdentities: { offline: { kind: 'vm', uuid: 'fixture-offline' } },
        hiddenPreviewMembers: ['manual'], settings: { preview: 2 }, actions: [{ name: 'Action' }],
        id: 'item', createdAt: 'old', updatedAt: 'old', status: {}, runtimeContainers: {}
    };
    const snapshot = { folders: { parent: { name: 'Root' }, item: saved }, metadata: { folderRevision: 17 } };
    const reads = [], writes = [], errors = [], events = [];
    const sandbox = {
        utils, escapeHtml: utils.escapeHtml, translateVmText: (_key, fallback) => fallback,
        vmRuntimePageDisposed: false, globalFolders: { item: { ...saved, containers: { manual: {}, derived: {} } } },
        window: { prompt: () => prompt }, ensureVmFolderUnlocked: () => true,
        $: Object.assign(() => ({ show: () => events.push('show'), hide: () => events.push('hide') }), { i18n: key => key }),
        swal: (_dialog, confirm) => { sandbox.confirm = confirm; },
        queueLoadlistRefresh: () => events.push('refresh'),
        pluginRequestClient: {
            getJson: async (url, options) => {
                reads.push({ url, cache: options.cache });
                if (rejectRead) throw new Error('Unavailable');
                return snapshot;
            },
            postJson: async (url, payload) => {
                writes.push({ url, ...payload });
                if (rejectWrite === 'negative-response') return { ok: false };
                if (rejectWrite) throw new Error('Conflict');
                return { ok: true };
            }
        },
        runVmGuardedAction: async (name, action, context) => {
            try { return { ok: true, value: await action() }; }
            catch { errors.push({ name, visible: context.userVisible }); return { ok: false }; }
        }
    };
    const api = vm.runInNewContext([
        extract('readVmFolderDefinitions', 'EDITOR_PREFILL_STORAGE_KEY'),
        extract('cloneVmFolderFromMenu', 'buildVmFolderSettingsSummaryHtml'),
        '({ rmFolder, cloneVmFolderFromMenu })'
    ].join('\n'), sandbox);
    return { ...api, sandbox, snapshot, reads, writes, errors, events };
}

test('VM deletion submits the reviewed revision and releases the spinner on success or conflict', async () => {
    for (const rejectWrite of [false, true, 'negative-response']) {
        const f = fixture({ rejectWrite });
        await f.rmFolder('item');
        assert.equal(f.writes.length, 0);
        f.snapshot.metadata.folderRevision++;
        await assert.doesNotReject(f.sandbox.confirm(true));
        assert.deepEqual(f.writes, [{ url: '/plugins/folderview.plus/server/delete.php', type: 'vm', id: 'item', expectedRevision: 17 }]);
        assert.deepEqual(f.events, rejectWrite ? ['show', 'hide'] : ['show', 'refresh', 'hide']);
        assert.deepEqual(f.errors, rejectWrite ? [{ name: 'delete-folder', visible: true }] : []);
        assert.equal(f.reads.length, 1);
    }
});

test('VM deletion fails closed on a renamed target, missing metadata, or navigation before confirmation', async () => {
    for (const edit of [s => { s.folders.item.name = 'Changed'; }, s => { delete s.metadata; }]) {
        const f = fixture();
        edit(f.snapshot);
        await f.rmFolder('item');
        assert.equal(f.sandbox.confirm, undefined);
        assert.deepEqual(f.errors, [{ name: 'review-delete-folder', visible: true }]);
        assert.equal(f.writes.length, 0);
    }
    const f = fixture();
    await f.rmFolder('item');
    f.sandbox.vmRuntimePageDisposed = true;
    await f.sandbox.confirm(true);
    assert.equal(f.writes.length, 0);
    const late = fixture({ rejectRead: true });
    const review = late.rmFolder('item');
    late.sandbox.vmRuntimePageDisposed = true;
    await review;
    assert.deepEqual(late.errors, [{ name: 'review-delete-folder', visible: false }]);
    assert.equal(late.sandbox.confirm, undefined);
});

test('VM clone retains saved offline members, identities, hidden previews and rules without promoting runtime matches', async () => {
    const f = fixture();
    await f.cloneVmFolderFromMenu('item');
    assert.deepEqual(f.reads, [{ url: '/plugins/folderview.plus/server/read.php?type=vm&includeMetadata=1', cache: false }]);
    assert.deepEqual(f.writes.map(request => request.url), [
        '/plugins/folderview.plus/server/create.php', '/plugins/folderview.plus/server/sync_order.php'
    ]);
    const expected = { ...f.snapshot.folders.item, name: 'Copy' };
    for (const key of ['id', 'createdAt', 'updatedAt', 'status', 'runtimeContainers']) delete expected[key];
    assert.deepEqual(JSON.parse(f.writes[0].content), expected);
    assert.equal(f.snapshot.folders.item.id, 'item');
    assert.deepEqual(f.events, ['show', 'refresh', 'hide']);
});

test('VM clone cancels without writes and never falls back to runtime membership after an invalid read', async () => {
    for (const f of [fixture({ rejectRead: true }), fixture()]) {
        f.snapshot.folders.item.containers = { derived: {} };
        await f.cloneVmFolderFromMenu('item');
        assert.deepEqual(f.errors, [{ name: 'clone-folder', visible: true }]);
        assert.equal(f.writes.length, 0);
    }
    const f = fixture({ prompt: '' });
    await f.cloneVmFolderFromMenu('item');
    assert.deepEqual(f.events, []);
    assert.deepEqual(f.writes, []);
});
