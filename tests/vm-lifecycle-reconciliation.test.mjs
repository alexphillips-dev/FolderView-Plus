import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const lifecycleModule = require(path.resolve(
    process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.runtime.lifecycle.js'
));

test('VM reconciliation requires a verified target state and preserves native paused and stopped states', () => {
    for (const state of ['unknown', 'shutdown', 'unfamiliar', '']) {
        for (const intent of ['start', 'stop', 'pause', 'resume']) {
            assert.equal(lifecycleModule.defaultIsSettled({ intent }, { state }), false, `${intent}: ${state}`);
        }
    }
    assert.equal(lifecycleModule.defaultIsSettled({ intent: 'pause' }, { state: 'pmsuspended' }), true);
    assert.equal(lifecycleModule.defaultIsSettled({ intent: 'stop' }, { state: 'shut off' }), true);
});

const flushPromises = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

const createHookAdapter = (window) => ({
    wrapHook(name, handler) {
        const original = window[name];
        window[name] = (...args) => handler({
            args,
            invokeOriginal: (...overrideArgs) => original(...(overrideArgs.length ? overrideArgs : args))
        });
        return window[name];
    },
    getSnapshot: () => ({ structure: { valid: true } })
});

const drainTimers = async (scheduled) => {
    while (scheduled.length > 0) {
        const timer = scheduled.shift();
        timer.handler();
        await flushPromises();
    }
};

const makeSurface = () => {
    const attributes = new Map([['class', 'fa fa-play'], ['style', 'color:green']]);
    const icon = { hasAttribute: key => attributes.has(key), getAttribute: key => attributes.get(key),
        setAttribute: (key, value) => attributes.set(key, value), removeAttribute: key => attributes.delete(key),
        classList: { remove() {} } };
    return { icon, querySelectorAll: () => [icon] };
};

for (const sameVm of [false, true]) {
    for (const rejected of [false, true]) {
        test(`${sameVm ? 'superseded same-VM' : 'independent VM'} request cleans owned surfaces after a delayed ${rejected ? 'failure' : 'success'}`, async () => {
            const scheduled = [], fallback = [];
            const surfaces = { first: makeSurface(), second: makeSurface() };
            let complete;
            let calls = 0;
            const api = lifecycleModule.createApi({
                window: { setTimeout: handler => scheduled.push({ handler }) }, delaysMs: [0],
                getSurfaces: request => [surfaces[request.uuid]],
                getRuntimeEntry: () => ({ state: 'running' }),
                refreshRuntimeStateInPlace: () => ++calls === 1 ? new Promise((resolve, reject) => {
                    complete = () => rejected ? reject(new Error('Delayed failure')) : resolve(true);
                }) : Promise.resolve(true),
                queueNativeRefresh: () => fallback.push(true)
            });
            const old = api.run({ action: 'domain-start', uuid: 'first' });
            scheduled.shift().handler();
            const currentId = sameVm ? 'first' : 'second';
            const current = api.run({ action: 'domain-start', uuid: currentId });
            assert.equal(surfaces.first.icon.hasAttribute('aria-busy'), true);
            assert.equal(surfaces[currentId].icon.hasAttribute('aria-busy'), true);
            complete();
            await flushPromises();
            const previous = await old;
            if (sameVm) assert.equal(previous.canceled, true);
            else assert.equal(previous.settled, !rejected);
            assert.equal(surfaces[currentId].icon.hasAttribute('aria-busy'), true, 'old completion cleared newer busy indicator');
            await drainTimers(scheduled);
            assert.equal((await current).settled, true);
            for (const surface of Object.values(surfaces)) {
                assert.equal(surface.icon.hasAttribute('aria-busy'), false);
                assert.equal(surface.icon.getAttribute('class'), 'fa fa-play');
                assert.equal(surface.icon.getAttribute('style'), 'color:green');
            }
            assert.equal(fallback.length, !sameVm && rejected ? 1 : 0);
        });
    }
}

test('queued native action retains its busy indicator until its own callback settles', async () => {
    const scheduled = [], surface = makeSurface();
    const api = lifecycleModule.createApi({
        window: { setTimeout: handler => scheduled.push({ handler }) }, delaysMs: [0],
        getSurfaces: () => [surface], getRuntimeEntry: () => ({ state: 'running' }),
        refreshRuntimeStateInPlace: async () => true, shouldTrackRequest: () => true
    });
    const first = api.run({ action: 'domain-start', uuid: 'first' });
    const callbackName = api.enqueueNativeRequest({ action: 'domain-start', uuid: 'first' });
    await drainTimers(scheduled);
    await first;
    assert.equal(surface.icon.hasAttribute('aria-busy'), true);
    const queued = api.handleNativeCallback(callbackName);
    await drainTimers(scheduled);
    await queued;
    assert.equal(surface.icon.hasAttribute('aria-busy'), false);
});

test('a superseded deferred fallback cannot reload over a newer VM action', async () => {
    const scheduled = [], fallback = [];
    const runtime = { state: 'shutoff' };
    const api = lifecycleModule.createApi({
        window: { setTimeout: handler => scheduled.push({ handler }) }, delaysMs: [0],
        getRuntimeEntry: () => runtime, refreshRuntimeStateInPlace: async () => true,
        queueNativeRefresh: () => fallback.push(true)
    });
    const first = api.run({ action: 'domain-start', uuid: 'first' });
    scheduled.shift().handler();
    await flushPromises();
    assert.equal((await first).settled, false);
    runtime.state = 'running';
    const next = api.run({ action: 'domain-start', uuid: 'first' });
    await drainTimers(scheduled);
    assert.equal((await next).settled, true);
    assert.equal(fallback.length, 0);
});

test('VM lifecycle replaces native loadlist with incremental stop and patches context state', async () => {
    const scheduled = [];
    const hostCalls = [];
    const contextStates = [];
    const runtime = { uuid: 'vm-1', name: 'Test VM', state: 'running' };
    const window = {
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        },
        ajaxVMDispatch(params, callbackName) {
            hostCalls.push({ params: { ...params }, callbackName });
            runtime.state = 'shutoff';
            window[callbackName]();
            return 'native-result';
        },
        addVMContext(_name, _uuid, _template, state) {
            contextStates.push(state);
            return state;
        }
    };
    const api = lifecycleModule.createApi({
        window,
        hostAdapter: createHookAdapter(window),
        delaysMs: [0],
        getRuntimeEntry: () => runtime,
        refreshRuntimeStateInPlace: async () => true
    });
    api.bind();

    assert.equal(window.ajaxVMDispatch({ action: 'domain-stop', uuid: 'vm-1' }, 'loadlist'), 'native-result');
    await drainTimers(scheduled);
    assert.equal(hostCalls[0].callbackName, lifecycleModule.VM_LIFECYCLE_CALLBACK_NAME + '_1');
    assert.equal(api.getSnapshot().latest.eventType, 'lifecycleSurfaceFinalized');
    assert.equal(api.getSnapshot().latest.settled, true);

    window.addVMContext('Test VM', 'vm-1', 'Custom', 'running');
    assert.deepEqual(contextStates, ['shutoff']);
    assert.equal(api.getSnapshot().eventGroups.lifecycleContextStateResolved, 1);
});

test('late same-VM completion reads actual host state without clearing another action’s busy surface', async () => {
    const scheduled = [], callbacks = [], refreshed = [];
    const surface = makeSurface();
    let hostState = 'running', publishedState = hostState;
    const window = {
        setTimeout: handler => scheduled.push({ handler }),
        ajaxVMDispatch: (_params, callback) => callbacks.push(callback)
    };
    const api = lifecycleModule.createApi({
        window, hostAdapter: createHookAdapter(window), delaysMs: [0],
        getSurfaces: () => [surface], getRuntimeEntry: () => ({ state: publishedState }),
        refreshRuntimeStateInPlace: async ({ requests }) => {
            refreshed.push(requests[0].action);
            publishedState = hostState;
            return true;
        }
    });
    api.bind();
    window.ajaxVMDispatch({ action: 'domain-stop', uuid: 'fixture' }, 'loadlist');
    window.ajaxVMDispatch({ action: 'domain-pause', uuid: 'fixture' }, 'loadlist');
    assert.notEqual(callbacks[0], callbacks[1]);
    hostState = 'paused';
    const newest = window[callbacks[1]]();
    await drainTimers(scheduled);
    assert.equal((await newest).settled, true);
    assert.equal(publishedState, 'paused');
    window.ajaxVMDispatch({ action: 'domain-resume', uuid: 'fixture' }, 'loadlist');
    hostState = 'shutoff';
    const late = window[callbacks[0]]();
    await drainTimers(scheduled);
    assert.equal((await late).settled, true);
    assert.equal(publishedState, 'shutoff');
    assert.deepEqual(refreshed, ['domain-pause', 'domain-stop']);
    assert.equal(surface.icon.hasAttribute('aria-busy'), true);
    assert.ok(callbacks.slice(0, 2).every(name => !Object.hasOwn(window, name)));
    api.dispose();
    assert.equal(Object.hasOwn(window, callbacks[2]), false);
});

test('a second lifecycle script load preserves the shared VM bridge', () => {
    const source = readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.runtime.lifecycle.js', 'utf8');
    const context = vm.createContext({ window: {} });
    vm.runInContext(source, context);
    const original = context.window.FolderViewPlusVmRuntimeLifecycle;
    assert.equal(typeof original.createApi, 'function');
    vm.runInContext(source, context);
    assert.equal(context.window.FolderViewPlusVmRuntimeLifecycle, original);
});

test('VM lifecycle binds late hooks once and releases its single jQuery prefilter bridge on remount', () => {
    const filters = [], calls = [], callbacks = [];
    const $ = { ajaxPrefilter: handler => filters.push(handler) };
    const window = { addVMContext() { calls.push('context'); } };
    const create = () => lifecycleModule.createApi({ window, $, hostAdapter: createHookAdapter(window) });
    const first = create();
    first.bind().bind();
    first.bindPageFilter(() => calls.push('first'));
    window.ajaxVMDispatch = (_, callback) => callbacks.push(callback);
    first.bind().bind();
    assert.deepEqual(first.getSnapshot().boundHooks, ['addVMContext', 'ajaxVMDispatch']);
    window.ajaxVMDispatch({ action: 'domain-start', uuid: 'sample' }, 'loadlist');
    assert.equal(callbacks.length, 1);
    assert.equal(first.getSnapshot().queuedRequestCount, 1);
    filters[0]({}, {}, {});
    first.dispose();
    filters[0]({}, {}, {});
    assert.equal(Object.hasOwn(window, callbacks[0]), false);
    const second = create();
    second.bind().bindPageFilter(() => calls.push('second'));
    first.bind().dispose();
    filters[0]({}, {}, {});
    assert.deepEqual(calls, ['first', 'second']);
    assert.equal(filters.length, 1);
    second.dispose();
});

test('VM empty inventory uses the host header width and preserves unrelated rows', () => {
    const rows = Array.from({ length: 5 }, () => ({
        cells: [{ colSpan: 9, children: [], style: { textAlign: 'center' }, textContent: 'Aucun' }],
        matches() { return false; }, classList: { toggle(_, hidden) { this.hidden = hidden; } }
    }));
    rows[1].id = 'detail';
    rows[2].cells[0].colSpan = 2;
    rows[3].cells[0].children.push({});
    rows[4].matches = () => true;
    const body = { rows, closest: () => ({ tHead: { rows: [{ cells: { length: 9 } }] } }) };
    for (const hidden of [true, false]) {
        lifecycleModule.syncEmptyPlaceholder(body, hidden);
        assert.deepEqual(rows.map(row => row.classList.hidden), [hidden, undefined, undefined, undefined, undefined]);
    }
});

test('native VM transport failure releases its callback and spinner and rereads the VM state', async () => {
    for (const transportStatus of ['error', 'parsererror', 'timeout']) {
        const scheduled = [], surface = makeSurface(), refreshes = [];
        let prefilter, complete, callback;
        const ajax = { ajaxPrefilter: handler => { prefilter = handler; } };
        const window = {
            setTimeout: handler => scheduled.push({ handler }),
            ajaxVMDispatch(params, callbackName) {
                callback = callbackName;
                surface.icon.setAttribute('class', 'fa-refresh fa-spin');
                const settings = { url: '/plugins/dynamix.vm.manager/include/VMajax.php', timeout: 0 };
                prefilter(settings, { data: { ...params } }, { fail: () => assert.fail('unrelated request was intercepted') });
                prefilter(settings, { data: params }, { fail: handler => { complete = handler; } });
                assert.equal(settings.timeout, 120000);
            }
        };
        const api = lifecycleModule.createApi({
            window, $: ajax, hostAdapter: createHookAdapter(window), delaysMs: [0],
            getSurfaces: () => [surface], getRuntimeEntry: () => ({ state: 'running' }),
            refreshRuntimeStateInPlace: async ({ requests }) => { refreshes.push(requests[0].uuid); return true; }
        });
        api.bind();
        window.ajaxVMDispatch({ action: 'domain-stop', uuid: 'synthetic-vm' }, 'loadlist');
        assert.equal(surface.icon.getAttribute('aria-busy'), 'true');
        complete({ status: transportStatus === 'error' ? 503 : 0 }, transportStatus);
        assert.equal(api.getSnapshot().queuedRequestCount, 0);
        assert.equal(api.getSnapshot().pending.length, 0);
        assert.equal(Object.hasOwn(window, callback), false);
        assert.equal(surface.icon.hasAttribute('aria-busy'), false);
        assert.equal(surface.icon.getAttribute('class'), 'fa fa-play');
        await drainTimers(scheduled);
        assert.deepEqual(refreshes, ['synthetic-vm']);
    }
});

test('VM lifecycle supports start, pause, resume, hibernate, wake, destroy, and console starts', () => {
    const cases = [
        ['domain-start', 'start'],
        ['domain-start-console', 'start'],
        ['domain-start-consoleRV', 'start'],
        ['domain-stop', 'stop'],
        ['domain-destroy', 'stop'],
        ['domain-pause', 'pause'],
        ['domain-pmsuspend', 'pause'],
        ['domain-resume', 'resume'],
        ['domain-pmwakeup', 'resume'],
        ['domain-restart', 'restart']
    ];
    cases.forEach(([action, intent]) => {
        assert.deepEqual(lifecycleModule.normalizeRequest({ action, uuid: 'vm-1' }), {
            action: action.toLowerCase(),
            intent,
            uuid: 'vm-1'
        });
    });
    assert.equal(lifecycleModule.normalizeRequest({ action: 'domain-autostart', uuid: 'vm-1' }), null);
});

test('VM lifecycle performs one native fallback after bounded attempts are exhausted', async () => {
    const scheduled = [];
    const fallback = [];
    const runtime = { uuid: 'vm-1', state: 'shutoff' };
    const window = {
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = lifecycleModule.createApi({
        window,
        delaysMs: [0, 5, 10],
        getRuntimeEntry: () => runtime,
        refreshRuntimeStateInPlace: async () => true,
        queueNativeRefresh: (details) => fallback.push(details)
    });
    const resultPromise = api.run({ action: 'domain-start', uuid: 'vm-1' });
    await drainTimers(scheduled);
    const result = await resultPromise;

    assert.equal(result.settled, false);
    assert.equal(result.attempt, 3);
    assert.equal(fallback.length, 1);
    assert.equal(api.getSnapshot().fallbackCount, 1);
    assert.equal(api.getSnapshot().eventGroups.lifecycleRefreshResult, 3);
});

test('new VM lifecycle generations cancel stale reconciliation tails', async () => {
    const scheduled = [];
    const runtime = { uuid: 'vm-1', state: 'running' };
    const window = {
        setTimeout(handler, delayMs) {
            scheduled.push({ handler, delayMs });
            return scheduled.length;
        }
    };
    const api = lifecycleModule.createApi({
        window,
        delaysMs: [0, 5],
        getRuntimeEntry: () => runtime,
        refreshRuntimeStateInPlace: async () => true
    });
    const stopPromise = api.run({ action: 'domain-stop', uuid: 'vm-1' });
    const startPromise = api.run({ action: 'domain-start', uuid: 'vm-1' });
    await drainTimers(scheduled);

    assert.equal((await stopPromise).canceled, true);
    assert.equal((await startPromise).settled, true);
    assert.equal(api.getSnapshot().staleGenerationCount, 1);
});

test('VM lifecycle ignores a response and native callback that arrive after page teardown', async () => {
    const scheduled = [], writes = [];
    const { promise, resolve } = Promise.withResolvers();
    const request = { action: 'domain-start', uuid: 'vm-1' };
    let pageCurrent = true;
    let reads = 0;
    const api = lifecycleModule.createApi({
        window: { setTimeout: handler => scheduled.push({ handler }) },
        delaysMs: [0, 5],
        isPageCurrent: () => pageCurrent,
        refreshRuntimeStateInPlace: () => { reads++; return promise; },
        getRuntimeEntry: () => ({ state: 'running' }),
        syncRuntimeState: () => writes.push('sync'),
        queueNativeRefresh: () => writes.push('reload')
    });
    const action = api.run(request);
    scheduled.shift().handler();
    assert.equal(reads, 1);
    assert.match(api.enqueueNativeRequest(request), /^__fvplusVmLifecycleRefresh_\d+$/);
    const eventGroups = api.getSnapshot().eventGroups;

    pageCurrent = false;
    resolve(true);
    assert.equal((await action).canceled, true);
    assert.equal(await api.handleNativeCallback(), false);
    assert.equal(api.enqueueNativeRequest(request), false);
    assert.equal((await api.run(request)).canceled, true);
    assert.deepEqual(api.getSnapshot().eventGroups, eventGroups);
    assert.deepEqual(writes, []);
    assert.equal(scheduled.length, 0);
});

test('VM lifecycle skips a scheduled retry or native fallback once its page is gone', async () => {
    for (const delaysMs of [[0, 5], [0]]) {
        const scheduled = [], fallback = [];
        let pageCurrent = true;
        let reads = 0;
        const api = lifecycleModule.createApi({
            window: { setTimeout: handler => scheduled.push({ handler }) },
            delaysMs,
            isPageCurrent: () => pageCurrent,
            refreshRuntimeStateInPlace: async () => { reads++; return false; },
            queueNativeRefresh: () => fallback.push(true)
        });
        const action = api.run({ action: 'domain-start', uuid: 'vm-1' });
        scheduled.shift().handler();
        await flushPromises();
        assert.equal(scheduled.length, 1);
        pageCurrent = false;
        await drainTimers(scheduled);
        assert.equal((await action).settled, false);
        assert.equal(reads, 1);
        assert.deepEqual(fallback, []);
    }
});
