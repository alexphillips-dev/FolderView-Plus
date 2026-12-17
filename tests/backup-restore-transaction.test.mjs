import test from 'node:test';
import { runConfigWriteFixture } from './helpers/config-write-fixture.mjs';

test('backup restore retains exact files and revisions after a nested metadata failure', () => {
    for (const type of ['docker', 'vm']) for (const kind of ['folder', 'prefs']) {
        const result = runConfigWriteFixture({ type, kind, operation: 'backup' });
        assert.ok(result.observed, `${type}/${kind}: ${result.error}`);
        assert.ok(result.error);
        assert.deepEqual(result.after, result.before);
        assert.equal(result.otherUnchanged, true);
    }
});
import { runCaptureFixture } from './helpers/transaction-capture.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const quote = value => `'${String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

const exerciseRestore = type => {
    const base = fs.realpathSync(os.tmpdir());
    const temp = fs.mkdtempSync(path.join(base, 'fvplus-recovery-'));
    const documentRoot = path.join(temp, 'host');
    fs.mkdirSync(documentRoot);
    fs.mkdirSync(path.join(temp, 'config'));
    const native = path.join(temp, 'config', 'autostart');
    fs.writeFileSync(native, 'fixture-b 5\nfixture-a 10\n');
    const code = `
class DockerClient {
    public function getDockerContainers(): array { return []; }
    public function getDockerJSON(string $path): array { return []; }
}
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
require ${quote(path.join(server, 'lib.php'))};
$type = ${quote(type)}; $other = $type === 'docker' ? 'vm' : 'docker';
writeRawFolderMap($other, ['unrelated' => ['name' => 'Unrelated']]);
writeTypePrefs($other, defaultTypePrefs());
$otherBefore = [readRawFolderMap($other), readTypePrefs($other), readConfigMetadata($other, false)];
$savedFolders = normalizeFolderMapPayload([
    'alpha' => ['name' => 'Saved alpha', 'containers' => ['fixture-a']],
    'beta' => ['name' => 'Saved beta', 'containers' => ['fixture-b'], 'parentId' => 'alpha']
]);
$savedPrefs = normalizeTypePrefs([
    'sortMode' => 'manual', 'manualOrder' => ['beta', 'alpha'], 'pinnedFolderIds' => ['alpha'],
    'hiddenFolderIds' => ['beta'], 'hideEmptyFolders' => true,
    'settingsTable' => ['nameWidth' => 'wide', 'columns' => ['members' => false]],
    'folderDefaults' => ['sourceId' => 'alpha', 'profile' => ['settings' => ['preview' => 2]]],
    'autoRules' => [['id' => 'rule-fixture', 'folderId' => 'alpha', 'kind' => 'name_regex', 'pattern' => '^fixture', 'enabled' => true]],
    'dashboard' => ['layout' => 'compactmatrix'], 'backupSchedule' => ['retention' => 1]
]);
$currentFolders = normalizeFolderMapPayload(['current' => ['name' => 'Current folder']]);
$currentPrefs = normalizeTypePrefs(['sortMode' => 'alpha', 'hideEmptyFolders' => false, 'backupSchedule' => ['retention' => 1]]);
function seedFixture(string $type, array $folders, array $prefs): void {
    foreach (listBackupSnapshots($type) as $entry) { unlink(getBackupSnapshotPath($type, $entry['name'])); }
    writeRawFolderMap($type, $folders); writeTypePrefs($type, $prefs);
}
function captureFixture(string $type): array {
    $paths = [];
    foreach ([getFolderFilePath($type), getTypePrefsPath($type), getConfigMetadataPath($type)] as $file) {
        $paths[] = $file; $paths[] = getLastGoodJsonPath($file);
    }
    $paths[] = fvplusEnvironmentDockerAutostartPath();
    return fvplusEnvironmentCaptureFiles($paths);
}
$result = [];
foreach (['named', 'latest', 'undo'] as $mode) {
    seedFixture($type, $savedFolders, $savedPrefs);
    $target = createBackupSnapshot($type, $mode === 'undo' ? 'before-prefs-update' : 'manual');
    touch(getBackupSnapshotPath($type, $target['name']), time() - 120);
    writeRawFolderMap($type, $currentFolders); writeTypePrefs($type, $currentPrefs);
    $revisionBefore = readConfigMetadata($type, false);
    $restore = $mode === 'latest' ? restoreLatestBackupSnapshot($type)
        : ($mode === 'undo' ? restoreLatestUndoBackupSnapshot($type)
            : restoreBackupSnapshot($type, $target['name'], ['createSafetyBackup' => true]));
    $revisionAfter = readConfigMetadata($type, false);
    $result[$mode] = [
        'targetRestored' => $restore['name'] === $target['name'],
        'foldersRestored' => readRawFolderMap($type) === $savedFolders,
        'prefsRestored' => readTypePrefs($type) === $savedPrefs,
        'newRevision' => $revisionAfter['folderRevision'] > $revisionBefore['folderRevision'] && $revisionAfter['prefsRevision'] > $revisionBefore['prefsRevision']
    ];
    if ($mode !== 'undo') {
        $backup = $restore['backup'] ?? [];
        $result[$mode]['safetyExists'] = !empty($backup['name']) && is_file(getBackupSnapshotPath($type, $backup['name']));
        $result[$mode]['retainedCount'] = count(listBackupSnapshots($type));
        if ($result[$mode]['safetyExists']) {
            restoreBackupSnapshot($type, $backup['name']);
            $result[$mode]['undoRestoredCurrent'] = readRawFolderMap($type) === $currentFolders && readTypePrefs($type) === $currentPrefs;
        }
    }
}
seedFixture($type, $currentFolders, $currentPrefs);
$legacy = $type . '-legacy.json';
writeJsonObjectAtomic(getBackupSnapshotPath($type, $legacy), $savedFolders);
restoreBackupSnapshot($type, $legacy);
$result['legacy'] = readRawFolderMap($type) === $savedFolders && readTypePrefs($type) === $currentPrefs;
$emptySections = $type . '-empty-sections.json';
writeJsonObjectAtomic(getBackupSnapshotPath($type, $emptySections), [
    'folders' => $savedFolders, 'prefs' => ['settingsTable' => (object)[], 'folderDefaults' => []]
]);
restoreBackupSnapshot($type, $emptySections);
$result['emptySections'] = readTypePrefs($type) === normalizeTypePrefs([]);
$indexedLegacy = $type . '-indexed.json';
writeJsonObjectAtomic(getBackupSnapshotPath($type, $indexedLegacy), [
    ['name' => 'Indexed', 'containers' => ['fixture-member' => ['metadata' => 'historical']]]
]);
restoreBackupSnapshot($type, $indexedLegacy);
$indexedFolders = readRawFolderMap($type);
$result['indexedLegacy'] = array_keys($indexedFolders) === [0]
    && $indexedFolders[0]['containers'] === ['fixture-member'];
seedFixture($type, [], $currentPrefs);
$empty = createBackupSnapshot($type, 'before-import-empty');
writeRawFolderMap($type, $savedFolders);
$restoredEmpty = restoreLatestUndoBackupSnapshot($type);
$result['emptyUndo'] = $restoredEmpty['name'] === $empty['name'] && count(readRawFolderMap($type)) === 0;
seedFixture($type, $savedFolders, $savedPrefs);
$target = createBackupSnapshot($type, 'manual');
writeRawFolderMap($type, []);
$restore = restoreBackupSnapshot($type, $target['name'], ['createSafetyBackup' => true]);
$emptySafety = $restore['backup'] ?? [];
$result['emptySafety'] = !empty($emptySafety['name']) && readBackupSnapshot($type, $emptySafety['name'])['count'] === 0;
seedFixture($type, $savedFolders, $savedPrefs);
$target = createBackupSnapshot($type, 'manual');
touch(getBackupSnapshotPath($type, $target['name']), time() - 120);
writeRawFolderMap($type, []);
writeTypePrefs($type, array_replace_recursive($currentPrefs, ['backupSchedule' => ['retention' => 25]]));
createBackupSnapshot($type, 'before-import-empty');
writeRawFolderMap($type, $currentFolders);
$restore = restoreLatestBackupSnapshot($type);
$result['latestSkipsEmpty'] = $restore['name'] === $target['name'] && readRawFolderMap($type) === $savedFolders;
foreach (['latest' => 'restoreLatestBackupSnapshot', 'undo' => 'restoreLatestUndoBackupSnapshot'] as $mode => $action) {
    seedFixture($type, $savedFolders, $savedPrefs);
    $target = createBackupSnapshot($type, 'before-import');
    $name = $type . '-newest-broken.json';
    $broken = ['reason' => 'before-import', 'createdAt' => '2099-01-01T00:00:00.000000+00:00', 'folders' => ['broken' => false]];
    writeJsonObjectAtomic(getBackupSnapshotPath($type, $name), $broken);
    writeRawFolderMap($type, $currentFolders); writeTypePrefs($type, $currentPrefs);
    $listed = listBackupSnapshots($type)[0];
    $restored = $action($type);
    $result['skipsMalformed'][$mode] = $listed['name'] === $name && $listed['count'] === null
        && $restored['name'] === $target['name'] && readRawFolderMap($type) === $savedFolders && readTypePrefs($type) === $savedPrefs;
}
seedFixture($type, $savedFolders, array_replace_recursive($savedPrefs, ['backupSchedule' => ['retention' => 2]]));
$target = createBackupSnapshot($type, 'manual');
$brokenName = $type . '-newest-broken.json';
writeJsonObjectAtomic(getBackupSnapshotPath($type, $brokenName), $broken);
$new = createBackupSnapshot($type, 'scheduled');
$result['retainsUsable'] = array_column(listBackupSnapshots($type), 'name') === [$new['name'], $target['name']]
    && $new['pruned'] === [$brokenName];
$before = captureFixture($type);
try { restoreLatestBackupSnapshot($type, $target['name']); $result['rejectsStaleReview'] = false; }
catch (FVPlusConfigConflictException $failure) {
    $result['rejectsStaleReview'] = $before === captureFixture($type) && count(listBackupSnapshots($type)) === 2;
}
$result['acceptsExactReview'] = restoreLatestBackupSnapshot($type, $new['name'])['name'] === $new['name'];

seedFixture($type, $savedFolders, $savedPrefs);
$reviewed = createBackupSnapshot($type, 'manual');
$row = listBackupSnapshots($type, true)[0];
$request = static function (array $fields, string $method = 'POST'): array {
    $endpoint = 'backup.php';
    $_REQUEST = $fields;
    $_GET = $method === 'GET' ? $fields : [];
    $_POST = $method === 'POST' ? $fields : [];
    $_SERVER['REQUEST_METHOD'] = $method;
    $_SERVER['SCRIPT_NAME'] = $_SERVER['REQUEST_URI'] = "/plugins/folderview.plus/server/$endpoint";
    $_SERVER['SCRIPT_FILENAME'] = ${quote(path.join(server, 'backup.php'))};
    $_SERVER['HTTP_X_FV_REQUEST'] = '1';
    $_SERVER['HTTP_X_FV_TOKEN'] = getConfiguredRequestToken();
    if ($method === 'POST') $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce($endpoint, $fields['action'])['nonce'];
    else unset($_SERVER['HTTP_X_FV_NONCE']);
    $body = str_replace('/usr/local/emhttp/plugins/folderview.plus/server/', str_replace(chr(92), '/', dirname($_SERVER['SCRIPT_FILENAME'])) . '/',
        substr(file_get_contents($_SERVER['SCRIPT_FILENAME']), 5));
    http_response_code(200);
    ob_start(); eval($body);
    return ['status' => http_response_code(), 'body' => json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)];
};
$targetPath = getBackupSnapshotPath($type, $reviewed['name']);
$reviewedBytes = file_get_contents($targetPath);
$replacement = readJsonObjectFile(getBackupSnapshotPath($type, $reviewed['name']));
$replacement['folders'] = $currentFolders;
writeJsonObjectAtomic(getBackupSnapshotPath($type, $reviewed['name']), fvplusJsonTypeConfig($replacement));
$before = captureFixture($type);
try { restoreLatestBackupSnapshot($type, $row['name'], $row['reviewHash']); $result['rejectsReplacement'] = false; }
catch (FVPlusConfigConflictException $failure) {
    $result['rejectsReplacement'] = $before === captureFixture($type) && count(listBackupSnapshots($type)) === 1;
}
$restorePost = ['type' => $type, 'action' => 'restore', 'name' => $row['name'], 'createSafetyBackup' => true, 'reviewHash' => $row['reviewHash']];
$replacedNamed = $request($restorePost);
$result['rejectsNamedReplacement'] = $replacedNamed['status'] === 409 && $before === captureFixture($type)
    && count(listBackupSnapshots($type)) === 1;
unlink($targetPath);
$missingNamed = $request($restorePost);
$result['rejectsMissingReview'] = $missingNamed['status'] === 409 && $before === captureFixture($type)
    && count(listBackupSnapshots($type)) === 0;
file_put_contents($targetPath, $reviewedBytes);
$restoredNamed = $request($restorePost);
$result['acceptsReviewedBytes'] = $restoredNamed['status'] === 200 && $restoredNamed['body']['restore']['name'] === $row['name']
    && readRawFolderMap($type) === $savedFolders;
$result['restoreSyncStatus'] = $restoredNamed['body']['restore']['dockerOrderSync'] ?? null;

$globalOld = createGlobalRollbackSnapshot('manual');
$brokenGlobal = 'global-20990101-000000-broken.json';
writeJsonObjectAtomic(getGlobalRollbackSnapshotPath($brokenGlobal), ['createdAt' => '2099-01-01T00:00:00Z']);
$globalNew = createGlobalRollbackSnapshot('manual');
$prunedGlobal = pruneGlobalRollbackSnapshots(2, [$globalNew['name']]);
$result['globalRetainsUsable'] = $prunedGlobal === [$brokenGlobal]
    && array_column(listGlobalRollbackSnapshots(), 'name') === [$globalNew['name'], $globalOld['name']];

seedFixture($type, $savedFolders, $savedPrefs);
$prior = createBackupSnapshot($type, 'before-import');
$target = createBackupSnapshot($type, 'manual', false);
writeRawFolderMap($type, $currentFolders); writeTypePrefs($type, $currentPrefs);
$interrupted = createBackupSnapshot($type, 'before-restore-012345abcdef', false);
$bulkInterrupted = createBackupSnapshot($type, 'before-folder-editor-bulk-move', false);
try {
    restoreBackupSnapshot($type, $target['name'], ['createSafetyBackup' => true,
        'afterStage' => static function(): void { throw new RuntimeException('Injected restore failure.'); }]);
} catch (RuntimeException $failure) {
    $result['failureLeavesHistory'] = count(listBackupSnapshots($type)) === 4 && readRawFolderMap($type) === $currentFolders;
}
$result['undoSkipsNoop'] = restoreLatestUndoBackupSnapshot($type)['name'] === $prior['name']
    && is_file(getBackupSnapshotPath($type, $interrupted['name']))
    && is_file(getBackupSnapshotPath($type, $bulkInterrupted['name'])) && readRawFolderMap($type) === $savedFolders;

$undoPrefs = normalizeTypePrefs(['backupSchedule' => ['retention' => 10]]);
seedFixture($type, $savedFolders, $undoPrefs);
$beforeAlpha = applyFolderBatchOperations($type, ['deletes' => ['alpha'], 'backupReason' => 'before-delete-alpha'],
    readConfigMetadata($type, false)['folderRevision'])['backup'];
$beforeBeta = applyFolderBatchOperations($type, ['deletes' => ['beta'], 'backupReason' => 'before-delete-beta'],
    readConfigMetadata($type, false)['folderRevision'])['backup'];
createBackupSnapshot($type, 'before-import-unchanged');
$result['undoProgresses'] = restoreLatestUndoBackupSnapshot($type)['name'] === $beforeBeta['name']
    && array_keys(readRawFolderMap($type)) === ['beta']
    && restoreLatestUndoBackupSnapshot($type)['name'] === $beforeAlpha['name']
    && readRawFolderMap($type) === $savedFolders;
$before = captureFixture($type);
try { restoreLatestUndoBackupSnapshot($type); $result['undoExhausted'] = false; }
catch (RuntimeException $failure) {
    $result['undoExhausted'] = $failure->getMessage() === 'No undo-capable backups found.' && $before === captureFixture($type);
}
$newChange = createBackupSnapshot($type, 'before-delete-new-change');
writeRawFolderMap($type, $currentFolders);
$result['undoResumesAfterEdit'] = restoreLatestUndoBackupSnapshot($type)['name'] === $newChange['name']
    && readRawFolderMap($type) === $savedFolders;
writeJsonObjectAtomic(getFolderFilePath($type), fvplusJsonKeyedMap($currentFolders));
$result['undoRechecksExternalChange'] = restoreLatestUndoBackupSnapshot($type)['name'] === $newChange['name']
    && readRawFolderMap($type) === $savedFolders;

foreach (['folders', 'prefs', 'docker-order'] as $stage) {
    if ($stage === 'docker-order' && $type !== 'docker') continue;
    seedFixture($type, $savedFolders, $savedPrefs);
    $target = createBackupSnapshot($type, 'manual');
    writeRawFolderMap($type, $currentFolders); writeTypePrefs($type, $currentPrefs);
    $before = captureFixture($type); $error = '';
    try {
        restoreBackupSnapshot($type, $target['name'], ['createSafetyBackup' => true,
            'afterStage' => static function(string $actual) use ($stage): void {
                if ($actual === $stage) {
                    if ($actual === 'docker-order') writeDurableFileAtomic(fvplusEnvironmentDockerAutostartPath(), 'injected-change');
                    throw new RuntimeException('Injected restore failure.');
                }
            }
        ]);
    } catch (Throwable $failure) { $error = $failure->getMessage(); }
    $after = captureFixture($type);
    if ($stage === 'docker-order') {
        $result['independentNativeEditPreserved'] = $after[count($after) - 1]['content'] === 'injected-change';
        array_pop($before);
        array_pop($after);
    }
    $result['failures'][$stage] = ['error' => $error, 'unchanged' => $before === $after,
        'targetRetained' => is_file(getBackupSnapshotPath($type, $target['name']))];
}
foreach (['invalid-json', 'missing-folders', 'invalid-prefs', 'wrapped-prefs', 'invalid-rules', 'wrong-type', 'wrong-schema',
    'invalid-settings-table', 'wrapped-settings-table', 'invalid-folder-defaults', 'wrapped-folder-defaults',
    'invalid-folders', 'mixed-folders', 'invalid-membership'] as $kind) {
    seedFixture($type, $currentFolders, $currentPrefs);
    $name = $type . '-invalid.json';
    $payload = ['schemaVersion' => 1, 'type' => $type, 'folders' => $savedFolders, 'prefs' => $savedPrefs, 'reason' => 'before-import'];
    if ($kind === 'missing-folders') unset($payload['folders']);
    if ($kind === 'invalid-prefs') $payload['prefs'] = 'invalid';
    if ($kind === 'wrapped-prefs') $payload['prefs'] = [$savedPrefs];
    if ($kind === 'invalid-settings-table') $payload['prefs']['settingsTable'] = 'invalid';
    if ($kind === 'wrapped-settings-table') $payload['prefs']['settingsTable'] = [$savedPrefs['settingsTable']];
    if ($kind === 'invalid-folder-defaults') $payload['prefs']['folderDefaults'] = 'invalid';
    if ($kind === 'wrapped-folder-defaults') $payload['prefs']['folderDefaults'] = [$savedPrefs['folderDefaults']];
    if ($kind === 'invalid-rules') $payload['prefs'] = ['autoRules' => ['invalid']];
    if ($kind === 'wrong-type') $payload['type'] = $other;
    if ($kind === 'wrong-schema') $payload['schemaVersion'] = 999;
    if ($kind === 'invalid-folders') $payload['folders'] = ['corrupt'];
    if ($kind === 'mixed-folders') $payload['folders']['invalid'] = 'corrupt';
    if ($kind === 'invalid-membership') $payload['folders']['alpha']['containers'] = [['nested' => 'corrupt']];
    file_put_contents(getBackupSnapshotPath($type, $name), $kind === 'invalid-json' ? '{' : json_encode($payload));
    $before = captureFixture($type); $rejected = false;
    try { restoreBackupSnapshot($type, $name, ['createSafetyBackup' => true]); }
    catch (Throwable $failure) { $rejected = true; }
    $rows = listBackupSnapshots($type);
    $result['invalid'][$kind] = $rejected && $before === captureFixture($type) && count($rows) === 1 && $rows[0]['count'] === null;
}
$before = captureFixture($type);
$onlyInvalid = getBackupSnapshotPath($type, $name);
$invalidHash = hash_file('sha256', $onlyInvalid);
foreach (['latest' => 'restoreLatestBackupSnapshot', 'undo' => 'restoreLatestUndoBackupSnapshot'] as $mode => $action) {
    $rejected = false;
    try { $action($type); }
    catch (RuntimeException $failure) { $rejected = true; }
    $result['rejectsOnlyMalformed'][$mode] = $rejected && $before === captureFixture($type)
        && listBackupSnapshots($type)[0]['count'] === null && count(listBackupSnapshots($type)) === 1
        && hash_file('sha256', $onlyInvalid) === $invalidHash;
}
$result['otherUnchanged'] = $otherBefore === [readRawFolderMap($other), readTypePrefs($other), readConfigMetadata($other, false)];
$reviewList = $request(['action' => 'rollback_list'], 'GET');
$globalRow = $reviewList['body']['snapshots'][1];
$globalPath = getGlobalRollbackSnapshotPath($globalRow['name']);
$globalBytes = file_get_contents($globalPath);
$result['globalListsReviewedBytes'] = $reviewList['status'] === 200 && $globalRow['name'] === $globalOld['name']
    && $globalRow['reviewHash'] === hash('sha256', $globalBytes);
writeRawFolderMap($type, $currentFolders);
$captureGlobal = static fn(): array => fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath()]));
$beforeGlobal = $captureGlobal();
$globalPost = ['action' => 'rollback_restore_previous', 'expectedName' => $globalRow['name'], 'reviewHash' => $globalRow['reviewHash']];
$modifiedGlobal = json_decode($globalBytes, true, 512, JSON_THROW_ON_ERROR);
$modifiedGlobal['types'][$type]['folders'] = $currentFolders;
writeJsonObjectAtomic($globalPath, $modifiedGlobal);
$rejectedGlobal = $request($globalPost);
$result['globalRejectsReplacement'] = $rejectedGlobal['status'] === 409 && $beforeGlobal === $captureGlobal()
    && count(listGlobalRollbackSnapshots()) === 2;
unlink($globalPath);
$missingGlobal = $request($globalPost);
$result['globalRejectsMissingBytes'] = $missingGlobal['status'] === 409 && $beforeGlobal === $captureGlobal()
    && count(listGlobalRollbackSnapshots()) === 1;
file_put_contents($globalPath, $globalBytes);
$differentRow = $request(array_replace($globalPost, ['expectedName' => $globalNew['name']]));
$result['globalRejectsChangedSelection'] = $differentRow['status'] === 409 && $beforeGlobal === $captureGlobal();
$restoredGlobal = $request($globalPost);
$result['globalAcceptsOriginalBytes'] = $restoredGlobal['status'] === 200 && $restoredGlobal['body']['restore']['targetName'] === $globalRow['name']
    && readRawFolderMap($type) === $savedFolders && readRawFolderMap($other) === $otherBefore[0];
echo json_encode($result);
`;
    try {
        return JSON.parse(execFileSync('php', ['-r', code], { encoding: 'utf8', timeout: 30000, env: {
            ...process.env, FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'config'),
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'), FVPLUS_TEST_DOCUMENT_ROOT: documentRoot,
            FVPLUS_TEST_DOCKER_AUTOSTART_FILE: native,
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'config', 'request-state.json')
        } }));
    } finally {
        const target = fs.realpathSync(temp);
        assert.equal(path.dirname(target), base);
        assert.ok(path.basename(target).startsWith('fvplus-recovery-'));
        fs.rmSync(target, { recursive: true, force: true });
    }
};

for (const type of ['docker', 'vm']) {
    test(`${type} real PHP restore round-trips preferences, protects retention, and rolls back failures`, () => {
        const result = exerciseRestore(type);
        for (const mode of ['named', 'latest', 'undo']) {
            assert.equal(result[mode].targetRestored, true, `${mode}: wrong restore target`);
            assert.equal(result[mode].foldersRestored, true, `${mode}: folders not restored`);
            assert.equal(result[mode].prefsRestored, true, `${mode}: preferences not restored`);
            assert.equal(result[mode].newRevision, true, `${mode}: revisions did not advance`);
            if (mode !== 'undo') {
                assert.equal(result[mode].safetyExists, true, `${mode}: undo backup missing`);
                assert.equal(result[mode].retainedCount, 1, `${mode}: retention not applied after restore`);
                assert.equal(result[mode].undoRestoredCurrent, true, `${mode}: safety backup cannot undo restore`);
            }
        }
        assert.equal(result.legacy, true, 'folder-only legacy backup changed preferences');
        assert.equal(result.emptySections, true, 'historical empty object sections must still restore defaults');
        assert.equal(result.indexedLegacy, true, 'legacy numeric IDs or associative membership were rejected');
        assert.equal(result.emptyUndo, true, 'explicit empty snapshot did not restore empty state');
        assert.equal(result.emptySafety, true, 'empty current state was not protected');
        assert.equal(result.latestSkipsEmpty, true, 'latest restore selected an empty snapshot');
        assert.deepEqual(result.skipsMalformed, { latest: true, undo: true }, 'a damaged backup blocked a valid older restore point');
        for (const check of ['retainsUsable', 'rejectsStaleReview', 'acceptsExactReview', 'rejectsReplacement',
            'rejectsNamedReplacement', 'rejectsMissingReview', 'acceptsReviewedBytes', 'globalRetainsUsable',
            'globalListsReviewedBytes', 'globalRejectsReplacement', 'globalRejectsMissingBytes',
            'globalRejectsChangedSelection', 'globalAcceptsOriginalBytes',
            'failureLeavesHistory', 'undoSkipsNoop', 'undoProgresses', 'undoExhausted', 'undoResumesAfterEdit', 'undoRechecksExternalChange']) {
            assert.equal(result[check], true, check);
        }
        if (type === 'docker') assert.equal(result.independentNativeEditPreserved, true);
        assert.equal(result.restoreSyncStatus, type === 'docker' ? 'failed' : null, 'native sync outcome was lost');
        assert.deepEqual(result.rejectsOnlyMalformed, { latest: true, undo: true }, 'restore mutated state without valid backup data');
        assert.equal(result.otherUnchanged, true, 'restore changed the other source');
        for (const [stage, failure] of Object.entries(result.failures)) {
            assert.match(failure.error, /Injected restore failure/, stage);
            assert.equal(failure.unchanged, true, `${stage}: rollback did not restore exact files`);
            assert.equal(failure.targetRetained, true, `${stage}: failed restore pruned target`);
        }
        for (const [kind, rejected] of Object.entries(result.invalid)) assert.equal(rejected, true, kind);
    });
}
test('backup restore rejects unreadable rollback material before safety backup or writes', () => {
    const result = runCaptureFixture('entry-abort', 'restore');
    assert.equal(result.rejected, true);
    assert.equal(result.unchanged, true);
    assert.deepEqual(result.stages, []);
});

test('backup restore preserves its original failure when compensation also fails', () => {
    const result = runCaptureFixture('entry-rollback', 'restore');
    assert.match(result.error, /Synthetic original apply failure.*rollback was incomplete/i);
    assert.equal(result.previous, 'Synthetic original apply failure.');
    assert.equal(result.nativeUnchanged, true);
});
