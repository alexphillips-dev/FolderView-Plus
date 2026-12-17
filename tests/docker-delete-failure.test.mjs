import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createApi } = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.actions.js');
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');

async function fixture({ fail = false, locked = false, current = true, snapshot = {
    folders: { folder: { name: 'Fixture folder' } }, metadata: { folderRevision: 7 }
} } = {}) {
    const events = [];
    let confirm, dialog;
    const api = createApi({
        utils,
        window: { setTimeout: callback => { events.push('schedule-refresh'); callback(); } },
        $: () => ({ show: () => events.push('show'), hide: () => events.push('hide') }),
        swal: (options, callback) => { dialog = options; confirm = callback; },
        getGlobalFolders: () => ({ folder: { name: 'Fixture folder' } }),
        ensureDockerFolderUnlocked: () => !locked,
        isPageCurrent: () => current,
        requestClient: { getJson: async (url, options) => {
            events.push({ read: url, cache: options.cache });
            if (fail === 'late-read') { current = false; throw new Error('Unavailable'); }
            return snapshot;
        }, postJson: async (url, payload) => {
            events.push({ url, payload });
            if (fail === 'negative-response') return { ok: false };
            if (fail) throw new Error('Fixture request failure');
            return { ok: true };
        } },
        runDockerGuardedAction: async (name, action, options) => {
            try { return { ok: true, value: await action() }; }
            catch { events.push({ errorReported: name, userVisible: options.userVisible }); return { ok: false }; }
        },
        loadlist: () => events.push('refresh')
    });
    await api.rmFolder('folder');
    return { events, confirm, dialog, lock: () => { locked = true; }, dispose: () => { current = false; } };
}

test('failed single-folder deletion reports failure and releases the spinner without success refresh', async () => {
    for (const fail of [true, 'negative-response']) {
        const { events, confirm } = await fixture({ fail });
        await assert.doesNotReject(confirm(true));
        assert.ok(events.includes('hide'));
        assert.ok(events.some(event => event?.errorReported === 'delete-folder' && event.userVisible === true));
        assert.ok(!events.includes('refresh'));
    }
});

test('successful single-folder deletion preserves the endpoint and refreshes with spinner released', async () => {
    const { events, confirm } = await fixture();
    await confirm(true);
    assert.deepEqual(events.find(event => event?.url), {
        url: '/plugins/folderview.plus/server/delete.php', payload: { type: 'docker', id: 'folder', expectedRevision: 7 }
    });
    assert.ok(events.includes('refresh'));
    assert.ok(events.includes('hide'));
});

test('cancelling or locking single-folder deletion sends no delete request', async () => {
    const cancelled = await fixture();
    await cancelled.confirm(false);
    assert.ok(!cancelled.events.some(event => event?.url));
    assert.ok(!cancelled.events.includes('show'));
    const locked = await fixture({ locked: true });
    assert.equal(locked.confirm, undefined);
    assert.deepEqual(locked.events, []);
    const relocked = await fixture();
    relocked.lock();
    await relocked.confirm(true);
    assert.ok(!relocked.events.some(event => event?.url));
    const disposed = await fixture();
    disposed.dispose();
    await disposed.confirm(true);
    assert.ok(!disposed.events.some(event => event?.url));
    const late = await fixture({ fail: 'late-read' });
    assert.equal(late.confirm, undefined);
    assert.deepEqual(late.events.at(-1), { errorReported: 'review-delete-folder', userVisible: false });
});

test('Docker deletion reviews current descendants and freezes the revision before confirmation', async () => {
    const snapshot = { folders: { folder: { name: 'Fixture folder' }, child: { parentId: 'folder' },
        grandchild: { parentId: 'child' } }, metadata: { folderRevision: 11 } };
    const { events, confirm, dialog } = await fixture({ snapshot });
    assert.deepEqual(events, [{ read: '/plugins/folderview.plus/server/read.php?type=docker&includeMetadata=1', cache: false }]);
    assert.match(dialog.text, /Direct child folders: 1\. Total nested folders in this branch: 2\./);
    snapshot.metadata.folderRevision++;
    await confirm(true);
    assert.equal(events.find(event => event?.url).payload.expectedRevision, 11);
    assert.equal(events.filter(event => event?.read).length, 1);
});

test('Docker deletion fails before confirmation when the target or revision is stale or unavailable', async () => {
    const folders = { folder: { name: 'Fixture folder' } };
    for (const snapshot of [
        { folders: {}, metadata: { folderRevision: 7 } },
        { folders: { folder: { name: 'Renamed' } }, metadata: { folderRevision: 7 } },
        { folders: { folder: { ...folders.folder, parentId: 'other' } }, metadata: { folderRevision: 7 } },
        ...[undefined, 0, '7', 1.5].map(folderRevision => ({ folders, metadata: { folderRevision } }))
    ]) {
        const { confirm, events } = await fixture({ snapshot });
        assert.equal(confirm, undefined);
        assert.ok(events.some(event => event?.errorReported === 'review-delete-folder' && event.userVisible));
        assert.ok(!events.some(event => event?.url));
    }
});
