import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(process.cwd());
const reconcileModule = require(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.reconcile.js'
));
const dashboardSource = fs.readFileSync(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js'
), 'utf8');
const dashboardRuntimeSurfaceSource = fs.readFileSync(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.runtime-surface.js'
), 'utf8');
const dashboardRuntimeSurfaceModule = require(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.runtime-surface.js'
));
const dashboardPage = fs.readFileSync(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.Dashboard.page'
), 'utf8');

test('compact Dashboard WebUI and Console follow fresh running state without hiding Logs', () => {
    const surface = dashboardRuntimeSurfaceModule.createApi({ window: {}, document: {}, $: () => {} });
    const shown = {}, attrs = {};
    const row = { find: selector => ({
        toggle(value) { shown[selector] = value; },
        attr(name, value) { attrs[name] = value; return this; }
    }) };
    for (const state of ['running', 'paused', 'unknown', 'stopped', 'running']) {
        surface.syncDockerWebUiAction(row, { state, info: { State: { WebUi: '/fixture' } } }, url => url);
        assert.equal(attrs.href, state === 'running' ? '/fixture' : null);
        assert.equal(shown['.fv-dashboard-member-webui'], state === 'running');
        assert.equal(shown['.fv-dashboard-member-console'], state === 'running');
        assert.equal(shown['.fv-dashboard-member-logs'], undefined);
    }
});

test('Docker stop confirmation requires a known stopped Dashboard member', () => {
    let entry;
    const source = dashboardSource.slice(dashboardSource.indexOf('const resolveDashboardDockerLifecycleRuntime ='),
        dashboardSource.indexOf('const appendDashboardLifecycleTrace ='));
    const settled = vm.runInNewContext(source + '\nisDashboardDockerLifecycleStateSettled;', {
        resolveDashboardDockerLifecycleEntry: () => entry,
        getDashboardRuntimeStateMeta: dashboardRuntimeSurfaceModule.getRuntimeStateMeta
    });
    for (entry of [null, {}, { state: 'unknown', running: false }, { info: { State: { Running: false, Dead: true } } }]) {
        for (const action of ['start', 'stop', 'pause', 'resume', 'restart']) assert.equal(settled({ action }), false);
    }
    entry = { state: 'exited' };
    assert.equal(settled({ action: 'stop' }), true);
});

test('Dashboard pagehide commits both pending expansion maps before releasing host lifecycle owners', () => {
    const scripts = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts');
    const foundation = require(path.join(scripts, 'folderviewplus.utils-foundation.js'));
    const api = require(path.join(scripts, 'dashboard.state-store.js'));
    const values = new Map(), events = [], hooks = [], tokens = { docker: 7, vm: 8 };
    const storage = { get length() { return values.size; }, key: index => [...values.keys()][index] ?? null,
        getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
    const persisted = api.createStore({ storage });
    const writer = foundation.createBatchedStorageWriter(storage), store = api.createStore({ storage, writer });
    store.patch('docker', { parent: true }); store.patch('docker', { child: true });
    store.patch('vm', { vmParent: true }); store.patch('vm', { vmChild: true });
    assert.equal(values.size, 0);
    const start = dashboardSource.lastIndexOf("window.addEventListener('pagehide',");
    const end = dashboardSource.indexOf('})(window,', start);
    assert.ok(start >= 0 && end > start);
    vm.runInNewContext(dashboardSource.slice(start, end), {
        window: { addEventListener: (name, callback, options) => hooks.push({ name, callback, options }), removeEventListener: (name, callback) => { assert.equal(name,'pagehide'); assert.equal(callback,hooks[0].callback); events.push('removed'); } },
        dashboardStorageWriter: writer, queuedLoadlistTimer: null, dashboardThemeReflowTimer: null, dashboardThemeReflowUnsubscribe: () => events.push('theme-unsubscribe'), clearTimeout,
        dashboardAdvancedPreviewApi: { detachAll: () => events.push('previews-detached') },
        dashboardLayoutPersistTokenByType: tokens,
        unsubscribeDashboardPrefs: () => events.push('prefs-unsubscribe'),
        document: {}, $: () => ({ off: name => events.push(name) }),
        dashboardQuickRailController: { dispose: () => events.push('rail') },
        dashboardDockerLifecycleApi: { disposeLifecycleRefreshes: () => events.push('docker-lifecycle') },
        dashboardVmLifecycleApi: { dispose: () => events.push('vm-lifecycle') },
        dashboardUnassignedGroups: { docker: { clear: () => events.push('docker-unassigned') }, vm: { clear: () => events.push('vm-unassigned') } },
        dashboardLiveRefreshController: { dispose() {
            assert.deepEqual(persisted.read('docker'), { parent: true, child: true });
            assert.deepEqual(persisted.read('vm'), { vmParent: true, vmChild: true });
            events.push('dispose');
        } }, dashboardHostAdapterModule: null, runtimeHostAdapters: null, dashboardDockerProviderRegistry: null
    });
    assert.equal(hooks.length, 1); assert.equal(hooks[0].name, 'pagehide');
    hooks[0].callback({persisted:true}); assert.deepEqual(events, []);
    assert.deepEqual(tokens, { docker: 7, vm: 8 });
    assert.deepEqual(persisted.read('docker'), { parent: true, child: true });
    hooks[0].callback({persisted:false});
    assert.deepEqual(tokens, { docker: 8, vm: 9 });
    assert.deepEqual(events, ['prefs-unsubscribe', '.fvDashboardFolderToggle', 'rail', 'docker-lifecycle', 'vm-lifecycle',
        'previews-detached', 'docker-unassigned', 'vm-unassigned', 'dispose', 'theme-unsubscribe', 'removed']);
});

test('Dashboard quick rail follows host replacement, coalesces layout and disconnects on disposal', () => {
    const { createController } = require(path.join(repoRoot,
        'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.layout-quickrail.js'));
    const observers = [], frames = new Map(), timers = new Map(), detached = [];
    let host = { parentElement: {} }, id = 0, layoutReads = 0;
    class Observer {
        constructor(callback) { observers.push(this); this.callback = callback; this.targets = []; }
        observe(node) { this.targets.push(node); }
        disconnect() { this.targets.length = 0; }
    }
    const window = {
        document: {}, ResizeObserver: Observer, MutationObserver: Observer,
        requestAnimationFrame: callback => { frames.set(++id, callback); return id; },
        cancelAnimationFrame: key => frames.delete(key),
        setTimeout: callback => { timers.set(++id, callback); return id; }, clearTimeout: key => timers.delete(key)
    };
    const controller = createController({ window,
        isDashboardPrefsHydratedForType: () => { layoutReads++; return false; },
        $: () => ({
            length: 1, first() { return this; }, children() { return this; }, get: () => host,
            on() {}, off(namespace) { detached.push(namespace); return this; }, removeData() {}
        })
    });
    const bind = () => {
        controller.bindDashboardQuickActionSyncHandlers();
        controller.bindDashboardWidgetVisibilityObserverForType('docker');
        controller.bindDashboardCompactMatrixResizeObserverForType('docker');
        controller.scheduleDashboardLayoutApplyForType('docker');
    };
    bind(); bind();
    assert.equal(observers.length, 2);
    assert.deepEqual(observers[0].targets, [host, host.parentElement]);
    const [[key, apply]] = frames;
    frames.delete(key);
    apply();
    assert.equal(layoutReads, 1);
    assert.equal(frames.size, 0);
    host = { parentElement: {} };
    bind();
    assert.equal(observers.length, 4);
    assert.ok(observers.slice(0, 2).every(observer => !observer.targets.length));
    observers[2].callback();
    observers[3].callback();
    assert.equal(timers.size, 1);
    controller.dispose(); controller.dispose();
    observers[2].callback();
    observers[3].callback();
    assert.equal(frames.size + timers.size, 0);
    assert.ok(observers.every(observer => !observer.targets.length));
    assert.deepEqual(detached, ['.fvplusdashboardquick .fvplusdashboardquickcollapse', '.fvplusdashboardquick', '.fvplusdashboardquick']);
});

test('Dashboard CPU lookup is shared by advanced previews and skipped by native previews', async () => {
    const settings = dashboardSource.slice(dashboardSource.indexOf('const getDashboardAdvancedPreviewSettings ='),
        dashboardSource.indexOf('const resolveDashboardPreviewActionPrefs ='));
    const request = dashboardSource.slice(dashboardSource.indexOf('const refreshDashboardDockerCpuCores ='),
        dashboardSource.indexOf('const renderDashboardWidget ='));
    const dashboard = { previewContext: 'native' }, calls = [], window = {};
    const api = vm.runInNewContext(`let dashboardCpuRequest, dashboardDockerCpuCores = 1;
        ${request}
        ${settings}
        ({ read: getDashboardAdvancedPreviewSettings, settled: () => dashboardCpuRequest })`, {
        folderTypePrefs: { docker: { dashboard } }, window, dashboardHostAdapter: null,
        requestClient: { getText: async url => { calls.push(url); return '8'; } }
    });
    api.read();
    assert.deepEqual(calls, []);
    dashboard.previewContext = 'advanced';
    api.read(); api.read();
    await api.settled();
    api.read();
    assert.deepEqual(calls, ['/plugins/folderview.plus/server/cpu.php']);
    assert.equal(window.fvplusCpuCores, 8);
});

test('Dashboard tile lookup preserves identity, direct ownership and rollback for duplicate labels', () => {
    const scripts = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts');
    const { runtimeMemberModel } = require(path.join(scripts, 'folderviewplus.membership.js'));
    const source = dashboardSource.slice(dashboardSource.indexOf('const matchesDashboardNativeTile ='),
        dashboardSource.indexOf('const refreshDashboardTypeRuntimeStateInPlace ='));
    for (const type of ['docker', 'vm']) {
        const tile = (id, label) => ({
            id: type === 'vm' ? 'vm-' + id : id.repeat(12), label, isConnected: true, direct: true,
            matches() { return this.direct; }, attr() { return this.label; },
            children() { return { attr: () => this.id, get: () => this }; }
        });
        const stale = tile('b', 'alpha'), current = tile('a', 'alpha'), other = tile('c', 'other'), beta = tile('d', 'beta');
        const tiles = [stale, current, other, beta], patched = [], actions = [], previews = [];
        const runtime = { alpha: { fullContainerId: 'a'.repeat(64), uuid: 'a' }, beta: { id: beta.id, uuid: 'd' } };
        const api = vm.runInNewContext(source + '\n({ indexDashboardNativeTiles, syncDashboardRuntimeRows })', {
            window: { FolderViewPlusFoundationModules: { runtimeMemberModel } },
            dashboardTypeMeta: () => ({ tbodySelector: 'tbody#' + type + '_view' }),
            $: node => typeof node !== 'string' ? node : {
                not() { return this; }, each(callback) { tiles.forEach((item, i) => callback(i, item)); }
            },
            globalFolders: {}, getSafeWebUiUrl: null, applyDashboardStartedOnlyFilterForType() {},
            syncDashboardRuntimeSurface: (_, row) => patched.push(row),
            dashboardRuntimeSurfaceApi: { syncDockerWebUiAction: row => actions.push(row) },
            dashboardAdvancedPreviewApi: { refreshAdvancedPreview: row => previews.push(row) }
        });
        const lookup = api.indexDashboardNativeTiles(type);
        assert.equal(lookup('alpha', runtime.alpha), current);
        current.direct = false;
        assert.equal(lookup('alpha', runtime.alpha), undefined);
        current.direct = true;
        assert.equal(lookup('alpha', runtime.alpha), current);
        current.isConnected = false;
        assert.equal(lookup('alpha', runtime.alpha), undefined);
        current.isConnected = true;
        current.label = 'changed';
        assert.equal(lookup('alpha', runtime.alpha), undefined);
        current.label = 'alpha';
        api.syncDashboardRuntimeRows(type, ['alpha', 'beta'], runtime);
        assert.deepEqual(patched, [current, beta]);
        assert.deepEqual(actions, type === 'docker' ? patched : []);
        assert.deepEqual(previews, actions);
        current.isConnected = false;
        const replacement = tile('a', 'alpha');
        tiles.splice(1, 1, replacement);
        assert.equal(lookup('alpha', runtime.alpha), replacement);
    }
});

const flushPromises = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

test('Dashboard lifecycle reconciliation follows a stale stopped snapshot until Start settles', async () => {
    const scheduled = [];
    const hostCalls = [];
    const preparedRequests = [];
    const finalizedRequests = [];
    const refreshStates = [false, false, false, false, true];
    let running = false;
    const window = {
        eventControl: (...args) => {
            hostCalls.push(args);
            window[args[1]]();
            return 'host-result';
        },
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = reconcileModule.createApi({
        window,
        refreshDockerRuntimeStateInPlace: async () => {
            running = refreshStates.shift() ?? running;
            return true;
        },
        isDockerLifecycleStateSettled: () => running,
        prepareDockerLifecycleSurface: (request) => preparedRequests.push({ ...request }),
        getDockerLifecycleStateSnapshot: () => ({ state: running ? 'running' : 'stopped', active: running, paused: false }),
        finalizeDockerLifecycleSurface: (request, outcome) => finalizedRequests.push({ request: { ...request }, outcome }),
        lifecycleRefreshCallbackName: '__fvplusDashboardDockerLifecycleRefresh',
        lifecycleRefreshDelaysMs: [0, 300, 750, 1500, 2500],
        getDockerHostGuardsApi: () => ({
            wrapHostHook(name, handler) {
                const original = window[name];
                window[name] = (...args) => handler({
                    args,
                    invokeOriginal: (...overrideArgs) => original(...overrideArgs)
                });
            }
        })
    });

    api.bindLifecycleEventControlPatch();
    window.eventControl({ action: 'start', container: 'abc123' }, 'loadlist');

    assert.deepEqual(hostCalls[0][0], { action: 'start', container: 'abc123' });
    assert.match(hostCalls[0][1], /^__fvplusDashboardDockerLifecycleRefresh_\d+$/);
    assert.deepEqual(preparedRequests, [{ action: 'start', container: 'abc123', containerIdentityType: 'id' }]);
    assert.deepEqual(scheduled.filter(({ delayMs }) => delayMs !== 120000).map(({ delayMs }) => delayMs), [0, 300, 750, 1500, 2500]);

    for (const item of scheduled.filter(({ delayMs }) => delayMs !== 120000)) {
        item.handler();
        await flushPromises();
    }

    assert.equal(running, true);
    assert.equal(refreshStates.length, 0);
    assert.equal(finalizedRequests.length, 1);
    assert.equal(finalizedRequests[0].outcome.reason, 'settled');
    assert.equal(finalizedRequests[0].outcome.observedState.state, 'running');
});

test('Dashboard lifecycle reconciliation invokes one canonical fallback after Start attempts are exhausted', async () => {
    const scheduled = [];
    const finalizedRequests = [];
    const window = {
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = reconcileModule.createApi({
        window,
        refreshDockerRuntimeStateInPlace: async () => true,
        isDockerLifecycleStateSettled: () => false,
        getDockerLifecycleStateSnapshot: () => ({ state: 'stopped', active: false, paused: false }),
        finalizeDockerLifecycleSurface: (request, outcome) => finalizedRequests.push({ request: { ...request }, outcome }),
        lifecycleRefreshDelaysMs: [0, 500, 1250]
    });

    api.runDockerLifecycleRefresh({ action: 'start', container: 'abc123' });
    for (const item of scheduled) {
        item.handler();
        await flushPromises();
    }

    assert.equal(finalizedRequests.length, 1);
    assert.equal(finalizedRequests[0].request.action, 'start');
    assert.equal(finalizedRequests[0].outcome.reason, 'attempts-exhausted');
    assert.equal(finalizedRequests[0].outcome.settled, false);
    assert.equal(finalizedRequests[0].outcome.observedState.state, 'stopped');
});

test('Docker page lifecycle defaults resolve container ids and clear expanded preview action spinners', async () => {
    const scheduled = [];
    const traces = [];
    const entry = {
        shortId: 'abc123def456',
        info: { Name: 'example-container', State: { Running: false, Paused: false } }
    };
    let busyIconCount = 3;
    let syncedNames = null;
    const api = reconcileModule.createApi({
        window: {
            setTimeout(handler, delayMs) {
                scheduled.push({ handler, delayMs });
                return scheduled.length;
            }
        },
        document: { querySelectorAll: () => ({ length: busyIconCount }) },
        refreshDockerRuntimeStateInPlace: async () => {
            entry.info.State.Running = true;
            return true;
        },
        getDockerRuntimeInfoEntries: () => [entry],
        syncDockerVisibleFoldersFromRuntimeCache: (names) => {
            syncedNames = names;
            busyIconCount = 0;
        },
        appendDockerBulkUpdateTrace: (eventType, details) => traces.push({ eventType, details }),
        lifecycleRefreshDelaysMs: [0]
    });

    api.runDockerLifecycleRefresh({ action: 'start', container: 'abc123def456' });
    scheduled.find(({ delayMs }) => delayMs === 0).handler();
    await flushPromises();

    assert.deepEqual(Array.from(syncedNames), ['example-container']);
    const finalized = traces.find((trace) => trace.eventType === 'lifecycleSurfaceFinalized');
    assert.equal(finalized.details.settled, true);
    assert.equal(finalized.details.observedState.state, 'running');
    assert.equal(finalized.details.remainingBusyPreviewActionIconCount, 0);
});

test('Docker lifecycle reconciles a native ID instead of a container whose name matches that ID', async () => {
    const shortId = 'abc123def456';
    const target = { shortId, info: { Id: `sha256:${shortId}${'a'.repeat(52)}`, Name: 'fixture-app', State: { Running: true } } };
    const sameName = { shortId: 'def456abc123', info: { Name: shortId, State: { Running: false } } };
    const scheduled = [];
    const traces = [];
    const syncedNames = [];
    const refreshedIds = [];
    const entries = [target, sameName];
    const byName = (name) => entries.find(entry => entry.info.Name === name);
    const api = reconcileModule.createApi({
        window: { setTimeout: (handler) => scheduled.push(handler) },
        document: { querySelectorAll: () => [] },
        getDockerRuntimeContainerInfo: byName,
        getDockerRuntimeInfoEntries: () => entries,
        refreshDockerRuntimeStateInPlace: async ({ containerId }) => { refreshedIds.push(containerId); return true; },
        syncDockerVisibleFoldersFromRuntimeCache: (names) => syncedNames.push([...names]),
        appendDockerBulkUpdateTrace: (eventType, details) => traces.push({ eventType, details }),
        lifecycleRefreshDelaysMs: [0, 750]
    });

    api.runDockerLifecycleRefresh({ action: 'stop', container: shortId });
    scheduled.shift()();
    await flushPromises();
    assert.equal(traces.find(trace => trace.eventType === 'lifecycleRefreshResult').details.observedState.state, 'running');
    assert.ok(!traces.some(trace => trace.eventType === 'lifecycleSurfaceFinalized'));
    target.info.State.Running = false;
    scheduled.shift()();
    await flushPromises();
    assert.equal(traces.find(trace => trace.eventType === 'lifecycleSurfaceFinalized').details.settled, true);
    assert.deepEqual(syncedNames, [['fixture-app']]);
    assert.equal(reconcileModule.resolveLifecycleEntry({ container: 'fixture-app' }, entries, byName), target);
    assert.equal(reconcileModule.resolveLifecycleEntry({ container: shortId, containerIdentityType: 'id' }, [sameName], byName), null);
    assert.equal(reconcileModule.resolveLifecycleEntry({ container: `${shortId}${'b'.repeat(52)}` }, entries, byName), null);

    api.runDockerLifecycleRefresh({ action: 'stop', container: shortId, containerIdentityType: 'name' });
    scheduled.shift()();
    await flushPromises();
    assert.deepEqual(syncedNames, [['fixture-app'], [shortId]]);
    assert.deepEqual(refreshedIds, [shortId, shortId, sameName.shortId]);
});

test('Docker restart lifecycle keeps its pending surface through the initial running snapshot', async () => {
    const scheduled = [];
    const finalized = [];
    const api = reconcileModule.createApi({
        window: {
            setTimeout(handler, delayMs) {
                scheduled.push({ handler, delayMs });
                return scheduled.length;
            }
        },
        refreshDockerRuntimeStateInPlace: async () => true,
        isDockerLifecycleStateSettled: () => true,
        getDockerLifecycleStateSnapshot: () => ({ state: 'running', active: true, paused: false }),
        finalizeDockerLifecycleSurface: (request, outcome) => finalized.push({ request, outcome }),
        lifecycleRefreshDelaysMs: [0, 750]
    });

    api.runDockerLifecycleRefresh({ action: 'restart', container: 'abc123def456' });
    scheduled.find(({ delayMs }) => delayMs === 0).handler();
    await flushPromises();
    assert.equal(finalized.length, 0);

    scheduled[1].handler();
    await flushPromises();
    assert.equal(finalized.length, 1);
    assert.equal(finalized[0].outcome.settled, true);
    assert.equal(finalized[0].outcome.attempt, 2);
});

test('Docker native lifecycle hook marks and restores a matching compact preview status icon', async () => {
    const scheduled = [];
    const iconAttributes = new Map([['class', 'fa fa-play fv-preview-status-started']]);
    const surfaceAttributes = new Map([
        ['data-fv-container-id', 'abc123def456'],
        ['data-fv-container-name', 'example-container']
    ]);
    const icon = {
        getAttribute: (name) => iconAttributes.get(name) || '',
        setAttribute: (name, value) => iconAttributes.set(name, String(value)),
        hasAttribute: (name) => iconAttributes.has(name),
        removeAttribute: (name) => iconAttributes.delete(name)
    };
    const surface = {
        getAttribute: (name) => surfaceAttributes.get(name) || '',
        setAttribute: (name, value) => surfaceAttributes.set(name, String(value)),
        removeAttribute: (name) => surfaceAttributes.delete(name),
        querySelectorAll: () => [icon]
    };
    const document = {
        querySelectorAll(selector) {
            if (selector.includes('data-fv-container-id')) return [surface];
            if (selector.includes('data-fv-lifecycle-pending')) {
                return surfaceAttributes.get('data-fv-lifecycle-pending') === 'true' ? [surface] : [];
            }
            if (selector.includes('data-fv-lifecycle-icon-class')) {
                return iconAttributes.has('data-fv-lifecycle-icon-class') ? [icon] : [];
            }
            return [];
        }
    };
    const entry = {
        shortId: 'abc123def456',
        name: 'example-container',
        info: { Id: 'abc123def4567890', Name: 'example-container', State: { Running: true, Paused: false } }
    };
    const window = {
        eventControl: (...args) => {
            window[args[1]]();
            return true;
        },
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = reconcileModule.createApi({
        window,
        document,
        getDockerRuntimeInfoEntries: () => [entry],
        refreshDockerRuntimeStateInPlace: async () => true,
        syncDockerVisibleFoldersFromRuntimeCache: () => true,
        lifecycleRefreshDelaysMs: [0],
        getDockerHostGuardsApi: () => ({
            wrapHostHook(name, handler) {
                const original = window[name];
                window[name] = (...args) => handler({
                    args,
                    invokeOriginal: (...overrideArgs) => original(...overrideArgs)
                });
            }
        })
    });

    api.bindLifecycleEventControlPatch();
    window.eventControl({ action: 'restart', container: 'abc123def456' }, 'loadlist');
    assert.match(iconAttributes.get('class'), /fa-refresh/);
    assert.match(iconAttributes.get('class'), /fa-spin/);
    assert.equal(surfaceAttributes.get('aria-busy'), 'true');
    assert.equal(surfaceAttributes.get('data-fv-lifecycle-action'), 'restart');

    scheduled.find(({ delayMs }) => delayMs === 0).handler();
    await flushPromises();
    assert.equal(iconAttributes.get('class'), 'fa fa-play fv-preview-status-started');
    assert.equal(surfaceAttributes.has('aria-busy'), false);
    assert.equal(surfaceAttributes.has('data-fv-lifecycle-action'), false);
    assert.equal(iconAttributes.has('data-fv-lifecycle-icon-class'), false);
});

test('Dashboard stop followed by start cancels the stale stop tail and converges to running', async () => {
    const scheduled = [];
    const refreshStates = [false, false, true];
    let running = true;
    let refreshCount = 0;
    const window = {
        eventControl: (...args) => {
            window[args[1]]();
        },
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = reconcileModule.createApi({
        window,
        refreshDockerRuntimeStateInPlace: async () => {
            refreshCount += 1;
            running = refreshStates.shift() ?? running;
            return true;
        },
        isDockerLifecycleStateSettled: (request) => (
            request.action === 'stop' ? running === false : running === true
        ),
        lifecycleRefreshCallbackName: '__fvplusDashboardDockerLifecycleRefresh',
        lifecycleRefreshDelaysMs: [0, 500, 1250],
        getDockerHostGuardsApi: () => ({
            wrapHostHook(name, handler) {
                const original = window[name];
                window[name] = (...args) => handler({
                    args,
                    invokeOriginal: (...overrideArgs) => original(...overrideArgs)
                });
            }
        })
    });

    api.bindLifecycleEventControlPatch();
    window.eventControl({ action: 'stop', container: 'abc123' }, 'loadlist');
    scheduled.find(({ delayMs }) => delayMs === 0).handler();
    await flushPromises();
    assert.equal(running, false);

    window.eventControl({ action: 'start', container: 'abc123' }, 'loadlist');
    const refreshTimers = scheduled.filter(({ delayMs }) => delayMs !== 120000);
    const startTimers = refreshTimers.slice(3);
    refreshTimers.slice(1, 3).forEach(({ handler }) => handler());
    for (const { handler } of startTimers) {
        handler();
        await flushPromises();
    }

    assert.equal(running, true);
    assert.equal(refreshCount, 3);
});

test('Dashboard integration keeps grouped rows mounted and uses state-aware follow-up timings', () => {
    assert.match(dashboardSource, /isDashboardDockerLifecycleStateSettled/);
    assert.match(dashboardSource, /lifecycleRefreshDelaysMs: \[0, 300, 750, 1500, 2500\]/);
    assert.match(dashboardSource, /bindLifecycleEventControlPatch/);
    assert.match(dashboardSource, /getDockerRuntimeContainerInfo: \(containerName\) =>/);
    assert.match(dashboardSource, /dashboardDockerLifecycleApi\?\.bindDockerContainerContextStatePatch\?\.\(\)/);
    assert.match(
        dashboardSource,
        /refreshDockerRuntimeStateInPlace: \(options\) => refreshDashboardTypeRuntimeStateInPlace\('docker', options\)/
    );
    assert.ok(
        dashboardPage.indexOf('/scripts/runtime.host-adapter.js')
        < dashboardPage.indexOf('/scripts/docker.runtime.reconcile.js')
    );
    assert.ok(
        dashboardPage.indexOf('/scripts/docker.runtime.reconcile.js')
        < dashboardPage.indexOf('/scripts/dashboard.js')
    );
});

test('Dashboard runtime refresh ignores superseded generations, lifecycle actions and earlier replies', async () => {
    const start = dashboardSource.indexOf('const refreshDashboardTypeRuntimeStateInPlace =');
    const end = dashboardSource.indexOf('const resolveDashboardDockerLifecycleEntry =', start);
    assert.ok(start >= 0 && end > start);
    const pending = [];
    const patchedStates = [];
    const scope = {
        folderReq: { docker: [] },
        dashboardPendingFullRenders: new WeakMap(),
        dashboardLayoutTransitionInFlightByType: { docker: false },
        dashboardHostAdapter: { isDisposed: () => false },
        dashboardRuntimeReadsByType: { docker: { requested: 0, applied: 0 } },
        requestClient: { getJson: () => new Promise((resolve) => pending.push(resolve)) },
        runtimeSnapshotApi: {
            buildUrl: () => '/fixture',
            parsePayload: (payload) => payload,
            diffRuntimeRows: () => ({ changed: ['app'], structuralChanged: false, hasChanges: true })
        },
        dashboardRuntimeInfoByType: { docker: { app: { state: 'running' } } },
        dashboardRuntimeSurfaceModule,
        dashboardRuntimeSnapshotConfigMatches: () => true,
        normalizeDashboardRuntimeInfoMap: (_type, data) => data,
        folderTypePrefs: { docker: {} },
        utils: { getMembershipSignature: () => '' },
        lastDashboardStateSignatures: { docker: '' },
        buildDockerStateSignature: () => '',
        rememberDashboardRuntimeSnapshot: () => {},
        syncDashboardRuntimeRows: (_type, _names, nextRows) => patchedStates.push(nextRows.app.state)
    };
    const refresh = vm.runInNewContext(dashboardSource.slice(start, end) + '\nrefreshDashboardTypeRuntimeStateInPlace;', scope);
    const reply = (state) => ({ runtime: { app: { state, info: { State: { WebUi: '' } } } } });

    scope.dashboardPendingFullRenders.set(scope.folderReq.docker, {});
    assert.equal(await refresh('docker'), null);
    assert.deepEqual(pending, []);
    scope.dashboardPendingFullRenders.delete(scope.folderReq.docker);

    const oldGrouping = refresh('docker');
    scope.folderReq.docker = [];
    pending.shift()(reply('stopped'));
    assert.equal(await oldGrouping, null);

    let activeAction = true;
    const oldAction = refresh('docker', { isCurrent: () => activeAction });
    activeAction = false;
    pending.shift()(reply('stopped'));
    assert.equal(await oldAction, null);

    const olderRead = refresh('docker');
    const laterRead = refresh('docker');
    const [resolveOlder, resolveLater] = pending;
    resolveLater(reply('paused'));
    assert.equal(await laterRead, true);
    resolveOlder(reply('stopped'));
    assert.equal(await olderRead, null);
    assert.deepEqual(patchedStates, ['paused']);
});

test('Dashboard WebUI hydration rejects stale generations and mismatched runtime identities', async () => {
    const { resolveDockerWebUi, hydrateDockerWebUi } = dashboardRuntimeSurfaceModule;
    const fullId = 'a'.repeat(64);
    const prior = { Id: fullId, info: { State: { Running: false, WebUi: 'http://fixture.test/' } } };
    const lightweight = { id: fullId.slice(0, 12), fullContainerId: fullId, running: true, WebUi: '',
        TSWebUi: 'https://example.invalid/', webuiHydrationPending: false };
    const state = { Running: true, ...resolveDockerWebUi(lightweight, prior) };
    const runtime = { example: { ...lightweight, info: { State: state } } };
    const details = { example: { Id: fullId, info: { State: { Running: true, WebUi: 'http://runtime.test/' } } } };
    const changes = [];
    assert.equal(state.WebUi, '');
    assert.equal(state.WebUiHydrationPending, true);
    await hydrateDockerWebUi(runtime, async () => details, () => false, names => changes.push(...names));
    await hydrateDockerWebUi(runtime, async () => ({ example: { ...details.example, Id: fullId.slice(0, 12) + 'b'.repeat(52) } }),
        () => true, names => changes.push(...names));
    assert.equal(state.WebUi, '');
    assert.equal(state.WebUiHydrationPending, true);
    assert.deepEqual(changes, []);
    await hydrateDockerWebUi(runtime, async () => details, () => true, names => changes.push(...names));
    assert.equal(state.WebUi, 'http://runtime.test/');
    assert.equal(state.WebUiHydrationPending, false);
    assert.deepEqual(changes, ['example']);
    assert.deepEqual(resolveDockerWebUi(lightweight, runtime.example), { WebUi: 'http://runtime.test/', WebUiHydrationPending: false });
    assert.deepEqual(resolveDockerWebUi({ ...lightweight, WebUi: 'https://direct.test/' }, prior),
        { WebUi: 'https://direct.test/', WebUiHydrationPending: false });
});

test('Dashboard lifecycle storage retains outcomes without persisting runtime identities or host markup', () => {
    const key = dashboardRuntimeSurfaceModule.LIFECYCLE_DIAGNOSTICS_STORAGE_KEY;
    const storage = new Map([[key, JSON.stringify({ latest: { containerId: 'private', action: 'start' } })]]);
    const localStorage = { getItem: k => storage.get(k), setItem: (k, value) => storage.set(k, value) };
    const surface = dashboardRuntimeSurfaceModule.createApi({ window: { localStorage }, document: {}, $: () => {} });
    assert.deepEqual(JSON.parse(storage.get(key)), { latest: { action: 'start' } });
    const latest = { eventType: 'lifecycleSurfaceFinalized', containerId: 'abcdef123456', action: 'stop',
        settled: true, observedState: { state: 'stopped', active: false, paused: false } };
    assert.equal(surface.persistDiagnostics({
        latest, events: [{ ...latest, containerId: 'private-name' }, latest],
        surface: { containerId: latest.containerId, iconClassSets: ['private-class'], statusIconClasses: 'private', busyIconCount: 0 }
    }), true);
    const stored = storage.get(dashboardRuntimeSurfaceModule.LIFECYCLE_DIAGNOSTICS_STORAGE_KEY);
    assert.doesNotMatch(stored, /private|abcdef123456|containerId/);
    const record = JSON.parse(stored);
    assert.equal(record.latest.action, 'stop');
    assert.equal(record.events[0].settled, true);
    assert.deepEqual(record.events[1].observedState, latest.observedState);
    assert.deepEqual(record.surface, { busyIconCount: 0 });
    assert.equal(latest.containerId, 'abcdef123456');
    localStorage.setItem = () => { throw new Error('storage unavailable'); };
    assert.equal(surface.persistDiagnostics({ latest }), false);
});

test('Dashboard runtime reconciliation clears host lifecycle spinner classes', () => {
    assert.match(
        dashboardRuntimeSurfaceSource,
        /const RUNTIME_STATE_CLASSES = 'started paused stopped running shutoff pmsuspended unknown green-text orange-text red-text';/
    );
    assert.match(dashboardRuntimeSurfaceSource, /\.removeClass\(RUNTIME_ICON_CLASSES\)/);
    assert.match(dashboardRuntimeSurfaceSource, /\.removeAttr\('aria-busy'\)/);
    assert.match(dashboardRuntimeSurfaceSource, /\$statusIcons\.filter\('i\[id\^="load-"\]'\)\.first\(\)/);
    assert.match(dashboardSource, /prepareDockerLifecycleSurface: captureDashboardRuntimeSurface/);
    assert.match(dashboardSource, /finalizeDockerLifecycleSurface: finalizeDashboardDockerLifecycleSurface/);
    assert.match(dashboardSource, /lifecycleNativeRefreshFallback/);
    assert.match(dashboardSource, /if \(typeof window\.loadlist === 'function'\) window\.loadlist\(\)/);
    assert.match(dashboardRuntimeSurfaceSource, /LIFECYCLE_DIAGNOSTICS_STORAGE_KEY = 'fv\.support\.bundle\.dashboard\.lifecycle\.v1'/);
    assert.match(dashboardRuntimeSurfaceSource, /\$surface\.find\('i'\)\.each/);
    assert.match(dashboardRuntimeSurfaceSource, /node\.setAttribute\('class', String\(node\.getAttribute\(HOST_ICON_CLASSES_ATTRIBUTE\)/);
    assert.match(dashboardRuntimeSurfaceSource, /\.addClass\(`fa \$\{meta\.icon\} \$\{meta\.className\} \$\{meta\.colorClass\}`\)/);
    assert.match(dashboardRuntimeSurfaceSource, /\['color', 'animation', 'animation-name', 'transform', 'opacity'\]/);
});
