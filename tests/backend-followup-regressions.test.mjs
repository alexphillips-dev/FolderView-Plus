import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const run = (...args) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-backend-followup-'));
    try {
        return JSON.parse(execFileSync('php', [path.resolve('tests/fixtures/backend-followup-regressions.php'), server, root, ...args], {
            encoding: 'utf8', timeout: 30000
        }));
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
};

test('same-second backups remain distinct, ordered newest first and safely pruned', () => {
    const result = run('backup');
    assert.equal(result.unique, 12);
    assert.deepEqual(result.firstFolders, ['fixture-0']);
    assert.equal(result.latest, result.expectedLatest);
    assert.deepEqual(result.remaining, result.expectedRemaining);
    assert.equal(result.pruned, 10);
    assert.equal(result.locked, true);
    assert.equal(result.recentBeforeDelete, result.expectedRecent);
    assert.equal(result.recentAfterDelete, result.expectedRecent);
    assert.equal(result.coalesced.name, result.expectedRecent);
    assert.equal(result.coalesced.coalesced, true);
});

for (const mode of ['symlink', 'mirror']) for (const fault of ['', 'metadata', ...(mode === 'mirror' ? ['mirror'] : [])]) {
    test(`${mode} replacement upload ${fault ? `restores ${fault} failure and retries` : 'updates equal-size public bytes'}`, () => {
        const result = run('upload', mode, fault);
        if (fault) {
            assert.notEqual(result.error, '');
            assert.equal(result.restored, true);
        } else assert.equal(result.error, '');
        assert.equal(result.replaced, true);
        assert.equal(result.persistentNew, true);
        assert.equal(result.publicNew, true);
        assert.equal(result.metadataHash, result.expectedHash);
    });
}

test('multilingual profile names, collision suffixes and members survive byte limits and reload', () => {
    const result = run('profiles');
    assert.equal(result.profiles.length, 12);
    assert.equal(new Set(result.profiles.map(row => row.name)).size, 12);
    for (const row of result.profiles) {
        assert.ok(Buffer.byteLength(row.name) <= 80);
        assert.ok(Buffer.byteLength(row.containers[0]) <= 160);
        assert.doesNotMatch(row.name, /\uFFFD/);
        assert.doesNotMatch(row.containers[0], /\uFFFD/);
    }
    assert.deepEqual(result.reloaded, result.profiles);
    assert.equal(result.stable, true);
});

test('legacy icons are adopted once, then restored persistent bytes drive the mirror', () => {
    assert.deepEqual(run('icon-authority'), {
        first: 1, second: 0, mode: 'mirror', ready: true, persistentWins: true,
        legacyAdopted: true, legacyPruned: true, equalSizeRepaired: true
    });
});

test('theme CSS removal failure rolls back stored and generated files and supports retry', () => {
    assert.deepEqual(run('theme-removal'), { rejected: true, restored: true, removed: true, workspaceReset: true });
});

test('theme bootstrap contains a blocked cleanup and repairs only changed assets', () => {
    assert.deepEqual(run('theme-bootstrap'), {
        unchanged: true, issues: ['Generated Appearance styles could not be refreshed.'], recovered: true,
        steadyStateWrites: 0, repairWrites: ['fvplus-managed.theme.docker.css'], repairedBytes: true
    });
});

test('template mutations preserve dates on reads and report native sync outcomes after folder save', () => {
    const result = run('templates');
    assert.equal(result.stable, true);
    assert.equal(result.persisted, true);
    assert.deepEqual(result.outcomes, ['failed', 'queued', 'synced', 'unmanaged', 'failed']);
    assert.equal(result.created, '2022-01-01T00:00:00+00:00');
    assert.equal(result.templateUpdated, '2023-01-01T00:00:00+00:00');
    assert.equal(result.targetRegex, '^new');
    assert.ok(result.targetUpdated > result.templateUpdated);
    assert.equal(result.unchangedTimestamp, true);
});

test('bulk runtime waiting leaves the configuration lock free and serializes same-type action dispatch', () => {
    assert.deepEqual(run('runtime-lock'), {
        type: 'docker', action: 'stop', items: ['sample'], folderId: 'fixture',
        independentConfig: true, sameActionSerialized: true, released: true, busyRejected: true
    });
});

test('native Docker and VM user preferences retain exact saved names ahead of unsaved rows', () => {
    const expected = ['1', '01', 'late', 'true', 'unranked-b', 'unranked-a'];
    assert.deepEqual(run('native-order'), [expected, expected]);
});

test('bulk action checks fresh native state and rejects a replaced or renamed target', () => {
    assert.deepEqual(run('runtime-target'), {
        dockerState: 'paused', vmState: 'started', dockerReplacement: null, vmReplacement: null, renamedDocker: null
    });
});

test('Settings sends a committed template result to the Startup retry handler and the backup to Undo', async () => {
    const settings = fs.readFileSync(path.join(server, '../scripts/folderviewplus.js'), 'utf8');
    const start = settings.indexOf('const applyTemplateToFolder = ');
    const end = settings.indexOf('const deleteTemplateEntry = ', start);
    let action;
    let revision = 3;
    const calls = [];
    const apply = vm.runInNewContext(settings.slice(start, end) + 'applyTemplateToFolder', {
        $: () => ({ val: () => 'destination' }),
        ensureRuntimeConflictActionAllowed: () => true,
        getFolderMap: () => ({ destination: { name: 'Folder' } }),
        readFolderConfigurationRevision: () => revision,
        swal: (options, confirm) => {
            assert.match(options.text, /\nFolder$/);
            assert.equal(options.html, false);
            revision++;
            action = confirm(true);
        },
        surfaceT: (_key, fallback) => fallback,
        withAdvancedOperationLock: async (_type, _section, _label, callback) => callback(),
        applyTemplate: async (...args) => {
            assert.deepEqual(args, ['docker', 'template', 'destination', 3]);
            calls.push('apply');
            return { dockerOrderSync: 'failed', backup: 'snapshot' };
        },
        refreshType: async () => {},
        refreshBackups: async () => {},
        folderNameForId: () => 'Folder',
        showActionSummaryToast: () => { calls.push('saved'); },
        offerRecoveryDockerOrderRetry: async status => { calls.push(status); },
        offerUndoAction: async (_type, backup) => { calls.push(backup); },
        showError: (_title, error) => { throw error; }
    });
    apply('docker', 'template', 'template-destination');
    await action;
    assert.deepEqual(calls, ['apply', 'saved', 'failed', 'snapshot']);
});
