import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = name => readFileSync(new URL('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/' + name, import.meta.url), 'utf8');
const source = read('vm.js');
const snapshotClient = read('folderviewplus.runtime-snapshot.js');
const section = (start, end) => {
    const offset = source.indexOf(start);
    const limit = source.indexOf(end, offset);
    assert.ok(offset >= 0 && limit > offset, start);
    return source.slice(offset, limit);
};
const flush = () => new Promise(resolve => setImmediate(resolve));
const snapshot = () => ({
    kind: 'runtime_snapshot', schemaVersion: 1, type: 'vm', mode: 'full',
    snapshotToken: 'fixture', revisions: { folder: 2, prefs: 1 },
    folders: { lab: { name: 'Lab', containers: ['01'] } }, order: ['folder-lab', '01'],
    runtime: { '01': { uuid: 'sample', state: 'running', logs: 'enabled' } },
    unraidOrder: ['01'], prefs: { sortMode: 'manual' }, metadata: { folderRevision: 2 }
});

function page({ ready = null, legacy = false } = {}) {
    const reads = [], rendered = [], native = [];
    let load, prefilter;
    const $ = () => ({ hide() {} });
    const window = {
        FolderViewPlusFoundationModules: { editorSave: { ready } }, loadlist_original() {},
        FolderViewPlusRequest: { buildUrl: (url, params) => url + '?' + new URLSearchParams(params) }
    };
    const scope = vm.createContext({
        window, $, location: {}, folderReq: null, loadedFolder: false,
        vmLifecycleApi: { bindPageFilter: fn => { prefilter = fn; }, bind() {} },
        vmRuntimeDiagnostics: { createRequest(url, options) {
            const response = Promise.withResolvers();
            reads.push({ ...response, url, source: options.source });
            return response.promise;
        } },
        vmHostAdapter: { wrapHook: (_name, handler) => { load = handler; } },
        markVmFatalBannerStep() {}, vmUnassignedGroup: null, vmUnassignedNames: new Set(),
        vmRuntimeRequestGeneration: 0, vmFullRenderPending: false, vmRuntimePageDisposed: false,
        vmRenderingBundle: null, vmNativeListRequest: null,
        queueCreateFoldersRender: () => rendered.push(scope.folderReq),
        queuedLoadlistTimer: null, queuedLoadlistRequestedAt: 0, LOADLIST_REFRESH_MIN_GAP_MS: 420,
        LOADLIST_REFRESH_DEBOUNCE_MS: 90, setTimeout: callback => callback,
        normalizeVmRuntimeInfoMap: value => value, vmRuntimeInfoByName: {},
        reconcileVmMemberIdentities: value => value
    });
    vm.runInContext(snapshotClient, scope);
    scope.runtimeSnapshotApi = legacy ? null : window.FolderViewPlusRuntimeSnapshot;
    vm.runInContext([
        section('const queueLoadlistRefresh =', 'const fetchVmRuntimeSnapshotCheck ='),
        section('function buildVmFolderReq(', 'if (vmUnassignedGroup && typeof window.LockButton'),
        section('vmLifecycleApi.bindPageFilter((options, originalOptions, jqXHR)', 'window.FolderViewPlusFoundationModules?.runtimeDebugDownload'),
        section('const parseJsonPayloadSafe =', 'const postVmJsonWithFallback ='),
        section('const readVmBundleField =', 'const createFolders ='),
        'globalThis.decode = prom => {',
        section('let folders = readVmBundleField(', 'folderTypePrefs = applyVmPinnedFolderPrefsOverride('),
        'return { folders, unraidOrder, vmInfo, order, prefsResponse }; };'
    ].join('\n'), scope);
    function list() {
        const transport = Promise.withResolvers();
        const xhr = {
            ...transport, promise: () => transport.promise, always: fn => transport.promise.then(fn, fn),
            abort() { this.aborted = true; transport.reject(new Error('superseded')); }
        };
        native.push(xhr);
        prefilter({ url: '/plugins/dynamix.vm.manager/include/VMMachines.php' }, {}, xhr);
        return xhr;
    }
    scope.loadlist = (...args) => load({ args, invokeOriginal: list });
    return { reads, rendered, native, scope, list, prefilter, load: scope.loadlist };
}

test('VM first native load adopts only the pending prime and decodes VM page projections', async () => {
    const { scope, reads, rendered, load } = page();
    const prime = scope.folderReq;
    const host = load();
    assert.equal(scope.folderReq, prime);
    assert.equal(reads.length, 1);
    const params = new URL(reads[0].url, 'http://fixture.invalid').searchParams;
    assert.deepEqual([params.get('type'), params.get('mode'), params.get('vmPage')], ['vm', 'full', '1']);
    const input = snapshot();
    reads[0].resolve(JSON.stringify(input));
    const values = await Promise.all(prime.requests);
    assert.ok(values.every(value => typeof value === 'object'));
    const result = scope.decode(values);
    assert.deepEqual([...result.unraidOrder], input.order);
    assert.deepEqual([...result.order], input.unraidOrder);
    assert.equal(result.vmInfo['01'].logs, 'enabled');
    assert.equal(result.folders.lab.name, 'Lab');
    assert.equal(result.prefsResponse.metadata.folderRevision, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(prime.snapshot)), { snapshotToken: input.snapshotToken, revisions: input.revisions });
    assert.deepEqual(rendered, []);
    host.resolve();
    await flush();
    assert.deepEqual(rendered, [prime]);
    load();
    assert.notEqual(scope.folderReq, prime);
    assert.equal(reads.length, 2);
});

test('direct VM list replacements after initial success render a fresh snapshot each time', async () => {
    const { scope, list, reads, rendered } = page();
    for (const index of [0, 1]) {
        const native = list();
        assert.equal(reads.length, index + 1);
        reads[index].resolve(snapshot());
        native.resolve();
        await flush();
        assert.equal(scope.loadedFolder, true);
        assert.equal(rendered[index], scope.folderReq);
    }
    assert.notEqual(rendered[0], rendered[1]);
});

test('VM overlapping host calls abort the prior request and only the latest response can render', async () => {
    const { scope, reads, rendered, load } = page();
    const first = load(), second = load();
    assert.equal(first.aborted, true);
    assert.equal(reads.length, 2);
    reads[0].reject(new Error('obsolete'));
    reads[1].resolve(snapshot());
    second.resolve();
    await flush();
    assert.equal(reads.length, 2, 'superseded snapshot must not issue legacy reads');
    assert.deepEqual(rendered, [scope.folderReq]);
    assert.equal(scope.vmFullRenderPending, true);
});

test('direct native VM lists consume the prime once, including before a failed request callback', async () => {
    const { scope, list, reads, rendered } = page();
    const prime = scope.folderReq;
    const first = list();
    assert.equal(scope.folderReq, prime);
    first.reject(new Error('native unavailable'));
    const second = list();
    assert.notEqual(scope.folderReq, prime);
    assert.equal(reads.length, 2);
    reads[0].resolve(snapshot());
    reads[1].resolve(snapshot());
    second.resolve();
    await flush();
    assert.deepEqual(rendered, [scope.folderReq]);
    assert.equal(scope.vmFullRenderPending, true);
});

test('VM first load rejects stale, failed or previously claimed primes', async () => {
    for (const mode of ['settled', 'failure', 'explicit', 'queued', 'generation', 'native', 'mutation']) {
        const { scope, reads, load, list, prefilter } = page();
        const prime = scope.folderReq;
        if (mode === 'settled') reads[0].resolve(snapshot());
        if (mode === 'failure') reads[0].reject(new Error('unavailable'));
        if (mode === 'queued') vm.runInContext('queueLoadlistRefresh()', scope);
        if (mode === 'generation') scope.vmRuntimeRequestGeneration++;
        if (mode === 'native') list().reject(new Error('failed native list'));
        if (mode === 'mutation') prefilter({ url: '/plugins/dynamix.vm.manager/include/VMajax.php' });
        await flush();
        if (mode === 'explicit') load(true);
        else load();
        assert.notEqual(scope.folderReq, prime, mode);
        assert.equal(reads.filter(read => read.source === 'runtime-snapshot-full').length, 2, mode);
    }
});

test('VM landing reuses only the same pending receipt and never starts work after disposal', async () => {
    for (const mode of ['same', 'replacement', 'disposed']) {
        const old = Promise.withResolvers(), next = Promise.withResolvers();
        const { scope, reads, native, load } = page({ ready: old.promise });
        const prime = scope.folderReq;
        if (mode === 'replacement') scope.window.FolderViewPlusFoundationModules.editorSave.ready = next.promise;
        if (mode === 'disposed') scope.vmRuntimePageDisposed = true;
        load();
        assert.equal(reads.length, 0);
        assert.equal(native.length, mode === 'disposed' ? 0 : 1);
        old.resolve();
        await flush();
        assert.equal(reads.length, mode === 'same' ? 1 : 0);
        if (mode === 'replacement') {
            assert.notEqual(scope.folderReq, prime);
            next.resolve();
            await flush();
            assert.equal(reads.length, 1);
        }
    }
});

test('VM fallback fields stay readable as text and malformed required data remains an error', async () => {
    for (const legacy of [true, false]) {
        const { scope, reads, load } = page({ legacy });
        load();
        if (!legacy) reads[0].reject(new Error('snapshot unavailable'));
        await flush();
        const input = snapshot();
        const fields = [input.folders, input.order, input.runtime, input.unraidOrder, { prefs: input.prefs }];
        const fallback = reads.slice(legacy ? 0 : 1);
        assert.equal(fallback.length, 5);
        fallback.forEach((read, index) => read.resolve(JSON.stringify(fields[index])));
        const values = await Promise.all(scope.folderReq.requests);
        assert.equal(scope.decode(values).vmInfo['01'].uuid, 'sample');
        assert.equal(scope.decode(values).prefsResponse.prefs.sortMode, 'manual');
        assert.throws(() => scope.decode(['invalid', ...values.slice(1)]), { name: 'SyntaxError' });
    }
});
