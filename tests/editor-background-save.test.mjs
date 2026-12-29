import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createApi } = createRequire(import.meta.url)('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.save.js');

const element = tag => ({
    tag, dataset: {}, children: [], events: {}, hidden: true,
    setAttribute(name, value) { this[name] = value; },
    addEventListener(name, fn) { this.events[name] = fn; },
    replaceChildren(...nodes) { this.children = nodes; },
    append(...nodes) { this.children.push(...nodes); }
});
function fixture(type = 'docker', create = false) {
    const stored = new Map(), posts = [], reads = [], timers = [], sends = [], downloads = [];
    const key = 'fv.editor.pending.v1.' + type;
    const host = element('div');
    host.dataset.type = type;
    const document = {
        getElementById: () => null,
        createElement: tag => ({ ...element(tag), click() { downloads.push(this); } })
    };
    const content = JSON.stringify({ name: '<private>', containers: ['private'], settings: { preview: 3 } });
    const data = { type, content, expectedRevision: 4, ...(create ? {} : { id: 'fixture' }) };
    const client = {
        sendPreparedFolderSave: payload => { sends.push(payload); return true; },
        getJson: async (url, options) => {
            reads.push({ url, options });
            return { ok: true, editorOperationId: sends[0].editorOperationId, state: 'unknown', folderRevision: 4 };
        },
        postJson: async (url, payload) => {
            posts.push({ url, payload });
            return { ok: true, editorOperationId: payload.editorOperationId, savedRevision: 5, metadata: { folderRevision: 5 } };
        }
    };
    const win = {
        document, FolderViewPlusRequest: client, crypto, Blob, URL: { createObjectURL(blob) { win.blob = blob; return 'blob:local'; } },
        sessionStorage: { getItem: k => stored.get(k) ?? null, setItem: (k, value) => stored.set(k, value), removeItem: k => stored.delete(k) },
        location: { pathname: type === 'docker' ? '/Docker/Folder' : '/VMs/Folder', reload() { win.reloaded = true; } },
        setTimeout(fn, delay) { if (delay <= 900) fn(); else timers.push(fn); }, clearTimeout() {},
        addEventListener(event, callback) { win[event] = callback; }, confirm: () => true
    };
    const editor = createApi(win);
    const land = () => { document.getElementById = () => host; return createApi(win).ready; };
    const button = label => host.children.find(node => node.tag === 'button' && node.textContent === label)?.events.click;
    return { data, editor, land, key, stored, sends, posts, reads, timers, host, win, client, button, downloads };
}

for (const type of ['docker', 'vm']) {
    for (const create of [true, false]) {
        test(`${type} ${create ? 'create' : 'edit'} retains an anonymous pending draft and only explicitly retries the same operation`, async () => {
            const f = fixture(type, create);
            assert.equal(f.editor.dispatch({ ...f.data, csrf_token: 'sensitive' }), true);
            const raw = f.stored.get(f.key);
            assert.doesNotMatch(raw, /sensitive|csrf|nonce/);
            assert.match(f.sends[0].editorOperationId, /^[a-f0-9]{32}$/);
            assert.equal(f.sends[0].deferOrder, type === 'docker' ? '1' : undefined);
            assert.equal(f.editor.dispatch(f.data), true);
            assert.equal(f.editor.dispatch({ ...f.data, content: f.data.content.replace('private', 'new') }), 'blocked');
            assert.equal(f.sends.length, 1);
            const loading = f.land();
            assert.equal(f.host.hidden, true);
            assert.deepEqual(f.host.children, []);
            await loading;
            assert.equal(f.host.dataset.state, 'unknown');
            assert.equal(f.host.hidden, false);
            assert.equal(f.host.children[0].role, 'alert');
            assert.doesNotMatch(JSON.stringify(f.host), /private/);
            assert.equal(f.posts.length, 0);
            assert.equal(f.reads.length, 4);
            assert.ok(f.reads.every(r => r.options.data.editorOperationId === f.sends[0].editorOperationId && r.options.cache === false));
            assert.equal(f.stored.get(f.key), raw);
            f.button('Download this folder configuration.')();
            assert.equal(f.downloads[0].download, 'folder-draft.json');
            assert.equal(await f.win.blob.text(), f.data.content);
            const retry = f.button('Retry');
            await Promise.all([retry(), retry()]);
            assert.equal(f.reads.length, 5);
            assert.deepEqual(f.posts, [{ url: '/plugins/folderview.plus/server/' + (create ? 'create' : 'update') + '.php', payload: f.sends[0] }]);
            assert.equal(f.host.hidden, true);
            assert.deepEqual(f.host.children, []);
            assert.equal(f.stored.size, 0);
            assert.equal(f.win.reloaded, true);
            assert.equal(f.land(), null);
        });
    }
}

for (const type of ['docker', 'vm']) {
    test(type + ' skips the initial loading notice only on editor return, independently of receipt verification', async () => {
        for (const source of ['draft', 'editor', 'external', 'other', 'ordinary']) {
            const f = fixture(type);
            const path = type === 'docker' ? '/Docker/Folder' : '/VMs/Folder';
            f.win.location.origin = 'https://fixture.test';
            f.win.document.getElementById = () => f.host;
            if (source === 'editor') f.win.document.referrer = f.win.location.origin + path + '?id=fixture';
            if (source === 'external') f.win.document.referrer = 'https://other.test' + path;
            if (source === 'other') f.win.document.referrer = f.win.location.origin + path + 'Extra';
            if (source === 'draft') f.editor.dispatch(f.data);
            const api = createApi(f.win);
            assert.equal(api.consumeEditorReturn(), source === 'draft' || source === 'editor');
            assert.equal(api.consumeEditorReturn(), false);
            assert.equal(!!api.ready, source === 'draft');
            await api.ready;
            assert.equal(f.host.hidden, source !== 'draft', 'unconfirmed saves still offer recovery');
        }
    });
}

test('only a matching current receipt, including a confirmed no-op, clears the correct draft', async () => {
    for (const [expected, result] of [
        ['committed', { savedRevision: 4, folderRevision: 4 }],
        ['committed', { savedRevision: 5, folderRevision: 5 }],
        ['conflict', { savedRevision: 5, folderRevision: 6 }],
        ['conflict', { state: 'unknown', folderRevision: 5 }],
        ['offline', { folderRevision: 5 }],
        ['offline', { savedRevision: 6, folderRevision: 6 }],
        ['offline', { savedRevision: 3, folderRevision: 4 }],
        ['offline', { savedRevision: 5, folderRevision: 5, editorOperationId: 'wrong' }],
        ['offline', { savedRevision: 5, folderRevision: 5, ok: false }]
    ]) {
        const f = fixture();
        f.editor.dispatch(f.data);
        f.client.getJson = async () => ({ ok: true, state: 'committed', editorOperationId: f.sends[0].editorOperationId, ...result });
        await f.land();
        assert.equal(f.host.hidden, expected === 'committed');
        if (expected === 'committed') assert.deepEqual(f.host.children, []);
        else assert.equal(f.host.dataset.state, expected);
        assert.equal(f.stored.has(f.key), expected !== 'committed');
        assert.equal(f.button('Retry'), undefined);
        assert.equal(f.posts.length, 0);
    }
});

test('recovery rechecks conflicts, late commits and failures before writing', async () => {
    for (const state of ['conflict', 'committed', 'offline']) {
        const f = fixture();
        f.editor.dispatch(f.data);
        await f.land();
        f.client.getJson = async () => {
            if (state === 'offline') throw new Error('network');
            return { ok: true, editorOperationId: f.sends[0].editorOperationId, state: 'committed',
                savedRevision: 5, folderRevision: state === 'conflict' ? 6 : 5 };
        };
        await f.button('Retry')();
        assert.equal(f.host.hidden, state === 'committed');
        if (state !== 'committed') assert.equal(f.host.dataset.state, state);
        assert.equal(f.posts.length, 0);
        if (state !== 'committed') {
            f.win.confirm = () => false;
            f.button('Reset unsaved changes')();
            assert.ok(f.stored.has(f.key));
            f.win.confirm = () => true;
            f.button('Reset unsaved changes')();
            assert.equal(f.stored.size, 0);
        }
    }
});

for (const type of ['docker', 'vm']) {
    for (const kind of ['update', 'new', 'committed-copy', 'evicted-copy']) {
        test(type + ' explicitly resolves a reviewed ' + kind + ' against the current snapshot', async () => {
            const f = fixture(type, kind !== 'update');
            f.editor.dispatch(f.data);
            const createId = 'z'.repeat(20), editorOperationId = f.sends[0].editorOperationId;
            const id = kind === 'update' ? 'fixture' : kind === 'new' ? '' : createId;
            const status = { ok: true, editorOperationId, folderRevision: 7, state: 'unknown' };
            if (kind === 'committed-copy') Object.assign(status, { state: 'committed', savedRevision: 5 });
            f.client.getJson = async () => status;
            await f.land();
            f.button('Review draft')();
            assert.equal(f.win.location.href, f.win.location.pathname + '?type=' + type + '&id=#reviewDraft=1');
            const review = f.editor.openReview(type);
            assert.deepEqual(review.request, { editorOperationId, reviewDraft: 1 });
            const snapshot = { ok: true, review: { ...status, createId }, metadata: { folderRevision: 7 },
                folders: id ? { [id]: { name: 'Later' } } : {} };
            assert.throws(() => review.resolve({ ...snapshot, metadata: { folderRevision: 8 } }));
            assert.throws(() => review.resolve({ ...snapshot, review: { ...status, createId, editorOperationId: 'b'.repeat(32) } }));
            if (kind === 'update' || kind === 'committed-copy') {
                assert.throws(() => review.resolve({ ...snapshot, folders: { unrelated: { name: 'fixture' } } }));
            }
            const current = review.resolve(snapshot);
            assert.equal(current.id, id);
            assert.equal(current.folder.name, '<private>');
            assert.equal(current.revision, 7);
            const body = { type, ...(id ? { id } : {}), expectedRevision: 7, content: f.data.content };
            await assert.rejects(current.save({ ...body, expectedRevision: 4 }));
            await assert.rejects(current.save({ ...body, id: 'another' }));
            assert.equal(f.posts.length, 0);
            f.client.postJson = async (url, payload, options) => {
                assert.equal(options.retries, 0);
                assert.equal(url.endsWith(id ? '/update.php' : '/create.php'), true);
                assert.equal(payload.id || '', id);
                assert.equal(payload.expectedRevision, 7);
                assert.notEqual(payload.editorOperationId, editorOperationId);
                assert.equal(JSON.parse(f.stored.get(f.key)).data.editorOperationId, payload.editorOperationId);
                return { ok: true, savedRevision: 8, editorOperationId: payload.editorOperationId, metadata: { folderRevision: 8 } };
            };
            await current.save(body);
            assert.equal(f.stored.size, 0);
            await assert.rejects(current.save(body));
        });
    }
}

test('review preserves replacement drafts and keeps an unconfirmed resolution recoverable', async () => {
    for (const mode of ['discard', 'replacement', 'failed']) {
        const f = fixture('docker', true);
        f.editor.dispatch(f.data);
        const review = f.editor.openReview('docker');
        const draft = review.resolve({ ok: true, review: { ok: true, editorOperationId: f.sends[0].editorOperationId,
            createId: 'x'.repeat(20), state: 'unknown', folderRevision: 6 }, metadata: { folderRevision: 6 }, folders: {} });
        if (mode === 'discard') {
            assert.equal(draft.discard(), true);
            assert.equal(f.stored.size, 0);
            continue;
        }
        if (mode === 'replacement') f.stored.set(f.key, f.stored.get(f.key).replace('private', 'other'));
        f.client.postJson = async () => { throw new Error('lost reply'); };
        await assert.rejects(draft.save({ ...f.data, expectedRevision: 6 }));
        assert.equal(draft.discard(), false);
        const stored = JSON.parse(f.stored.get(f.key)).data;
        assert.equal(stored.expectedRevision, mode === 'failed' ? 6 : 4);
        assert.equal(stored.content.includes('other'), mode === 'replacement');
    }
});

test('receipt requests cannot clear a replacement draft or resume after pagehide', async () => {
    for (const replacement of [true, false]) {
        const f = fixture();
        f.editor.dispatch(f.data);
        const raw = f.stored.get(f.key);
        let release;
        f.client.getJson = () => new Promise(resolve => { release = resolve; });
        const ready = f.land();
        if (replacement) f.stored.set(f.key, 'replacement');
        f.win.pagehide({ persisted: true });
        release({ ok: true, state: 'committed', savedRevision: 5, folderRevision: 5, editorOperationId: f.sends[0].editorOperationId });
        await ready;
        assert.equal(f.host.hidden, true);
        assert.equal(f.stored.get(f.key), replacement ? 'replacement' : raw);
        f.win.pageshow();
        assert.equal(f.win.reloaded, true);
    }
});

test('invalid, expired, wrong-type or unavailable storage and unprepared requests fail safely', () => {
    for (const raw of ['bad', JSON.stringify({ created: 1 }), JSON.stringify({ created: Date.now(), data: { type: 'vm' } })]) {
        const f = fixture();
        f.stored.set(f.key, raw);
        assert.equal(f.land(), null);
        assert.equal(f.stored.size, 0);
    }
    for (const adjust of [
        f => { f.client.sendPreparedFolderSave = () => false; },
        f => { f.win.sessionStorage.setItem = () => { throw new Error('blocked'); }; },
        f => { f.win.sessionStorage.setItem = () => {}; },
        f => { f.win.location.pathname = '/Settings/FolderViewPlus'; },
        f => { f.data.expectedRevision = null; },
        f => { f.win.crypto = null; }
    ]) {
        const f = fixture();
        adjust(f);
        assert.equal(f.editor.dispatch(f.data), false);
        assert.equal(f.stored.size, 0);
        assert.equal(f.sends.length, 0);
    }
});
