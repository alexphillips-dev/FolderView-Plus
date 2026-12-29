import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createSubmitHandler, recordSubmitDiagnostics } = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.submit.js');
const dockerEditor = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.type-docker.js');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function fixture(overrides = {}) {
    const calls = [], records = [], errors = [];
    const context = {
        validateForm: () => true, buildFolderPayloadFromForm: () => ({ name: 'Fixture', settings: { preview: 2 } }),
        activeFolderEditorFolderId: 'fixture', folderId: 'fixture', allFoldersById: { fixture: { name: 'Fixture' } },
        normalizeFolderRecordForEditor: value => value, initialSnapshot: 'saved', computeFormSnapshot: () => 'saved',
        editingFolderDefaults: false, folderEditorExpectedFolderRevision: 4, type: 'docker',
        generateCopyName: name => `${name} copy`, surfaceT: (_key, text) => text, setFieldError: () => {},
        securePost: async (url, body) => { calls.push({ url, body }); return { ok: true, metadata: { folderRevision: 5 } }; },
        flushPostSaveTypeSync: async () => { calls.push({ sync: true }); },
        recordFolderEditorSubmitDiagnostics: record => records.push(record),
        suppressUnloadPrompt: false, location: { pathname: '/Docker/Folder', href: '/Docker/Folder?id=fixture' },
        extractAjaxErrorMessage: error => error.message, alert: text => errors.push(text), window: {}, ...overrides
    };
    const handler = createSubmitHandler({ ...context,
        window: { ...context.window, location: context.location, alert: context.alert },
        getState: () => context,
        setExpectedRevision: value => { context.folderEditorExpectedFolderRevision = value; },
        setSuppressUnloadPrompt: value => { context.suppressUnloadPrompt = value; },
        recordDiagnostics: context.recordFolderEditorSubmitDiagnostics
    });
    return { context, calls, records, errors, run: (copy, form = {}) => handler(form, copy) };
}

test('unchanged edits leave without mutation, synchronization or revision writes', async () => {
    for (const pathname of ['/Docker/Folder', '/VMs/Folder']) {
        const f = fixture({ location: { pathname, href: pathname },
            buildFolderPayloadFromForm: () => assert.fail('unchanged edits must skip serialization') });
        await f.run();
        assert.equal(f.calls.length, 0);
        assert.equal(f.context.location.href, pathname.slice(0, pathname.lastIndexOf('/')));
        assert.equal(f.context.folderEditorExpectedFolderRevision, 4);
        assert.equal(f.records[0].unchanged, true);
    }
});

test('review bypasses the unchanged shortcut, requires explicit confirmation and never dispatches a second create', async () => {
    for (const id of ['', 'fixture']) {
        const writes = [];
        let confirmed = false;
        const f = fixture({
            activeFolderEditorFolderId: id, folderId: id,
            window: { confirm: () => confirmed, FolderViewPlusFoundationModules: { editorSave: { dispatch: () => assert.fail() } } },
            draftReview: { id, revision: 4, async save(payload) {
                writes.push(payload);
                return { ok: true, editorOrder: 'unchanged', metadata: { folderRevision: 5 } };
            } }
        });
        await f.run();
        confirmed = true;
        await f.run(true);
        assert.equal(writes.length, 0);
        assert.equal(f.context.suppressUnloadPrompt, false);
        await Promise.all([f.run(), f.run()]);
        assert.equal(writes.length, 1);
        assert.equal(writes[0].id || '', id);
        assert.equal(writes[0].expectedRevision, 4);
        assert.equal(f.context.location.href, '/Docker');
        assert.equal(f.calls.length, 0);
    }
});

test('a lost resolution reply hands the reserved draft to the tab without enabling repeat writes', async () => {
    for (const reserved of [false, true]) {
        let sent = 0;
        const f = fixture({ window: { confirm: () => true }, draftReview: {
            id: 'fixture', revision: 4, reserved: () => reserved,
            async save() { sent++; throw new Error('request interrupted'); }
        } });
        await f.run();
        assert.equal(f.context.suppressUnloadPrompt, reserved);
        assert.equal(f.context.location.href, reserved ? '/Docker' : '/Docker/Folder?id=fixture');
        assert.equal(f.records.length, reserved ? 0 : 1);
        if (reserved) await f.run();
        assert.equal(sent, 1);
    }
});

test('accepted background copies leave once without reporting success or triggering foreground work', async () => {
    const sent = [];
    const f = fixture({ window: { FolderViewPlusFoundationModules: {
        editorSave: { dispatch: payload => { sent.push(payload); return true; } }
    } } });
    await f.run(true);
    await f.run(true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].id, undefined);
    assert.equal(sent[0].expectedRevision, 4);
    assert.equal(JSON.parse(sent[0].content).name, 'Fixture copy');
    assert.equal(f.context.location.href, '/Docker');
    assert.deepEqual(f.calls, []);
    assert.deepEqual(f.records, []);
});

test('a different pending create prevents a duplicate while leaving the editor usable', async () => {
    let blocked = true;
    const f = fixture({ activeFolderEditorFolderId: '', folderId: '', window: { FolderViewPlusFoundationModules: {
        editorSave: { dispatch: () => blocked ? 'blocked' : false }
    } } });
    await f.run();
    assert.equal(f.context.suppressUnloadPrompt, false);
    assert.match(f.errors[0], /Pending.*Docker/);
    assert.deepEqual(f.calls, []);
    blocked = false;
    await f.run();
    assert.equal(f.calls[0].url, '/plugins/folderview.plus/server/create.php');
});

test('editor updates authoritative IDs after a name alias or recovered route', async () => {
    for (const folderId of ['Fixture alias', '']) {
        const f = fixture({ folderId, computeFormSnapshot: () => 'changed', folderEditorExpectedFolderRevision: 9 });
        await f.run();
        assert.equal(f.calls[0].url, '/plugins/folderview.plus/server/update.php');
        assert.equal(f.calls[0].body.id, 'fixture');
        assert.equal(f.calls[0].body.expectedRevision, 9);
        assert.equal(f.calls.filter(call => /create\.php$/.test(call.url || '')).length, 0);
    }
});

test('editor does not submit before the authoritative read or after losing its edit target', async () => {
    const pending = fixture({ folderEditorExpectedFolderRevision: null, computeFormSnapshot: () => 'changed' });
    await pending.run();
    assert.deepEqual(pending.calls, []);
    const errors = [];
    for (const folderId of ['Fixture alias', '']) {
        const missing = fixture({ folderId, activeFolderEditorFolderId: '', missingEditTarget: true,
            setFieldError: (_name, message) => errors.push(message) });
        await missing.run();
        await missing.run(true);
        assert.deepEqual(missing.calls, []);
    }
    assert.deepEqual(errors, Array(4).fill('Folder not found.'));
});

test('changed appearance waits for persistence and order reconciliation before leaving', async () => {
    const save = deferred(), sync = deferred();
    const f = fixture({ computeFormSnapshot: () => 'changed', securePost: () => save.promise, flushPostSaveTypeSync: () => sync.promise });
    const pending = f.run();
    assert.equal(f.context.location.href, '/Docker/Folder?id=fixture');
    save.resolve({ ok: true, metadata: { folderRevision: 5 }, timings: { bootstrapMs: 2, guardMs: 3, saveMs: 4 } });
    await new Promise(setImmediate);
    assert.equal(f.context.location.href, '/Docker/Folder?id=fixture');
    sync.resolve(); await pending;
    assert.equal(f.context.location.href, '/Docker');
    assert.equal(f.context.folderEditorExpectedFolderRevision, 5);
    assert.equal(f.records[0].saveMs, 4);
    assert.equal(f.records[0].guardMs, 3);
    assert.equal(f.records[0].ok, true);
});

test('authoritative order decisions skip unmanaged or unchanged saves and force required sync', async () => {
    for (const editorOrder of ['unmanaged', 'unchanged', 'required', undefined]) {
        const syncs = [];
        const f = fixture({ computeFormSnapshot: () => 'draft', securePost: async () => ({ ok: true, metadata: { folderRevision: 5 }, editorOrder }),
            flushPostSaveTypeSync: async options => syncs.push(options.force) });
        await f.run();
        assert.deepEqual(syncs, editorOrder === 'required' ? [true] : editorOrder === undefined ? [false] : []);
        assert.equal(f.context.location.href, '/Docker');
    }
});

test('only matching durable Docker revisions allow leaving without foreground sync', async () => {
    for (const copy of [false, true]) {
        for (const marker of [undefined, 0, 4, '5', 5]) {
            const syncs = [];
            const f = fixture({ computeFormSnapshot: () => 'draft', securePost: async (url, body) => {
                assert.equal(body.deferOrder, '1');
                assert.ok(url.endsWith(copy ? 'create.php' : 'update.php'));
                return { ok: true, editorOrder: 'pending', metadata: { folderRevision: 5, pendingDockerOrderRevision: marker } };
            }, flushPostSaveTypeSync: async options => syncs.push(options.force) });
            await f.run(copy);
            assert.deepEqual(syncs, marker === 5 ? [] : [true]);
            assert.equal(f.context.location.href, '/Docker');
        }
    }
    const vm = fixture({ type: 'vm', computeFormSnapshot: () => 'changed' });
    await vm.run();
    assert.equal(vm.calls[0].body.deferOrder, undefined);
});

test('the whole editor stays locked while persistence or post-save synchronization is pending', async () => {
    for (const failed of [false, true]) {
        const saved = deferred(), synced = deferred();
        const f = fixture({
            computeFormSnapshot: () => 'draft',
            securePost: async () => {
                await saved.promise;
                if (failed) throw new Error('Synthetic write failure');
                return { ok: true, metadata: { folderRevision: 5 } };
            },
            flushPostSaveTypeSync: () => synced.promise
        });
        const attributes = new Map([['aria-busy', 'false']]);
        const form = {
            tagName: 'FORM', inert: false,
            getAttribute: key => attributes.get(key) ?? null,
            setAttribute: (key, value) => attributes.set(key, value),
            removeAttribute: key => attributes.delete(key)
        };
        const pending = f.run(false, form);
        assert.equal(form.inert, true);
        assert.equal(attributes.get('aria-busy'), 'true');
        saved.resolve();
        if (!failed) {
            await new Promise(setImmediate);
            assert.equal(form.inert, true);
            assert.match(f.context.location.href, /\/Folder/);
            synced.resolve();
        }
        await pending;
        assert.equal(form.inert, false);
        assert.equal(attributes.get('aria-busy'), 'false');
        assert.equal(f.context.location.href, failed ? '/Docker/Folder?id=fixture' : '/Docker');
    }
});

test('copies, new folders and incomplete baselines never take the unchanged shortcut', async () => {
    for (const options of [{ copy: true }, { folderId: '', activeFolderEditorFolderId: '' }, { initialSnapshot: '' }, { allFoldersById: {} }]) {
        const f = fixture(options); await f.run(options.copy);
        assert.equal(f.calls.filter(call => call.url).length, 1);
        assert.equal(f.records[0].unchanged, false);
    }
});

test('folder submits leave silently and only offer an exit if navigation stalls', async () => {
    let hide, show, link, offerExit, reloads = 0;
    const status = { dataset: {}, textContent: '', ownerDocument: { createElement: () => ({}) }, append: node => { link = node; } };
    const form = { tagName: 'FORM', inert: false, ownerDocument: { getElementById: () => status },
        getAttribute: () => null, setAttribute() {}, removeAttribute() {} };
    const f = fixture({ computeFormSnapshot: () => 'changed', window: {
        setTimeout(fn, delay) { assert.equal(delay, 5000); offerExit = fn; return 1; },
        clearTimeout(timer) { assert.equal(timer, 1); offerExit = null; },
        addEventListener(event, callback) { if (event === 'pagehide') hide = callback; else if (event === 'pageshow') show = callback; }
    } });
    f.context.location.reload = () => { reloads++; };
    const submitting = f.run(false, form);
    assert.equal(status.textContent, '');
    await submitting;
    assert.equal(status.textContent, '');
    assert.equal(status.dataset.saved, undefined);
    assert.equal(link, undefined);
    assert.equal(f.context.location.href, '/Docker');
    assert.equal(form.inert, true);
    await f.run(false, form);
    assert.equal(f.calls.filter(call => call.url).length, 1);
    offerExit();
    assert.deepEqual(link, { href: '/Docker', textContent: 'Close' });
    hide({ persisted: true });
    assert.equal(offerExit, null);
    show();
    assert.equal(reloads, 1);
    assert.equal(form.inert, false);
    assert.equal(status.textContent, '');
});

test('a copy never claims the original child folders', async () => {
    const f = fixture({ buildFolderPayloadFromForm: () => ({
        name: 'Parent', settings: { child_folder_order: ['child'], childFolderOrder: ['child'] }
    }) });
    await f.run(true);
    assert.deepEqual(JSON.parse(f.calls[0].body.content).settings, { child_folder_order: [], childFolderOrder: [] });
});

test('missing, rejected or malformed confirmation keeps the draft and original revision', async () => {
    for (const reply of [{}, { ok: false, metadata: { folderRevision: 5 } }, { ok: true, metadata: { folderRevision: '5x' } }]) {
        for (const copy of [false, true]) {
            const f = fixture({ computeFormSnapshot: () => 'draft', securePost: async () => reply });
            await f.run(copy);
            assert.equal(f.context.suppressUnloadPrompt, false);
            assert.equal(f.context.folderEditorExpectedFolderRevision, 4);
            assert.equal(f.records[0].ok, false);
            assert.deepEqual(f.calls, []);
        }
    }
});

test('failed persistence retains the editor and allows another attempt', async () => {
    let saves = 0;
    const f = fixture({ computeFormSnapshot: () => 'changed', securePost: async () => {
        if (++saves === 1) throw Error('rejected');
        return { ok: true, metadata: { folderRevision: 5 } };
    } });
    await f.run();
    assert.equal(f.context.location.href, '/Docker/Folder?id=fixture');
    assert.equal(f.errors[0], 'rejected');
    assert.equal(f.records[0].ok, false);
    assert.ok(Object.values(f.records[0]).every(value => typeof value === 'number' || typeof value === 'boolean'));
    await f.run();
    assert.equal(f.context.location.href, '/Docker');
    assert.equal(f.records[1].ok, true);
});

test('new folder and copy submits share a single save while a create is pending or committed', async () => {
    for (const copy of [false, true]) {
        let creates = 0;
        const save = deferred();
        const f = fixture({
            ...(copy ? {} : { folderId: '', activeFolderEditorFolderId: '' }),
            securePost: (url) => {
                assert.match(url, /create\.php$/);
                creates++;
                return save.promise;
            }
        });
        const pending = f.run(copy);
        await f.run(!copy);
        assert.equal(creates, 1);
        save.resolve({ ok: true, metadata: { folderRevision: 5 } });
        await pending;
        await f.run(copy);
        assert.equal(creates, 1);
    }
});

test('a failed or queued sync after a create warns and retries only the order sync', async () => {
    const titles = { failed: 'Docker start order sync failed', queued: 'Runtime preference sync pending' };
    for (const [outcome, title] of Object.entries(titles)) for (const retry of [false, true]) {
        let syncAttempts = 0;
        const warnings = [];
        const editor = dockerEditor.createApi({
            securePost: async () => ({ ok: true, syncOutcome: ++syncAttempts === 1 ? outcome : 'synced' })
        });
        const f = fixture({
            folderId: '', activeFolderEditorFolderId: '',
            window: { swal: (message, respond) => warnings.push({ message, respond }) },
            flushPostSaveTypeSync: editor.flushPostSaveSync
        });
        const saving = f.run();
        await new Promise(setImmediate);
        assert.equal(warnings[0].message.type, 'warning');
        assert.equal(warnings[0].message.title, title);
        assert.equal(f.context.location.href, '/Docker/Folder?id=fixture');
        await f.run(true);
        warnings[0].respond(retry);
        await saving;
        await f.run();
        assert.equal(f.calls.filter(call => call.url).length, 1);
        assert.equal(syncAttempts, retry ? 2 : 1);
        assert.equal(f.context.location.href, '/Docker');
        assert.equal(f.records[0].ok, true);
        assert.equal(f.records[0].syncFailed, !retry);
    }
});

test('submit timings survive navigation in the existing diagnostics record and tolerate blocked storage', () => {
    const values = new Map([['bootstrap', JSON.stringify({ result: 'loaded' })]]);
    const context = { localStorage: {
        getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)
    } };
    const record = details => recordSubmitDiagnostics(context, 'bootstrap', details);
    record({ ok: true, unchanged: false, requestMs: 120, syncMs: -1, durationMs: 900000,
        privateName: 'must-not-persist', bootstrapMs: '123', guardMs: Infinity });
    const saved = JSON.parse(values.get('bootstrap'));
    assert.equal(saved.result, 'loaded');
    assert.equal(saved.lastSubmit.requestMs, 120);
    assert.equal(saved.lastSubmit.ok, true);
    assert.equal(saved.lastSubmit.syncMs, 0);
    assert.equal(saved.lastSubmit.durationMs, 600000);
    assert.equal(saved.lastSubmit.privateName, undefined);
    assert.equal(saved.lastSubmit.bootstrapMs, undefined);
    assert.equal(saved.lastSubmit.guardMs, undefined);
    context.localStorage.getItem = () => { throw Error('storage blocked'); };
    assert.doesNotThrow(() => record({ ok: true }));
});

test('invalid forms never leave through the unchanged shortcut', async () => {
    const f = fixture({ validateForm: () => false });
    await f.run();
    assert.equal(f.context.location.href, '/Docker/Folder?id=fixture');
    assert.equal(f.calls.length, 0);
    assert.equal(f.records.length, 0);
    assert.equal(f.context.suppressUnloadPrompt, false);
});

test('server timings accept only finite numeric values and bound copied values', async () => {
    const f = fixture({ computeFormSnapshot: () => 'changed', securePost: async () => ({
        ok: true, metadata: { folderRevision: 5 }, timings: { bootstrapMs: Infinity, guardMs: -1, saveMs: 900000 }
    }) });
    await f.run();
    assert.equal(f.records[0].bootstrapMs, undefined);
    assert.equal(f.records[0].guardMs, undefined);
    assert.equal(f.records[0].saveMs, 600000);
});

test('reused submit handlers read live revisions and baselines for every submission', async () => {
    const f = fixture({ computeFormSnapshot: () => 'changed' });
    await f.run();
    await f.run();
    assert.deepEqual(f.calls.filter(call => call.url).map(call => call.body.expectedRevision), [4, 5]);
    f.context.initialSnapshot = 'changed';
    const requestCount = f.calls.length;
    await f.run();
    assert.equal(f.calls.length, requestCount);
    assert.equal(f.records.at(-1).unchanged, true);
});
