import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import fs from 'node:fs';

const scripts = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const source = name => fs.readFileSync(scripts + 'folderviewplus.' + name + '.js', 'utf8');
const url = name => '/scripts/folderviewplus.' + name + '.js?v=fixture';
const manifest = {
    foundation: [url('utils')],
    workspace: ['folderview3-report', 'folderview3-apply', 'folderview3-model', 'folderview3-migration',
        'bulk-assignment.shared', 'bulk-assignment.view', 'bulk-assignment', 'wizard-persistence',
        'wizard-review', 'wizard-smart-detect', 'wizard'].map(url).concat('/scripts/folderviewplus.js?v=fixture')
};

const start = async (onAppend = () => 'load') => {
    const scripts = [], hints = [], failures = [], events = [];
    const document = {
        querySelector: () => ({ content: JSON.stringify(manifest) }),
        createElement: tag => ({
            dataset: {}, listeners: {}, tag, relList: { supports: () => true },
            setAttribute(name, value) { this[name] = value; },
            replaceChildren(...children) { this.children = children; },
            addEventListener(name, callback) { this.listeners[name] = callback; },
            remove() { this.removed = true; }
        }),
        head: {
            append: node => {
                if (node.tag === 'link') return hints.push(node);
                scripts.push(node.src);
                const outcome = onAppend(node.src);
                if (outcome) queueMicrotask(() => node.listeners[outcome]());
            }
        }
    };
    const timers = new Set();
    const window = {
        document, location: new URL('https://fixture.invalid/Settings'),
        setTimeout(callback) { timers.add(callback); return callback; },
        clearTimeout(callback) { timers.delete(callback); },
        addEventListener() {}, removeEventListener() {}, requestIdleCallback: callback => callback(),
        FolderViewPlusFatalBanner: {
            recordModuleEvent: event => events.push(event),
            unregisterRecoveryHandler: key => failures.push(key),
            reportFatalError: error => failures.push(error)
        }
    };
    const context = vm.createContext({ window, URL });
    vm.runInContext(source('settings-manifest'), context);
    vm.runInContext(source('settings-loader'), context);
    const api = window.FolderViewPlusSettingsLoader;
    await api.ready;
    return { api, groups: window.FolderViewPlusSettingsLoaderManifest, scripts, hints, failures, timers, events };
};

test('Settings keeps storage and migration entry points eager and loads optional groups in manifest order', async () => {
    const h = await start();
    assert.deepEqual(h.scripts, [url('utils'), url('folderview3-migration'), url('wizard-persistence'), manifest.workspace.at(-1)]);
    assert.deepEqual(h.hints.map(link => link.href), h.scripts);
    assert.equal(h.api.hasFeature('unknown'), false);
    const required = h.api.snapshot().loadedCount;
    for (const key of ['wizard', 'migration', 'bulk']) {
        assert.equal(h.api.hasFeature(key), true);
        const pending = h.api.loadFeature(key);
        assert.equal(h.api.loadFeature(key), pending);
        await pending;
        assert.equal(h.api.loadFeature(key), pending);
        assert.deepEqual(h.scripts.slice(-3), [...h.groups.features[key]]);
    }
    assert.equal(h.api.snapshot().loadedCount, required);
    assert.equal(h.hints.every(link => link.removed), true);
    assert.equal(h.timers.size, 0);
});

test('an optional network failure retries only the failed script, preserving the core and its retry handler', async () => {
    const h = await start(src => src === url('wizard-smart-detect') ? 'error' : 'load');
    await assert.rejects(h.api.loadFeature('wizard'), /wizard-smart-detect/);
    assert.equal(h.api.snapshot().phase, 'complete');
    assert.equal(h.hints.every(link => link.removed), true);
    await h.api.loadFeature('wizard');
    assert.deepEqual(h.scripts.slice(-4), [url('wizard-review'), url('wizard-smart-detect'),
        url('wizard-smart-detect') + '&fv_retry=1', url('wizard')]);
    assert.ok(h.events.some(event => event.stage === 'wizard' && event.outcome === 'failed'));
    assert.deepEqual(h.failures, []);
});

test('a timed out classic script is never replayed and other optional features remain available', async () => {
    const h = await start(src => src === url('folderview3-apply') ? null : 'load');
    const request = h.api.loadFeature('migration');
    await new Promise(resolve => setImmediate(resolve));
    for (const timer of h.timers) timer();
    await assert.rejects(request, /timed out/);
    await assert.rejects(h.api.loadFeature('migration'), /Reload/);
    assert.deepEqual(h.failures, []);
    await h.api.loadFeature('bulk');
    assert.equal(h.api.snapshot().phase, 'complete');
    assert.equal(h.scripts.at(-1), url('bulk-assignment'));
});

const workspace = (load, render) => ({
    host: { isConnected: true, setAttribute() {}, removeAttribute() {} },
    heading: { append(node) { this.status = node; } },
    surfaceT: (_key, fallback) => fallback, load, render
});

test('a script that completed without registering its API requires reload instead of re-execution', async () => {
    const h = await start();
    const options = workspace(async () => {
        await h.api.loadFeature('bulk');
        h.api.verifyFeatureModule('bulk', true);
    }, () => assert.fail('Missing API must not render'));
    await h.api.activateWorkspace(options);
    const retry = options.heading.status.children[1];
    assert.equal(retry.textContent, 'Reload page');
    assert.equal(options.host.inert, true);
    await h.api.loadFeature('bulk');
    assert.equal(h.scripts.filter(script => script === url('bulk-assignment')).length, 1);
});

test('real page exits discard pending wizard and bulk outcomes and disconnect migration, preserving cached pages', async () => {
    const main = fs.readFileSync(scripts + 'folderviewplus.js', 'utf8');
    for (const fail of [true, false]) {
        const h = await start();
        let complete;
        const delay = new Promise((resolve, reject) => { complete = () => fail ? reject(new Error('Offline')) : resolve(); });
        const calls = [];
        const window = Object.assign(new EventTarget(), {
            FolderViewPlusSettingsLoader: h.api,
            FolderViewPlusFoundationModules: { folderView3MigrationApi: { disconnect: () => calls.push('disconnect') } }
        });
        const context = vm.createContext({
            window, settingsStorageWriter: null, disposeSettingsSearch() {}, dockerPageTitleSettings: { dispose() {} },
            viewSettingsRangeLifecycle: null, viewSettingsUiStateStore: null, viewSettingsChangeController: null,
            settingsLoader: h.api, deferredWizard: true, deferredBulk: true,
            isSettingsConfigurationUnavailable: () => false, markSettingsBootstrapState() {},
            document: { getElementById: () => null }, loadBulkDependencies: () => delay,
            checkWizardDependencies: () => calls.push('verify'), openSetupAssistant: () => calls.push('open')
        });
        const section = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
        vm.runInContext(section("window.addEventListener('pagehide', function releaseSettingsPage", 'const renderStatusControls ='), context);
        const pendingWizard = vm.runInContext(section('let wizardOpening =', 'const initSettingsControls =') + 'runQuickSetupWizard(true);', context);
        const options = workspace(() => delay, () => calls.push('render'));
        const pendingBulk = h.api.activateWorkspace(options);
        window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
        assert.equal(h.api.disposed, false);
        window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
        complete();
        assert.equal(await pendingWizard, false);
        await pendingBulk;
        assert.equal(options.heading.status.children, undefined);
        assert.deepEqual(calls, ['disconnect']);
    }
});
