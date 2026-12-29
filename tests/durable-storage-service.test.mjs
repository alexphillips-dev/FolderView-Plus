import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runConfigWriteFixture } from './helpers/config-write-fixture.mjs';

test('native Linux config writes retain modes and report real permission failures', {
    skip: process.platform !== 'linux' || process.getuid?.() === 0 ? 'Requires unprivileged native Linux PHP' : false
}, () => {
    const result = JSON.parse(execFileSync('php', [path.resolve('tests/fixtures/config-write-linux.php'),
        path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server')], { encoding: 'utf8', timeout: 30000 }));
    assert.equal(result.checks, 116);
    assert.notEqual(result.uid, 0);
});

test('folder and preference failures restore exact payload, sidecar, mirrors and first-run absence', () => {
    for (const type of ['docker', 'vm']) for (const kind of ['folder', 'prefs']) {
        for (const stage of ['primary-rename', 'metadata-open', 'metadata-rename']) for (const first of [false, true]) {
            const result = runConfigWriteFixture({ type, kind, stage, first });
            const label = `${type}/${kind}/${stage}/first=${first}`;
            assert.ok(result.error, label);
            assert.deepEqual(result.after, result.before, label);
            assert.deepEqual(result.temps, [], label);
            assert.equal(result.otherUnchanged, true, label);
            assert.equal(result.sentinel, 'keep', label);
            assert.equal(result.runtimeSnapshot.ok, false, `${label}: compensation must retain failure diagnostics`);
            assert.equal(result.tokenAfter, result.tokenBefore, `${label}: rejected writes must not invalidate the runtime token`);
            if (stage !== 'primary-rename') assert.notDeepEqual(result.observed, result.before, `${label}: failure must follow payload rename`);
        }
    }
});

test('create, delete and reorder restore both configuration files when manual preferences fail', () => {
    for (const type of ['docker', 'vm']) {
        for (const operation of ['create', 'delete', 'reorder']) {
            const parameters = { type, kind: 'prefs', operation };
            const failed = runConfigWriteFixture({ ...parameters, stage: 'primary-rename' });
            const label = `${type}/${operation}`;
            assert.match(failed.error, /atomically replace/, label);
            assert.deepEqual(failed.after, failed.before, label);
            assert.equal(failed.runtimeSnapshot.ok, false, label);
            assert.deepEqual(failed.temps, [], label);
            const recovered = runConfigWriteFixture({ ...parameters, stage: 'none' });
            assert.equal(recovered.error, '', label);
            const after = Object.keys(JSON.parse(Buffer.from(recovered.after['.json'][0], 'base64')));
            const prefs = JSON.parse(Buffer.from(recovered.after['.prefs.json'][0], 'base64'));
            assert.deepEqual(prefs.manualOrder, after, label);
            assert.equal(after.length, operation === 'delete' ? 0 : 2, label);
            if (operation === 'reorder') assert.deepEqual(after, ['second', 'old'], label);
        }
    }
});

test('the editor receipt commits with its folder, survives manual order reconciliation and rolls back with either write', () => {
    const request = { type: 'docker', operation: 'create', expectedRevision: '1', editorOperationId: 'a'.repeat(32) };
    for (const kind of ['folder', 'prefs']) {
        const failed = runConfigWriteFixture({ ...request, kind, stage: 'metadata-rename' });
        assert.match(failed.error, /atomically replace/);
        assert.deepEqual(failed.after, failed.before);
    }
    const committed = runConfigWriteFixture({ ...request, stage: 'none' });
    assert.equal(committed.error, '');
    const metadata = JSON.parse(Buffer.from(committed.after['.metadata.json'][0], 'base64'));
    assert.equal(Object.keys(metadata.editorReceipts).length, 1);
    assert.equal(metadata.prefsRevision, 2);
    assert.equal(metadata.folderRevision, 2);
    assert.deepEqual(committed.after['.metadata.json'], committed.after['.metadata.json.lastgood']);
    assert.equal(committed.metadata.editorReceipts, undefined);
});

test('failed configuration compensation preserves recovery mirrors and reports the original failure', () => {
    for (const type of ['docker', 'vm']) for (const kind of ['folder', 'prefs']) {
        const result = runConfigWriteFixture({ type, kind, rollback: true });
        const suffix = kind === 'folder' ? '.json' : '.prefs.json';
        assert.match(result.error, /atomically replace.*rollback was incomplete/s);
        assert.match(result.previous, /atomically replace/);
        assert.match(result.errorClass, /FVPlusConfigWriteRollbackException$/);
        assert.notDeepEqual(result.after[suffix], result.before[suffix]);
        assert.deepEqual(result.after[`${suffix}.lastgood`], result.before[`${suffix}.lastgood`]);
        assert.deepEqual(result.after['.metadata.json'], result.before['.metadata.json']);
        assert.deepEqual(result.after['.metadata.json.lastgood'], result.before['.metadata.json.lastgood']);
        assert.equal(result.journalRetained, true, 'failed in-request rollback must preserve durable recovery data');
        assert.deepEqual(result.recovered, result.before, 'the next lock acquisition restores the exact pre-write state');
        assert.equal(result.metadata.externalChangeCount, 0);
        assert.equal(result.tokenAfter, result.tokenBefore);
    }
});

test('last-good failures stay non-fatal after payload and revision commit', () => {
    for (const type of ['docker', 'vm']) for (const kind of ['folder', 'prefs']) for (const mirrorDirectories of [false, true]) {
        const result = runConfigWriteFixture({ type, kind, stage: 'none', mirrors: !mirrorDirectories, mirrorDirectories });
        const suffix = kind === 'folder' ? '.json' : '.prefs.json';
        assert.equal(result.error, '');
        assert.notDeepEqual(result.after[suffix], result.before[suffix]);
        assert.deepEqual(result.after[`${suffix}.lastgood`], result.before[`${suffix}.lastgood`]);
        assert.deepEqual(result.after['.metadata.json.lastgood'], result.before['.metadata.json.lastgood']);
        assert.equal(result.metadata[`${kind}Revision`], 2);
        assert.equal(result.metadata.externalChangeCount, 0);
        assert.notEqual(result.tokenAfter, result.tokenBefore);
        if (mirrorDirectories) assert.equal(result.mirrorDirectoriesIntact, true);
    }
});

const repoRoot = path.resolve(process.cwd());
const pluginRoot = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus');
const serverRoot = path.join(pluginRoot, 'server');
const libPath = path.join(serverRoot, 'lib.php');

const directWriteAllowlist = new Map([
    ['lib.php', new Map([
        ['fv3_debug_log', 1],
        ['(debug-startup)', 1],
        ['fv3_write_json_cache_payload', 1]
    ])],
    ['lib.docker-order.php', new Map([
        ['markDockerSyncOrderPending', 1]
    ])],
    ['lib.security.php', new Map([
        ['fvplus_security_with_state_lock', 1]
    ])],
    ['third_party_icons.php', new Map([
        ['writeThirdPartyIconCache', 2]
    ])],
    ['lib.custom-icon-endpoint-foundation.php', new Map([
        ['writeCustomIconUploadRateBucket', 2],
    ])],
    // Expiring part metadata is private temporary staging, never durable icon/config state.
    ['lib.custom-icon-chunks.php', new Map([['stageCustomIconUploadChunk', 1], ['writeInlineIconTempFile', 1]])],
    ['lib.custom-icon-validation.php', new Map([
        ['validateAndNormalizeSvgContent', 1],
    ])]
]);

const directWriteContexts = (filePath) => {
    const source = fs.readFileSync(filePath, 'utf8');
    const lines = source.split(/\r?\n/);
    const contexts = [];
    let currentFunction = '';
    lines.forEach((line, index) => {
        const functionMatch = line.match(/^\s*function\s+([A-Za-z0-9_]+)\s*\(/);
        if (functionMatch) currentFunction = functionMatch[1];
        const matches = line.match(/file_put_contents\s*\(/g) || [];
        for (const _match of matches) {
            let context = currentFunction || '(top-level)';
            if (
                path.basename(filePath) === 'lib.php'
                && line.includes('FolderView Plus lib.php readInfo Start')
            ) {
                context = '(debug-startup)';
            }
            contexts.push({ context, line: index + 1 });
        }
    });
    return contexts;
};

test('all direct PHP writes are limited to classified logs, caches, markers, and upload staging', () => {
    const actual = new Map();
    for (const entry of fs.readdirSync(serverRoot, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.php')) continue;
        const contexts = directWriteContexts(path.join(serverRoot, entry.name));
        if (contexts.length === 0) continue;
        const counts = new Map();
        for (const { context } of contexts) counts.set(context, (counts.get(context) || 0) + 1);
        actual.set(entry.name, counts);
    }
    assert.deepEqual(actual, directWriteAllowlist);
});

const phpSingleQuote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const harness = `<?php
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
$_SERVER['HTTP_X_FV_TRACE'] = 'fv-storage-test';
$_SERVER['HTTP_X_FV_TRANSACTION'] = 'tx-storage-test';
require_once ${phpSingleQuote(libPath)};

$root = getenv('FVPLUS_TEST_STORAGE_DIR');
$target = $root . '/state.json';
$original = ['value' => 'original'];
writeJsonObjectWithLastGood($target, $original);
$originalText = file_get_contents($target);
$criticalStages = ['parent-create', 'read-only', 'temp-create', 'temp-write', 'interrupted-write', 'disk-full', 'file-flush', 'rename'];
$failures = [];
putenv('FVPLUS_STORAGE_FAILURE_INJECTION=1');
foreach ($criticalStages as $stage) {
    putenv('FVPLUS_STORAGE_FAILURE_STAGE=' . $stage);
    $threw = false;
    try {
        writeJsonObjectAtomic($target, ['value' => $stage]);
    } catch (Throwable $error) {
        $threw = true;
    }
    $failures[$stage] = [
        'threw' => $threw,
        'preserved' => file_get_contents($target) === $originalText,
        'temps' => count(glob($target . '.tmp.*') ?: []),
        'snapshot' => getDurableStorageRuntimeSnapshot()
    ];
}

putenv('FVPLUS_STORAGE_FAILURE_STAGE=directory-flush');
$directoryFlushResult = writeDurableFileAtomic($target, json_encode(['value' => 'directory-flush']));

putenv('FVPLUS_STORAGE_FAILURE_STAGE=last-good');
$lastGoodBefore = file_get_contents($target . '.lastgood');
writeJsonObjectWithLastGood($target, ['value' => 'primary-committed']);
$lastGoodAfter = file_get_contents($target . '.lastgood');

putenv('FVPLUS_STORAGE_FAILURE_INJECTION=0');
putenv('FVPLUS_STORAGE_FAILURE_STAGE=');
file_put_contents($target, '{corrupt-primary');
$recovered = recoverJsonObjectFromLastGood($target);
file_put_contents($target, '{corrupt-primary-again');
file_put_contents($target . '.lastgood', '{corrupt-last-good');
$corruptLastGood = recoverJsonObjectFromLastGood($target);

echo json_encode([
    'failures' => $failures,
    'directoryFlushResult' => $directoryFlushResult,
    'lastGoodPreserved' => $lastGoodBefore === $lastGoodAfter,
    'recovered' => $recovered,
    'corruptLastGood' => $corruptLastGood
], JSON_UNESCAPED_SLASHES);
`;

test('durable writer preserves committed data across every injected failure stage', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-durable-storage-'));
    const harnessPath = path.join(tempDir, 'storage.php');
    const documentRoot = path.join(tempDir, 'document-root');
    const storageDir = path.join(tempDir, 'storage');
    fs.mkdirSync(documentRoot, { recursive: true });
    fs.mkdirSync(storageDir, { recursive: true });
    fs.writeFileSync(harnessPath, harness, 'utf8');
    try {
        const result = JSON.parse(execFileSync('php', [harnessPath], {
            cwd: repoRoot,
            encoding: 'utf8',
            timeout: 120000,
            env: {
                ...process.env,
                FVPLUS_TEST_CONFIG_DIR: path.join(tempDir, 'config'),
                FVPLUS_TEST_SOURCE_DIR: path.join(tempDir, 'runtime'),
                FVPLUS_TEST_DOCUMENT_ROOT: documentRoot,
                FVPLUS_TEST_STORAGE_DIR: storageDir
            }
        }));
        for (const stage of ['parent-create', 'read-only', 'temp-create', 'temp-write', 'interrupted-write', 'disk-full', 'file-flush', 'rename']) {
            assert.equal(result.failures[stage].threw, true, `${stage} must report failure`);
            assert.equal(result.failures[stage].preserved, true, `${stage} must preserve the committed target`);
            assert.equal(result.failures[stage].temps, 0, `${stage} must remove temporary files`);
            assert.equal(result.failures[stage].snapshot.ok, false);
            assert.equal(result.failures[stage].snapshot.failedStage, stage);
            assert.equal(result.failures[stage].snapshot.traceId, 'fv-storage-test');
            assert.equal(result.failures[stage].snapshot.transactionId, 'tx-storage-test');
        }
        assert.equal(result.directoryFlushResult.ok, true);
        assert.equal(result.directoryFlushResult.directoryFlushed, false);
        assert.equal(result.lastGoodPreserved, true);
        assert.deepEqual(result.recovered, { value: 'original' });
        assert.equal(result.corruptLastGood, null);
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

test('durable writer refuses traversal before touching outside bytes or creating directories', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-durable-boundary-'));
    try {
        const config = path.join(tempDir, 'config');
        const runtime = path.join(tempDir, 'runtime');
        const outside = path.join(tempDir, 'outside');
        const documentRoot = path.join(tempDir, 'document-root');
        for (const dir of [config, runtime, outside, documentRoot]) fs.mkdirSync(dir);
        const sentinel = path.join(outside, 'sentinel.json');
        fs.writeFileSync(sentinel, 'outside-original');
        fs.writeFileSync(`${sentinel}.lastgood`, 'outside-lastgood');
        const code = `
$_SERVER['DOCUMENT_ROOT'] = ${phpSingleQuote(documentRoot)};
require_once ${phpSingleQuote(libPath)};
$rejected = [];
foreach ([
    $configDir . '/../outside/sentinel.json',
    $configDir . '//..///outside/sentinel.json',
    $configDir . '/missing/../../outside/sentinel.json',
    $configDir . '/../outside/new/deep/state.json',
    $configDir . '/../outside/sentinel.json.lastgood',
    $configDir . '/./state.json',
    $configDir . '/missing/../state.json',
    $configDir . '-escape/state.json'
] as $target) {
    try { writeJsonObjectAtomic($target, ['value' => 'escaped']); $rejected[] = false; }
    catch (RuntimeException $error) { $rejected[] = true; }
}
$payload = ['fixture' => 'preserved', 'schemaVersion' => 1];
writeJsonObjectWithLastGood($configDir . '/docker.json', $payload);
writeJsonObjectWithLastGood($configDir . '/vm.prefs.json', $payload);
writeJsonObjectWithLastGood($configDir . '/docker.metadata.json', $payload);
writeJsonObjectAtomic($configDir . '//backups///new/snapshot.json', $payload);
writeDurableFileAtomic($sourceDir . '/styles/generated/theme.css', 'fixture-css');
writeDurableFileAtomic($configDir . '/images/custom/icon.svg', 'fixture-icon');
writeDurableFileAtomic(getenv('FVPLUS_TEST_STORAGE_DIR') . '/native/autostart', "fixture-container 5\\n");
echo json_encode(['rejected' => $rejected]);
`;
        const result = JSON.parse(execFileSync('php', ['-r', code], {
            cwd: repoRoot, encoding: 'utf8',
            env: {
                ...process.env,
                FVPLUS_TEST_CONFIG_DIR: config,
                FVPLUS_TEST_SOURCE_DIR: runtime,
                FVPLUS_TEST_STORAGE_DIR: path.join(tempDir, 'host-fixture')
            }
        }));
        assert.deepEqual(result.rejected, Array(8).fill(true));
        assert.equal(fs.readFileSync(sentinel, 'utf8'), 'outside-original');
        assert.equal(fs.readFileSync(`${sentinel}.lastgood`, 'utf8'), 'outside-lastgood');
        assert.deepEqual(fs.readdirSync(outside).sort(), ['sentinel.json', 'sentinel.json.lastgood']);
        assert.equal(fs.existsSync(path.join(config, 'missing')), false);
        assert.equal(fs.existsSync(`${config}-escape`), false);
        const jsonBytes = '{"fixture":"preserved","schemaVersion":1}';
        for (const name of ['docker.json', 'vm.prefs.json', 'docker.metadata.json']) {
            assert.equal(fs.readFileSync(path.join(config, name), 'utf8'), jsonBytes);
            assert.equal(fs.readFileSync(path.join(config, `${name}.lastgood`), 'utf8'), jsonBytes);
        }
        assert.equal(fs.readFileSync(path.join(config, 'backups/new/snapshot.json'), 'utf8'), jsonBytes);
        assert.equal(fs.readFileSync(path.join(runtime, 'styles/generated/theme.css'), 'utf8'), 'fixture-css');
        assert.equal(fs.readFileSync(path.join(config, 'images/custom/icon.svg'), 'utf8'), 'fixture-icon');
        assert.equal(fs.readFileSync(path.join(tempDir, 'host-fixture/native/autostart'), 'utf8'), 'fixture-container 5\n');
        const tempFiles = fs.readdirSync(tempDir, { recursive: true }).filter(name => name.includes('.tmp.'));
        assert.deepEqual(tempFiles, []);
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

test('durable configuration surfaces use the shared storage service', () => {
    const lib = [
        'lib.php',
        'lib.storage.php',
        'lib.theme-update-plan.php',
        'lib.theme-workspace.php',
        'lib.folder-mutations.php',
        'lib.docker-order.php',
        'lib.docker-batch-wait-state.php',
        'lib.custom-icon-storage.php'
    ].map((name) => fs.readFileSync(path.join(serverRoot, name), 'utf8')).join('\n');
    const diagnostics = fs.readFileSync(path.join(serverRoot, 'lib.diagnostics.php'), 'utf8');
    const iconUpload = fs.readFileSync(path.join(serverRoot, 'lib.custom-icon-actions.php'), 'utf8');
    assert.match(lib, /function ensureConfiguredRequestTokenFile[\s\S]*?withConfigMutationLock[\s\S]*?writeDurableFileAtomic\(\$path, bin2hex\(random_bytes\(24\)\), \['mode' => 0600\]\)/);
    assert.match(lib, /writeDurableFileAtomic\(getLegacyMigrationMarkerPath/);
    assert.match(lib, /writeJsonObjectWithLastGood\(getThemeWorkspacePath/);
    assert.match(lib, /writeJsonObjectWithLastGood\(\$filePath, \[\]\)/);
    assert.match(lib, /function writeTrackedDockerOrderFile[\s\S]*?writeDurableFileAtomic\(\$path, \$content/);
    assert.match(lib, /function fvplusCopyCustomIconStorageFile[\s\S]*?writeDurableFileAtomic\(\$targetPath, \$contents/);
    assert.match(diagnostics, /writeJsonObjectWithLastGood\(\$path, array_values\(\$events\)\)/);
    assert.match(iconUpload, /writeDurableFileAtomic\(\$targetPath, \$iconContents/);
});
