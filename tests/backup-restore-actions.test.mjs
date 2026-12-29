import test from 'node:test';
import assert from 'node:assert/strict';
import { environmentPreview } from './helpers/environment-review.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const root = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus';
const settings = fs.readFileSync(`${root}/scripts/folderviewplus.js`, 'utf8');
const diagnostics = fs.readFileSync(`${root}/scripts/folderviewplus.activity-diagnostics.js`, 'utf8');
const workspaces = createRequire(import.meta.url)(`../${root}/scripts/folderviewplus.settings-workspaces.js`);
const actions = createRequire(import.meta.url)(`../${root}/scripts/folderviewplus.actions-support.js`);
const extract = (source, name, ending = '\n};') => {
    const start = source.indexOf(`const ${name} =`);
    assert.ok(start >= 0, name);
    const end = source.indexOf(ending, start);
    assert.ok(end > start, name);
    return source.slice(start, end + ending.length);
};

for (const type of ['docker', 'vm']) {
    for (const latest of [false, true]) {
        for (const failure of [false, true]) {
            test(`${type} ${latest ? 'latest' : 'selected'} restore ${failure ? 'failure' : 'success'} uses one guarded server transaction`, async () => {
                const calls = [], errors = [];
                let confirmation;
                const backup = { name: `${type}-safety.json` };
                let latestName = `${type}-selected.json`;
                let latestHash = 'a'.repeat(64);
                const createdAt = '2026-11-24T12:00:00Z';
                const reviewedEntry = { name: latestName, reviewHash: latestHash, createdAt, count: 1 };
                const context = vm.createContext({
                    surfaceT: (_key, fallback) => fallback,
                    normalizeManagedType: value => value,
                    isSettingsConfigurationUnavailable: () => false,
                    assertRuntimeConflictActionAllowed() {}, ensureRuntimeConflictActionAllowed: () => true,
                    fetchBackups: async () => ({ backups: [{ name: latestName, reviewHash: latestHash, createdAt, count: 1 }] }),
                    backupsByType: { [type]: [reviewedEntry] },
                    formatTimestamp: value => value,
                    reviewBackupRestore: (currentType, target, isLatest, apply) => {
                        assert.equal(currentType, type);
                        assert.equal(isLatest, latest);
                        assert.equal(target.createdAt, createdAt);
                        confirmation = confirmed => confirmed && apply('d'.repeat(64), []);
                    },
                    withAdvancedOperationLock: async (_type, _area, _label, action) => action(),
                    createBackup: async () => { throw new Error('Safety backup must be owned by the server transaction'); },
                    diagnosticsPrefsCoordinator: { flush: async value => calls.push(`flush:${value}`) },
                    apiPostJson: async (url, payload) => {
                        calls.push({ url, ...payload });
                        if (failure) throw new Error('Synthetic restore failure');
                        return { ok: true, restore: { name: `${type}-selected.json`, backup, templatesRestored: !latest,
                            ...(type === 'docker' ? { dockerOrderSync: latest ? 'queued' : 'failed' } : {}) } };
                    },
                    refreshType: async value => calls.push(`refresh:${value}`),
                    refreshBackups: async value => calls.push(`backups:${value}`),
                    refreshTemplates: async value => calls.push(`templates:${value}`),
                    offerUndoAction: async (value, returned) => calls.push(`undo:${value}:${returned.name}`),
                    offerRecoveryDockerOrderRetry: async status => { if (status) calls.push(`native:${status}`); },
                    showError: (_title, error) => errors.push(error.message),
                    openImportApplyProgressDialog: () => calls.push('progress-open'),
                    closeImportApplyProgressDialog: () => calls.push('progress-close'),
                    updateImportApplyProgressDialog() {}, setTimeout: handler => handler()
                });
                const code = [extract(settings, 'describeBackupRestore'), extract(settings, 'refreshRestoredConfiguration'),
                    extract(settings, 'showCommittedRestoreWarning'),
                    extract(settings, 'restoreBackupByName'), extract(diagnostics, 'restoreLatest'),
                    extract(settings, latest ? 'restoreLatestBackup' : 'restoreBackupEntry')].join('\n');
                await vm.runInContext(`${code}\n${latest ? 'restoreLatestBackup' : 'restoreBackupEntry'}('${type}', '${type}-selected.json');`, context);
                assert.deepEqual(calls, latest ? ['flush:' + type] : [], 'only existing preference saves can finish before review');
                await confirmation(false);
                assert.deepEqual(calls, latest ? ['flush:' + type] : [], 'cancel must not restore');
                latestName = `${type}-newer.json`;
                latestHash = 'b'.repeat(64);
                reviewedEntry.reviewHash = latestHash;
                await confirmation(true);
                const requests = calls.filter(value => typeof value === 'object');
                assert.ok(calls.indexOf(`flush:${type}`) < calls.findIndex(value => typeof value === 'object'));
                assert.equal(requests.length, 1);
                assert.equal(requests[0].type, type);
                assert.equal(requests[0].destinationHash, 'd'.repeat(64));
                assert.equal(requests[0].action, latest ? 'restore_latest' : 'restore');
                if (latest) {
                    assert.equal(requests[0].expectedName, `${type}-selected.json`);
                    assert.equal(requests[0].reviewHash, 'a'.repeat(64));
                } else {
                    assert.equal(requests[0].name, `${type}-selected.json`);
                    assert.equal(requests[0].createSafetyBackup, true);
                    assert.equal(requests[0].reviewHash, 'a'.repeat(64));
                }
                assert.equal(calls.includes(`undo:${type}:${backup.name}`), !failure);
                assert.equal(calls.includes(`refresh:${type}`), !failure);
                assert.equal(calls.includes(`templates:${type}`), !failure && !latest);
                assert.equal(calls.includes(`native:${latest ? 'queued' : 'failed'}`), !failure && type === 'docker');
                assert.deepEqual(errors, failure ? ['Synthetic restore failure'] : []);
                if (latest) assert.equal(calls.at(-1) === 'progress-close' || calls.includes('progress-close'), true);
            });
        }
    }
}

for (const [handler, server, failure] of [
    ['restoreBackupEntry', 'restoreBackupByName', 'rejected'],
    ['restoreLatestBackup', 'restoreLatest', 'degraded'],
    ['undoLatestChange', 'restoreLatestUndo', 'false']
]) {
    test(handler + ' reports committed data even if refresh is ' + failure + ' and discloses replaced templates', async () => {
        const target = { name: 'fixture', count: 2, templateCount: 0, reviewHash: 'a'.repeat(64) };
        const warnings = [], errors = [], calls = [];
        let confirmation, progress = false;
        const context = vm.createContext({
            surfaceT: (_key, fallback) => fallback, normalizeManagedType: value => value,
            formatTimestamp: () => 'reviewed', isSettingsConfigurationUnavailable: () => false, diagnosticsPrefsCoordinator: null,
            ensureRuntimeConflictActionAllowed: () => true, backupsByType: { vm: [target] },
            apiGetJson: async () => ({ ok: true, target }), fetchBackups: async () => ({ backups: [target] }),
            reviewBackupRestore: (type, backup, latest, apply) => {
                assert.equal(latest, handler === 'restoreLatestBackup');
                assert.match(context.describe(type, backup), /Replace · VM templates · 0/);
                confirmation = confirmed => confirmed && apply('d'.repeat(64), []);
            },
            swal: (options, submit) => {
                assert.match(options.text, /Replace · VM templates · 0/);
                confirmation = submit;
            },
            window: { FolderViewPlusUI: { alert: options => warnings.push(options) } },
            withAdvancedOperationLock: (_type, _scope, _label, action) => action(),
            [server]: async (...args) => {
                calls.push(args);
                return { name: target.name, templatesRestored: true, backup: { name: 'checkpoint.json' } };
            },
            openImportApplyProgressDialog: () => { progress = true; },
            closeImportApplyProgressDialog: () => { progress = false; },
            updateImportApplyProgressDialog() {},
            refreshType: async () => ({ hasErrors: failure === 'degraded' }),
            refreshBackups: async () => { if (failure === 'rejected') throw new Error('Offline'); },
            refreshTemplates: async () => failure !== 'false', refreshChangeHistory: async () => true,
            showError: (...args) => errors.push(args)
        });
        const code = ['describeBackupRestore', 'refreshRestoredConfiguration', 'showCommittedRestoreWarning', handler]
            .map(name => extract(settings, name)).join('\n');
        await vm.runInContext(code + '\nthis.describe = describeBackupRestore;\n' + handler + "('vm', 'fixture')", context);
        await confirmation(true);
        assert.equal(progress, false);
        assert.equal(calls.length, 1);
        assert.deepEqual(errors, []);
        assert.equal(warnings.length, 1);
        assert.equal(warnings[0].tone, 'warning');
        assert.match(warnings[0].message, /saved.*Refresh.*\ncheckpoint.json/);
    });
}

test('Recovery checkpoint picker requires explicit selection and reviews the matching native migration scope', async () => {
    const node = () => ({
        events: {}, children: [], value: '', addEventListener(name, handler) { this.events[name] = handler; },
        appendChild(child) { this.children.push(child); }, replaceChildren() { this.children = []; this.value = ''; }
    });
    const select = node(), refresh = node(), restore = node(), status = node(), panel = node();
    panel.querySelector = key => ({ select, '[data-checkpoint-refresh]': refresh,
        '[data-checkpoint-restore]': restore, '[data-checkpoint-status]': status })[key];
    const newest = { name: 'fixture-checkpoint.json', reason: 'before-folderview3-migration', reviewHash: 'b'.repeat(64),
        dockerCount: 0, vmCount: 1, dockerPrefs: true, vmPrefs: false, themeWorkspace: true, nativeDockerAutostart: true };
    const requests = [], warnings = [];
    const globalRollbackApi = async (action, fields) => {
        requests.push([action, fields]);
        if (action === 'rollback_list') return [newest];
        return { name: newest.name, undoSnapshot: 'safe-checkpoint' };
    };
    const support = actions.createSupportActions({
        globalRollbackApi,
        ui: { confirm: options => {
            assert.match(options.message, /Docker · Folders · 0 · Preferences/);
            assert.match(options.message, /VM · Folders · 1\n/);
            assert.match(options.message, /Theme Workspace/);
            assert.match(options.message, /autostart enablement and waits/);
            newest.reviewHash = 'c'.repeat(64);
            return true;
        }, alert: options => warnings.push(options) },
        refreshAll: async () => ({ degradedReasons: ['offline'] }),
        showError: (_title, error) => { throw error; }
    });
    const api = workspaces.createApi({ $: () => ({ length: 0 }), globalRollbackApi,
        rollbackLatestCheckpoint: support.rollbackLatestCheckpoint,
        document: { getElementById: () => panel, createElement: node, querySelectorAll: () => [] } });
    api.syncRecoveryWorkspaceUi();
    assert.equal(requests.length, 0);
    panel.open = true;
    await panel.events.toggle();
    assert.equal(restore.disabled, true);
    assert.match(select.children[1].textContent, /FolderView3/);
    select.value = newest.name;
    select.events.change();
    assert.equal(restore.disabled, false);
    await restore.events.click();
    assert.deepEqual(requests[1], ['rollback_restore_named', { name: newest.name, reviewHash: 'b'.repeat(64) }]);
    assert.equal(warnings[0].tone, 'warning');
    assert.match(warnings[0].message, /safe-checkpoint.*\n.*saved.*Refresh/);
});

test('backup endpoint forwards restore review data and keeps fault hooks server-owned', () => {
    const source = fs.readFileSync(`${root}/server/backup.php`, 'utf8');
    assert.match(source, /'createSafetyBackup' => normalizeBool\(\$_POST\['createSafetyBackup'\] \?\? false\)/);
    assert.match(source, /\$options\['reviewHash'\] = is_string\(\$_POST\['reviewHash'\]\)/);
    assert.doesNotMatch(source, /\$_POST\['(?:afterStage|prune)'\]/);
});

test('pending preference save failure prevents all restore request variants', async () => {
    for (const name of ['restoreBackupByName', 'restoreLatest', 'restoreLatestUndo']) {
        let requests = 0;
        const context = vm.createContext({
            normalizeManagedType: value => value, assertRuntimeConflictActionAllowed() {},
            isSettingsConfigurationUnavailable: () => false,
            diagnosticsPrefsCoordinator: { flush: async () => { throw new Error('Pending save failed'); } },
            apiPostJson: async () => { requests++; }
        });
        const source = name === 'restoreBackupByName' ? settings : diagnostics;
        const run = vm.runInContext(`${extract(source, name)}\n() => ${name}('docker', 'docker-selected.json');`, context);
        await assert.rejects(run(), /Pending save failed/);
        assert.equal(requests, 0, name);
    }
});

test('Recovery environment import reports native apply separately from committed settings', async () => {
    for (const [status, refreshFails] of [['queued', false], ['failed', true], ['unmanaged', false]]) {
        const calls = [];
        let confirmImport;
        const api = workspaces.createApi({
            $: () => ({ length: 0 }),
            window: { setTimeout: callback => callback() },
            selectJsonFile: async () => ({ text: '{}', name: 'fixture.json' }),
            flushRecoveryPreferenceSaves: async () => calls.push('drain'),
            swal: (options, handler) => {
                if (handler) confirmImport = handler;
                else calls.push(['dialog', options.type]);
            },
            apiPostJson: async (_url, request) => {
                calls.push(request.action);
                if (request.action === 'preview') return environmentPreview({
                    docker: { folderCount: 1 }, vm: { folderCount: 1 }, themeWorkspace: { managedThemeCount: 0 }
                });
                return { import: { verified: true, summary: {}, dockerOrderSync: status, rollback: { name: 'fixture-checkpoint' } } };
            },
            refreshType: async type => ({ hasErrors: refreshFails && type === 'docker' }),
            offerRecoveryDockerOrderRetry: async (outcome, context) => calls.push(['native', outcome, context.text]),
            showError: (_title, error) => { throw error; }
        });
        await api.importEnvironmentSnapshot();
        await confirmImport(true);
        assert.deepEqual(calls.slice(0, 4), ['drain', 'preview', 'drain', 'apply']);
        if (status === 'unmanaged') assert.deepEqual(calls.slice(4), [['dialog', 'success']]);
        else {
            assert.equal(calls.length, 5);
            assert.deepEqual(calls[4].slice(0, 2), ['native', status]);
            assert.match(calls[4][2], refreshFails ? /folders were saved.*Refresh/ : /fixture-checkpoint/);
        }
    }
});
