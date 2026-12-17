import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const fixture = path.resolve('tests/fixtures/config-recovery.php');
const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');

const withFixture = (operation) => {
    const temp = fs.realpathSync(os.tmpdir());
    const root = fs.mkdtempSync(path.join(temp, 'fvplus-config-recovery-'));
    const config = path.join(root, 'config');
    for (const dir of [config, path.join(root, 'source'), path.join(root, 'host')]) fs.mkdirSync(dir);
    const invoke = (...args) => spawnSync('php', [fixture, root, server, ...args], { encoding: 'utf8', timeout: 15000 });
    const run = (...args) => {
        const result = invoke(...args);
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stderr || result.stdout);
        return JSON.parse(result.stdout);
    };
    try { return operation({ root, config, invoke, run }); }
    finally {
        const resolved = fs.realpathSync(root);
        assert.equal(path.dirname(resolved), temp);
        assert.match(path.basename(resolved), /^fvplus-config-recovery-/);
        fs.rmSync(resolved, { recursive: true, force: true });
    }
};

test('clean absence initializes configuration and verified mirrors recover corrupt primaries', () => {
    withFixture(({ run }) => assert.deepEqual(run('first-run'), { folders: [], sortMode: 'created' }));
    withFixture(({ config, run }) => {
        run('seed');
        for (const file of ['vm.json', 'vm.prefs.json']) fs.writeFileSync(path.join(config, file), '{malformed');
        const result = run('read');
        assert.deepEqual(result.folders, ['retained']);
        assert.deepEqual(result.prefs.hiddenFolderIds, ['retained']);
        for (const file of ['vm.json', 'vm.prefs.json']) {
            const primary = path.join(config, file);
            assert.deepEqual(fs.readFileSync(primary), fs.readFileSync(`${primary}.lastgood`));
        }
    });
});

test('legacy member maps beyond supported limits cannot overwrite the primary or last-good copy', () => withFixture(({ config, run }) => {
    run('seed');
    const primary = path.join(config, 'vm.json');
    const mirror = primary + '.lastgood';
    const untouched = fs.readFileSync(mirror);
    for (const [key, map] of [
        ['containers', { ['z'.repeat(2049)]: true }],
        ['hidden_preview', Object.fromEntries(Array.from({ length: 5001 }, (_, i) => ['item-' + i, true]))],
        ['hiddenPreviewMembers', { duplicate: true, ' duplicate ': true }],
        ['member_identities', { ['m'.repeat(256)]: {} }]
    ]) {
        const bytes = JSON.stringify({ retained: { name: 'Retained folder', [key]: map } });
        fs.writeFileSync(primary, bytes);
        assert.deepEqual(run('reject', 'folder'), [true, true, true, true], key);
        assert.equal(fs.readFileSync(primary, 'utf8'), bytes);
        assert.deepEqual(fs.readFileSync(mirror), untouched);
    }
    const names = Array.from({ length: 5000 }, (_, i) => i ? 'item-' + i : 'x'.repeat(2048));
    const folder = { name: 'Boundary folder', containers: Object.fromEntries(names.map(name => [name, true])) };
    fs.writeFileSync(primary, JSON.stringify({ retained: folder }));
    assert.deepEqual(run('read').folders, ['retained']);
    assert.deepEqual(JSON.parse(fs.readFileSync(primary, 'utf8')).retained.containers, names);
    assert.deepEqual(fs.readFileSync(mirror), fs.readFileSync(primary));
}));

for (const kind of ['folder', 'prefs']) {
    test(`unrecoverable ${kind} data blocks ordinary readers and writes but permits a reviewed restore`, () => withFixture(({ config, run }) => {
        run('seed');
        const primary = path.join(config, kind === 'folder' ? 'vm.json' : 'vm.prefs.json');
        const mirror = `${primary}.lastgood`;
        const prefsFile = path.join(config, 'vm.prefs.json');
        fs.writeFileSync(primary, '{damaged');
        fs.writeFileSync(mirror, '{also-damaged');
        const prefsBefore = fs.readFileSync(prefsFile);
        assert.deepEqual(run('reject', kind), kind === 'folder' ? [true, true, true, true] : [true, true]);
        assert.equal(fs.readFileSync(primary, 'utf8'), '{damaged');
        assert.equal(fs.readFileSync(mirror, 'utf8'), '{also-damaged');
        assert.deepEqual(fs.readFileSync(prefsFile), prefsBefore);
        const result = run('restore');
        assert.equal(result.result.backup, null);
        assert.deepEqual(result.folders, ['retained']);
        assert.deepEqual(result.prefs.manualOrder, ['retained']);
        assert.deepEqual(result.prefs.hiddenFolderIds, ['retained']);
    }));
}

test('restart restores a configuration payload interrupted before publishing its sidecar', () => withFixture(({ config, run, invoke }) => {
    run('seed');
    const baseline = run('snapshot');
    assert.equal(invoke('exit-before-sidecar').status, 75);
    assert.ok(Object.hasOwn(JSON.parse(fs.readFileSync(path.join(config, 'vm.json'), 'utf8')), 'uncertain'));
    assert.deepEqual(run('snapshot'), baseline);
}));

for (const stage of ['docker-folders', 'vm-prefs', 'theme-workspace', 'external', 'verified']) {
    test(`restart restores an interrupted environment write at ${stage}`, () => withFixture(({ config, run, invoke }) => {
        run('seed');
        const baseline = run('snapshot');
        const result = invoke('exit', stage);
        assert.equal(result.status, 75, result.stderr);
        const journal = path.join(config, '.config-transaction.json');
        assert.equal(fs.existsSync(journal), true);
        if (process.platform !== 'win32') assert.equal(fs.statSync(journal).mode & 0o777, 0o600);
        assert.deepEqual(run('snapshot'), baseline);
        assert.equal(fs.existsSync(journal), false);
        assert.deepEqual(run('snapshot'), baseline);
    }));
}

test('a completed environment write survives the next lock acquisition', () => withFixture(({ config, run }) => {
    run('seed');
    assert.equal(run('exit', 'commit').committed, true);
    assert.equal(fs.existsSync(path.join(config, '.config-transaction.json')), false);
    const configAfter = run('read');
    assert.deepEqual(configAfter.folders, ['new']);
    assert.equal(configAfter.prefs.sortMode, 'name_desc');
}));

test('restart preserves native Docker changes that superseded the interrupted write', () => withFixture(({ config, run, invoke }) => {
    run('seed');
    const baseline = run('snapshot');
    assert.equal(invoke('exit', 'external').status, 75);
    const native = path.join(config, 'native-autostart');
    fs.writeFileSync(native, 'fixture-peer 12\n');
    const recovered = run('snapshot');
    assert.equal(fs.readFileSync(native, 'utf8'), 'fixture-peer 12\n');
    assert.deepEqual({ ...recovered, 'native-autostart': baseline['native-autostart'] }, baseline);
}));

test('restart preserves mode-only peer edits after a tracked native replacement', { skip: process.platform === 'win32' }, () => withFixture(({ config, run, invoke }) => {
    run('seed');
    const native = path.join(config, 'native-autostart');
    fs.chmodSync(native, 0o644);
    const baseline = run('snapshot');
    assert.equal(invoke('exit', 'external').status, 75);
    assert.equal(fs.statSync(native).mode & 0o777, 0o644);
    fs.chmodSync(native, 0o600);
    const expected = { exists: true, mode: 0o600, bytes: Buffer.from('fixture-new 20\n').toString('base64') };
    assert.deepEqual(run('snapshot'), { ...baseline, 'native-autostart': expected });
}));

test('restart recognizes a legacy native replacement interrupted before its mode is restored', { skip: process.platform === 'win32' }, () => withFixture(({ config, run, invoke }) => {
    run('seed');
    const native = path.join(config, 'native-autostart');
    fs.chmodSync(native, 0o644);
    const baseline = run('snapshot');
    assert.equal(invoke('exit', 'external-private-mode').status, 75);
    assert.equal(fs.statSync(native).mode & 0o777, 0o600);
    assert.deepEqual(run('snapshot'), baseline);
}));

test('the actual dispatched migration detect and preview read empty isolated destinations without writing', () => withFixture(({ root, config, run }) => {
    assert.equal(run('detect').ok, true);
    const report = run('preview');
    assert.equal(report.ok, true);
    assert.match(report.report.source.digest, /^[a-f0-9]{64}$/);
    assert.deepEqual(fs.readdirSync(config), []);
    assert.deepEqual(fs.readdirSync(path.join(root, 'source')), []);
    const applied = run('apply', report.report.source.digest);
    assert.equal(applied.ok, true, applied.error);
    assert.equal(applied.migration.transaction.verified, true);
}));
