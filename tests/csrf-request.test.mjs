import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dockerEditor = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.type-docker.js');
const root = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const nonce = 'a'.repeat(64);
const endpoint = '/plugins/folderview.plus/server/upload_custom_icon.php';
const update = '/plugins/folderview.plus/server/update.php';
const create = '/plugins/folderview.plus/server/create.php';
const target = { id: 'fixture', type: 'docker', expectedRevision: 7 };
const prepared = { ok: true, endpoint: 'update.php', action: '', nonce: 'b'.repeat(64) };
const newTarget = { type: 'vm', expectedRevision: 0 };
const preparedCreate = { ...prepared, endpoint: 'create.php', nonce: 'c'.repeat(64) };
const save = { content: '{"name":"Example"}', editorOperationId: 'ab'.repeat(16) };

function load({ csrf = 'fixture-unraid-token', token = 'fixture-plugin-token', beacon = true, result = 'ok', reading = false,
    noncePending = false, firstNonce = null, secondNonce = null, failChunk = null } = {}) {
    const ajax = [], beacons = [], fetches = [], uploads = [], prefilters = [];
    class Xhr {
        headers = {};
        listeners = {};
        upload = { addEventListener: (name, fn) => { this.listeners[name] = fn; }, removeEventListener() {} };
        open(method, url) { this.method = method; this.url = url; }
        setRequestHeader(key, value) { this.headers[key] = value; }
        getResponseHeader() { return 'application/json'; }
        send(body) {
            this.body = body; uploads.push(this);
            this.listeners.progress?.({ lengthComputable: true, loaded: 3, total: 7 });
            queueMicrotask(() => {
                if (this.aborted || result === 'pending') return;
                if (result === 'timeout') { this.ontimeout(); return; }
                if (result === 'network') { this.onerror(); return; }
                this.status = result === 'forbidden' ? 403 : result === 'no-file' ? 400 : 200;
                this.responseText = result === 'forbidden' ? '{"error":"wrong csrf_token"}'
                    : result === 'no-file' ? '{"error":"No icon file uploaded."}'
                        : result === 'empty' ? '' : '{"ok":true,"url":"/fixture.png"}';
                this.onload();
            });
        }
        abort() { this.aborted = true; this.onabort?.(); }
    }
    const context = {
        URL, URLSearchParams, FormData, File, AbortController, console, setTimeout, clearTimeout,
        FileReader: class {
            readAsDataURL(file) {
                if (reading) return;
                file.arrayBuffer().then(bytes => {
                    if (this.aborted) return;
                    this.result = 'data:image/png;base64,' + Buffer.from(bytes).toString('base64');
                    this.onload?.();
                });
            }
            abort() { this.aborted = true; this.onabort?.(); }
        },
        navigator: { sendBeacon: (url, body) => { beacons.push({ url, body }); if (beacon === 'throw') throw Error('fixture'); return beacon; } },
        document: { querySelector: () => token ? { content: token } : null },
        window: {
            csrf_token: csrf, crypto: globalThis.crypto, location: { origin: 'http://fixture.test' }, XMLHttpRequest: Xhr,
            fetch: async (url, options) => { fetches.push({ url, ...options }); return { ok: true, status: 200 }; }
        }
    };
    context.window.$ = {
        ajaxPrefilter: fn => prefilters.push(fn),
        ajax(options) {
            ajax.push(options);
            const isNonce = options.url.endsWith('/security.php');
            const planned = isNonce && (ajax.length === 1 ? firstNonce : ajax.length === 2 ? secondNonce : null);
            const nonceResponse = planned
                ? { expiresAt: new Date(Date.now() + 120000).toISOString(), ...planned } : { ok: true, nonce };
            const requestResult = !isNonce && failChunk !== null && Number(options.data?.icon_chunk_index) !== failChunk ? 'ok' : result;
            let done, fail, completed = false, failure = '';
            const response = { status: 200, responseText: '{"ok":true,"url":"/fixture.png"}' };
            const notify = () => {
                if (!completed) return;
                if (failure) fail?.(response, failure, '');
                else done?.(isNonce ? nonceResponse : requestResult === 'empty' ? ''
                    : options.data?.icon_upload_id && Number(options.data.icon_chunk_index) < Number(options.data.icon_chunk_count) - 1
                        ? { ok: true, chunkAccepted: true, nextChunk: Number(options.data.icon_chunk_index) + 1 }
                        : { ok: true, url: '/fixture.png' }, 'success', response);
            };
            const request = {
                done(fn) { done = fn; return request; },
                fail(fn) { fail = fn; if (completed) queueMicrotask(notify); return request; },
                abort() { if (!completed) { completed = true; failure = 'abort'; response.status = 0; queueMicrotask(notify); } }
            };
            const native = options.xhr?.();
            queueMicrotask(() => {
                if (completed || (isNonce && noncePending) || (!isNonce && requestResult === 'pending')) return;
                native?.listeners.progress?.({ lengthComputable: true, loaded: 3, total: 7 });
                completed = true;
                if (!isNonce && requestResult === 'timeout') { failure = 'timeout'; response.status = 0; }
                if (!isNonce && requestResult === 'network') { failure = 'error'; response.status = 0; }
                if (!isNonce && requestResult === 'forbidden') { failure = 'error'; response.status = 403; response.responseJSON = { error: 'wrong csrf_token' }; }
                notify();
            });
            return request;
        }
    };
    vm.createContext(context);
    for (const name of ['request-diagnostics', 'request-transport', 'request']) {
        const file = `${root}folderviewplus.${name}.js`;
        vm.runInContext(fs.readFileSync(file, 'utf8'), context);
    }
    return { api: context.window.FolderViewPlusRequest, context, ajax, beacons, fetches, uploads, prefilters };
}

test('only the first dirty existing folder prepares a nonce, without sending its contents or any update', async () => {
    const state = require('../' + root + 'folder.editor.state.js');
    const h = load({ firstNonce: prepared });
    let current = 'baseline', editing = null;
    const controls = { toggle() {}, toggleClass() { return this; }, text() {} };
    const editor = state.createApi({ window: h.context.window, $: () => controls,
        getInitialSnapshot: () => 'baseline', computeFormSnapshot: () => current, getUpdateTarget: () => editing });
    assert.equal(editor.updateUnsavedIndicator(), false);
    current = 'changed';
    editor.updateUnsavedIndicator();
    assert.equal(h.ajax.length, 0);
    editing = target;
    editor.updateUnsavedIndicator();
    editor.prepareUpdate();
    await new Promise(setImmediate);
    assert.equal(h.ajax.length, 1);
    assert.ok(h.ajax[0].url.endsWith('/security.php'));
    assert.equal(h.ajax[0].data.endpoint, 'update.php');
    assert.equal(h.ajax[0].data.targetAction, '');
    for (const field of ['id', 'type', 'expectedRevision', 'content']) assert.equal(field in h.ajax[0].data, false);
    await iconApiFor(h).securePost(update, { ...target, content: '{}' });
    assert.equal(h.ajax.length, 2);
    assert.equal(h.ajax[1].data._fv_nonce, prepared.nonce);
    assert.equal(h.ajax[1].headers['X-FV-Nonce'], prepared.nonce);
    assert.notEqual(h.ajax[0].data._fv_transaction, h.ajax[1].data._fv_transaction);
    assert.equal(JSON.stringify(h.api.diagnostics()).includes(prepared.nonce), false);
    editor.updateUnsavedIndicator();
    assert.equal(h.ajax.length, 2);
});

test('folder preparation requires current credentials, an existing folder and a revision', async () => {
    for (const options of [{ token: '' }, { csrf: '' }]) {
        const h = load(options);
        await h.api.prepareFolderUpdate(target);
        await assert.rejects(h.api.postJson(update, target));
        assert.equal(h.ajax.length, 0);
    }
    const h = load();
    for (const change of [{ id: '' }, { type: 'other' }, { expectedRevision: null }, { expectedRevision: -1 }]) {
        await h.api.prepareFolderUpdate({ ...target, ...change });
    }
    assert.equal(h.ajax.length, 0);
});

test('new folders prepare create on edit, existing folders prepare create only on copy intent', async () => {
    const state = require('../' + root + 'folder.editor.state.js');
    for (const intent of ['pointerenter', 'focus', 'touchstart', 'new']) {
        const isNew = intent === 'new', button = new EventTarget();
        const h = load({ firstNonce: isNew ? preparedCreate : prepared, secondNonce: preparedCreate });
        const controls = { toggle() {}, toggleClass() { return this; }, text() {} };
        const editor = state.createApi({ window: h.context.window, $: () => controls,
            getForm: () => ({ querySelector: selector => selector === '.folder-btn-copy' ? button : null }),
            getInitialSnapshot: () => 'baseline', computeFormSnapshot: () => 'dirty',
            getUpdateTarget: () => isNew ? { ...newTarget, id: '' } : target });
        editor.updateUnsavedIndicator();
        editor.prepareUpdate();
        assert.deepEqual(h.ajax.map(x => x.data.endpoint), [isNew ? 'create.php' : 'update.php']);
        if (!isNew) {
            button.dispatchEvent(new Event(intent));
            button.dispatchEvent(new Event(intent));
            assert.deepEqual(h.ajax.map(x => x.data.endpoint), ['update.php', 'create.php']);
        }
        await new Promise(setImmediate);
        const body = isNew ? newTarget : { type: target.type, expectedRevision: target.expectedRevision, deferOrder: '1' };
        assert.equal(h.api.sendPreparedFolderSave({ ...body, ...save }), true);
        assert.equal(h.api.sendPreparedFolderSave({ ...body, ...save }), false);
        assert.equal(h.beacons.length, 1);
        assert.equal(h.beacons[0].url, create);
        assert.equal(h.beacons[0].body.has('id'), false);
        assert.equal(h.beacons[0].body.get('_fv_nonce'), preparedCreate.nonce);
        assert.equal(h.beacons[0].body.get('editorOperationId'), save.editorOperationId);
        assert.equal(h.beacons[0].body.get('expectedRevision'), String(body.expectedRevision));
        assert.equal(h.beacons[0].body.get('csrf_token'), 'fixture-unraid-token');
        assert.equal(h.beacons[0].body.get('token'), 'fixture-plugin-token');
        assert.equal(h.fetches.length, 0);
    }
});

test('submit intent renews an expired preparation for a long edit without posting the form', async () => {
    const state = require('../' + root + 'folder.editor.state.js');
    const button = new EventTarget();
    const h = load({ firstNonce: prepared, secondNonce: prepared });
    let expire;
    h.context.window.setTimeout = callback => { expire = callback; };
    const editor = state.createApi({ window: h.context.window,
        getForm: () => ({ querySelector: selector => selector === '.folder-btn-submit' ? button : null }),
        getInitialSnapshot: () => 'baseline', getUpdateTarget: () => target });
    button.dispatchEvent(new Event('focus'));
    assert.equal(h.ajax.length, 0);
    editor.prepareUpdate();
    await new Promise(setImmediate);
    button.dispatchEvent(new Event('focus'));
    assert.equal(h.ajax.length, 1);
    expire();
    button.dispatchEvent(new Event('pointerenter'));
    button.dispatchEvent(new Event('focus'));
    await new Promise(setImmediate);
    assert.deepEqual(h.ajax.map(entry => entry.data.endpoint), ['update.php', 'update.php']);
    assert.equal(h.api.sendPreparedFolderSave({ ...target, ...save }), true);
});

test('foreground create consumes the matching preparation without issuing another nonce', async () => {
    const h = load({ firstNonce: preparedCreate });
    await h.api.prepareFolderCreate(target);
    assert.equal(h.ajax.length, 0);
    await h.api.prepareFolderCreate(newTarget);
    await iconApiFor(h).securePost(create, { ...newTarget, content: save.content });
    assert.equal(h.ajax.length, 2);
    assert.equal(h.ajax[1].data._fv_nonce, preparedCreate.nonce);
    assert.equal(h.api.sendPreparedFolderSave({ ...save, ...newTarget }), false);
});

test('a prepared editor update uses exactly one accepted transport even when diagnostics fail', async () => {
    for (const beacon of [true, false]) {
        const h = load({ firstNonce: prepared, beacon });
        await h.api.prepareFolderUpdate(target);
        vm.runInContext('Date.prototype.toISOString = () => { throw Error("unsupported"); }', h.context);
        const data = { ...target, ...save, deferOrder: '1' };
        assert.equal(h.api.sendPreparedFolderSave(data), true);
        assert.equal(h.api.sendPreparedFolderSave(data), false);
        assert.equal(h.beacons.length, 1);
        assert.equal(h.fetches.length, beacon ? 0 : 1);
        assert.equal(h.ajax.length, 1);
        const request = beacon ? h.beacons[0] : h.fetches[0];
        assert.equal(request.url, update);
        assert.equal(request.body.get('id'), target.id);
        assert.equal(request.body.get('deferOrder'), '1');
        assert.equal(request.body.get('_fv_nonce'), prepared.nonce);
        assert.equal(request.body.get('content'), save.content);
        assert.equal(data.token, undefined);
    }
});

test('prepared saves reject malformed, mismatched or oversized encoded forms without dispatch', async () => {
    for (const change of [
        { id: 'other' }, { type: 'vm' }, { expectedRevision: 8 }, { action: 'unexpected' },
        { editorOperationId: '' }, { editorOperationId: 'a'.repeat(33) }, { deferOrder: '0' },
        { token: 'forbidden' }, { _fv_nonce: nonce }, { content: '[]' }, { content: 'invalid' },
        { content: JSON.stringify({ name: 'ä'.repeat(11000) }) },
        { content: JSON.stringify({ name: 'x'.repeat(61200) }) }
    ]) {
        const h = load({ firstNonce: prepared });
        await h.api.prepareFolderUpdate(target);
        assert.equal(h.api.sendPreparedFolderSave({ ...save, ...target, ...change }), false);
        assert.equal(h.beacons.length + h.fetches.length, 0);
    }
});

test('pending, expired, credential changes and unavailable keepalive fall back before any mutation', async () => {
    for (const condition of ['pending', 'expired', 'csrf', 'plugin', 'unsupported']) {
        const h = load({ firstNonce: preparedCreate });
        const pending = h.api.prepareFolderCreate(newTarget);
        if (condition !== 'pending') await pending;
        if (condition === 'expired') vm.runInContext('Date.now = () => new Date().getTime() + 91000', h.context);
        if (condition === 'csrf') h.context.window.csrf_token = 'changed';
        if (condition === 'plugin') h.context.document.querySelector = () => ({ content: 'changed' });
        if (condition === 'unsupported') { delete h.context.navigator.sendBeacon; delete h.context.window.fetch; }
        const data = { ...save, ...newTarget };
        assert.equal(h.api.sendPreparedFolderSave(data), false, condition);
        await pending;
        assert.equal(h.beacons.length + h.fetches.length, 0);
        await h.api.postJson(create, data);
        assert.equal(h.ajax.filter(x => x.url === create).length, 1);
        assert.equal(h.ajax.at(-1).data._fv_nonce, nonce);
    }
});

test('mismatched, expired or unavailable preparations use ordinary nonce acquisition before any write', async () => {
    for (const change of [
        { endpoint: 'create.php' }, { action: 'other' }, { nonce: 'bad' }, { ok: false },
        { expiresAt: 'bad' }, { expiresAt: new Date(0).toISOString() }
    ]) {
        const h = load({ firstNonce: { ...prepared, ...change } });
        await h.api.prepareFolderUpdate(target);
        await h.api.postJson(update, target);
        assert.equal(h.ajax.length, 3);
        assert.equal(h.ajax[2].data._fv_nonce, nonce);
    }
    for (const change of ['csrf', 'plugin', 'pagehide', 'clock', 'network', 'id', 'type', 'expectedRevision', 'action', 'url']) {
        const h = load({ firstNonce: change === 'network' ? null : prepared });
        let hide;
        h.context.window.addEventListener = (event, action) => { if (event === 'pagehide') hide = action; };
        const send = h.context.window.$.ajax;
        if (change === 'network') h.context.window.$.ajax = () => { throw Error('offline'); };
        await h.api.prepareFolderUpdate(target);
        h.context.window.$.ajax = send;
        if (change === 'csrf') h.context.window.csrf_token = 'new-csrf';
        if (change === 'plugin') h.context.document.querySelector = () => ({ content: 'new-token' });
        if (change === 'pagehide') hide();
        if (change === 'clock') vm.runInContext('Date.now = () => new Date().getTime() + 91000', h.context);
        const data = { ...target };
        if (change in data || change === 'action') data[change] = 'different';
        await h.api.postJson(change === 'url' ? endpoint : update, data);
        assert.ok(h.ajax.at(-2).url.endsWith('/security.php'), change);
        assert.equal(h.ajax.at(-1).data._fv_nonce, nonce, change);
    }
});

test('in-flight and concurrent editor submissions cannot reuse a prepared nonce or replay a failed mutation', async () => {
    const h = load({ firstNonce: prepared });
    const vmTarget = { ...target, type: 'vm', expectedRevision: 0 };
    const pending = h.api.prepareFolderUpdate(vmTarget);
    await h.api.postJson(update, vmTarget);
    await pending;
    await h.api.postJson(update, vmTarget);
    assert.deepEqual(h.ajax.filter(entry => entry.url === update).map(entry => entry.data._fv_nonce), [nonce, nonce]);
    const concurrent = load({ firstNonce: prepared });
    await Promise.all([concurrent.api.prepareFolderUpdate(vmTarget), concurrent.api.prepareFolderUpdate(vmTarget)]);
    await Promise.all([concurrent.api.postJson(update, vmTarget), concurrent.api.postJson(update, vmTarget)]);
    assert.equal(concurrent.ajax.length, 4);
    assert.deepEqual(concurrent.ajax.filter(entry => entry.url === update).map(entry => entry.data._fv_nonce), [prepared.nonce, nonce]);
    const failed = load({ firstNonce: prepared, result: 'timeout' });
    await failed.api.prepareFolderUpdate(target);
    await assert.rejects(failed.api.postJson(update, target));
    assert.equal(failed.ajax.length, 2);
    await assert.rejects(failed.api.postJson(update, target));
    assert.equal(failed.ajax.at(-1).data._fv_nonce, nonce);
});

test('beacon includes the current Unraid token and plugin nonce without duplicate token fields', () => {
    for (const kind of ['object', 'params', 'form']) {
        const h = load();
        const data = kind === 'object' ? { type: 'docker', csrf_token: 'stale' }
            : kind === 'params' ? new URLSearchParams('type=docker&csrf_token=stale&csrf_token=duplicate') : new FormData();
        if (kind === 'form') { data.append('type', 'docker'); data.append('csrf_token', 'stale'); }
        assert.equal(h.api.sendKeepalive('/plugins/folderview.plus/server/sync_order.php', data, { nonce }), true);
        const body = h.beacons[0].body;
        assert.deepEqual(body.getAll('csrf_token'), ['fixture-unraid-token']);
        assert.equal(body.get('token'), 'fixture-plugin-token');
        assert.equal(body.get('_fv_request'), '1');
        assert.equal(body.get('_fv_nonce'), nonce);
        assert.match(body.get('_fv_transaction'), /^tx-/);
        assert.equal(h.api.diagnostics()[0].outcome, 'queued');
    }
});

test('beacon rejection or exception uses one authenticated fetch fallback', async () => {
    for (const beacon of [false, 'throw']) {
        const h = load({ beacon });
        assert.equal(h.api.sendKeepalive('/plugins/folderview.plus/server/sync_order.php', { type: 'docker' }, { nonce }), true);
        await Promise.resolve();
        assert.equal(h.beacons.length, 1);
        assert.equal(h.fetches.length, 1);
        const request = h.fetches[0];
        assert.equal(request.headers['X-CSRF-Token'], 'fixture-unraid-token');
        assert.equal(request.headers['X-FV-Token'], 'fixture-plugin-token');
        assert.equal(request.headers['X-FV-Nonce'], nonce);
        assert.equal(request.credentials, 'same-origin');
        assert.equal(request.keepalive, true);
        assert.equal(request.body.get('_fv_nonce'), nonce);
    }
});

test('a prepared startup sync uses an endpoint-bound nonce once and keeps token checks at dispatch', async () => {
    const h = load();
    const url = '/plugins/folderview.plus/server/sync_order.php';
    const send = await h.api.prepareKeepalive(url, { type: 'docker' });
    assert.equal(h.ajax.length, 1);
    assert.equal(h.ajax[0].data.endpoint, 'sync_order.php');
    assert.equal(h.beacons.length, 0);
    assert.equal(send(), true);
    assert.equal(send(), false);
    assert.equal(h.beacons[0].body.get('_fv_nonce'), nonce);
    assert.equal(h.beacons[0].body.get('type'), 'docker');
    const lostSession = load();
    const sendAfterSessionChanged = await lostSession.api.prepareKeepalive(url);
    lostSession.context.window.csrf_token = '';
    assert.equal(sendAfterSessionChanged(), false);
    assert.equal(lostSession.beacons.length, 0);
});

test('missing CSRF, missing plugin token, missing nonce and foreign URLs never queue a mutation', () => {
    for (const [options, url, credentials] of [
        [{ csrf: '' }, endpoint, { nonce }], [{ token: '' }, endpoint, { nonce }],
        [{}, endpoint, {}], [{}, 'https://foreign.test' + endpoint, { nonce }],
        [{}, '//foreign.test' + endpoint, { nonce }], [{}, 'http://user:pass@fixture.test' + endpoint, { nonce }]
    ]) {
        const h = load(options);
        assert.equal(h.api.sendKeepalive(url, {}, credentials), false);
        assert.equal(h.beacons.length + h.fetches.length, 0);
        assert.doesNotMatch(JSON.stringify(h.api.diagnostics()), /fixture-unraid-token|fixture-plugin-token|user:pass|foreign/);
    }
});

test('multipart upload uses native XHR, preserves the file, nonce and progress, and avoids jQuery', async () => {
    const h = load();
    const file = new Blob(['file-content']);
    const body = new FormData(); body.append('action', 'upload'); body.append('icon', file, 'fixture.png');
    const progress = [];
    const result = await h.api.uploadJson(endpoint, body, { onProgress: (loaded, total) => progress.push([loaded, total]) });
    assert.equal(result.ok, true);
    assert.equal(h.ajax.length, 1, 'only nonce acquisition uses jQuery');
    const xhr = h.uploads[0];
    assert.equal(xhr.body, body);
    assert.equal(await body.get('icon').text(), 'file-content');
    assert.equal(xhr.headers['X-CSRF-Token'], 'fixture-unraid-token');
    assert.equal(body.get('csrf_token'), 'fixture-unraid-token', 'Unraid 7.0 requires the POST field');
    assert.equal(xhr.headers['X-FV-Nonce'], nonce);
    assert.equal(body.get('_fv_nonce'), nonce);
    assert.equal(body.get('token'), 'fixture-plugin-token');
    assert.equal(Object.keys(xhr.headers).some(key => key.toLowerCase() === 'content-type'), false);
    assert.deepEqual(progress, [[3, 7]]);
});

test('an upload cancelled as its XHR handle is provided sends no body', async () => {
    const h = load();
    const body = new FormData(); body.append('action', 'upload');
    await assert.rejects(h.api.uploadJson(endpoint, body, { onRequest: xhr => xhr.abort() }), error => error.reasonCode === 'aborted');
    assert.equal(h.uploads.length, 0);
});

test('multipart HTTP, timeout, network and cancellation failures retain diagnostics without replay', async () => {
    for (const [result, reason] of [['forbidden', 'csrf-invalid'], ['timeout', 'timeout'], ['network', 'http-error'], ['pending', 'aborted']]) {
        const h = load({ result });
        const body = new FormData(); body.append('action', 'upload');
        let active;
        const promise = h.api.uploadJson(endpoint, body, { onRequest: xhr => { active = xhr; if (result === 'pending') queueMicrotask(() => xhr.abort()); } });
        await assert.rejects(promise, error => error.reasonCode === reason);
        assert.ok(active);
        assert.equal(h.uploads.length, 1);
        assert.equal(h.ajax.length, 1);
        assert.doesNotMatch(JSON.stringify(h.api.diagnostics()), /fixture-unraid-token|fixture-plugin-token/);
    }
});

test('missing CSRF blocks POST before nonce bootstrap and leaves GET requests available', async () => {
    const h = load({ csrf: '' });
    await assert.rejects(h.api.postJson(endpoint, {}), error => error.reasonCode === 'csrf-missing');
    assert.equal(h.ajax.length, 0);
    await h.api.getJson(endpoint);
    assert.equal(h.ajax.length, 1);
    assert.equal(h.ajax[0].headers['X-CSRF-Token'], undefined);
});

test('foreign plugin-shaped URLs receive neither prefilter credentials nor request credentials', async () => {
    const h = load();
    const foreign = 'https://foreign.test' + endpoint;
    const options = { url: foreign, headers: {} };
    h.prefilters[0](options);
    assert.deepEqual(options.headers, {});
    await assert.rejects(h.api.postJson(foreign, {}), error => error.reasonCode === 'origin-mismatch');
    await assert.rejects(h.api.getJson(foreign));
    assert.equal(h.ajax.length, 0);
});

test('Docker editor awaits one nonce-protected synchronization and propagates failure', async () => {
    let complete;
    const calls = [];
    const api = dockerEditor.createApi({
        queueBackgroundMutationPost: () => { throw Error('must not use an unconfirmed beacon'); },
        securePost: (url, body) => { calls.push({ url, body }); return new Promise(resolve => { complete = resolve; }); }
    });
    let finished = false;
    const save = api.flushPostSaveSync({ force: true }).then(() => { finished = true; });
    await Promise.resolve();
    assert.equal(finished, false);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/plugins/folderview.plus/server/sync_order.php');
    complete({ ok: true }); await save;
    const failing = dockerEditor.createApi({ securePost: async () => { throw Error('sync rejected'); } });
    await assert.rejects(failing.flushPostSaveSync({ force: true }), /sync rejected/);
    await api.flushPostSaveSync({ folderId: 'same', folder: { name: 'same' }, previousFolder: { name: 'same' } });
    assert.equal(calls.length, 1, 'unchanged appearance saves do not resynchronize');
    const reordered = api.flushPostSaveSync({
        folderId: 'same', folder: { name: 'same', containers: ['second', 'first'] },
        previousFolder: { name: 'same', containers: ['first', 'second'] }
    });
    assert.deepEqual(calls.at(-1), { url: '/plugins/folderview.plus/server/sync_order.php', body: { type: 'docker' } });
    assert.equal(calls.length, 2, 'a member-order-only edit resynchronizes the managed planner');
    complete({ ok: true });
    await reordered;
});

test('Docker editor syncs hierarchy edits and recognizes structured backend outcomes', async () => {
    const calls = [];
    let outcome = 'synced';
    const api = dockerEditor.createApi({ securePost: async (_url, body) => {
        calls.push(body);
        return { ok: true, syncOutcome: outcome };
    } });
    const previousFolder = { name: 'Folder', containers: [], parentId: 'parent-a',
        settings: { child_folder_order: ['first', 'second'], chevron_color: '#ff0000' } };
    const sync = folder => api.flushPostSaveSync({ folder, folderId: 'current', previousFolder });
    await sync({ ...previousFolder, settings: { ...previousFolder.settings, chevron_color: '#ffee00' } });
    assert.equal(calls.length, 0);
    await sync({ ...previousFolder, parentId: 'parent-b' });
    await sync({ ...previousFolder, settings: { childFolderOrder: ['second', 'first'] } });
    assert.equal(calls.length, 2);
    outcome = 'queued';
    await assert.rejects(sync({ ...previousFolder, parentId: 'parent-b' }), error => error.syncOutcome === 'queued');
    outcome = 'unmanaged';
    await sync({ ...previousFolder, parentId: 'parent-b' });
    outcome = 'failed';
    await assert.rejects(sync({ ...previousFolder, parentId: 'parent-b' }), /Docker start order sync failed/);
    assert.equal(calls.length, 5);
});

function iconApiFor(h) {
    vm.runInContext(fs.readFileSync(root + 'folder.editor.icon-api.js', 'utf8'), h.context);
    return h.context.FolderViewPlusFolderIconApi.createApi({ window: h.context.window, requestClient: h.api,
        iconUploadApiPath: endpoint, allowedExtensions: ['png'] });
}

test('custom icons use one form upload with URL-safe bytes, security markers, options and file-size progress', async () => {
    const h = load();
    const api = iconApiFor(h);
    const bytes = Buffer.alloc(22528, 255);
    const file = new File([bytes], 'fixture.png', { type: 'image/png' });
    const progress = [], handles = [];
    assert.equal((await api.uploadCustomIconFile(file, { replace: true, dedupe: false,
        onProgress: (loaded, total) => progress.push([loaded, total]), setActiveRequest: handle => handles.push(handle) })).url, '/fixture.png');
    assert.equal(h.uploads.length, 0, 'the custom icon path must never send multipart');
    assert.equal(h.ajax.length, 2, 'one nonce and one upload, without fallback');
    const upload = h.ajax[1];
    assert.equal(upload.contentType, 'application/x-www-form-urlencoded; charset=UTF-8');
    assert.equal(upload.processData, true);
    assert.equal(upload.headers['X-CSRF-Token'], 'fixture-unraid-token');
    assert.equal(upload.data._fv_nonce, nonce);
    assert.equal(upload.data.token, 'fixture-plugin-token');
    assert.equal(upload.data.replace, '1'); assert.equal(upload.data.dedupe, '0');
    assert.doesNotMatch(upload.data.icon_inline_data, /[+/]/);
    assert.deepEqual(Buffer.from(upload.data.icon_inline_data.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), bytes);
    assert.deepEqual(progress, [[Math.round(file.size * 3 / 7), file.size]]);
    assert.equal(typeof handles[0].abort, 'function'); assert.equal(handles.at(-1), null);
    assert.doesNotMatch(JSON.stringify(h.api.diagnostics()), /fixture-unraid-token|fixture-plugin-token/);
});

test('custom icon form failures and cancellation are never replayed', async () => {
    for (const result of ['empty', 'timeout', 'network', 'forbidden', 'pending']) {
        const h = load({ result });
        const iconApi = iconApiFor(h);
        const file = new File(['fixture'], 'fixture.png', { type: 'image/png' });
        let handle;
        const upload = iconApi.uploadCustomIconFile(file, { setActiveRequest: value => { if (value) handle = value; } });
        if (result === 'pending') { await new Promise(resolve => setTimeout(resolve, 0)); handle.abort(); }
        await assert.rejects(upload);
        assert.equal(h.ajax.length, 2, 'one nonce and one form request only');
        assert.equal(h.uploads.length, 0);
    }
});

test('custom icon cancellation covers file reading and nonce acquisition', async () => {
    for (const options of [{ reading: true }, { noncePending: true }]) {
        const h = load(options); const api = iconApiFor(h);
        let handle, cleared;
        const upload = api.uploadCustomIconFile(new File(['fixture'], 'fixture.png'), {
            setActiveRequest: value => { if (value) handle = value; else cleared = true; }
        });
        await new Promise(resolve => setTimeout(resolve, 0)); handle.abort();
        await assert.rejects(upload, /Upload cancelled/);
        assert.equal(h.ajax.length, options.reading ? 0 : 1);
        assert.equal(cleared, true);
    }
});

test('custom icon cap permits 16 MiB and rejects one byte above before reading or requesting', async () => {
    const h = load(); const api = iconApiFor(h);
    const file = new File([new Uint8Array(16777216)], 'large.png');
    api.validateCustomIconFileBeforeUpload(file);
    await assert.rejects(api.uploadCustomIconFile(new File([file, 'x'], 'large.png')), /16MB limit/);
    assert.equal(h.ajax.length, 0);
});

test('16 MiB custom icons send ordered bounded parts with a nonce per part and preserve every byte', async () => {
    const h = load(); const api = iconApiFor(h);
    const bytes = Buffer.alloc(16777216, 255), progress = [];
    await api.uploadCustomIconFile(new File([bytes], 'large.png'), { onProgress: loaded => progress.push(loaded) });
    const parts = h.ajax.filter(request => !request.url.endsWith('/security.php'));
    assert.equal(parts.length, 33); assert.equal(h.ajax.length, 66);
    const decoded = parts.map((request, index) => {
        assert.equal(request.data.icon_chunk_index, String(index));
        assert.equal(request.data.icon_chunk_count, '33');
        assert.equal(request.data.icon_total_bytes, String(bytes.length));
        assert.match(request.data.icon_upload_id, /^[a-f0-9]{32}$/);
        assert.equal(request.data._fv_nonce, nonce);
        assert.ok(new URLSearchParams(request.data).toString().length < 1024 * 1024);
        return Buffer.from(request.data.icon_inline_data, 'base64url');
    });
    assert.deepEqual(Buffer.concat(decoded), bytes);
    assert.equal(progress.every((value, index) => index === 0 || value >= progress[index - 1]), true);
});

test('failure or cancellation after an accepted icon part stops the sequence without replay', async () => {
    for (const result of ['timeout', 'network', 'forbidden', 'empty', 'pending']) {
        const h = load({ result, failChunk: 1 }); const api = iconApiFor(h);
        let handle;
        const upload = api.uploadCustomIconFile(new File([new Uint8Array(2097152)], 'large.png'), {
            setActiveRequest: value => { if (value) handle = value; }
        });
        if (result === 'pending') {
            for (let attempt = 0; attempt < 500 && h.ajax.length < 4; attempt++) await new Promise(resolve => setTimeout(resolve, 1));
            assert.equal(h.ajax.length, 4); handle.abort();
        }
        await assert.rejects(upload);
        assert.equal(h.ajax.length, 4, 'only two authorized parts, with no retry or restart');
        assert.equal(h.uploads.length, 0);
    }
});
