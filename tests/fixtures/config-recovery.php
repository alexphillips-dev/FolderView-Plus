<?php
$root = $argv[1];
$server = $argv[2];
$scenario = $argv[3];
$_SERVER['DOCUMENT_ROOT'] = "$root/host";
putenv("FVPLUS_TEST_CONFIG_DIR=$root/config");
putenv("FVPLUS_TEST_SOURCE_DIR=$root/source");
putenv("FVPLUS_TEST_STORAGE_DIR=$root");
putenv("FVPLUS_TEST_DOCKER_AUTOSTART_FILE=$root/config/native-autostart");
putenv("FVPLUS_TEST_FOLDER_VIEW3_CONFIG_DIR=$root/legacy");
define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);

if (in_array($scenario, ['detect', 'preview', 'apply'], true)) {
    $_SERVER['SCRIPT_FILENAME'] = "$server/environment_snapshot.php";
    $_SERVER['REQUEST_METHOD'] = $scenario === 'detect' ? 'GET' : 'POST';
    $_REQUEST = ['action' => $scenario . '_folderview3'];
    if ($scenario !== 'detect') {
        $_POST = $_REQUEST + ['sourceKind' => 'export', 'payload' => file_get_contents(__DIR__ . '/imports/folderview3-envelope-v1.json')];
    }
    if ($scenario === 'apply') {
        $GLOBALS['fvplusMutationGuardComplete'] = true; // The synthetic caller already completed authentication.
        $_POST['expectedDigest'] = $argv[4];
    }
    $code = file_get_contents($_SERVER['SCRIPT_FILENAME']);
    $localLibrary = str_replace('\\', '/', "$server/lib.php");
    eval(substr(str_replace('/usr/local/emhttp/plugins/folderview.plus/server/lib.php', $localLibrary, $code), 5));
    exit;
}

require "$server/lib.php";

if ($scenario === 'seed') {
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        writeRawFolderMap($type, ['retained' => ['name' => 'Retained folder']]);
        writeTypePrefs($type, ['sortMode' => 'manual', 'manualOrder' => ['retained'], 'hiddenFolderIds' => ['retained']]);
    }
    $snapshot = createBackupSnapshot('vm');
    file_put_contents(fvplusEnvironmentDockerAutostartPath(), "fixture-original 7\n");
    writeJsonObjectAtomic(dockerBatchWaitStatePath(), ['active' => []]);
    echo json_encode(['backup' => $snapshot['name']], JSON_THROW_ON_ERROR);
} elseif ($scenario === 'first-run') {
    echo json_encode(['folders' => readRawFolderMap('vm'), 'sortMode' => readTypePrefs('vm')['sortMode']], JSON_THROW_ON_ERROR);
} elseif ($scenario === 'read') {
    echo json_encode(['folders' => array_keys(readRawFolderMap('vm')), 'prefs' => readTypePrefs('vm')], JSON_THROW_ON_ERROR);
} elseif ($scenario === 'reject') {
    $operations = $argv[4] === 'folder' ? [
        static fn() => readFolder('vm'),
        static fn() => updateFolder('vm', '{"name":"New folder"}'),
        static fn() => createBackupSnapshot('vm'),
        static fn() => exportEnvironmentSnapshotPayload()
    ] : [static fn() => readTypePrefs('vm'), static fn() => createBackupSnapshot('vm')];
    $outcomes = [];
    foreach ($operations as $operation) {
        try {
            $operation(); $outcomes[] = false;
        } catch (FVPlusConfigUnavailableException $error) {
            $outcomes[] = true;
        }
    }
    echo json_encode($outcomes, JSON_THROW_ON_ERROR);
} elseif ($scenario === 'restore') {
    $backup = listBackupSnapshots('vm', true)[0];
    $restored = restoreBackupSnapshot('vm', $backup['name'], ['reviewHash' => $backup['reviewHash'], 'createSafetyBackup' => true]);
    echo json_encode(['result' => $restored, 'folders' => array_keys(readRawFolderMap('vm')), 'prefs' => readTypePrefs('vm')], JSON_THROW_ON_ERROR);
} elseif ($scenario === 'exit-before-sidecar') {
    withConfigMutationLock(static function (): void {
        $path = getFolderFilePath('vm');
        $before = array_map('fvplusTransactionCaptureFile', [$path, getConfigMetadataPath('vm')]);
        fvplusWithConfigWriteJournal($before, static function () use ($path): void {
            writeJsonObjectAtomic($path, ['uncertain' => ['name' => 'Uncertain fixture']]);
            exit(75);
        });
    });
} elseif ($scenario === 'exit') {
    $stage = $argv[4];
    $types = [];
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        $types[$type] = ['folders' => ['new' => ['name' => 'New fixture']], 'prefs' => ['sortMode' => 'name_desc']];
    }
    $options = ['syncDockerOrder' => false, 'nativeAutostart' => ['exists' => true, 'content' => "fixture-new 20\n"],
        'afterStage' => static function (string $current) use ($stage): void {
            if ($current === 'external' && $stage === 'external-private-mode') {
                if (!chmod(fvplusEnvironmentDockerAutostartPath(), 0600)) throw new RuntimeException('Fixture chmod failed.');
                // Older builds recorded a second, pre-chmod stamp when moving the private staging file.
                $legacy = $GLOBALS['fvplus_config_journal'];
                $legacy['native-autostart']['written'][] = fvplusConfigJournalFileStamp(
                    fvplusTransactionCaptureFile(fvplusEnvironmentDockerAutostartPath()));
                fvplusPersistConfigJournal($legacy);
                exit(75);
            }
            if ($current === $stage) exit(75);
        }];
    applyEnvironmentSnapshotTransaction(['types' => $types], '', $options);
    echo json_encode(['committed' => true], JSON_THROW_ON_ERROR);
} elseif ($scenario === 'snapshot') {
    $files = withConfigMutationLock(static fn(): array => fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths([
        fvplusEnvironmentDockerAutostartPath(), dockerBatchWaitStatePath()
    ])));
    echo json_encode(array_combine(array_map('basename', array_column($files, 'path')), array_values(array_map('fvplusConfigJournalEntry', $files))), JSON_THROW_ON_ERROR);
}
