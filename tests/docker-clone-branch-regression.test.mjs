import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const require = createRequire(import.meta.url);
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');
const dockerRuntimeActionsModule = require(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.actions.js')
);

const normalizeFolderParentId = (value) => String(value || '').trim();
const cloneJson = (value) => JSON.parse(JSON.stringify(value));

const createActionsApi = (deps = {}) => dockerRuntimeActionsModule.createApi({
    utils,
    window: {
        prompt: () => '',
        crypto: null,
        msCrypto: null,
        setTimeout: (handler) => {
            handler();
            return 0;
        },
        ...(deps.window || {})
    },
    document: {
        cookie: '',
        ...(deps.document || {})
    },
    $: Object.assign(
        () => ({
            show: () => {},
            hide: () => {}
        }),
        {
            post: () => ({
                promise: async () => ({})
            }),
            ...(deps.$ || {})
        }
    ),
    swal: deps.swal || (() => {}),
    openDocker: deps.openDocker || (() => {}),
    hideAllTips: deps.hideAllTips || (() => {}),
    getGlobalFolders: deps.getGlobalFolders || (() => ({})),
    getFolderChildren: deps.getFolderChildren || (() => []),
    getFolderDescendants: deps.getFolderDescendants || (() => []),
    isDockerFolderLocked: deps.isDockerFolderLocked || (() => false),
    ensureDockerFolderUnlocked: deps.ensureDockerFolderUnlocked || (() => true),
    normalizeFolderParentId,
    escapeHtml: (value) => String(value ?? ''),
    getSafeWebuiUrl: deps.getSafeWebuiUrl || ((value) => String(value || '').trim()),
    openWebuiPopupWindow: deps.openWebuiPopupWindow || (() => true),
    getScopedRuntimeContainersForFolder: deps.getScopedRuntimeContainersForFolder || (() => ({})),
    runDockerGuardedAction: deps.runDockerGuardedAction || (async (_actionName, action) => ({ ok: true, value: await action() })),
    getDockerMenuLabel: deps.getDockerMenuLabel || ((_key, fallback) => fallback),
    loadlist: deps.loadlist || (() => {}),
    queueLoadlistRefresh: deps.queueLoadlistRefresh || (() => {}),
    requestClient: {
        getJson: async () => ({ folders: cloneJson(deps.getGlobalFolders?.() || {}), metadata: { folderRevision: 1 } }),
        postJson: async () => ({ ok: true }),
        ...(deps.requestClient || {})
    },
    refreshDockerRuntimeState: deps.refreshDockerRuntimeState || (() => {}),
    suspendDockerHostUpdateSync: deps.suspendDockerHostUpdateSync || (() => 0),
    eventURL: deps.eventURL || '/plugins/dynamix.docker.manager/include/Events.php',
    generateDockerFolderCloneId: deps.generateDockerFolderCloneId,
    persistDockerFolderClonePayload: deps.persistDockerFolderClonePayload,
    debugEnabled: false,
    console: deps.console || console
});

test('docker clone payload builder deep-clones mutable folder fields', () => {
    const source = {
        name: 'Media',
        parentId: ' root-parent ',
        icon: 'icon.svg',
        settings: {
            layout: 'grid',
            nested: { enabled: true },
            webui_profiles: [{ id: 'media', name: 'Media tools', containers: ['plex'] }]
        },
        regex: '^media',
        containers: ['plex'],
        actions: [
            {
                name: 'Restart',
                params: { mode: 'safe' }
            }
        ]
    };

    const actionsApi = createActionsApi();
    const payload = actionsApi.buildDockerFolderClonePayload(source, {
        name: 'Media Copy',
        parentId: ' child-parent '
    });

    assert.equal(payload.name, 'Media Copy');
    assert.equal(payload.parentId, 'child-parent');
    assert.notStrictEqual(payload.settings, source.settings);
    assert.notStrictEqual(payload.settings.nested, source.settings.nested);
    assert.notStrictEqual(payload.settings.webui_profiles, source.settings.webui_profiles);
    assert.deepEqual(payload.settings.webui_profiles, source.settings.webui_profiles);
    assert.notStrictEqual(payload.containers, source.containers);
    assert.notStrictEqual(payload.actions, source.actions);
    assert.notStrictEqual(payload.actions[0], source.actions[0]);
    assert.notStrictEqual(payload.actions[0].params, source.actions[0].params);

    payload.settings.nested.enabled = false;
    payload.containers.push('sonarr');
    payload.actions[0].params.mode = 'forced';

    assert.equal(source.settings.nested.enabled, true);
    assert.deepEqual(source.containers, ['plex']);
    assert.equal(source.actions[0].params.mode, 'safe');
});

test('docker folder update dialog callback preserves grouped rows and schedules runtime refresh follow-up', async () => {
    const openDockerCalls = [];
    let loadlistCalls = 0;
    const queuedRefreshCalls = [];
    const runtimeRefreshCalls = [];
    const suspendCalls = [];
    const folderEvents = new EventTarget();
    const windowContext = {
        prompt: () => '',
        crypto: null,
        msCrypto: null,
        setTimeout: (handler) => {
            handler();
            return 0;
        }
    };
    const actionsApi = dockerRuntimeActionsModule.createApi({
        window: windowContext,
        document: { cookie: '' },
        $: Object.assign(
            () => ({
                show: () => {},
                hide: () => {}
            }),
            {
                i18n: (key, ...params) => {
                    if (key === 'updating') {
                        return `Updating ${params[0]} folder containers`;
                    }
                    return key;
                },
                post: () => ({
                    promise: async () => ({})
                })
            }
        ),
        swal: () => {},
        openDocker: (...args) => {
            openDockerCalls.push(args);
        },
        hideAllTips: () => {},
        getGlobalFolders: () => ({
            media: { name: 'Media' }
        }),
        getFolderChildren: () => [],
        getFolderDescendants: () => [],
        isDockerFolderLocked: () => false,
        ensureDockerFolderUnlocked: () => true,
        normalizeFolderParentId,
        escapeHtml: (value) => String(value ?? ''),
        getSafeWebuiUrl: (value) => String(value || '').trim(),
        openWebuiPopupWindow: () => true,
        getScopedRuntimeContainersForFolder: () => ({
            sonarr: { managed: true, update: true },
            radarr: { managed: true, update: false }
        }),
        runDockerGuardedAction: async (_actionName, action) => ({ ok: true, value: await action() }),
        getDockerMenuLabel: (_key, fallback) => fallback,
        folderEvents,
        loadlist: () => {
            loadlistCalls += 1;
        },
        queueLoadlistRefresh: (options = {}) => {
            queuedRefreshCalls.push(options);
        },
        refreshDockerRuntimeState: (options = {}) => {
            runtimeRefreshCalls.push(options);
            return Promise.resolve(true);
        },
        suspendDockerHostUpdateSync: (durationMs) => {
            suspendCalls.push(durationMs);
            return Date.now() + Number(durationMs || 0);
        },
        eventURL: '/plugins/dynamix.docker.manager/include/Events.php',
        debugEnabled: false,
        console
    });

    actionsApi.updateFolder('media');

    assert.equal(openDockerCalls.length, 1);
    assert.equal(openDockerCalls[0][0], 'update_container sonarr');
    assert.equal(openDockerCalls[0][1], 'Updating Media folder containers');
    assert.equal(openDockerCalls[0][3], '__fvplusDockerDialogRefresh');
    assert.equal(typeof windowContext.__fvplusDockerDialogRefresh, 'function');
    assert.deepEqual(suspendCalls, [120000]);
    assert.deepEqual(queuedRefreshCalls, []);
    assert.deepEqual(runtimeRefreshCalls, [
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true },
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true }
    ]);

    folderEvents.dispatchEvent(new Event('docker-post-folders-creation'));
    assert.deepEqual(runtimeRefreshCalls, [
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true },
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true }
    ]);

    await Promise.resolve(windowContext.__fvplusDockerDialogRefresh());

    assert.equal(loadlistCalls, 0);
    assert.deepEqual(runtimeRefreshCalls, [
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true },
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true },
        { followupDelayMs: 650, liveUpdateStatus: true, preserveGroupedDom: true }
    ]);
});

test('docker folder update dialog formats i18n placeholder titles before opening update dialog', () => {
    const openDockerCalls = [];
    const actionsApi = createActionsApi({
        $: {
            i18n: (key) => {
                if (key === 'updating') {
                    return 'Updating $1 folder containers';
                }
                return key;
            },
            post: () => ({
                promise: async () => ({})
            })
        },
        openDocker: (...args) => {
            openDockerCalls.push(args);
        },
        getGlobalFolders: () => ({
            media: { name: 'Media' }
        }),
        getScopedRuntimeContainersForFolder: () => ({
            sonarr: { managed: true, update: true }
        })
    });

    actionsApi.updateFolder('media');

    assert.equal(openDockerCalls.length, 1);
    assert.equal(openDockerCalls[0][1], 'Updating Media folder containers');
});

test('docker branch clone order keeps parent folders ahead of nested descendants', () => {
    const folders = {
        root: { name: 'Root' },
        childA: { name: 'Child A', parentId: 'root' },
        grand: { name: 'Grand', parentId: 'childA' },
        childB: { name: 'Child B', parentId: 'root' }
    };
    const getFolderChildren = (folderId) => Object.keys(folders).filter((candidateId) => {
        const parentId = normalizeFolderParentId(folders[candidateId]?.parentId || folders[candidateId]?.parent_id || '');
        return parentId === String(folderId || '').trim();
    });

    const actionsApi = createActionsApi({
        getGlobalFolders: () => folders,
        getFolderChildren
    });

    assert.deepEqual(actionsApi.getDockerFolderBranchCloneOrder('root'), ['root', 'childA', 'grand', 'childB']);
});

test('docker branch cloning preserves nested hierarchy across clone-of-clone generations', async () => {
    const currentFolders = {
        outside: { name: 'Outside', parentId: '' },
        root: {
            name: 'Root',
            parentId: 'outside',
            settings: { preview: 1, nested: { enabled: true } },
            regex: '^root',
            containers: ['alpha'],
            actions: [{ name: 'Action Root' }]
        },
        child: {
            name: 'Child',
            parentId: 'root',
            settings: { preview: 2 },
            regex: '^child',
            containers: ['beta'],
            actions: [{ name: 'Action Child' }]
        },
        grand: {
            name: 'Grand',
            parentId: 'child',
            settings: { preview: 3 },
            regex: '^grand',
            containers: ['gamma'],
            actions: []
        }
    };
    const persistCalls = [];
    const batches = [];
    let loadlistCalls = 0;
    const generatedIds = ['copyRoot1', 'copyChild1', 'copyGrand1', 'copyRoot2', 'copyChild2', 'copyGrand2'];
    const promptResponses = ['Root Clone 1', 'Root Clone 2'];
    const getFolderChildren = (folderId) => Object.keys(currentFolders).filter((candidateId) => {
        const parentId = normalizeFolderParentId(currentFolders[candidateId]?.parentId || currentFolders[candidateId]?.parent_id || '');
        return parentId === String(folderId || '').trim();
    });
    const actionsApi = createActionsApi({
        window: {
            prompt: () => promptResponses.shift(),
            crypto: null,
            msCrypto: null
        },
        getGlobalFolders: () => currentFolders,
        getFolderChildren,
        requestClient: {
            postJson: async (url, payload) => {
                assert.match(url, /\/server\/batch\.php$/);
                assert.equal(payload.expectedRevision, 1);
                const { upserts } = JSON.parse(payload.operations);
                assert.ok(upserts.every(entry => entry.createOnly));
                batches.push(upserts);
                for (const { id, folder } of upserts) {
                    persistCalls.push(id);
                    currentFolders[id] = folder;
                }
                return { ok: true };
            }
        },
        generateDockerFolderCloneId: () => {
            const nextId = generatedIds.shift();
            assert.ok(nextId, 'expected deterministic clone id');
            return nextId;
        },
        loadlist: () => {
            loadlistCalls += 1;
        }
    });

    await actionsApi.cloneDockerFolderBranchFromMenu('root');
    await actionsApi.cloneDockerFolderBranchFromMenu('copyRoot1');

    assert.equal(loadlistCalls, 2);
    assert.deepEqual(batches.map(entries => entries.length), [3, 3]);
    assert.deepEqual(
        persistCalls,
        ['copyRoot1', 'copyChild1', 'copyGrand1', 'copyRoot2', 'copyChild2', 'copyGrand2']
    );

    assert.equal(currentFolders.copyRoot1.parentId, 'outside');
    assert.equal(currentFolders.copyChild1.parentId, 'copyRoot1');
    assert.equal(currentFolders.copyGrand1.parentId, 'copyChild1');
    assert.equal(currentFolders.copyRoot2.parentId, 'outside');
    assert.equal(currentFolders.copyChild2.parentId, 'copyRoot2');
    assert.equal(currentFolders.copyGrand2.parentId, 'copyChild2');
    assert.equal(currentFolders.copyRoot2.name, 'Root Clone 2');
    assert.equal(currentFolders.copyChild2.name, 'Child');
    assert.equal(currentFolders.copyGrand2.name, 'Grand');
    assert.equal(currentFolders.copyChild2.parentId !== 'root', true);
    assert.equal(currentFolders.copyGrand2.parentId !== 'child', true);
    assert.equal(currentFolders.copyGrand2.parentId !== 'copyChild1', true);
});

test('Docker branch delete reviews the authoritative branch and applies one revision-checked batch', async () => {
    const calls = [];
    let confirm;
    const actionsApi = createActionsApi({
        getFolderDescendants: () => ['obsolete-client-child'],
        swal: (options, callback) => {
            assert.match(options.text, /Authoritative root/);
            assert.match(options.text, /Live child/);
            assert.doesNotMatch(options.text, /obsolete-client-child/);
            confirm = callback;
        },
        window: { setTimeout: () => {} },
        requestClient: {
            postJson: async (url, payload, options) => {
                calls.push({ url, payload: cloneJson(payload), options });
                return { ok: true, result: JSON.parse(payload.operations).preview ? { folderRevision: 12,
                    folders: [{ id: 'root', name: 'Authoritative root' }, { id: 'child', name: 'Live child' }] }
                    : { deletedIds: ['child', 'root'] } };
            }
        }
    });
    await actionsApi.rmFolderBranch('root');
    assert.equal(calls.length, 1);
    await confirm(false);
    assert.equal(calls.length, 1);
    await confirm(true);
    assert.deepEqual(calls.map(({ payload }) => [payload.expectedRevision, JSON.parse(payload.operations)]),
        [['', { deleteBranch: 'root', preview: true }], [12, { deleteBranch: 'root', preview: false }]]);
    assert.ok(calls.every(({ url, options }) => url === '/plugins/folderview.plus/server/batch.php' && options.retries === 0));
});

test('docker branch clone leaves rollback to one failed transaction and never issues individual deletes', async () => {
    const folders = {
        root: { name: 'Root', parentId: '', containers: [] },
        child: { name: 'Child', parentId: 'root', containers: [] },
        grand: { name: 'Grand', parentId: 'child', containers: [] }
    };
    const calls = [];
    const api = createActionsApi({
        window: { prompt: () => 'Root Copy' },
        getGlobalFolders: () => folders,
        requestClient: {
            postJson: async (url, payload) => {
                calls.push({ url, payload });
                throw new Error('Simulated transaction failure');
            }
        }
    });

    await assert.rejects(api.cloneDockerFolderBranchFromMenu('root'), /Simulated transaction failure/);
    assert.deepEqual(calls.map(entry => entry.url), ['/plugins/folderview.plus/server/batch.php']);
    assert.equal(JSON.parse(calls[0].payload.operations).upserts.length, 3);
    assert.deepEqual(Object.keys(folders), ['root', 'child', 'grand']);
});
