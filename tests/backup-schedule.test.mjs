import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createBackupScheduleFixture as setup, runBackupScheduleFixture as run } from './helpers/backup-schedule-fixture.mjs';
const require = createRequire(import.meta.url);
const detail = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.activity-detail.js');
const viewModel = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view-model.js');
test('restore fixture isolates an inherited native autostart path', () => {
    const ambient = setup();
    const previous = process.env.FVPLUS_TEST_DOCKER_AUTOSTART_FILE;
    let fixture;
    try {
        const inherited = path.join(ambient.root, 'host', 'not-a-file');
        fs.mkdirSync(inherited);
        process.env.FVPLUS_TEST_DOCKER_AUTOSTART_FILE = inherited;
        fixture = setup();
        const native = path.join(fixture.root, 'config', 'native-autostart');
        fs.writeFileSync(native, 'fixture-native 5\n');
        const result = fixture.run({ type: 'docker', scenario: 'restore' });
        assert.equal(result.manual.skipped, false);
        assert.equal(fs.readFileSync(native, 'utf8'), 'fixture-native 5\n');
        assert.ok(fs.statSync(inherited).isDirectory());
    } finally {
        if (previous === undefined) delete process.env.FVPLUS_TEST_DOCKER_AUTOSTART_FILE;
        else process.env.FVPLUS_TEST_DOCKER_AUTOSTART_FILE = previous;
        fixture?.close(); ambient.close();
    }
});
for (const type of ['docker', 'vm']) {
    test(`${type}: unchanged hourly checks preserve USB files, retention and revisions while logging skips`, () => {
        const result = run(type, 'unchanged');
        assert.deepEqual(result.after, result.before);
        assert.deepEqual(result.afterImmediate, result.first, 'five-minute cron polling must not write state or duplicate log entries before the interval');
        assert.equal(result.backups.length, 1);
        assert.equal(result.state.events.length, 2);
        assert.equal(result.schedule.intervalHours, 1);
        assert.equal(result.schedule.lastStatus, 'skipped');
        assert.equal(result.schedule.skipReason, 'unchanged-config');
        assert.equal(result.health.state, 'ready');
        assert.equal(result.health.unchanged, true);
        assert.equal(result.stoppedHealth.state, 'overdue');
        const card = viewModel.decorateIntegrityCard({ key: 'backup_readiness', status: 'healthy', states: { [type]: result.health } }, {},
            (_key, fallback, ...params) => fallback.replace(/\$(\d+)/g, (token, index) => String(params[Number(index) - 1] ?? token)));
        assert.match(card.detail, /Last check found no changes.*Backup age: 48 h/);
        const row = result.events.find(row => row.action === 'backup_schedule_run');
        assert.equal(row.status, 'skipped');
        assert.match(detail.buildActivityEventDetail(row), /Folders and preferences match.*No duplicate file.*backups were kept.*every 1 h.*memory.*restart/);
        assert.match(result.timeline.find(row => row.action === 'backup_schedule_run').summary, /skipReason=unchanged-config/);
        assert.doesNotMatch(JSON.stringify(result.state.events), /Private fixture folder|second|\/boot|fingerprint/i);
    });
    for (const scenario of ['folders', 'prefs', 'order']) test(`${type}: ${scenario} changes create one backup and the following due check skips`, () => {
        const result = run(type, scenario);
        assert.equal(result.first.types[type].lastStatus, 'ok');
        assert.equal(result.backups.length, 2);
        assert.equal(result.schedule.skipReason, 'unchanged-config');
        assert.equal(result.state.events.length, 2);
    });
    for (const scenario of ['missing', 'corrupt', 'wrong-type', 'schema', 'partial', 'missing-after-skip']) test(`${type}: ${scenario} baseline creates a replacement backup`, () => {
        const result = run(type, scenario);
        assert.equal(result.schedule.lastStatus, 'ok');
        assert.ok(result.backups.some(row => row.reason === 'scheduled'));
    });
    test(`${type}: scheduled dedup uses the newest usable checkpoint and retains a malformed history entry`, () => {
        const unchanged = run(type, 'corrupt-newest');
        assert.equal(unchanged.schedule.skipReason, 'unchanged-config');
        assert.equal(unchanged.backups[0].name, `${type}-latest-damaged.json`);
        assert.equal(unchanged.backups[0].count, null);
        assert.deepEqual(unchanged.after, unchanged.before);
        const changed = run(type, 'corrupt-newest-changed');
        assert.equal(changed.schedule.lastStatus, 'ok');
        assert.equal(changed.backups.filter(row => row.reason === 'scheduled').length, 1);
    });
    test(`${type}: bookkeeping alone does not create a duplicate`, () => {
        const result = run(type, 'bookkeeping');
        assert.equal(result.schedule.skipReason, 'unchanged-config');
        assert.deepEqual(result.after, result.before);
    });
    test(`${type}: empty maps preserve old backups and explain the skipped status`, () => {
        const result = run(type, 'empty');
        assert.equal(result.schedule.lastStatus, 'skipped');
        assert.equal(result.schedule.skipReason, 'empty-folder-map');
        assert.equal(result.backups.length, 1);
        assert.deepEqual(result.after, result.before);
        assert.match(detail.buildActivityEventDetail(result.state.events[0]), /No folders.*No backup file.*backups were kept/);
    });
    test(`${type}: disabled schedules do not run or log checks`, () => {
        const result = run(type, 'disabled');
        assert.deepEqual(result.state, { types: [], events: [] });
        assert.deepEqual(result.after, result.before);
    });
    for (const scenario of ['restart', 'future', 'interval-change']) test(`${type}: ${scenario} allows a fresh check and saves actual schedule changes`, () => {
        const result = run(type, scenario);
        assert.equal(result.schedule.lastStatus, scenario === 'interval-change' ? 'ok' : 'skipped');
        assert.equal(result.backups.length, scenario === 'interval-change' ? 2 : 1);
        assert.equal(result.schedule.intervalHours, scenario === 'interval-change' ? 2 : 1);
    });
    for (const scenario of ['manual', 'restore']) test(`${type}: explicit ${scenario} backups still create files`, () => {
        const result = run(type, scenario);
        assert.equal(result.manual.skipped, false);
        assert.ok(result.manual.name);
        assert.ok(result.backups.length >= 2);
    });
    test(`${type}: failed writes do not advance the interval and a retry succeeds`, () => {
        const result = run(type, 'failure');
        assert.match(result.failure, /Injected durable storage failure/);
        assert.deepEqual(result.first, { types: [], events: [] });
        assert.equal(result.schedule.lastStatus, 'ok');
        assert.equal(result.backups.length, 1);
    });
    test(`${type}: concurrent schedule processes create a single due result`, async () => {
        const fixture = setup();
        try {
            fixture.run({ type, scenario: 'seed' });
            const launch = () => new Promise((resolve, reject) => {
                const child = spawn('php', fixture.args({ type, operation: 'run' }), { env: fixture.env });
                let output = '', error = ''; child.stdout.on('data', value => { output += value; }); child.stderr.on('data', value => { error += value; });
                child.on('error', reject); child.on('close', code => code === 0 ? resolve(JSON.parse(output)) : reject(new Error(error)));
            });
            const states = await Promise.all([launch(), launch(), launch()]);
            for (const state of states) assert.equal(state.events.length, 1);
            assert.equal(fs.readdirSync(path.join(fixture.root, 'config', 'backups')).length, 1);
        } finally { fixture.close(); }
    });
    test(`${type}: the actual cron CLI entrypoint uses isolated configuration and returns the skip outcome`, () => {
        const fixture = setup();
        try {
            fixture.run({ type, scenario: 'seed' });
            const runner = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/scheduled_backup.php');
            const result = JSON.parse(execFileSync('php', [runner, type], { env: fixture.env, encoding: 'utf8', timeout: 15000 }));
            assert.equal(result.ok, true);
            assert.equal(result.schedules[type].skipReason, 'unchanged-config');
            assert.equal(result.schedules[type].lastStatus, 'skipped');
            assert.equal(fs.readdirSync(path.join(fixture.root, 'config', 'backups')).length, 1);
        } finally { fixture.close(); }
    });
}
test('Docker and VM cron processes preserve both schedules in their shared RAM state', async () => {
    const fixture = setup();
    try {
        for (const type of ['docker', 'vm']) fixture.run({ type, scenario: 'seed' });
        await Promise.all(['docker', 'vm'].map(type => new Promise((resolve, reject) => {
            const child = spawn('php', fixture.args({ type, operation: 'run' }), { env: fixture.env });
            let error = ''; child.stdout.resume(); child.stderr.on('data', value => { error += value; });
            child.on('error', reject); child.on('close', code => code === 0 ? resolve() : reject(new Error(error)));
        })));
        const state = JSON.parse(fs.readFileSync(path.join(fixture.root, 'source', '.backup-schedule-state.json'), 'utf8'));
        assert.deepEqual(Object.keys(state.types).sort(), ['docker', 'vm']);
        assert.deepEqual(state.events.map(row => row.type).sort(), ['docker', 'vm']);
        assert.equal(fs.readdirSync(path.join(fixture.root, 'config', 'backups')).length, 2);
    } finally { fixture.close(); }
});
test('the unfiltered cron run backs up VM even when Docker configuration is unreadable', () => {
    const fixture = setup();
    try {
        fixture.run({ type: 'docker', scenario: 'seed' });
        const { baseline } = fixture.run({ type: 'vm', scenario: 'seed' });
        const config = path.join(fixture.root, 'config');
        const backups = path.join(config, 'backups');
        fs.unlinkSync(path.join(backups, baseline));
        const dockerPrefs = path.join(config, 'docker.prefs.json');
        fs.unlinkSync(dockerPrefs);
        fs.unlinkSync(dockerPrefs + '.lastgood');
        fs.mkdirSync(dockerPrefs);

        const runner = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/scheduled_backup.php');
        const execution = spawnSync('php', [runner], { env: fixture.env, encoding: 'utf8', timeout: 15000 });
        assert.ifError(execution.error);
        assert.equal(execution.status, 1);
        const report = JSON.parse(execution.stdout);
        assert.equal(report.ok, false);
        assert.deepEqual(report.failedTypes, ['docker']);
        assert.equal(report.schedules.docker, undefined);
        assert.equal(report.schedules.vm.lastStatus, 'ok');
        assert.ok(fs.readdirSync(backups).some(name => /^vm-.*-scheduled.*\.json$/.test(name)));
        assert.ok(fs.statSync(dockerPrefs).isDirectory());
        assert.ok(!execution.stdout.includes(fixture.root), 'cron errors must omit private paths');
    } finally { fixture.close(); }
});
test('RAM check history stays bounded without rewriting persistent diagnostic history', () => {
    const fixture = setup();
    try {
        fixture.run({ type: 'docker', scenario: 'seed' });
        const history = path.join(fixture.root, 'config', 'diagnostics.history.json');
        const before = fs.readFileSync(history);
        fs.writeFileSync(path.join(fixture.root, 'source', '.backup-schedule-state.json'), JSON.stringify({ types: {},
            events: Array.from({ length: 250 }, (_, index) => ({ id: `old${index}`, timestamp: '2020-01-01T00:00:00Z', action: 'backup_schedule_run' })) }));
        const state = fixture.run({ type: 'docker', operation: 'run' });
        assert.equal(state.events.length, 250);
        assert.equal(state.events[0].id, 'old1');
        assert.equal(state.events.at(-1).status, 'skipped');
        assert.deepEqual(fs.readFileSync(history), before);
    } finally { fixture.close(); }
});
test('a fresh install exposes empty-configuration skips before any persistent history exists', () => {
    const fixture = setup();
    try {
        const runner = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/scheduled_backup.php');
        const result = JSON.parse(execFileSync('php', [runner, 'docker'], { env: fixture.env, encoding: 'utf8', timeout: 15000 }));
        assert.equal(result.schedules.docker.skipReason, 'empty-folder-map');
        assert.equal(fs.existsSync(path.join(fixture.root, 'config', 'diagnostics.history.json')), false);
        const events = fixture.run({ type: 'docker', operation: 'history' });
        assert.equal(events.length, 1);
        assert.equal(events[0].status, 'skipped');
        assert.equal(events[0].details.skipReason, 'empty-folder-map');
    } finally { fixture.close(); }
});

test('a paused save holds the shared installation lock across nested writes and releases it on exceptions', { skip: process.platform !== 'linux' }, async () => {
    const fixture = setup();
    const core = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
    const installLock = path.join(fixture.root, 'install.lock');
    const writer = spawn('php', ['-r', `
        $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
        require $argv[1];
        try {
            withConfigMutationLock(function () {
                withConfigMutationLock(function () { readConfigMetadata('docker'); });
                echo "paused\\n"; fflush(STDOUT); fgets(STDIN);
                writeJsonObjectAtomic(getenv('FVPLUS_TEST_CONFIG_DIR') . '/fixture.json', ['saved' => true]);
                throw new RuntimeException('fixture');
            });
        } catch (RuntimeException $e) { if ($e->getMessage() !== 'fixture') throw $e; }
        $handle = fopen($argv[2], 'c');
        exit(flock($handle, LOCK_EX | LOCK_NB) ? 0 : 1);
    `, core, installLock], { env: fixture.env });
    const done = new Promise(resolve => writer.once('close', resolve));
    try {
        await new Promise((resolve, reject) => {
            writer.stdout.once('data', resolve);
            writer.once('error', reject);
            writer.once('close', () => reject(new Error('Save exited before the pause.')));
        });
        assert.equal(spawnSync('flock', ['-n', installLock, 'true']).status, 1);
        assert.equal(spawnSync('flock', ['-s', '-n', installLock, 'true']).status, 0);
        writer.stdin.end();
        assert.equal(await done, 0);
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(fixture.root, 'config/fixture.json'))), { saved: true });
        const refused = spawnSync('flock', ['-n', installLock, 'php', '-r', `
            $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
            require $argv[1];
            ensureConfiguredRequestTokenFile();
            if (file_exists(getOptionalRequestTokenPath())) exit(2);
            try { acquireConfigMutationLock(); } catch (FVPlusStorageException $e) { exit(0); }
            exit(1);
        `, core], { env: fixture.env });
        assert.equal(refused.status, 0, String(refused.stderr));
        fs.renameSync(fixture.env.FVPLUS_TEST_CONFIG_DIR, path.join(fixture.root, 'removed'));
        execFileSync('php', ['-r', `
            $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
            require $argv[1];
            ensureConfiguredRequestTokenFile();
        `, core], { env: fixture.env });
        assert.equal(fs.existsSync(fixture.env.FVPLUS_TEST_CONFIG_DIR), false);
    } finally {
        writer.stdin.end();
        await done;
        fixture.close();
    }
});

test('the cron run holds the install lock over both types and a removed installation cannot recreate config', { skip: process.platform === 'win32' }, async () => {
    const fixture = setup();
    const config = path.join(fixture.root, 'config');
    const installLock = path.join(fixture.root, 'install.lock');
    const runner = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/scheduled_backup.php');
    const webEndpoint = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/backup.php');
    const lockHolder = '$lock = fopen($argv[1], "c"); flock($lock, LOCK_EX); echo "locked\\n"; fflush(STDOUT); fgets(STDIN);';
    const hold = async lockPath => {
        const child = spawn('php', ['-r', lockHolder, lockPath]);
        const done = new Promise(resolve => child.once('close', resolve));
        await new Promise((resolve, reject) => {
            child.stdout.once('data', resolve);
            child.once('error', reject);
            child.once('close', () => reject(new Error('Lock holder closed before readiness.')));
        });
        return async () => { child.stdin.end(); assert.equal(await done, 0); };
    };
    let release = async () => {};
    try {
        release = await hold(path.join(config, '.config-mutation.lock'));
        // The runner reads its version after acquiring the shared lifecycle lock.
        // Wait at that read so the test's exclusive probe cannot win admission.
        const version = path.join(config, 'version');
        const saved = path.join(fixture.root, 'installed-version');
        fs.renameSync(version, saved);
        execFileSync('mkfifo', [version]);
        const cron = spawn('php', [runner], { env: fixture.env });
        let output = '';
        cron.stdout.on('data', data => { output += data; });
        const complete = new Promise(resolve => cron.once('close', resolve));
        const tryRemove = () => spawnSync('php', ['-r', 'exit(flock(fopen($argv[1], "c"), LOCK_EX | LOCK_NB) ? 0 : 1);', installLock]).status;
        let removalStatus, writer;
        try {
            for (let attempt = 0; attempt < 250 && cron.exitCode === null; attempt++) {
                try {
                    writer = fs.openSync(version, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK);
                    break;
                } catch (error) {
                    if (error.code !== 'ENXIO') throw error;
                    await new Promise(resolve => setTimeout(resolve, 20));
                }
            }
            assert.ok(Number.isInteger(writer), 'scheduler must reach its installed-version check');
            removalStatus = tryRemove();
        } finally {
            fs.renameSync(saved, version);
            if (writer !== undefined) {
                try { fs.writeFileSync(writer, fs.readFileSync(version)); }
                finally { fs.closeSync(writer); }
            } else if (cron.exitCode === null) cron.kill();
            await release();
            release = async () => {};
        }
        assert.equal(await complete, 0, output);
        assert.equal(removalStatus, 1, 'a running scheduler must block uninstall before reaching either type');
        assert.deepEqual(Object.keys(JSON.parse(output).schedules).sort(), ['docker', 'vm']);

        release = await hold(installLock);
        fs.renameSync(config, path.join(fixture.root, 'removed-config'));
        const launchStaleRunner = () => {
            const run = spawnSync('php', [runner], { env: fixture.env, encoding: 'utf8', timeout: 10000 });
            assert.ifError(run.error);
            assert.equal(run.status, 1);
            assert.equal(JSON.parse(run.stdout).ok, false);
            assert.equal(fs.existsSync(config), false);
            const web = execFileSync('php', ['-r',
                '$_SERVER["REQUEST_METHOD"] = "POST"; $_REQUEST["action"] = "run_schedule"; require $argv[1]; echo "\n", http_response_code();',
                webEndpoint], { env: fixture.env, encoding: 'utf8', timeout: 10000 });
            const [body, status] = web.trim().split('\n');
            assert.equal(status, '503');
            assert.equal(JSON.parse(body).ok, false);
            assert.equal(fs.existsSync(config), false);
        };
        launchStaleRunner();
        await release();
        release = async () => {};
        launchStaleRunner();
    } finally {
        await release();
        fixture.close();
    }
});
