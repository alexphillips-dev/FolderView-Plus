import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runConfigWriteFixture, runConcurrentConfigWriters } from './helpers/config-write-fixture.mjs';

test('rejected writes retain external edits and corrupt sidecars for normal restart reconciliation', () => {
    for (const type of ['docker', 'vm']) for (const request of [{ external: true }, { corruptMetadata: true }]) {
        const result = runConfigWriteFixture({ type, restart: true, ...request });
        assert.deepEqual(result.after, result.before);
        assert.ok(result.error);
        assert.equal(result.metadata.folderRevision, request.external ? 2 : 1);
        assert.equal(result.metadata.externalChangeCount, request.external ? 1 : 0);
    }
});

test('independent writers wait for failed-write compensation and retain a valid retry revision', async () => {
    for (const type of ['docker', 'vm']) {
        const result = await runConcurrentConfigWriters(type);
        assert.equal(result.blocked, true);
        assert.match(result.failed.error, /Failed to atomically replace durable payload/);
        assert.doesNotMatch(result.failed.error, /Fixture barrier/);
        assert.equal(result.winner.error, '');
        assert.equal(result.winner.metadata.folderRevision, 2);
        assert.equal(result.winner.metadata.prefsRevision, 1);
        assert.equal(result.winner.metadata.externalChangeCount, 0);
        const saved = JSON.parse(Buffer.from(result.winner.after['.json'][0], 'base64').toString('utf8'));
        assert.deepEqual(Object.keys(saved), ['winner']);
    }
});

const repoRoot = path.resolve(process.cwd());
const pluginRoot = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus'
);
const libPath = path.join(pluginRoot, 'server/lib.php');
const prefsEndpoint = fs.readFileSync(path.join(pluginRoot, 'server/prefs.php'), 'utf8');
const prefsEndpointBody = prefsEndpoint.replace(/^<\?php\s+require_once\([^;]+;\s*/u, '');
const readEndpoint = fs.readFileSync(path.join(pluginRoot, 'server/read.php'), 'utf8');
const folderEditor = fs.readFileSync(path.join(pluginRoot, 'scripts/folder.js'), 'utf8');
const folderEditorRules = fs.readFileSync(path.join(pluginRoot, 'scripts/folder.editor.rules.js'), 'utf8');
const settingsRuntime = fs.readFileSync(path.join(pluginRoot, 'scripts/folderviewplus.activity-diagnostics.js'), 'utf8');
const diagnosticsLib = [
    'lib.diagnostics.php',
    'lib.diagnostics-integrity.php'
].map((name) => fs.readFileSync(path.join(pluginRoot, 'server', name), 'utf8')).join('\n');
const supportBundleLib = fs.readFileSync(path.join(pluginRoot, 'server/lib.diagnostics-support-bundle.php'), 'utf8');
const iconEndpoint = fs.readFileSync(path.join(pluginRoot, 'server/lib.custom-icon-endpoint-foundation.php'), 'utf8');

const phpSingleQuote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const buildHarness = () => `<?php
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
$_SERVER['HTTP_X_FV_TRACE'] = 'fv-metadata-test';
$_SERVER['HTTP_X_FV_TRANSACTION'] = 'tx-metadata-test';
require_once ${phpSingleQuote(libPath)};

$folderOne = [
    'one' => [
        'name' => 'One',
        'containers' => ['alpha']
    ]
];
writeRawFolderMap('docker', $folderOne);
$afterFolderWrite = readConfigMetadata('docker', true);
$legacyMetadata = normalizeConfigMetadata([], 'docker');

$prefs = defaultTypePrefs();
$prefs['sortMode'] = 'manual';
writeTypePrefs('docker', $prefs, str_repeat('f', 64));
$afterPrefsWrite = readConfigMetadata('docker', true);
$diskDefaults = defaultConfigMetadata('docker');

// Complete metadata must also normalize in isolation, e.g. while inspecting a backup.
class InaccessibleMetadataPayload {
    public function url_stat($path, $flags) {
        throw new RuntimeException('Unexpected payload lookup during metadata normalization');
    }
}
stream_wrapper_register('fvmetadata', InaccessibleMetadataPayload::class);
$savedDir = $configDir;
try {
    $configDir = 'fvmetadata://isolated';
    $isolatedMetadata = normalizeConfigMetadata($afterPrefsWrite, 'docker');
} finally {
    $configDir = $savedDir;
    stream_wrapper_unregister('fvmetadata');
}

$originalFolderRevision = (int)$afterPrefsWrite['folderRevision'];
assertExpectedConfigRevision('docker', 'folder', (string)$originalFolderRevision);
writeRawFolderMap('docker', [
    'one' => [
        'name' => 'One updated',
        'containers' => ['alpha']
    ]
]);
$afterSecondFolderWrite = readConfigMetadata('docker', true);

$staleSaveRejected = false;
try {
    assertExpectedConfigRevision('docker', 'folder', (string)$originalFolderRevision);
} catch (FVPlusConfigConflictException $error) {
    $staleSaveRejected = true;
}

$folderPath = getFolderFilePath('docker');
file_put_contents($folderPath, json_encode([
    'one' => [
        'name' => 'Externally edited',
        'containers' => ['alpha']
    ]
], JSON_UNESCAPED_SLASHES));
$afterExternalEdit = readConfigMetadata('docker', true);

$metadataPath = getConfigMetadataPath('docker');
file_put_contents($metadataPath, '{broken');
$afterRecovery = readConfigMetadata('docker', true);
$storedFolders = json_decode(file_get_contents($folderPath), true);
$_SERVER['SCRIPT_FILENAME'] = 'prefs.php';
$_SERVER['REQUEST_METHOD'] = 'GET';
$_GET['type'] = 'docker';
ob_start();
eval(${phpSingleQuote(prefsEndpointBody)});
$publicPrefs = json_decode(ob_get_clean(), true);
$prefs['hideEmptyFolders'] = true;
file_put_contents(getTypePrefsPath('docker'), json_encode($prefs, JSON_UNESCAPED_SLASHES));
$afterExternalPrefs = readConfigMetadata('docker', true);

echo json_encode([
    'legacyMetadata' => $legacyMetadata,
    'isolatedMetadata' => $isolatedMetadata,
    'diskDefaults' => $diskDefaults,
    'afterFolderWrite' => $afterFolderWrite,
    'afterPrefsWrite' => $afterPrefsWrite,
    'afterSecondFolderWrite' => $afterSecondFolderWrite,
    'afterExternalEdit' => $afterExternalEdit,
    'afterRecovery' => $afterRecovery,
    'publicPrefs' => $publicPrefs,
    'afterExternalPrefs' => $afterExternalPrefs,
    'staleSaveRejected' => $staleSaveRejected,
    'storedFolders' => $storedFolders,
    'metadataPrimaryValid' => is_array(json_decode(file_get_contents($metadataPath), true)),
    'metadataLastGoodExists' => is_file($metadataPath . '.lastgood')
], JSON_UNESCAPED_SLASHES);
`;

const runHarness = () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-config-metadata-'));
    const harnessPath = path.join(tempDir, 'metadata.php');
    const runtimeDir = path.join(tempDir, 'runtime');
    const documentRoot = path.join(tempDir, 'document-root');
    fs.mkdirSync(runtimeDir, { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'config'));
    fs.mkdirSync(documentRoot, { recursive: true });
    fs.writeFileSync(harnessPath, buildHarness(), 'utf8');
    try {
        return JSON.parse(execFileSync('php', [harnessPath], {
            cwd: repoRoot,
            encoding: 'utf8',
            timeout: 120000,
            env: {
                ...process.env,
                FVPLUS_TEST_CONFIG_DIR: path.join(tempDir, 'config'),
                FVPLUS_TEST_SOURCE_DIR: runtimeDir,
                FVPLUS_TEST_DOCUMENT_ROOT: documentRoot
            }
        }));
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
};

test('configuration metadata revisions track writes, reject stale saves, and recover atomically', () => {
    const result = runHarness();

    assert.equal(result.afterFolderWrite.schemaVersion, 1);
    assert.equal(result.afterFolderWrite.type, 'docker');
    assert.equal(result.afterFolderWrite.folderRevision, 1);
    assert.equal(result.afterFolderWrite.prefsRevision, 0);
    assert.equal(result.afterFolderWrite.lastTraceId, 'fv-metadata-test');
    assert.equal(result.afterFolderWrite.lastTransactionId, 'tx-metadata-test');
    assert.match(result.afterFolderWrite.lastMutationAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.match(result.afterFolderWrite.folderSha256, /^[a-f0-9]{64}$/);

    assert.equal(result.afterPrefsWrite.folderRevision, 1);
    assert.equal(result.afterPrefsWrite.prefsRevision, 1);
    assert.match(result.afterPrefsWrite.prefsSha256, /^[a-f0-9]{64}$/);
    assert.match(result.afterPrefsWrite.prefsMutationReceipt, /^[a-f0-9]{64}$/);

    assert.deepEqual(result.isolatedMetadata, result.afterPrefsWrite);
    assert.equal(result.legacyMetadata.folderRevision, 1);
    assert.equal(result.legacyMetadata.prefsRevision, 0);
    assert.equal(result.legacyMetadata.folderSha256, '');
    assert.equal(result.legacyMetadata.createdAt, result.legacyMetadata.updatedAt);
    assert.match(result.legacyMetadata.createdAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(result.diskDefaults.folderSha256, result.afterPrefsWrite.folderSha256);
    assert.equal(result.diskDefaults.prefsSha256, result.afterPrefsWrite.prefsSha256);

    assert.equal(result.afterSecondFolderWrite.folderRevision, 2);
    assert.equal(result.staleSaveRejected, true);
    assert.equal(result.afterExternalEdit.folderRevision, 3);
    assert.equal(result.afterExternalEdit.externalChangeCount, 1);
    assert.match(result.afterExternalEdit.lastExternalChangeAt, /^\d{4}-\d{2}-\d{2}T/);

    assert.equal(result.afterRecovery.folderRevision, 3);
    assert.equal(result.afterRecovery.folderSha256, result.afterExternalEdit.folderSha256);
    assert.equal(result.publicPrefs.ok, true);
    assert.equal(result.publicPrefs.metadata.prefsRevision, result.afterRecovery.prefsRevision);
    assert.equal(result.publicPrefs.metadata.folderRevision, result.afterRecovery.folderRevision);
    assert.equal(Object.hasOwn(result.publicPrefs.metadata, 'prefsMutationReceipt'), false);
    assert.equal(result.afterExternalPrefs.prefsRevision, result.afterRecovery.prefsRevision + 1);
    assert.equal(Object.hasOwn(result.afterExternalPrefs, 'prefsMutationReceipt'), false);
    assert.equal(result.metadataPrimaryValid, true);
    assert.equal(result.metadataLastGoodExists, true);
    assert.deepEqual(Object.keys(result.storedFolders), ['one']);
    assert.equal(result.storedFolders.one.name, 'Externally edited');
    assert.equal(Object.hasOwn(result.storedFolders, 'metadata'), false, 'legacy folder map format must remain unchanged');
});

test('API and editor contracts expose revisions without breaking the legacy folder response', () => {
    assert.match(prefsEndpoint, /\$expectedRevision = \(string\)\(\$_POST\['expectedRevision'\] \?\? ''\)/);
    assert.match(prefsEndpoint, /assertExpectedConfigRevision\(\$type, 'prefs', \$expectedRevision, \$metadata\)/);
    assert.match(prefsEndpoint, /\$expectedRecoveryRevision = \$_POST\['expectedRecoveryRevision'\]/);
    assert.match(readEndpoint, /\$_GET\['includeMetadata'\]/);
    assert.match(readEndpoint, /header\('X-FV-Folder-Revision: '/);
    assert.match(folderEditor, /folderEditorExpectedFolderRevision/);
    const submitEditor = fs.readFileSync(path.join(pluginRoot, 'scripts/folder.editor.submit.js'), 'utf8');
    assert.match(folderEditor, /folderEditorSubmit\.createSubmitHandler\(/);
    assert.match(submitEditor, /expectedRevision:\s*folderEditorExpectedFolderRevision/);
    assert.match(folderEditorRules, /filter\(\(\[key\]\) => key !== '_metadata'\)/);
    assert.match(settingsRuntime, /filter\(\(\[key\]\) => key !== '_metadata'\)/);
});

test('metadata integrity is visible in diagnostics and the sanitized support bundle', () => {
    assert.match(diagnosticsLib, /function diagnosticsBuildConfigMetadataIntegrity\(string \$type\): array/);
    assert.match(diagnosticsLib, /'configurationMetadata'\s*=>\s*\$configMetadataIntegrity/);
    assert.match(supportBundleLib, /'configurationMetadata'\s*=>\s*diagnosticsProjectCorrelationIds\(\[/);
    assert.match(supportBundleLib, /'externalChangeCount'\s*=>/);
    assert.match(supportBundleLib, /'lastTransactionId'\s*=>/);
    assert.match(supportBundleLib, /'transactionId'\s*=>\s*diagnosticsCurrentTransactionId\(\)/);
});

test('custom icon metadata uses atomic primary and last-good writes', () => {
    assert.match(iconEndpoint, /writeJsonObjectWithLastGood\(\$path, \$payload\)/);
    assert.match(iconEndpoint, /recoverJsonObjectFromLastGood\(\$path\)/);
});
