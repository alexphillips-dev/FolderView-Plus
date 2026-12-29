import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const read = file => fs.readFileSync(new URL(root + file, import.meta.url), 'utf8');
const runtime = require(root + 'docker.runtime.info.js');
const docker = read('docker.js');
const block = (start, end) => docker.slice(docker.indexOf(start), docker.indexOf(end, docker.indexOf(start)));
const source = [
    block('const buildDockerRuntimeInfoUrl =', 'const rememberDockerRuntimeSnapshot ='),
    block('function buildDockerFolderReq(', '// Prime requests for environments'),
    block('const queueDockerDeferredRuntimeInfoHydration =', 'const bindDockerPostUpdateRenderReconcile ='),
    'globalThis.hydrate = queueDockerDeferredRuntimeInfoHydration;'
].join('\n');
const id = 'a'.repeat(64);
const state = { member: { id, running: true } };
const details = { member: { Id: id, info: { Id: id, State: { Running: false }, Shell: 'bash' } } };
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture(response, legacy = false) {
    const requests = [], effects = [];
    const api = runtime.createApi({ window: {} });
    const window = { FolderViewPlusRequest: { buildUrl: (url, params) => url + '?' + new URLSearchParams(params) },
        requestAnimationFrame: callback => callback() };
    vm.runInNewContext(read('folderviewplus.runtime-snapshot.js'), { window });
    const context = vm.createContext({
        runtimeSnapshotApi: legacy ? null : window.FolderViewPlusRuntimeSnapshot,
        window, location: {}, dockerBootstrapGeneration: 0, dockerRuntimePageDisposed: false,
        isDockerHostUpdateSyncSuspended: () => false, appendDockerRequestBundleTrace() {},
        dockerRuntimeInfoModule: runtime, dockerRuntimeInfoByName: api.normalizeDockerRuntimeInfoMap(state),
        getDockerRuntimeInfoApi: () => api, dockerRuntimePerformanceTelemetry: null,
        captureDockerPreviewActionGeometry: () => new Map(), compareDockerPreviewActionGeometry() {},
        markDockerFatalBannerStep() {}, recordDockerFatalBannerAction() {}, markDockerRuntimeLayoutPhase() {},
        syncDockerVisibleFoldersFromRuntimeCache: () => effects.push('sync'),
        dockerRuntimeDiagnostics: { createRequest: async (url, options) => {
            requests.push({ url, ...options });
            if (options.source === 'runtime-info-full') return response;
            if (options.source === 'runtime-snapshot-state') return JSON.stringify({
                kind: 'runtime_snapshot', schemaVersion: 1, folders: {}, order: ['member'], runtime: state
            });
            return '{}';
        } }
    });
    vm.runInContext(source, context);
    return { context, requests, effects, bundle: context.buildDockerFolderReq() };
}

for (const legacy of [false, true]) {
    test('Docker ' + (legacy ? 'legacy' : 'snapshot') + ' render defers one fresh detail-only request', async () => {
        const { context, requests, effects, bundle } = fixture(JSON.stringify(details), legacy);
        const render = await Promise.all(bundle.render);
        assert.equal(typeof render[0], legacy ? 'string' : 'object');
        assert.equal(requests.some(request => request.source === 'runtime-info-full'), false);
        context.hydrate(bundle.generation, bundle.fullInfo);
        await flush();
        const reads = requests.filter(request => request.source === 'runtime-info-full');
        assert.equal(reads.length, 1);
        const url = new URL(reads[0].url, 'http://localhost');
        assert.equal(url.pathname, '/plugins/folderview.plus/server/read_info.php');
        assert.equal(url.searchParams.get('type'), 'docker');
        assert.equal(url.searchParams.get('nocache'), '1');
        assert.equal(url.searchParams.get('mode') ?? 'full', 'full');
        assert.equal(reads[0].allowFallback, true);
        assert.deepEqual(effects, ['sync']);
        assert.equal(context.dockerRuntimeInfoByName.member.info.Shell, 'bash');
        assert.equal(context.dockerRuntimeInfoByName.member.info.State.Running, true);
    });
}

test('Docker details cannot replace the current inventory on invalid, empty or mismatched responses', async () => {
    for (const response of ['<html>', '{}', '[]', 'null', { ...details, ok: false }, { ...details, kind: 'runtime_snapshot' },
        { member: { Id: id, info: { State: [] } } }, { member: { Id: 'b'.repeat(64), info: { State: {} } } }]) {
        const { context, effects, bundle } = fixture(response);
        const accepted = context.dockerRuntimeInfoByName;
        context.hydrate(bundle.generation, bundle.fullInfo);
        await flush();
        assert.equal(context.dockerRuntimeInfoByName, accepted);
        assert.deepEqual(effects, []);
    }
});

test('Docker folder and command views discard delayed details when the request generation changes', async () => {
    for (const command of [false, true]) {
        const gate = Promise.withResolvers();
        const { context, requests, effects, bundle } = fixture(gate.promise);
        let mounted;
        if (command) {
            const realm = { HTMLElement: class {} };
            vm.runInNewContext(read('docker.runtime.command-view.js'), realm);
            mounted = realm.FolderViewPlusDockerCommandView.createApi({
                resolveRequestBundle: () => bundle, setRuntimeState: () => effects.push('commit')
            }).mount();
        } else context.hydrate(bundle.generation, bundle.fullInfo);
        await flush();
        assert.equal(requests.at(-1).source, 'runtime-info-full');
        context.buildDockerFolderReq();
        gate.resolve(details);
        await flush();
        if (command) assert.equal((await mounted).stale, true);
        assert.deepEqual(effects, []);
    }
});
