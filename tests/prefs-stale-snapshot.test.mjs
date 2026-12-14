import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const root = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const store = createRequire(import.meta.url)(`${root}folderviewplus.prefs-store.js`);
const read = name => fs.readFileSync(new URL(`${root}${name}`, import.meta.url), 'utf8');
const extract = (source, name) => {
    const start = source.indexOf(`const ${name} =`);
    assert.ok(start >= 0, name);
    return source.slice(start, source.indexOf('\n};', start) + 3);
};
const diagnostics = read('folderviewplus.activity-diagnostics.js');
const settings = read('folderviewplus.js');
const plain = value => JSON.parse(JSON.stringify(value));

for (const type of ['docker', 'vm']) {
    for (const newerCoordinator of [false, true]) {
        test(`${type} stale full save preserves other-page edits ${newerCoordinator ? 'after broadcast' : 'after conflict'}`, async () => {
            const original = { backupSchedule: { retention: 25, enabled: false }, pinnedFolderIds: ['first'], groupUnassignedItems: false,
                dashboard: { layout: 'classic', privacyMode: false }, autoRules: [{ id: 'old' }], _metadata: { prefsRevision: 1 } };
            let server = store.mergePatch(original, { backupSchedule: { enabled: true }, pinnedFolderIds: ['second'], groupUnassignedItems: true,
                dashboard: { layout: 'compactmatrix', privacyMode: true }, autoRules: [{ id: 'new' }] });
            server._metadata = { prefsRevision: 2 };
            const writes = [];
            const coordinator = store.createPreferenceSaveCoordinator({
                window: {}, normalizePrefs: value => value, debounceMs: 0,
                fetchPrefs: async () => server,
                writePrefs: async (_type, patch, context) => {
                    writes.push(plain(patch));
                    if (context.expectedRevision !== server._metadata.prefsRevision) throw Object.assign(new Error('Conflict'), { status: 409 });
                    server = { ...store.mergePatch(server, patch), _metadata: { prefsRevision: 3 } };
                    return server;
                }
            });
            coordinator.reconcile(type, newerCoordinator ? server : original);
            const context = vm.createContext({
                diagnosticsPrefsStoreModule: store, diagnosticsPrefsCoordinator: coordinator,
                isSettingsConfigurationUnavailable: () => false,
                prefsByType: { [type]: original }, utils: { normalizePrefs: value => value }
            });
            vm.runInContext(`${extract(diagnostics, 'protectDashboardLayoutFromBroadPrefsWrite')}\n${extract(diagnostics, 'postPrefs')}\nthis.save = postPrefs;`, context);
            const next = { ...original, backupSchedule: { ...original.backupSchedule, retention: 12 } };
            const saved = await context.save(type, next);
            assert.equal(writes.length, newerCoordinator ? 1 : 2);
            for (const patch of writes) assert.deepEqual(patch, { backupSchedule: { retention: 12 } });
            assert.equal(saved.backupSchedule.enabled, true);
            assert.equal(saved.backupSchedule.retention, 12);
            assert.equal(saved.groupUnassignedItems, true);
            assert.deepEqual(saved.pinnedFolderIds, ['second']);
            assert.deepEqual(saved.autoRules, [{ id: 'new' }]);
            assert.equal(saved.dashboard.privacyMode, true);
            assert.equal(saved.dashboard.layout, 'compactmatrix');
        });
    }
}

test('snapshot diff handles list clears, nested siblings, nulls, and unchanged snapshots without mutating input', () => {
    const baseline = { pinnedFolderIds: ['a'], nested: { keep: 1, clear: 'x' }, _metadata: { prefsRevision: 4 } };
    const next = { ...baseline, pinnedFolderIds: [], nested: { keep: 1, clear: null } };
    assert.deepEqual(store.cleanPatch(next, baseline), { pinnedFolderIds: [], nested: { clear: null } });
    assert.deepEqual(store.cleanPatch(baseline, baseline), {});
    assert.equal(baseline.nested.clear, 'x');
    assert.deepEqual(store.cleanPatch({ nested: { clear: null } }), { nested: { clear: null } });
});

test('delayed saves use the original baseline while explicit partial saves preserve their intent', async () => {
    const writes = [];
    const original = { hiddenFolderIds: [], pinnedFolderIds: [], _metadata: { prefsRevision: 1 } };
    const context = vm.createContext({
        diagnosticsPrefsStoreModule: store,
        isSettingsConfigurationUnavailable: () => false,
        diagnosticsPrefsCoordinator: { save: async (_type, patch) => { writes.push(plain(patch)); return patch; }, getSnapshot: () => ({}) },
        prefsByType: { docker: { ...original, hiddenFolderIds: ['new'] } }, utils: { normalizePrefs: value => value }
    });
    vm.runInContext(`${extract(diagnostics, 'protectDashboardLayoutFromBroadPrefsWrite')}\n${extract(diagnostics, 'postPrefs')}\nthis.save = postPrefs;`, context);
    await context.save('docker', { ...original, pinnedFolderIds: ['pinned'] }, { baselinePrefs: original });
    await context.save('docker', { hiddenFolderIds: [] }, { currentPrefs: original });
    assert.deepEqual(writes, [{ pinnedFolderIds: ['pinned'] }, { hiddenFolderIds: [] }]);
});

const createStartupHarness = (initial, coordinator, { showError = () => {}, render = () => {} } = {}) => {
    const context = vm.createContext({
        prefsStoreModule: store, utils: { normalizePrefs: value => value },
        isSettingsConfigurationUnavailable: () => false,
        prefsByType: { docker: initial }, diagnosticsPrefsStoreModule: store,
        dockerStartOrderModel: { normalizePlan: value => value }, diagnosticsPrefsCoordinator: coordinator,
        recordWorkspaceRender: () => render(plain(context.current())),
        renderDockerStartOrderSyncOutcome() {}, showError,
        $: () => ({ text: () => ({ prop() {} }) }),
        window: { setTimeout: () => 1, clearTimeout() {} }, surfaceT: (_key, fallback) => fallback
    });
    const start = settings.indexOf('let dockerStartOrderPreviewTimer =');
    const end = settings.indexOf('const updateDockerStartOrderMode =', start);
    vm.runInContext([extract(diagnostics, 'protectDashboardLayoutFromBroadPrefsWrite'), extract(diagnostics, 'postPrefs'),
        extract(settings, 'normalizeDockerStartOrderPrefsForUi'), settings.slice(start, end),
        'const renderDockerStartOrderWorkspace = () => { dockerStartOrderRenderedPlan = normalizeDockerStartOrderPrefsForUi(); recordWorkspaceRender(); };',
        'this.save = saveDockerStartOrderPlan; this.flush = flushDockerStartOrderSaveQueue; this.current = normalizeDockerStartOrderPrefsForUi;'
    ].join('\n'), context);
    return context;
};

test('rapid Docker start-order changes queue only edited fields and retain both edits', async () => {
    const writes = [];
    const initial = { pinnedFolderIds: ['keep'], dockerStartOrder: { mode: 'docker-page', remaining: 'after', batches: [] }, _metadata: { prefsRevision: 1 } };
    const coordinator = store.createPreferenceSaveCoordinator({
        window: {}, debounceMs: 0,
        writePrefs: async (_type, patch) => { writes.push(plain(patch)); return store.mergePatch(initial, patch); }
    });
    coordinator.reconcile('docker', initial);
    const context = createStartupHarness(initial, coordinator);
    await context.save({ mode: 'custom-batches' });
    await context.save({ remaining: 'before' });
    assert.equal(context.current().remaining, 'before');
    await context.flush();
    assert.deepEqual(writes, [{ dockerStartOrder: { mode: 'custom-batches', remaining: 'before' } }]);
    assert.deepEqual(plain(coordinator.getConfirmedPrefs('docker')).pinnedFolderIds, ['keep']);
});

test('Startup keeps a later batch delay and peer wait after the server rejects a rename', async () => {
    const oldBatches = [{ id: 'batch-one', name: 'First', delay: 0 }, { id: 'batch-two', name: 'Second', delay: 0 }];
    const initial = { _metadata: { prefsRevision: 1 },
        dockerStartOrder: { mode: 'custom-batches', remaining: 'after', batches: oldBatches, containerWaits: { other: 19 } } };
    let server = structuredClone(initial);
    let reject;
    let markStarted;
    const firstStarted = new Promise(resolve => { markStarted = resolve; });
    let failBeforeWrite;
    const startupFailed = new Promise((_, reject) => { failBeforeWrite = reject; });
    const writes = [], rendered = [], errors = [];
    const coordinator = store.createPreferenceSaveCoordinator({
        window: {}, debounceMs: 0,
        writePrefs: async (_type, patch) => {
            writes.push(plain(patch));
            if (writes.length === 1) await new Promise((_, rejectFirst) => { reject = rejectFirst; markStarted(); });
            server = { ...store.mergePatch(server, patch), _metadata: { prefsRevision: 2 } };
            return server;
        }
    });
    coordinator.reconcile('docker', initial);
    const context = createStartupHarness(initial, coordinator, {
        render: value => rendered.push(value),
        showError: (_label, error) => {
            if (writes.length === 0) failBeforeWrite(error);
            errors.push(error.message);
        }
    });
    const rename = { action: 'set', id: 'batch-one', field: 'name', previous: 'First', value: 'Rejected rename' };
    const delay = { action: 'set', id: 'batch-two', field: 'delay', previous: 0, value: 24 };
    await context.save({ batchChanges: [rename] });
    await Promise.race([firstStarted, startupFailed]);
    await context.save({ batchChanges: [delay] });
    await context.save({ containerWaits: { first: 0 } });
    server.dockerStartOrder.containerWaits.other = 55;
    reject(Object.assign(new Error('rejected rename'), { status: 400 }));
    await new Promise(resolve => setImmediate(resolve));
    await context.flush();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(writes, [
        { dockerStartOrder: { batchChanges: [rename] } },
        { dockerStartOrder: { batchChanges: [delay], containerWaits: { first: 0 } } }
    ]);
    assert.deepEqual(rendered.at(-1), {
        mode: 'custom-batches', remaining: 'after', batches: [oldBatches[0], { ...oldBatches[1], delay: 24 }], containerWaits: { other: 55, first: 0 }
    });
    assert.deepEqual(errors, ['rejected rename']);
});
test('folder editor rule saves discard unrelated cached preferences before reaching the coordinator', async () => {
    const writes = [], reconciled = [];
    const original = { autoRules: [{ id: 'old' }], pinnedFolderIds: ['stale'], dashboard: { privacyMode: false } };
    const context = vm.createContext({
        rootWindow: { FolderViewPlusPrefsStore: store }, type: 'vm', folderEditorPrefs: original,
        folderEditorPrefsLoaded: true, normalizePrefs: value => value,
        deps: { onPrefsReconciled: () => reconciled.push(plain(context.folderEditorPrefs)) },
        preferenceCoordinator: { save: async (_type, patch) => { writes.push(plain(patch)); return patch; } }
    });
    const source = read('folder.editor.rules.js');
    const start = source.indexOf('const saveFolderEditorPrefs =');
    const end = source.indexOf('const ruleTemplateWorkspace =', start);
    vm.runInContext(`${source.slice(start, end)}\nthis.save = saveFolderEditorPrefs;`, context);
    await context.save({ ...original, autoRules: [] });
    assert.deepEqual(writes, [{ autoRules: [] }]);
    assert.deepEqual(reconciled, [{ autoRules: [] }]);
});
