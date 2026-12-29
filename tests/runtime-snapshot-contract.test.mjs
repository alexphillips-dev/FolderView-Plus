import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
const runtimeSnapshotLibPath = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.runtime-snapshot.php';
const runtimeSnapshotEndpointPath = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/runtime_snapshot.php';
const runtimeSnapshotClientPath = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.runtime-snapshot.js';
const runtimeSnapshotLib = read(runtimeSnapshotLibPath);
const runtimeSnapshotEndpoint = read(runtimeSnapshotEndpointPath);
const runtimeSnapshotClient = read(runtimeSnapshotClientPath);
const dockerPageOrderLib = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.docker-page-order.php');
const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');
const dashboardJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js');
const dockerPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.Docker.page');
const vmPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.VMs.page');
const dashboardPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.Dashboard.page');
const settingsPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/FolderViewPlus.page');
const settingsJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.js');
const installSmoke = read('scripts/install_smoke.sh');
const releaseGuard = read('scripts/release_guard.sh');
const runtimeSnapshotPhpEnv = {
    ...process.env,
    FVPLUS_TEST_RUNTIME_SNAPSHOT_LIB: path.join(repoRoot, runtimeSnapshotLibPath)
};
const requireRuntimeSnapshotLibPhp = "require getenv('FVPLUS_TEST_RUNTIME_SNAPSHOT_LIB');";

test('native order ranks exact names before unsaved items even after many duplicate or stale slots', () => {
    const php = requireRuntimeSnapshotLibPhp
        + "function ensureType(string $type): string { return $type; } "
        + "$saved = array_merge(['1', '01'], array_fill(0, 20, 'stale-folder'), ['late']); "
        + "$names = ['01', '1', 'unsaved-b', 'unsaved-a', 'late']; "
        + "$runtime = array_fill_keys($names, ['state' => 'running']); "
        + "echo json_encode([fvplusOrderRuntimeNames($names, $saved), runtimeSnapshotOrderFromEntities('vm', $runtime, $saved)]);";
    const [native, snapshot] = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    assert.deepEqual(native, ['1', '01', 'late', 'unsaved-b', 'unsaved-a']);
    assert.deepEqual(snapshot, ['1', '01', 'late', 'unsaved-a', 'unsaved-b']);
});

test('Docker full and projected state snapshots agree with the actual backend action policy', () => {
    const lib = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
    const policy = lib.slice(lib.indexOf('    function runtimeActionAllowed('), lib.indexOf('    function executeFolderRuntimeAction('));
    const summary = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.diagnostics-summary.php');
    const states = summary.slice(summary.indexOf('function diagnosticsStateKindForDockerItem('), summary.indexOf('    function diagnosticsBuildStateSnapshot('));
    const php = "function ensureType(string $type): string { return $type === 'vm' ? 'vm' : 'docker'; } "
        + requireRuntimeSnapshotLibPhp + policy + states
        + "$full = ['running' => ['info' => ['State' => ['Running' => true, 'Paused' => false]]], 'paused' => ['info' => ['State' => ['Running' => true, 'Paused' => true]]], 'stopped' => ['info' => ['State' => ['Running' => false, 'Paused' => false]]]]; "
        + "$allowed = []; foreach (['start', 'stop', 'pause', 'resume'] as $action) foreach ($full as $name => $item) if (runtimeActionAllowed('docker', $action, diagnosticsStateKindForDockerItem($item))) $allowed[$action][] = $name; "
        + "echo json_encode(['full' => $full, 'state' => runtimeSnapshotStateProjection('docker', $full), 'allowed' => $allowed]);";
    const response = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    const require = createRequire(import.meta.url);
    const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');
    for (const action of ['start', 'stop', 'pause', 'resume']) {
        const base = { type: 'docker', folderId: 'apps', folder: { containers: Object.keys(response.full) }, rules: [], action };
        const full = utils.planFolderRuntimeAction({ ...base, infoByName: response.full });
        const light = utils.planFolderRuntimeAction({ ...base, infoByName: response.state });
        assert.deepEqual(light, full, action);
        assert.deepEqual(light.eligible.map(row => row.name).sort(), response.allowed[action].slice().sort(), action);
    }
});

test('bulk runtime dispatch rejects stale membership and stale eligibility before invoking any command', () => {
    const lib = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
    const implementation = lib.slice(lib.indexOf('    function normalizeRuntimeItemNames('), lib.indexOf('    function getTemplatePath('));
    const summary = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.diagnostics-summary.php');
    const states = summary.slice(summary.indexOf('function diagnosticsStateKindForDockerItem('), summary.indexOf('    function diagnosticsBuildStateSnapshot('));
    const php = `
        class FVPlusConfigConflictException extends RuntimeException {}
        function ensureType($type) { return $type; }
        function readInfo($type, $requireComplete = false) { if ($requireComplete !== ($type === 'docker')) throw new Exception('Unexpected completeness mode'); return $GLOBALS['inventory']; }
        function readRuntimeSnapshotConfig($type) { return ['folders' => ['media' => []], 'prefs' => []]; }
        function fvplusBuildMembershipSnapshot($type, $folders, $rules, $info) {
            return ['byFolder' => ['media' => ['liveMembers' => $GLOBALS['members']]]];
        }
        ${states}
        function fvplusReadRuntimeActionTargetState($type, $name, $identity) {
            return match ($GLOBALS['scenario']) {
                'changed-after-plan' => 'stopped',
                'replaced-after-plan' => null,
                default => $identity === '' ? null : 'started'
            };
        }
        function fvplusRunRuntimeItemAction($type, $action, $name) {
            $GLOBALS['calls'][] = [$type, $action, $name];
            return ['ok' => true, 'exitCode' => 0, 'output' => [$name]];
        }
        ${implementation}
        $results = [];
        foreach (['docker', 'vm'] as $type) foreach (['valid','removed','new-member','already-stopped','missing-folder','replaced-before-plan','missing-identity','changed-after-plan','replaced-after-plan'] as $scenario) {
            $GLOBALS['scenario'] = $scenario;
            $GLOBALS['calls'] = [];
            $GLOBALS['members'] = $scenario === 'removed' ? ['other'] : ($scenario === 'new-member' ? ['original','other'] : ['original']);
            $running = $scenario !== 'already-stopped';
            $GLOBALS['inventory'] = $type === 'docker' ? [
                'original' => ['Id' => str_repeat('a', 64), 'info' => ['State' => ['Running' => $running, 'Paused' => false]]],
                'other' => ['info' => ['State' => ['Running' => true, 'Paused' => true]]]
            ] : ['original' => ['uuid' => '12345678-1234-1234-1234-123456789abc', 'state' => $running ? 'running' : 'shutoff'],
                'other' => ['state' => 'running']];
            $reviewed = $type === 'docker' ? str_repeat('a', 64) : '12345678-1234-1234-1234-123456789abc';
            if ($scenario === 'replaced-before-plan') {
                $GLOBALS['inventory']['original'][$type === 'docker' ? 'Id' : 'uuid'] = $type === 'docker' ? str_repeat('b', 64) : '12345678-1234-1234-1234-123456789def';
            }
            $targets = $scenario === 'missing-identity' ? ['original'] : [['name' => 'original', 'identity' => $reviewed]];
            try {
                $result = executeFolderRuntimeAction($type, 'stop', $targets, $scenario === 'missing-folder' ? 'absent' : 'media');
                $results[] = [$type, $scenario, $result['succeeded'], $GLOBALS['calls'],
                    count($result['skipped']), $result['failed'], $result['results'][0]['output'] ?? []];
            } catch (FVPlusConfigConflictException $error) {
                $results[] = [$type, $scenario, 'stale', $GLOBALS['calls']];
            }
        }
        echo json_encode($results);
    `;
    const results = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8' }));
    for (const [type, scenario, status, calls, skipped, failed, output] of results) {
        if (scenario.endsWith('-after-plan')) {
            assert.equal(status, 0, `${type}/${scenario}`);
            assert.equal(skipped, scenario === 'changed-after-plan' ? 1 : 0);
            assert.equal(failed, scenario === 'replaced-after-plan' ? 1 : 0);
        } else {
            assert.equal(status, scenario === 'valid' ? 1 : 'stale', `${type}/${scenario}`);
        }
        const identity = type === 'docker' ? 'a'.repeat(64) : '12345678-1234-1234-1234-123456789abc';
        assert.deepEqual(calls, scenario === 'valid' ? [[type, 'stop', identity]] : []);
        if (scenario === 'valid') assert.deepEqual(output, ['original']);
    }
});

test('VM folder Resume verifies UUID and native state before choosing Resume or Wake', () => {
    const lib = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
    const implementation = lib.slice(lib.indexOf('    function normalizeRuntimeItemNames('), lib.indexOf('    function getTemplatePath('));
    const runtimeInfo = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.runtime-info.php');
    const readTarget = runtimeInfo.slice(runtimeInfo.indexOf('    function fvplusReadRuntimeActionTargetState('), runtimeInfo.indexOf('    function readUnraidOrder('));
    const requireServerFile = (file) => `require ${JSON.stringify(path.join(repoRoot, path.dirname(runtimeSnapshotLibPath), file).replaceAll('\\', '/'))};`;
    const php = `
        class FVPlusConfigConflictException extends RuntimeException {}
        function ensureType($type) { return $type; }
        function readInfo($type, $requireComplete = false) { return ['sample' => ['uuid' => $GLOBALS['uuid'], 'state' => 'pmsuspended']]; }
        function readRuntimeSnapshotConfig($type) { return ['folders' => ['lab' => []], 'prefs' => []]; }
        function fvplusBuildMembershipSnapshot($type, $folders, $rules, $info) {
            return ['byFolder' => ['lab' => ['liveMembers' => ['sample']]]];
        }
        function fvplusRunProcessProfile($profile, $input) {
            $GLOBALS['arguments'][] = fvplusBuildProcessArguments($profile, $input);
            return ['ok' => true, 'exitCode' => 0, 'output' => []];
        }
        ${readTarget}
        ${requireServerFile('lib.diagnostics-summary.php')}
        ${requireServerFile('lib.process.php')}
        ${implementation}
        $uuid = '12345678-1234-1234-1234-123456789abc';
        $lv = new class {
            public function get_domain_by_name($name) { return $name === 'sample' ? 'fixture' : false; }
            public function domain_get_uuid($domain) { return $GLOBALS['liveUuid']; }
            public function domain_get_info($domain) { return ['state' => $GLOBALS['liveState']]; }
            public function domain_state_translate($state) { return $state; }
        };
        $results = [];
        foreach (['pmsuspended', 'paused', 'unknown', 'same-name replacement'] as $state) {
            $liveUuid = $state === 'same-name replacement' ? '12345678-1234-1234-1234-123456789def' : $uuid;
            $liveState = $state === 'same-name replacement' ? 'paused' : $state;
            $arguments = [];
            $result = executeFolderRuntimeAction('vm', 'resume', [['name' => 'sample', 'identity' => $uuid]], 'lab');
            $results[$state] = [$arguments, $result['succeeded'], count($result['skipped']), $result['failed']];
        }
        echo json_encode($results);
    `;
    const result = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8' }));
    const uuid = '12345678-1234-1234-1234-123456789abc';
    assert.deepEqual(result.pmsuspended, [[['dompmwakeup', uuid]], 1, 0, 0]);
    assert.deepEqual(result.paused, [[['resume', uuid]], 1, 0, 0]);
    assert.deepEqual(result.unknown, [[], 0, 1, 0]);
    assert.deepEqual(result['same-name replacement'], [[], 0, 0, 1]);
});

const loadClientApi = () => {
    const context = {
        window: {
            FolderViewPlusRequest: {
                buildUrl: (url, query) => `${url}?${new URLSearchParams(query).toString()}`
            }
        }
    };
    vm.runInNewContext(runtimeSnapshotClient, context, { filename: 'folderviewplus.runtime-snapshot.js' });
    return context.window.FolderViewPlusRuntimeSnapshot;
};

for (const [type, source, factory] of [['docker', dockerJs, 'buildDockerFolderReq'], ['vm', vmJs, 'buildVmFolderReq']]) {
    const bootstrap = ({ ready = null, legacy = false, failSnapshot = false } = {}) => {
        const requests = [];
        const diagnostics = { createRequest: async (_url, { source }) => {
            requests.push(source);
            const folders = { saved: { name: 'Confirmed' } };
            if (source.startsWith('runtime-snapshot-')) {
                if (failSnapshot) throw new Error('Snapshot unavailable');
                return JSON.stringify({ kind: 'runtime_snapshot', schemaVersion: 1, type, folders,
                    order: [], unraidOrder: [], runtime: {}, metadata: { folderRevision: 9 } });
            }
            return JSON.stringify(source === 'folders' ? folders : {});
        } };
        const context = {
            window: { FolderViewPlusFoundationModules: { editorSave: { ready } } },
            runtimeSnapshotApi: legacy ? null : loadClientApi(), location: {}, appendDockerRequestBundleTrace() {},
            dockerRuntimeInfoModule: { projectSnapshotOrder: snapshot => snapshot },
            isDockerHostUpdateSyncSuspended: () => false, buildDockerRuntimeInfoUrl: () => 'info',
            dockerBootstrapGeneration: 0, vmRuntimeRequestGeneration: 0, vmFullRenderPending: false,
            dockerRuntimeDiagnostics: diagnostics, vmRuntimeDiagnostics: diagnostics,
            dockerRuntimePageDisposed: false, vmRuntimePageDisposed: false
        };
        const block = source.slice(source.indexOf('function ' + factory + '('), source.indexOf('// Prime requests for environments'));
        const build = vm.runInNewContext(block + '\n' + factory, context);
        const read = () => {
            const bundle = build();
            return Promise.all(bundle.render || bundle.requests);
        };
        return { read, requests, dispose: () => { context[type + 'RuntimePageDisposed'] = true; } };
    };

    test(type + ' reads the authoritative landing snapshot once after editor receipt settlement', async () => {
        for (const reject of [false, true]) {
            let finish;
            const ready = new Promise((resolve, fail) => { finish = reject ? fail : resolve; });
            const { read, requests } = bootstrap({ ready });
            const primed = read(), current = read();
            await Promise.resolve();
            assert.deepEqual(requests, []);
            finish(reject ? new Error('Receipt unavailable') : { folders: { draft: { name: 'Unconfirmed' } } });
            const [, payload] = await Promise.all([primed, current]);
            assert.deepEqual(requests, [type === 'docker' ? 'runtime-snapshot-state' : 'runtime-snapshot-full']);
            assert.equal(payload[0].saved.name, 'Confirmed');
            assert.equal(payload.at(-1).metadata.folderRevision, 9);
        }
    });

    test(type + ' reads immediately on normal navigation and gates legacy and fallback reads on editor return', async () => {
        const normal = bootstrap();
        const initial = normal.read();
        assert.equal(normal.requests.length, 1);
        await initial;
        for (const legacy of [true, false]) {
            let settle;
            const ready = new Promise(resolve => { settle = resolve; });
            const { read, requests } = bootstrap({ ready, legacy, failSnapshot: true });
            const pending = read();
            assert.deepEqual(requests, []);
            settle();
            assert.deepEqual(JSON.parse((await pending)[0]), { saved: { name: 'Confirmed' } });
            assert.equal(requests.filter(value => value === 'folders').length, 1);
            assert.equal(requests.filter(value => value.startsWith('runtime-snapshot-')).length, legacy ? 0 : 1);
        }
    });

    test(type + ' ignores editor receipt settlement after the landing page is disposed', async () => {
        for (const legacy of [false, true]) {
            const { read, dispose, requests } = bootstrap({ ready: Promise.resolve(), legacy });
            const pending = read();
            dispose();
            await pending;
            assert.deepEqual(requests, []);
        }
    });
}

test('runtime snapshot endpoint exposes a versioned, no-cache GET contract', () => {
    assert.match(runtimeSnapshotEndpoint, /require_once\('\/usr\/local\/emhttp\/plugins\/folderview\.plus\/server\/lib\.runtime-snapshot\.php'\)/);
    assert.match(runtimeSnapshotEndpoint, /emitNoCachePageHeaders\(\)/);
    assert.match(runtimeSnapshotEndpoint, /REQUEST_METHOD[\s\S]*GET/);
    assert.match(runtimeSnapshotEndpoint, /buildRuntimeSnapshot\(\$type, \$mode, \$since, \$preferLiveUpdateStatus, \$ttl, \$forceRefresh, \$includeState, \$vmPage\)/);
    assert.match(runtimeSnapshotEndpoint, /X-FV-Runtime-Snapshot-Schema/);
    assert.match(runtimeSnapshotEndpoint, /X-FV-Runtime-Snapshot-Token/);
});

test('snapshot assembly keeps configuration reads under one mutation boundary', () => {
    assert.match(runtimeSnapshotLib, /const FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION = 1/);
    const configReader = runtimeSnapshotLib.match(/^function readRuntimeSnapshotConfigUnlocked\([\s\S]*?^\}/m)?.[0] || '';
    assert.match(configReader, /readOrderedFolderConfigUnlocked\(\$safeType\)[\s\S]*readConfigMetadata\(\$safeType, true\)/);
    assert.doesNotMatch(configReader, /readFolder\(|readTypePrefs\(/);
    assert.match(configReader, /\$nativeSavedOrder = \$safeType === 'docker' \? readDockerNativePageOrder\(\) : json_decode\(readUserPrefs\(\$safeType\), true\)/);
    assert.match(configReader, /composeDockerSavedOrder\(\$nativeSavedOrder, \$folders, \$prefs, \$dockerLiveNames \?\? \[\]\)/);
    assert.match(runtimeSnapshotLib, /function readRuntimeSnapshotConfig\(string \$type, \?array \$dockerLiveNames = null\): array \{\s*\$safeType = ensureType\(\$type\);\s*return withConfigMutationLock\(static function \(\) use \(\$safeType, \$dockerLiveNames\): array \{\s*return readRuntimeSnapshotConfigUnlocked\(\$safeType, \$dockerLiveNames\);/);
    assert.match(runtimeSnapshotLib, /function buildRuntimeConfigBootstrapSnapshot\(\): array \{[\s\S]*withConfigMutationLock\(static function[\s\S]*readRuntimeSnapshotConfigUnlocked\('docker'\)[\s\S]*readRuntimeSnapshotConfigUnlocked\('vm'\)/);
    assert.match(runtimeSnapshotLib, /function runtimeSnapshotToken\([\s\S]*folderRevision[\s\S]*prefsRevision[\s\S]*runtimeSignature/);
    assert.match(runtimeSnapshotLib, /\$notModified = \$safeMode === 'check'[\s\S]*hash_equals\(\$snapshotToken, \$safeSinceToken\)/);
    assert.match(runtimeSnapshotLib, /if \(\$safeMode === 'check'\) \{\s*return \$response;\s*\}/);
});

test('the check endpoint reuses one fresh state and the reconciled preference write under lock', () => {
    const core = read(path.join(path.dirname(runtimeSnapshotLibPath), 'lib.php'));
    const helpers = ['reconcileManualOrderPrefs', 'syncManualOrderWithFolders', 'readOrderedFolderConfigUnlocked', 'readFolder'].map(name => {
        const body = core.match(new RegExp('^    function ' + name + '\\([\\s\\S]*?^    \\}', 'm'))?.[0];
        assert.ok(body, name);
        return body;
    });
    const php = [
        requireRuntimeSnapshotLibPhp, ...helpers,
        "function ensureType($type) { return $type; }",
        "function normalizeBool($value, $fallback) { return $value === '1'; }",
        "function normalizeStringIdList($ids) { return $ids; }",
        "function withConfigMutationLock($callback) { $GLOBALS['locked'] = true; try { return $callback(); } finally { $GLOBALS['locked'] = false; } }",
        "function readRawFolderMap($type) { return ['0' => ['name' => 'Zero'], '1' => ['name' => 'One']]; }",
        "function readTypePrefs($type) { if (!$GLOBALS['locked'] || ++$GLOBALS['reads'] > 1) throw new Exception('Invalid preference read'); return $GLOBALS['prefs']; }",
        "function writeTypePrefs($type, $prefs) { ++$GLOBALS['revision']; return $GLOBALS['prefs'] = $prefs; }",
        "function reorderFolderMapByPrefs($type, $folders, $prefs) { return array_replace(array_fill_keys($prefs['manualOrder'], null), $folders); }",
        "function readUserPrefs($type) { return '[]'; }",
        "function readConfigMetadata($type, $reconcile) { if (!$GLOBALS['locked'] || !$reconcile) throw new Exception('Missing snapshot boundary'); return ['prefsRevision' => $GLOBALS['revision']]; }",
        "function readInfoCached($type, $mode, $ttl, $force) { if (!$force || $mode !== 'state' || ++$GLOBALS['discoveries'] > 1) throw new Exception('Invalid runtime read'); return ['0' => ['name' => '0', 'state' => $GLOBALS['state']]]; }",
        "function emitNoCachePageHeaders() {}",
        "function fvplus_json_try($callback) { $GLOBALS['result'] = $callback(); }",
        "$revision = 1; $state = 'running'; $prefs = ['sortMode' => 'manual', 'manualOrder' => ['1', 'obsolete'], 'hiddenFolderIds' => ['0', 'obsolete']];",
        "function check($since, $includeState = null) {",
        "$GLOBALS['reads'] = $GLOBALS['discoveries'] = 0;",
        "$_GET = $_REQUEST = ['mode' => 'check', 'type' => 'vm', 'since' => $since, 'includeState' => $includeState];",
        runtimeSnapshotEndpoint.slice(runtimeSnapshotEndpoint.indexOf('emitNoCachePageHeaders();')),
        "return $GLOBALS['result']; }",
        "$first = check('', '1'); $same = check($first['snapshotToken'], '1'); $state = 'paused';",
        "$legacy = check($first['snapshotToken']); $changed = check($first['snapshotToken'], '1');",
        "$reads = 0; $direct = json_decode(readFolder('vm'));",
        "echo json_encode(compact('first', 'same', 'legacy', 'changed', 'direct', 'prefs', 'revision'));"
    ].join('\n');
    const result = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    const { first, same, legacy, changed, direct, prefs, revision } = result;
    assert.deepEqual(prefs.manualOrder, ['1', '0']);
    assert.deepEqual(prefs.hiddenFolderIds, ['0']);
    assert.deepEqual(first.prefs, prefs);
    assert.deepEqual(first.folders, direct);
    assert.equal(first.revisions.prefs, 2);
    assert.equal(revision, 2);
    for (const compact of [same, legacy]) {
        assert.equal(compact.mode, 'check');
        assert.equal(compact.payloadIncluded, false);
        assert.equal(Object.hasOwn(compact, 'runtime'), false);
    }
    assert.equal(same.notModified, true);
    assert.equal(legacy.notModified, false);
    assert.equal(changed.snapshotToken, legacy.snapshotToken);
    assert.equal(changed.mode, 'state');
    assert.equal(changed.notModified, false);
    assert.equal(changed.payloadIncluded, true);
    assert.equal(changed.runtimeIncluded, true);
    assert.deepEqual(changed.runtime, { 0: { name: '0', state: 'paused' } });
});

test('state and full runtime shapes produce the same conditional signature', () => {
    const php = [
        "function ensureType(string $type): string { return $type === 'vm' ? 'vm' : 'docker'; }",
        requireRuntimeSnapshotLibPhp,
        "$id = 'abc123000000' . str_repeat('a', 52);",
        "$state = ['app' => ['name' => 'app', 'id' => 'abc123000000', 'fullContainerId' => $id, 'state' => 'running', 'running' => true, 'paused' => false, 'autostart' => true, 'Updated' => true]];",
        "$full = ['app' => ['Id' => $id, 'info' => ['Name' => 'app', 'State' => ['Running' => true, 'Paused' => false, 'Autostart' => true, 'Updated' => true]]]];",
        "echo json_encode([runtimeSnapshotSignature('docker', $state), runtimeSnapshotSignature('docker', $full)]);"
    ].join(' ');
    const signatures = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    assert.equal(signatures[0], signatures[1]);
    assert.match(signatures[0], /^[a-f0-9]{64}$/);
});

test('conditional runtime signatures notice matching metadata with unchanged state', () => {
    const php = [
        "function ensureType(string $type): string { return $type; }", requireRuntimeSnapshotLibPhp,
        "$base = ['app' => ['id' => 'abc123000000', 'Image' => 'repo/old', 'Labels' => ['stack' => 'media']]];",
        "$labels = $base; $labels['app']['Labels'] = [];",
        "$image = $base; $image['app']['Image'] = 'repo/new';",
        "$configured = $base; $configured['app']['identityImage'] = 'repo/configured';",
        "echo json_encode(array_map(static fn($map) => runtimeSnapshotSignature('docker', $map), [$base, $labels, $image, $configured]));"
    ].join(' ');
    const signatures = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    assert.equal(new Set(signatures).size, 4);
});

test('live snapshot tokens agree across state, full and check while config-only tokens omit runtime', () => {
    const dockerOrderPhp = dockerPageOrderLib.slice(dockerPageOrderLib.indexOf('function fvplus_append_unique_name('),
        dockerPageOrderLib.indexOf('function readDockerNativePageOrder('))
        + dockerPageOrderLib.slice(dockerPageOrderLib.indexOf('function composeDockerSavedOrder('),
            dockerPageOrderLib.indexOf('function buildDockerPageOrderModel('));
    const php = [
        "function ensureType(string $type): string { return $type === 'vm' ? 'vm' : 'docker'; }",
        "function withConfigMutationLock(callable $callback) { return $callback(); }",
        "function readOrderedFolderConfigUnlocked(string $type): array { return ['folders' => ['folder-a' => ['name' => 'Media']], 'prefs' => ['sortMode' => 'manual']]; }",
        "function readDockerNativePageOrder(): array { return $GLOBALS['savedNativeOrder'] ?? ['app']; }",
        dockerOrderPhp,
        "function readUserPrefs(string $type): string { return '[]'; }",
        "function readConfigMetadata(string $type, bool $reconcile = true): array { return ['folderRevision' => (int)($GLOBALS['snapshotTestFolderRevision'] ?? 7), 'prefsRevision' => 9, 'folderSha256' => 'folder-hash', 'prefsSha256' => 'prefs-hash']; }",
        `function readInfoCached(string $type, string $mode = 'full', ?int $ttl = null, bool $force = false): array {
            $runtime = [];
            foreach (['app' => 'abc123000000', 'folder-folder-a' => 'def123000000'] as $name => $id) {
                $fullId = $id . str_repeat('a', 52);
                $runtime[$name] = $mode === 'full'
                    ? ['Id' => $fullId, 'info' => ['Name' => $name, 'State' => ['Running' => true, 'Paused' => false, 'Autostart' => true, 'Updated' => true]]]
                    : ['name' => $name, 'id' => $id, 'fullContainerId' => $fullId, 'state' => 'running', 'running' => true, 'paused' => false, 'autostart' => true, 'Updated' => true];
            }
            return $runtime;
        }`,
        requireRuntimeSnapshotLibPhp,
        "$state = buildRuntimeSnapshot('docker', 'state');",
        "$full = buildRuntimeSnapshot('docker', 'full');",
        "$config = buildRuntimeSnapshot('docker', 'config');",
        "$combinedConfig = buildRuntimeConfigBootstrapSnapshot()['snapshots']['docker'];",
        "$check = buildRuntimeSnapshot('docker', 'check', $state['snapshotToken']);",
        "$GLOBALS['savedNativeOrder'] = ['folder-folder-a', 'app'];",
        "$reordered = buildRuntimeSnapshot('docker', 'state');",
        "$reorderedConfig = buildRuntimeSnapshot('docker', 'config');",
        "unset($GLOBALS['savedNativeOrder']);",
        "$GLOBALS['snapshotTestFolderRevision'] = 8;",
        "$changed = buildRuntimeSnapshot('docker', 'check', $state['snapshotToken']);",
        "echo json_encode(compact('state', 'full', 'config', 'combinedConfig', 'check', 'reordered', 'reorderedConfig', 'changed'));"
    ].join(' ');
    const result = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    assert.deepEqual(result.state.order, ['app']);
    assert.deepEqual(result.full.order, result.state.order);
    assert.deepEqual(result.config.order, ['folder-folder-a', 'app']);
    assert.deepEqual(result.state.nativeSavedOrder, ['app']);
    assert.deepEqual(result.config.nativeSavedOrder, result.state.nativeSavedOrder);
    assert.deepEqual(result.combinedConfig.nativeSavedOrder, result.state.nativeSavedOrder);
    assert.deepEqual(result.reordered.order, ['folder-folder-a', 'app']);
    assert.deepEqual(result.reordered.nativeSavedOrder, ['folder-folder-a', 'app']);
    assert.deepEqual(result.reorderedConfig.nativeSavedOrder, result.reordered.nativeSavedOrder);
    assert.deepEqual(result.reordered.revisions, result.state.revisions);
    assert.equal(result.reordered.runtimeSignature, result.state.runtimeSignature);
    assert.notEqual(result.reordered.snapshotToken, result.state.snapshotToken);
    assert.equal(result.config.runtimeIncluded, false);
    assert.equal(result.config.snapshotToken, result.combinedConfig.snapshotToken);
    assert.notEqual(result.config.snapshotToken, result.state.snapshotToken);
    assert.equal(result.state.snapshotToken, result.full.snapshotToken);
    assert.equal(result.check.snapshotToken, result.state.snapshotToken);
    assert.equal(result.check.notModified, true);
    assert.equal(result.check.payloadIncluded, false);
    assert.equal(Object.hasOwn(result.check, 'folders'), false);
    assert.equal(Object.hasOwn(result.check, 'runtime'), false);
    assert.deepEqual(result.check.revisions, { folder: 7, prefs: 9 });
    assert.equal(result.changed.notModified, false);
    assert.notEqual(result.changed.snapshotToken, result.state.snapshotToken);
    assert.deepEqual(result.changed.revisions, { folder: 8, prefs: 9 });
});

test('numeric VM names stay keyed in snapshots and remain strings in native order', () => {
    const php = [
        "function ensureType(string $type): string { return $type; }",
        "function withConfigMutationLock(callable $callback) { return $callback(); }",
        "function readOrderedFolderConfigUnlocked(string $type): array { return ['folders' => [], 'prefs' => []]; }",
        "function readUserPrefs(string $type): string { return '[]'; }",
        "function readConfigMetadata(string $type, bool $reconcile = true): array { return []; }",
        "function readInfoCached(string $type, string $mode = 'full', ?int $ttl = null, bool $force = false): array { return $GLOBALS['fixtureVmInventory']; }",
        requireRuntimeSnapshotLibPhp,
        "$GLOBALS['fixtureVmInventory'] = ['0' => ['name' => '0', 'uuid' => 'fixture-zero', 'state' => 'running']];",
        "$state = buildRuntimeSnapshot('vm', 'state');",
        "$full = buildRuntimeSnapshot('vm', 'full');",
        "$GLOBALS['fixtureVmInventory'] = [];",
        "echo json_encode([$state, $full, buildRuntimeSnapshot('vm', 'state')]);"
    ].join(' ');
    const [state, full, empty] = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    const client = loadClientApi();
    for (const snapshot of [state, full]) {
        assert.deepEqual(snapshot.unraidOrder, ['0']);
        assert.deepEqual(client.projectValue(client.parsePayload(snapshot), 'runtime'), {
            '0': { name: '0', uuid: 'fixture-zero', state: 'running' }
        });
    }
    assert.deepEqual(empty.runtime, []);
    assert.deepEqual(empty.unraidOrder, []);
});

test('numeric folder IDs and their expansion survive the real configuration endpoints and backup round trip', () => {
    const base = fs.realpathSync(os.tmpdir());
    const root = fs.mkdtempSync(path.join(base, 'fvplus-numeric-folder-'));
    const server = path.dirname(path.join(repoRoot, runtimeSnapshotLibPath));
    const require = createRequire(import.meta.url);
    const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');
    try {
        for (const directory of ['config', 'source', 'host']) fs.mkdirSync(path.join(root, directory));
        const result = JSON.parse(execFileSync('php', ['tests/fixtures/numeric-folder-config.php', server, root], {
            encoding: 'utf8', timeout: 30000, env: {
                ...process.env, FVPLUS_TEST_CONFIG_DIR: path.join(root, 'config'), FVPLUS_TEST_SOURCE_DIR: path.join(root, 'source'),
                FVPLUS_TEST_STORAGE_DIR: root, FVPLUS_TEST_SECURITY_STATE_PATH: path.join(root, 'security/state.json'),
                FVPLUS_TEST_DOCKER_AUTOSTART_FILE: path.join(root, 'config/autostart')
            }
        }));
        assert.deepEqual(result.ids, ['0']);
        assert.equal(result.stablePrefsAfterReads, true);
        assert.deepEqual(result.manualOrder, ['0']);
        assert.deepEqual(result.reordered, ['0']);
        assert.equal(result.restored, 1);
        assert.deepEqual(result.expandedDelta, { '0': false, '1': true });
        for (const folders of [result.direct, result.metadata, result.snapshot.folders, result.backup.folders,
            result.backupFile.folders, result.environment.folders]) {
            assert.equal(Array.isArray(folders), false);
            assert.equal(utils.normalizeFolderMap(folders)['0'].name, 'Numeric ID');
        }
        for (const expanded of [result.saved, result.loaded, result.snapshot.prefs.expandedFolderState,
            result.backup.prefs.expandedFolderState, result.environment.prefs.expandedFolderState]) {
            assert.deepEqual(expanded, { '0': true });
            assert.deepEqual(utils.normalizePrefs({ expandedFolderState: expanded }).expandedFolderState, { '0': true });
        }
        const legacyBackup = { ...result.backupFile, folders: Object.values(result.backupFile.folders) };
        assert.equal(utils.parseImportPayload(legacyBackup, 'vm').folders['0'].name, 'Numeric ID');
    } finally {
        assert.equal(path.dirname(fs.realpathSync(root)), base);
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test('config snapshots return saved layout without touching host runtime discovery', () => {
    const php = [
        "function ensureType(string $type): string { return $type === 'vm' ? 'vm' : 'docker'; }",
        "function withConfigMutationLock(callable $callback) { return $callback(); }",
        "function readOrderedFolderConfigUnlocked(string $type): array { return ['folders' => ['folder-a' => ['name' => 'Media', 'containers' => ['app']]], 'prefs' => ['sortMode' => 'manual']]; }",
        "function readDockerNativePageOrder(): array { return ['app']; }",
        "function composeDockerSavedOrder(array $order, array $folders, array $prefs, array $names): array { return ['folder-folder-a', ...$order]; }",
        "function readUserPrefs(string $type): string { return '[]'; }",
        "function readConfigMetadata(string $type, bool $reconcile = true): array { return ['folderRevision' => 7, 'prefsRevision' => 9, 'folderSha256' => 'folder-hash', 'prefsSha256' => 'prefs-hash']; }",
        "function readInfoCached(string $type, string $mode = 'full', ?int $ttl = null, bool $force = false): array { throw new RuntimeException('runtime discovery must not run'); }",
        "function readInfoState(string $type, bool $live = false): array { throw new RuntimeException('runtime discovery must not run'); }",
        requireRuntimeSnapshotLibPhp,
        "$result = buildRuntimeSnapshot('docker', 'config');",
        "$combined = buildRuntimeConfigBootstrapSnapshot();",
        "echo json_encode(['single' => $result, 'combined' => $combined]);"
    ].join(' ');
    const result = JSON.parse(execFileSync('php', ['-r', php], { encoding: 'utf8', env: runtimeSnapshotPhpEnv }));
    assert.equal(result.single.mode, 'config');
    assert.equal(result.single.payloadIncluded, true);
    assert.equal(result.single.runtimeIncluded, false);
    assert.equal(Object.hasOwn(result.single, 'runtime'), false);
    assert.equal(result.single.folders['folder-a'].name, 'Media');
    assert.deepEqual(result.single.order, ['folder-folder-a', 'app']);
    assert.equal(result.combined.kind, 'runtime_config_bootstrap');
    assert.equal(result.combined.snapshots.docker.folders['folder-a'].name, 'Media');
    assert.equal(result.combined.snapshots.vm.runtimeIncluded, false);
});

test('tab projections keep the source and native order intact while legacy fallbacks stay text', async () => {
    const api = loadClientApi();
    const input = { kind: 'runtime_snapshot', schemaVersion: 1, type: 'vm', folders: { f: { name: 'Original' } },
        runtime: { guest: { state: 'running' } }, order: ['guest'], unraidOrder: ['guest'], metadata: { folderRevision: 3 } };
    for (const payload of [input, JSON.stringify(input)]) {
        let original;
        const [folders, runtime, order, native, prefs] = await Promise.all(api.createProjectedBundle(
            Promise.resolve(payload), ['folders', 'runtime', 'order', 'unraidOrder', 'prefsResponse'],
            { objects: true, onSnapshot: snapshot => { original = snapshot; } }));
        assert.equal(folders.f.name, 'Original');
        assert.equal(runtime.guest.state, 'running');
        assert.equal(prefs.metadata.folderRevision, 3);
        folders.f.name = 'Edited';
        runtime.guest.state = 'stopped';
        order.push('folder-f');
        native.unshift('folder-f');
        assert.equal(input.folders.f.name, 'Original');
        assert.equal(input.runtime.guest.state, 'running');
        assert.deepEqual([...original.order], ['guest']);
        assert.deepEqual([...original.unraidOrder], ['guest']);
    }
    const fallback = api.createProjectedBundle(Promise.resolve('{}'), ['folders'],
        { objects: true, fallbackFactories: [() => '{"legacy":true}'] });
    assert.equal(await fallback[0], '{"legacy":true}');
    assert.match(api.buildUrl('vm', 'full', { vmPage: true }), /vmPage=1/);
    for (const [type, mode] of [['docker', 'full'], ['vm', 'config'], ['vm', 'state'], ['vm', 'check']]) {
        assert.doesNotMatch(api.buildUrl(type, mode, { vmPage: true }), /vmPage=/);
    }
    assert.doesNotMatch(api.buildUrl('vm', 'full'), /vmPage=/);
    assert.doesNotMatch(api.buildUrl('vm', 'full', null), /vmPage=/);
});

test('runtime folder lookup follows rendered membership, multiple owners, hierarchy moves and replacement', () => {
    const { lookupRuntimeFolders: lookup } = loadClientApi();
    let reads = 0;
    const folders = {
        left: { containers: {} }, right: { containers: {} },
        leaf: { containers: { ['__proto__']: {}, Guest: {} } },
        other: { get containers() { reads += 1; return { Guest: {} }; } }
    };
    let parent = 'left';
    const ancestors = id => id === 'leaf' ? [parent, 'missing', id] : [];
    assert.deepEqual([...lookup(folders, new Set(['Guest']))], ['leaf', 'other']);
    assert.deepEqual([...lookup(folders, ['__proto__'], null, ancestors)], ['leaf', 'left']);
    parent = 'right';
    assert.deepEqual([...lookup(folders, ['Guest', '__proto__'], null, ancestors)], ['leaf', 'other', 'right']);
    assert.deepEqual([...lookup(folders, ['unassigned'])], []);
    assert.equal(reads, 1, 'unchanged render should reuse the membership index');
    assert.deepEqual([...lookup({ left: { containers: { Guest: {} } } }, ['Guest'])], ['left']);
    assert.equal(lookup(folders, null), null);
});

test('command view indexes resolved rule members and falls back for incomplete snapshots', () => {
    const { lookupRuntimeFolders: lookup } = loadClientApi();
    const saved = { folder: { containers: ['stale'] } };
    const snapshot = name => ({ byFolder: { folder: { liveMembers: [name] } } });
    const first = snapshot('automatic');
    assert.equal(lookup(saved, ['stale']), null);
    assert.deepEqual([...lookup(saved, ['stale'], first)], []);
    assert.deepEqual([...lookup(saved, ['automatic'], first)], ['folder']);
    assert.deepEqual([...lookup(saved, ['automatic'], snapshot('changed'))], []);
    assert.equal(lookup(saved, ['automatic'], { byFolder: {} }), null);
});

test('client projects one snapshot into legacy renderer inputs and falls back per field', async () => {
    const api = loadClientApi();
    const snapshot = {
        ok: true,
        kind: 'runtime_snapshot',
        schemaVersion: 1,
        type: 'docker',
        folders: { folder1: { name: 'Media' } },
        order: ['folder-folder1'],
        unraidOrder: ['app'],
        prefs: { sortMode: 'manual' },
        metadata: { folderRevision: 4, prefsRevision: 6 },
        runtime: { app: { state: 'running' } }
    };
    const projected = api.createProjectedBundle(
        Promise.resolve(JSON.stringify(snapshot)),
        ['folders', 'order', 'runtime', 'prefsResponse']
    );
    const values = (await Promise.all(projected)).map((value) => JSON.parse(value));
    assert.equal(values[0].folder1.name, 'Media');
    assert.deepEqual(Array.from(values[1]), ['folder-folder1']);
    assert.equal(values[2].app.state, 'running');
    assert.equal(values[3].prefs.sortMode, 'manual');
    assert.equal(values[3].metadata.folderRevision, 4);

    const fallback = api.createProjectedBundle(
        Promise.resolve('{}'),
        ['folders'],
        { fallbackFactories: [() => Promise.resolve('{"legacy":true}')] }
    );
    assert.deepEqual(JSON.parse(await fallback[0]), { legacy: true });
    assert.match(api.buildUrl('docker', 'check', { since: 'a'.repeat(64) }), /runtime_snapshot\.php\?type=docker&mode=check&since=/);
    assert.doesNotMatch(api.buildUrl('vm', 'check'), /includeState=/);
    assert.match(api.buildUrl('vm', 'check', { includeState: true }), /includeState=1/);
    assert.doesNotMatch(api.buildUrl('docker', 'state', { includeState: true }), /includeState=/);
    assert.match(api.buildUrl('vm', 'config', { liveUpdateStatus: true }), /runtime_snapshot\.php\?type=vm&mode=config/);
    assert.doesNotMatch(api.buildUrl('docker', 'config', { liveUpdateStatus: true }), /liveupdate=/);
    assert.match(api.buildConfigBootstrapUrl(), /runtime_snapshot\.php\?type=all&mode=config/);
});

test('runtime order keys preserve sequence and distinguish an omitted order from an empty one', () => {
    const api = loadClientApi();
    const base = { order: ['folder-A', 'folder-B'], unraidOrder: ['0', '1'] };
    assert.equal(api.buildRuntimeOrderKey(base), api.buildRuntimeOrderKey({ ...base, unraidOrder: [0, 1], runtime: {} }));
    assert.notEqual(api.buildRuntimeOrderKey(base), api.buildRuntimeOrderKey({ ...base, order: base.order.toReversed() }));
    assert.notEqual(api.buildRuntimeOrderKey(base), api.buildRuntimeOrderKey({ ...base, unraidOrder: base.unraidOrder.toReversed() }));
    assert.notEqual(api.buildRuntimeOrderKey({ order: [], unraidOrder: [] }), null);
    assert.equal(api.buildRuntimeOrderKey({ order: base.order }), null);
});

test('VM refresh consumes fresh legacy or conditional state once and refetches on a legacy check or type mismatch', async () => {
    const extract = (name) => {
        const start = vmJs.indexOf('const ' + name + ' = ');
        assert.ok(start >= 0);
        return vmJs.slice(start, vmJs.indexOf('\n};', start) + 3);
    };
    const reads = [];
    const runtime = { lab: { state: 'running', uuid: 'uuid-1' } };
    const state = { type: 'vm', mode: 'state', runtimeIncluded: true, runtime };
    const context = {
        runtimeSnapshotApi: null, vmRuntimePageDisposed: false, vmFullRenderPending: false, vmRuntimeRequestGeneration: 0,
        vmRuntimePerformanceTelemetry: null, vmRuntimeInfoByName: runtime, vmQuickFinderApi: null,
        lastLiveRefreshStateSignature: '', lastVmRuntimeSnapshotToken: '', buildVmStateSignature: () => 'new',
        pluginRequestClient: { getJson: async (url, options) => { reads.push([url, options]); return url === 'state' ? state : runtime; } },
        vmRuntimeSnapshotConfigMatches: () => true, normalizeVmRuntimeInfoMap: value => value, parseJsonPayloadSafe: value => value,
        rememberVmRuntimeSnapshot() {}, queueLoadlistRefresh() { assert.fail('unexpected native fallback'); }
    };
    const api = vm.runInNewContext(extract('fetchVmRuntimeSnapshotCheck') + '\n' + extract('refreshVmRuntimeStateInPlace') +
        '\n({ check: fetchVmRuntimeSnapshotCheck, refresh: refreshVmRuntimeStateInPlace })', context);
    const diff = () => ({ changed: [], structuralChanged: false, hasChanges: false });
    context.runtimeSnapshotApi = { diffRuntimeRows: diff };
    const legacy = await api.check();
    assert.equal(reads[0][1].data.nocache, 1);
    assert.equal(legacy.legacyRuntime, runtime);
    assert.equal(await api.refresh({ check: legacy }), true);
    context.runtimeSnapshotApi = { buildUrl: (_type, mode) => mode, parsePayload: payload => payload, diffRuntimeRows: diff };
    assert.equal(await api.refresh({ check: state }), true);
    assert.equal(reads.length, 1);
    assert.equal(await api.refresh({ check: { mode: 'check' } }), true);
    assert.equal(await api.refresh({ check: { ...state, type: 'docker' } }), true);
    assert.deepEqual(reads.map(([url]) => url).slice(1), ['state', 'state']);
});

test('combined configuration bootstrap validates both per-type snapshots', () => {
    const api = loadClientApi();
    const result = api.parseConfigBootstrapPayload({
        ok: true,
        kind: 'runtime_config_bootstrap',
        schemaVersion: 1,
        snapshots: {
            docker: { kind: 'runtime_snapshot', schemaVersion: 1, type: 'docker', mode: 'config', folders: {} },
            vm: { kind: 'runtime_snapshot', schemaVersion: 1, type: 'vm', mode: 'config', folders: {} }
        }
    });
    assert.equal(result.snapshots.docker.type, 'docker');
    assert.equal(result.snapshots.vm.type, 'vm');
    assert.throws(() => api.parseConfigBootstrapPayload({ kind: 'runtime_config_bootstrap', schemaVersion: 1, snapshots: {} }));
});

test('runtime row diff isolates state changes and distinguishes structural changes', () => {
    const api = loadClientApi();
    assert.equal(
        api.buildRuntimeRowToken('docker', {
            shortId: 'abc123000000',
            Labels: { 'folderview.plus': 'Media' },
            info: { State: { Running: true, Paused: false, Autostart: true, Updated: true, manager: 'dockerman' } }
        }),
        api.buildRuntimeRowToken('docker', {
            id: 'abc123000000',
            folderLabel: 'Media',
            running: true,
            paused: false,
            autostart: true,
            Updated: true,
            manager: 'dockerman'
        })
    );
    const previousDocker = {
        app: { id: 'abc123000000', running: true, paused: false, autostart: true, Updated: true },
        db: { id: 'def456000000', running: true, paused: false, autostart: true, Updated: true }
    };
    const nextDocker = {
        app: { id: 'abc123000000', running: false, paused: false, autostart: true, Updated: true },
        db: { id: 'def456000000', running: true, paused: false, autostart: true, Updated: true }
    };
    const stateDiff = api.diffRuntimeRows('docker', previousDocker, nextDocker);
    assert.deepEqual(Array.from(stateDiff.changed), ['app']);
    assert.deepEqual(Array.from(stateDiff.unchanged), ['db']);
    assert.equal(stateDiff.structuralChanged, false);
    assert.equal(stateDiff.hasChanges, true);

    const structuralDiff = api.diffRuntimeRows('vm', {
        media: { uuid: 'vm-1', state: 'running', autostart: true }
    }, {
        media: { uuid: 'vm-1', state: 'running', autostart: true },
        backup: { uuid: 'vm-2', state: 'shutoff', autostart: false }
    });
    assert.deepEqual(Array.from(structuralDiff.added), ['backup']);
    assert.equal(structuralDiff.structuralChanged, true);
});

test('Dashboard folder slots retain offsets, numeric names and real items that resemble folders', () => {
    const require = createRequire(import.meta.url);
    const { isDashboardFolderToken } = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.folder-match-cache.js').createApi();
    const insert = vm.runInNewContext(dashboardJs.slice(dashboardJs.indexOf('const insertDashboardFolderSlots ='),
        dashboardJs.indexOf('const renderDashboardDockerFolders =')) + '\ninsertDashboardFolderSlots;', { isDashboardFolderToken });
    const order = ['new', '0', 'folder-real', '1'];
    const fresh = insert(order, ['0', 'folder-a', 'folder-real', 'folder-b', '1'], { a: {}, b: {}, real: {} }, { 'folder-real': {} });
    assert.deepEqual([...fresh], ['new']);
    assert.deepEqual(order, ['new', '0', 'folder-a', 'folder-real', 'folder-b', '1']);
});

test('Dashboard applies conditional state, supports compact replies and drops superseded checks', async () => {
    const modes = [], pending = [], updates = [];
    let missingDetails = false, reloads = 0;
    const kind = 'runtime_snapshot', type = 'docker';
    const row = state => ({ app: { state, info: { State: { WebUi: '' } } } });
    const reply = (state, token = 'b') => ({ type, kind, schemaVersion: 1, mode: 'state', notModified: false,
        snapshotToken: token.repeat(64), revisions: { folder: 1, prefs: 1 }, runtimeIncluded: true, runtime: row(state) });
    const compact = notModified => ({ type, kind, schemaVersion: 1, mode: 'check', notModified, snapshotToken: 'b'.repeat(64) });
    const scope = {
        window: {}, document: {}, folderReq: { docker: [] }, folderTypePrefs: { docker: {} },
        dashboardHostAdapter: {}, dashboardPendingFullRenders: new WeakMap(), dashboardLayoutTransitionInFlightByType: {},
        dashboardFolderRenderCompleteByType: { docker: true }, dashboardRuntimeReadsByType: { docker: { requested: 0, applied: 0 } },
        lastDashboardSnapshotTokens: { docker: 'a'.repeat(64) }, lastDashboardSnapshotRevisions: { docker: { folder: 1, prefs: 1 } },
        lastDashboardRenderedOrderKeys: { docker: null }, lastDashboardStateSignatures: {},
        runtimeLiveRefreshModule: { createController: options => options }, runtimeSnapshotApi: loadClientApi(),
        dashboardRuntimeInfoByType: { docker: row('running') },
        dashboardRuntimeSurfaceModule: { hydrateDockerWebUi: () => {}, needsDockerWebUiDetails: () => missingDetails },
        utils: { getMembershipSignature: () => '' }, normalizeDashboardRuntimeInfoMap: (_type, data) => data,
        buildDockerStateSignature: () => '', queueLoadlistRefresh: () => { ++reloads; },
        syncDashboardRuntimeRows: (_type, _names, next) => updates.push(next.app.state),
        requestClient: { getJson: url => {
            const query = new URL(url, 'http://fixture.invalid').searchParams;
            modes.push(query.get('mode'));
            if (query.get('mode') === 'check') assert.equal(query.get('includeState'), '1');
            return pending.shift();
        } }
    };
    const section = (start, end) => dashboardJs.slice(dashboardJs.indexOf('const ' + start + ' ='), dashboardJs.indexOf('const ' + end + ' ='));
    const { tick, refresh } = vm.runInNewContext([
        section('fetchDashboardTypeSnapshotCheck', 'normalizeDashboardRuntimeInfoMap'),
        section('refreshDashboardTypeRuntimeStateInPlace', 'resolveDashboardDockerLifecycleEntry'),
        section('dashboardLiveRefreshController', 'scheduleDashboardTypeLiveRefresh'),
        '({ tick: dashboardLiveRefreshController.tick, refresh: refreshDashboardTypeRuntimeStateInPlace })'
    ].join('\n'), scope);

    pending.push(reply('stopped'));
    assert.equal(await tick(type), true);
    assert.deepEqual(modes.splice(0), ['check']);
    assert.deepEqual(updates, ['stopped']);
    pending.push(compact(true));
    await tick(type);
    assert.deepEqual(modes.splice(0), ['check']);
    pending.push(compact(false), reply('paused'));
    await tick(type);
    assert.deepEqual(modes.splice(0), ['check', 'state']);
    assert.deepEqual(updates, ['stopped', 'paused']);
    missingDetails = true;
    pending.push(compact(true), reply('paused'));
    await tick(type);
    assert.deepEqual(modes.splice(0), ['check', 'state']);
    missingDetails = false;
    const delayed = Promise.withResolvers();
    pending.push(delayed.promise, reply('running', 'c'));
    const earlier = tick(type);
    assert.equal(await refresh(type), true);
    delayed.resolve(reply('stopped'));
    assert.equal(await earlier, false);
    assert.deepEqual(updates, ['stopped', 'paused', 'running']);
    assert.equal(reloads, 0);
    pending.push({ ...reply('stopped', 'd'), revisions: { folder: 2, prefs: 1 } });
    await tick(type);
    assert.equal(reloads, 1);
    assert.equal(scope.lastDashboardSnapshotTokens.docker, 'c'.repeat(64));
});

test('runtime pages patch state changes incrementally and retain structural fallbacks', () => {
    assert.match(dockerJs, /runtimeSnapshotApi\.diffRuntimeRows\('docker',\s*previousRuntimeInfo,\s*nextRuntimeInfo\)/);
    assert.match(dockerJs, /syncDockerVisibleFoldersFromRuntimeCache\(rowDiff\.changed\)/);
    assert.match(dockerJs, /if \(rowDiff\.structuralChanged\) \{[\s\S]*mode: 'structural-fallback'/);
    assert.match(dockerJs, /await refreshDockerRuntimeStateInPlace\(\{[\s\S]*liveUpdateStatus:/);
    assert.match(vmJs, /const refreshVmRuntimeStateInPlace = async \(options = \{\}\) =>/);
    assert.match(vmJs, /runtimeSnapshotApi\.diffRuntimeRows\('vm',\s*vmRuntimeInfoByName,\s*nextRuntimeInfo\)/);
    assert.match(vmJs, /syncVmRuntimeRows\(rowDiff\.changed\)/);
    assert.match(dashboardJs, /const refreshDashboardTypeRuntimeStateInPlace = async \(type, \{ isCurrent = \(\) => true, check = null \} = \{\}\) =>/);
    assert.match(dashboardJs, /runtimeSnapshotApi\.diffRuntimeRows\(resolvedType,\s*dashboardRuntimeInfoByType\[resolvedType\],\s*nextRuntimeInfo\)/);
    assert.match(dashboardJs, /const changedNames = new Set\(rowDiff\.changed\)/);
    assert.match(dashboardJs, /syncDashboardRuntimeRows\(resolvedType,\s*\[\.\.\.changedNames\],\s*nextRuntimeInfo\)/);
});

test('runtime bootstraps use coherent snapshots while Docker polling is API-first', () => {
    assert.match(dockerJs, /createProjectedBundle\([\s\S]*\['folders', 'order', 'runtime', 'prefsResponse'\]/);
    assert.match(dockerJs, /buildUrl\('docker', 'config'/);
    assert.match(dockerJs, /dockerApiCoordinatorModule\?\.createIntegration/);
    assert.doesNotMatch(dockerJs, /buildUrl\('docker', 'check'/);
    assert.match(dockerJs, /lastDockerRuntimeSnapshotToken/);
    assert.match(vmJs, /createProjectedBundle\([\s\S]*\['folders', 'order', 'runtime', 'unraidOrder', 'prefsResponse'\]/);
    assert.match(vmJs, /buildUrl\('vm', 'check'/);
    assert.match(vmJs, /lastVmRuntimeSnapshotToken/);
    assert.match(dashboardJs, /createProjectedBundle\([\s\S]*\['folders', 'order', 'runtime', 'unraidOrder', 'prefsResponse'\]/);
    assert.match(dashboardJs, /buildUrl\(resolvedType, 'check'/);
    assert.match(dashboardJs, /lastDashboardSnapshotTokens/);
});

test('Settings bootstrap paints config first and hydrates Docker and VM runtime independently', () => {
    assert.match(settingsJs, /const runtimeSnapshotApi = window\.FolderViewPlusRuntimeSnapshot \|\| null;/);
    assert.match(settingsJs, /const fetchSettingsCoreSnapshot = async \(type, options = \{\}\) => \{[\s\S]*const mode = configOnly \? 'config' : 'state';[\s\S]*runtimeSnapshotApi\.buildUrl\(resolvedType, mode/);
    assert.match(settingsJs, /const fetchSettingsCombinedConfigSnapshots = async \(\) => \{[\s\S]*buildConfigBootstrapUrl[\s\S]*parseConfigBootstrapPayload/);
    assert.match(settingsJs, /runtimeSnapshotApi\.parsePayload\(await apiGetJson\(url\)\)/);
    assert.match(settingsJs, /folderRevision: readSettingsFolderRevision\(snapshot\.metadata\)/);
    assert.match(settingsJs, /folderSnapshotsByType\[type\] = \{ folders, revision: folderRevision, sequence \};[\s\S]*diagnosticsPrefsCoordinator\.reconcile\(type, normalizedPrefs/);
    assert.match(settingsJs, /const fallbackRequests = \[fetchFolders\(type\), fetchPrefs\(type, \{ requireVerified: true \}\)\];[\s\S]*if \(!configOnly\) \{\s*fallbackRequests\.push\(fetchTypeInfo\(type, forceRuntimeRefresh\)\);/);
    assert.match(settingsJs, /fetchSettingsCombinedConfigSnapshots\(\)[\s\S]*snapshot: combined\.snapshots\.docker[\s\S]*snapshot: combined\.snapshots\.vm[\s\S]*per-type-config-fallback/);
    assert.match(settingsJs, /const runtimeHydrationPromise = hydrateSettingsRuntime\(options\.initialBootstrap === true\);/);
    assert.match(settingsJs, /window\.FolderViewPlusSettingsRuntimeHydrationPromise = runtimeHydrationPromise;/);
    assert.match(settingsJs, /const hideEmptyFolders = runtimeReady[\s\S]*hideEmptyFolders === true;/);
});

test('all runtime pages load the snapshot client before their main runtime', () => {
    const assertOrder = (page, runtimePath) => {
        const snapshotIndex = page.indexOf('/plugins/folderview.plus/scripts/folderviewplus.runtime-snapshot.js');
        const runtimeIndex = page.indexOf(runtimePath);
        assert.ok(snapshotIndex >= 0);
        assert.ok(runtimeIndex >= 0);
        assert.ok(snapshotIndex < runtimeIndex);
    };
    assertOrder(dockerPage, '/plugins/folderview.plus/scripts/docker.js');
    assertOrder(vmPage, '/plugins/folderview.plus/scripts/vm.js');
    assertOrder(dashboardPage, '/plugins/folderview.plus/scripts/dashboard.js');
    assertOrder(settingsPage, '/plugins/folderview.plus/scripts/folderviewplus.js');
    assert.match(installSmoke, /fvplus::verify_package_tree/);
    assert.match(releaseGuard, /fvplus::verify_package_tree/);
    assert.ok(runtimeSnapshotEndpoint.length && runtimeSnapshotClient.length);
});
