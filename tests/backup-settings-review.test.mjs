import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createBackupScheduleFixture } from './helpers/backup-schedule-fixture.mjs';

const exercise = String.raw`
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
$server = $argv[1];
require_once $server . '/lib.php';
$type = $argv[2];
$native = fvplusEnvironmentDockerAutostartPath();
file_put_contents($native, "fixture-one 30\n");
$other = $type === 'docker' ? 'vm' : 'docker';
writeTypePrefs($other, defaultTypePrefs());
$capture = static fn() => fvplusEnvironmentCaptureFiles(array_merge(
    fvplusTypeTransactionPaths($type, false), fvplusTypeTransactionPaths($other, false), [$native]));
$request = static function (array $fields) use ($server): array {
    $_REQUEST = $_POST = $fields;
    $_SERVER['REQUEST_METHOD'] = 'POST';
    $_SERVER['SCRIPT_NAME'] = $_SERVER['REQUEST_URI'] = '/plugins/folderview.plus/server/backup.php';
    $_SERVER['SCRIPT_FILENAME'] = $server . '/backup.php';
    $_SERVER['HTTP_X_FV_REQUEST'] = '1';
    $_SERVER['HTTP_X_FV_TOKEN'] = getConfiguredRequestToken();
    $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce('backup.php', $fields['action'])['nonce'];
    $body = str_replace('/usr/local/emhttp/plugins/folderview.plus/server/', str_replace(chr(92), '/', $server) . '/',
        substr(file_get_contents($_SERVER['SCRIPT_FILENAME']), 5));
    http_response_code(200);
    ob_start(); eval($body);
    return ['status' => http_response_code(), 'body' => json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)];
};
writeRawFolderMap($type, ['0' => ['name' => 'Same'], 'new' => ['name' => 'New'],
    'edit' => ['name' => 'After', 'containers' => ['private-member']]]);
writeTypePrefs($type, ['hideEmptyFolders' => true, 'dashboard' => ['layout' => 'accordion'],
    'status' => ['mode' => 'dominant'], 'health' => ['cardsEnabled' => false],
    'settingsTable' => ['columns' => ['members' => true, 'unknown' => true]], 'sortMode' => 'alpha']);
$name = createBackupSnapshot($type)['name'];
$hash = listBackupSnapshots($type, true)[0]['reviewHash'];
$path = getBackupSnapshotPath($type, $name);
$bytes = file_get_contents($path);
$folders = ['0' => ['name' => 'Same'], 'gone' => ['name' => 'Gone'], 'edit' => ['name' => 'Before']];
writeRawFolderMap($type, $folders);
$prefs = writeTypePrefs($type, array_replace_recursive(defaultTypePrefs(), [
    'dashboard' => ['privacyMode' => true, 'privacyMaskNames' => false],
    'settingsTable' => ['columns' => ['rules' => false]],
    'pinnedFolderIds' => ['edit'], 'manualOrder' => ['edit', 'gone', '0'], 'sortMode' => 'manual',
    'autoRules' => [['id' => 'rule', 'folderId' => 'edit', 'pattern' => '^test']],
    'backupSchedule' => ['retention' => 1]
]));
$before = $capture();
$selection = ['name' => $name, 'type' => $type, 'reviewHash' => $hash];
$result['review'] = $request(['action' => 'preview_restore'] + $selection);
$destination = $result['review']['body']['preview']['destinationHash'];
$result['readOnly'] = $before === $capture() && count(listBackupSnapshots($type)) === 1;
$apply = ['action' => 'restore_settings', 'destinationHash' => $destination,
    'groups' => '["dashboard","settingsTable","view"]'] + $selection;
foreach ([[], ['view','view'], ['autoRules'], ['dockerStartOrder'], ['dashboard.privacyMode'], ['view', []]] as $groups) {
    try {
        fvplusRestoreBackupSettings($type, $name, $hash, $destination, $groups);
        $result['unexpected'] = true;
    } catch (RuntimeException $failure) {}
}
$result['invalid'] = $request(['groups' => '{"0":"view"}'] + $apply)['status'];
file_put_contents($path, $bytes . " ");
$result['staleSource'] = $request($apply)['status'];
file_put_contents($path, $bytes);
foreach (['prefs', 'metadata', 'metadataMirror', 'staleRevision'] as $fault) {
    $damage = static function () use ($type, $fault) {
        $metadata = getConfigMetadataPath($type);
        if ($fault === 'staleRevision') {
            $record = readJsonObjectFile($metadata);
            $record['prefsRecoveryRevision'] = --$record['prefsRevision'];
            writeJsonObjectWithLastGood($metadata, $record);
        } else {
            file_put_contents(match ($fault) {
                'prefs' => getTypePrefsPath($type), 'metadata' => $metadata, 'metadataMirror' => getLastGoodJsonPath($metadata)
            }, '{');
        }
    };
    try {
        fvplusRestoreBackupSettings($type, $name, $hash, $destination, ['view'], ['afterStage' => $damage]);
        throw new LogicException('Missed damaged restore file: ' . $fault);
    } catch (RuntimeException $failure) {
        $result['rollback'][$fault] = $before === $capture() && count(listBackupSnapshots($type)) === 1;
    }
}
writeRawFolderMap($type, $folders);
$stable = $capture();
$result['staleDestination'] = $request($apply)['status'];
$result['staleFull'] = $request(['action' => 'restore', 'destinationHash' => $destination] + $selection)['status'];
$result['staleLatest'] = $request(['action' => 'restore_latest', 'expectedName' => $name,
    'destinationHash' => $destination] + $selection)['status'];
$result['rejected'] = $stable === $capture() && count(listBackupSnapshots($type)) === 1;
$apply['destinationHash'] = fvplusPreviewBackupRestore($type, $name, $hash)['destinationHash'];
$before = readConfigMetadata($type);
$result['apply'] = $request($apply + ['prefs' => '{"backupSchedule":{"retention":99}}']);
$after = readConfigMetadata($type);
$expected = $prefs;
$expected['dashboard']['layout'] = 'accordion';
$expected['settingsTable']['columns']['members'] = true;
$expected['hideEmptyFolders'] = true;
$result['verified'] = readTypePrefs($type) === $expected && $after['prefsRevision'] === $before['prefsRevision'] + 1
    && $after['folderRevision'] === $before['folderRevision'] && $before['folderSha256'] === $after['folderSha256']
    && file_get_contents($native) === "fixture-one 30\n" && readTypePrefs($other) === normalizeTypePrefs(defaultTypePrefs());
$result['safety'] = readBackupSnapshot($type, $result['apply']['body']['restore']['backup']['name'])['prefs'] === $prefs;
$result['replay'] = $request($apply)['status'];
$result['remaining'] = array_column(fvplusPreviewBackupRestore($type, $name, $hash)['groups'], 'id');
$legacy = $type . '-legacy.json';
$legacyPath = getBackupSnapshotPath($type, $legacy);
writeJsonObjectAtomic($legacyPath, $folders);
$result['legacy'] = fvplusPreviewBackupRestore($type, $legacy, hash_file('sha256', $legacyPath))['groups'];
echo json_encode($result, JSON_THROW_ON_ERROR);
`;

for (const type of ['docker', 'vm']) {
    test(`${type} reviewed settings restore verifies both sides and writes only selected display preferences`, () => {
        const fixture = createBackupScheduleFixture();
        try {
            const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
            const result = JSON.parse(execFileSync('php', ['-r', exercise, server, type], {
                env: { ...fixture.env, FVPLUS_TEST_SECURITY_STATE_PATH: fixture.root + '/config/request-state.json' },
                timeout: 30000, encoding: 'utf8'
            }));
            assert.equal(result.review.status, 200);
            const preview = result.review.body.preview;
            assert.equal(preview.unchangedCount, 1);
            assert.deepEqual(preview.folders.map(row => [row.id, row.change]), [['gone', 'removed'], ['edit', 'changed'], ['new', 'added']]);
            assert.deepEqual(preview.folders[1].fields.sort(), ['containers', 'name']);
            assert.deepEqual(preview.groups.map(group => group.id), ['view', 'status', 'dashboard', 'health', 'settingsTable']);
            assert.doesNotMatch(JSON.stringify(preview), /private-member|privacyMode|autoRules/);
            assert.equal(result.unexpected, undefined);
            assert.ok(result.invalid >= 400);
            for (const key of ['staleSource', 'staleDestination', 'staleFull', 'staleLatest', 'replay']) assert.equal(result[key], 409, key);
            for (const key of ['readOnly', 'rejected', 'safety', 'verified']) assert.equal(result[key], true, key);
            assert.deepEqual(result.rollback, { prefs: true, metadata: true, metadataMirror: true, staleRevision: true });
            assert.equal(result.apply.body.restore.verified, true);
            assert.deepEqual(result.apply.body.restore.groups, ['dashboard', 'settingsTable', 'view']);
            assert.deepEqual(result.remaining, ['status', 'health']);
            assert.deepEqual(result.legacy, []);
        } finally {
            fixture.close();
        }
    });
}
