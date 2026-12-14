import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(path.join(process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.settings-tree.js'), 'utf8');
const stateSource = source.slice(source.indexOf('const FOLDER_REORDER_PERSIST_IDLE_MS ='), source.indexOf('const normalizeTreeMovePlacement ='));
const queueSource = source.slice(source.indexOf('const clearFolderReorderFlushTimer ='), source.indexOf('const findLastMatchingOrderIndex ='));

const createHarness = ({ save } = {}) => {
    const prefsByType = { docker: { sortMode: 'alpha', manualOrder: ['first', 'second', 'third'], _metadata: { prefsRevision: 7 } } };
    const persisted = [];
    const history = [];
    const errors = [];
    const outcomes = [];
    const pageHandlers = new Map();
    const context = {
        window: {
            setTimeout: () => 1, clearTimeout: () => {},
            addEventListener: (event, handler) => pageHandlers.set(event, handler),
            removeEventListener: event => pageHandlers.delete(event)
        },
        normalizeManagedType: value => value,
        prefsByType,
        utils: { normalizePrefs: value => ({ ...value }) },
        readFolderConfigurationRevision: () => 4,
        sanitizeManualOrderList: (_type, order) => Array.from(order),
        persistManualOrder: async (_type, order, options) => {
            const submitted = Array.from(order);
            persisted.push({ order: submitted, ...options });
            if (save) await save(persisted.length, options);
            return { order: submitted, dockerOrderSync: 'queued', metadata: {
                folderRevision: options.expectedRevision + 1, prefsRevision: options.expectedPrefsRevision + 1
            } };
        },
        pushTreeMoveHistoryEntry: (_type, entry) => history.push(entry),
        reportFolderReorderDockerSync: (_type, outcome) => outcomes.push(outcome),
        addActivityEntry: () => {},
        renderTable: () => {},
        refreshType: async () => {},
        setFolderTreeMoveError: () => {},
        showError: (_title, error) => errors.push(error.message)
    };
    vm.runInNewContext(`${stateSource}\n${queueSource}\nglobalThis.queue = queueFolderReorderPersist; globalThis.flush = flushQueuedFolderReorderPersist;`, context);
    return { persisted, history, errors, outcomes, prefsByType, pageHandlers,
        queue(order, previousOrder = ['first', 'second', 'third']) {
            context.queue('docker', { order, previousPrefs: prefsByType.docker, previousOrder, focusFolderId: 'first', changedFolderId: 'first' });
        },
        flush: () => context.flush('docker')
    };
};

test('rapid folder reorders coalesce into one guarded save and one in-memory undo entry', async () => {
    const { queue, flush, persisted, history, outcomes, pageHandlers } = createHarness();
    queue(['second', 'first', 'third']);
    queue(['second', 'third', 'first'], ['second', 'first', 'third']);
    let prevented = false;
    pageHandlers.get('beforeunload')({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, 'pending reorder must protect immediate reload/navigation');
    await flush();
    assert.deepEqual(persisted, [{ order: ['second', 'third', 'first'], refresh: false, expectedRevision: 4, expectedPrefsRevision: 7 }]);
    assert.equal(history.length, 1);
    assert.equal(history[0].kind, 'order');
    assert.deepEqual(Array.from(history[0].beforeOrder), ['first', 'second', 'third']);
    assert.deepEqual(Array.from(history[0].afterOrder), ['second', 'third', 'first']);
    assert.deepEqual(outcomes, ['queued']);
    assert.equal(pageHandlers.has('beforeunload'), false);
});

test('reorder queued during a save uses the committed revisions for its second write', async () => {
    let release;
    const firstSave = new Promise(resolve => { release = resolve; });
    const { queue, flush, persisted, history, errors } = createHarness({ save: count => count === 1 ? firstSave : undefined });
    queue(['second', 'first', 'third']);
    const writes = flush();
    queue(['second', 'third', 'first']);
    release();
    await writes;
    assert.deepEqual(persisted.map(({ expectedRevision, expectedPrefsRevision }) => [expectedRevision, expectedPrefsRevision]), [[4, 7], [5, 8]]);
    assert.deepEqual(Array.from(history[0].afterOrder), ['second', 'third', 'first']);
    assert.deepEqual(errors, []);
});

test('stale second save keeps first commit undoable and unrelated local preferences intact', async () => {
    let release;
    const firstSave = new Promise(resolve => { release = resolve; });
    const { queue, flush, persisted, history, prefsByType, errors } = createHarness({ save: count => {
        if (count === 1) return firstSave;
        throw new Error('Configuration revision conflict');
    } });
    queue(['second', 'first', 'third']);
    const writes = flush();
    queue(['second', 'third', 'first']);
    prefsByType.docker = { ...prefsByType.docker, hideEmptyFolders: true };
    release();
    await writes;
    assert.equal(persisted.length, 2);
    assert.equal(prefsByType.docker.hideEmptyFolders, true);
    assert.deepEqual(Array.from(history[0].afterOrder), ['second', 'first', 'third']);
    assert.deepEqual(errors, ['Configuration revision conflict']);
});
