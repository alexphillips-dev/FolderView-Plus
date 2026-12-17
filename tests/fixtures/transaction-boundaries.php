<?php
$server = $argv[1]; $root = $argv[2]; $operation = $argv[3] ?? 'rollback';
$_SERVER['DOCUMENT_ROOT'] = $root . '/host';
if ($operation === 'writer') file_put_contents($root . '/writer-started', 'yes');
if (in_array($operation, ['checkpoint-writer', 'setup-order-sync-writer', 'history-writer'], true)) {
    $probe = fopen($root . '/config/.config-mutation.lock', 'c+');
    $locked = flock($probe, LOCK_EX | LOCK_NB);
    if ($locked) flock($probe, LOCK_UN);
    fclose($probe);
    file_put_contents($root . '/writer-started.ready', $locked ? 'unlocked' : 'blocked');
    rename($root . '/writer-started.ready', $root . '/writer-started');
}
class DockerUtil {
    public static function ensureImageTag(string $image): string { return $image; }
    public static function loadJSON(string $path): array { return []; }
}
class DockerClient {
    public function getDockerContainers(): array { return []; }
    public function getDockerJSON(string $path, $method = 'GET', &$code = null, $callback = null): array {
        global $operation;
        if (in_array($operation, ['setup-rollback-fence', 'setup-native-undo'], true)) {
            $items = [['Id' => str_repeat('a', 64), 'Names' => ['/peer-during-restore'],
                'Image' => 'fixture/image:latest', 'Labels' => [], 'State' => 'exited', 'Status' => 'Exited']];
            $code = true;
            if (is_callable($callback)) $callback(json_encode($items));
            return $items;
        }
        return [];
    }
}
if ($operation === 'environment-legacy-markers') {
    define('FVPLUS_LEGACY_CONFIG_DIRS', [$root . '/folder.view2']);
    set_error_handler(static fn(int $level, string $message): bool =>
        $level === E_WARNING && str_contains($message, 'Constant FVPLUS_LEGACY_CONFIG_DIRS already defined'));
}
require $server . '/lib.php';
if ($operation === 'environment-legacy-markers') restore_error_handler();

function seedState(string $label): void {
    foreach (['docker', 'vm'] as $type) {
        writeRawFolderMap($type, [$label => ['name' => $label . ' ' . $type]]);
        writeTypePrefs($type, ['backupSchedule' => ['enabled' => false], 'dockerStartOrder' => ['mode' => 'unmanaged'], 'manualOrder' => [$label]]);
    }
    $workspace = defaultThemeWorkspace();
    $workspace['profiles'][0]['layers']['global']['customCss'] = '.' . $label . ' { opacity: .8; }';
    writeThemeWorkspace($workspace);
}

if ($operation === 'recovery-request') {
    putenv("FVPLUS_TEST_SECURITY_STATE_PATH=$root/config/recovery-request-state.json");
    [$endpoint, $method, $fields] = json_decode($argv[4], true, 512, JSON_THROW_ON_ERROR);
    $_REQUEST = $fields;
    $_POST = $method === 'POST' ? $fields : [];
    $_GET = $method === 'GET' ? $fields : [];
    $_SERVER['REQUEST_METHOD'] = $method;
    $_SERVER['SCRIPT_NAME'] = $_SERVER['REQUEST_URI'] = "/plugins/folderview.plus/server/$endpoint";
    $_SERVER['SCRIPT_FILENAME'] = "$server/$endpoint";
    if ($method === 'POST' && !in_array($fields['action'] ?? '', ['preview', 'preview_folderview3'], true)) {
        $_SERVER['HTTP_X_FV_REQUEST'] = '1';
        $_SERVER['HTTP_X_FV_TOKEN'] = getConfiguredRequestToken();
        $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce($endpoint, $fields['action'] ?? '')['nonce'];
    }
    $body = str_replace('/usr/local/emhttp/plugins/folderview.plus/server/', str_replace('\\', '/', $server) . '/',
        substr(file_get_contents("{$server}/{$endpoint}"), 5));
    http_response_code(200);
    ob_start(); eval($body);
    echo json_encode([http_response_code(), json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)], JSON_THROW_ON_ERROR);
    exit;
}

if ($operation === 'wait-state-volume') {
    // Simulate a volume that maps every chmod to its own fixed permissions.
    eval('namespace FixedMode; function chmod(string $path, int $mode): bool { return \chmod($path, 0640); }');
    foreach (['lib.storage.php', 'lib.docker-batch-wait-state.php'] as $file) {
        $body = str_replace('__DIR__', var_export($server, true), file_get_contents("$server/$file"));
        eval('namespace FixedMode; use \RuntimeException; use \Throwable;' . substr($body, 5));
    }
    $path = dockerBatchWaitStatePath();
    $writes = [];
    $record = fvplusTransactionRecordFileWrites($writes);
    try {
        fvplusWithConfigJournal([], static function () use ($path, $record, $argv): void {
            FixedMode\writeTrackedDockerOrderFile($path, 'pending', $record, 0600);
            FixedMode\writeTrackedDockerOrderFile($path, 'active', $record, 0600);
            if ($argv[4] === 'peer-mode') chmod($path, 0600);
            throw new RuntimeException('Interrupt after promotion');
        });
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Interrupt after promotion') throw $error;
    }
    echo json_encode(['originalMissing' => !$writes[$path]['exists'], 'recordedMode' => $writes[$path]['restoreIfMatches']['mode'],
        'restored' => fvplusTransactionCaptureFile($path)['content'], 'exists' => file_exists($path)], JSON_THROW_ON_ERROR);
    exit;
}

if ($operation === 'history-reader') {
    $GLOBALS['historyBoundaryRoot'] = $root;
    eval('namespace HistoryBoundary;
        function readJsonObjectFile(string $path): ?array {
            $existing = \readJsonObjectFile($path);
            if ($path !== \diagnosticsHistoryPath()) return $existing;
            $root = $GLOBALS["historyBoundaryRoot"];
            file_put_contents($root . "/reader-paused", "yes");
            $deadline = microtime(true) + 15;
            while (!is_file($root . "/release-reader")) {
                if (microtime(true) > $deadline) throw new \RuntimeException("History barrier timeout.");
                usleep(10000);
            }
            return $existing;
        }');
    $body = str_replace('__DIR__', var_export($server, true), file_get_contents($server . '/lib.diagnostics.php'));
    eval('namespace HistoryBoundary; use \RuntimeException; use \Throwable;' . substr($body, 5));
    echo json_encode(HistoryBoundary\appendDiagnosticsHistoryEvent('environment_export'), JSON_THROW_ON_ERROR);
    exit;
}
if ($operation === 'history-writer') {
    $event = appendDiagnosticsHistoryEvent('export', 'vm', [], 'ok', 'ui');
    file_put_contents($root . '/writer-finished', 'yes');
    echo json_encode($event, JSON_THROW_ON_ERROR);
    exit;
}
if ($operation === 'history-current') {
    echo json_encode(readDiagnosticsHistoryEvents(), JSON_THROW_ON_ERROR);
    exit;
}

if (in_array($operation, ['setup-rollback-fence', 'setup-native-undo'], true)) {
    putenv("FVPLUS_TEST_SECURITY_STATE_PATH=$root/config/setup-request-state.json");
    $request = static function (string $endpoint, array $post) use ($server): array {
        $_POST = $_REQUEST = $post;
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SERVER['SCRIPT_NAME'] = "/plugins/folderview.plus/server/$endpoint";
        $_SERVER['SCRIPT_FILENAME'] = "$server/$endpoint";
        $_SERVER['REQUEST_URI'] = $_SERVER['SCRIPT_NAME'];
        $_SERVER['HTTP_X_FV_REQUEST'] = '1';
        $_SERVER['HTTP_X_FV_TOKEN'] = getConfiguredRequestToken();
        $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce($endpoint, $post['action'] ?? '')['nonce'];
        $body = str_replace('/usr/local/emhttp/plugins/folderview.plus/server/', str_replace('\\', '/', $server) . '/',
            substr(file_get_contents("$server/$endpoint"), 5));
        if ($endpoint === 'sync_order.php' && ($GLOBALS['argv'][4] ?? '') === 'interrupted') {
            // Fail between publishing the updated checkpoint and committing the journal.
            $inject = '$GLOBALS["setup_before_commit"] = true; throw new FVPlusConfigConflictException("Docker start order sync failed"); ';
            $body = str_replace("return ['type' => 'docker',", $inject . "return ['type' => 'docker',", $body);
        }
        http_response_code(200);
        ob_start(); eval($body);
        return [http_response_code() ?: 200, json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR)];
    };
    seedState('initial');
    $path = fvplusEnvironmentDockerAutostartPath();
    file_put_contents($path, "fixture-app 4\n");
    $create = static fn(): array => $request('backup.php', ['action' => 'rollback_checkpoint', 'reason' => 'setup_assistant_apply'])[1]['rollback'];
    $restore = static fn(array $checkpoint, string $fence): array => $request('backup.php', [
        'action' => 'rollback_restore_setup', 'name' => $checkpoint['name'], 'setupFence' => $fence]);
    $prefs = static fn(array $checkpoint, string $fence): array => $request('prefs.php', [
        'type' => 'vm', 'prefs' => '{"setupWizardCompleted":true}', 'setupCheckpoint' => $checkpoint['name'], 'setupFence' => $fence]);
    if ($operation === 'setup-native-undo') {
        $scenario = $argv[4];
        $waits = dockerBatchWaitStatePath();
        $checkpoint = $create();
        $initial = "peer-during-restore 15\r\n";
        file_put_contents($path, $initial);
        $initialWaits = '{"active":[]}';
        if ($scenario !== 'missing') file_put_contents($waits, $initialWaits);
        $plan = ['mode' => 'custom-batches', 'batches' => [['id' => 'fixture', 'delay' => 52,
            'items' => [['type' => 'container', 'name' => 'peer-during-restore']]]]];
        [, $saved] = $request('prefs.php', ['type' => 'docker', 'prefs' => json_encode(['dockerStartOrder' => $plan]),
            'setupCheckpoint' => $checkpoint['name'], 'setupFence' => $checkpoint['setupFence']]);
        $sync = static fn(string $fence): array => $request('sync_order.php', ['type' => 'docker',
            'setupCheckpoint' => $checkpoint['name'], 'setupFence' => $fence]);
        [$stale] = $sync($checkpoint['setupFence']);
        $untouched = file_get_contents($path) === $initial;
        if ($scenario === 'failed') $lock = fvplusTryDockerNativeAutostartLock($path);
        [$status, $completed] = $sync($saved['setupFence']);
        if ($scenario === 'interrupted' && empty($GLOBALS['setup_before_commit'])) throw new RuntimeException('Setup commit boundary not reached.');
        if (isset($lock)) fclose($lock);
        $postSync = file_get_contents($path);
        $fence = $completed['setupFence'] ?? $saved['setupFence'];
        if ($scenario === 'peer') file_put_contents($path, "peer-during-restore 96\n");
        if ($scenario === 'peer-waits') file_put_contents($waits, '{"active":{"peer":{}}}');
        $paths = fvplusEnvironmentTransactionPaths([$path, $waits]);
        $before = fvplusEnvironmentCaptureFiles($paths);
        [$restoreStatus, $restored] = $restore($checkpoint, $fence);
        echo json_encode(['stale' => $stale, 'untouched' => $untouched, 'status' => $status, 'postSync' => $postSync,
            'rotated' => $fence !== $saved['setupFence'], 'restoreStatus' => $restoreStatus, 'verified' => $restored['restore']['verified'] ?? false,
            'unchanged' => $before === fvplusEnvironmentCaptureFiles($paths), 'native' => file_get_contents($path),
            'waitsRestored' => $scenario === 'missing' ? !file_exists($waits) : file_get_contents($waits) === $initialWaits,
            'mode' => readTypePrefs('docker')['dockerStartOrder']['mode']], JSON_THROW_ON_ERROR);
        exit;
    }
    $checkpoint = $create();
    [$prefStatus, $prefResult] = $prefs($checkpoint, $checkpoint['setupFence']);
    [$batchStatus, $batchResult] = $request('batch.php', ['type' => 'vm', 'setupCheckpoint' => $checkpoint['name'],
        'setupFence' => $prefResult['setupFence'], 'operations' => '{"upserts":[{"id":"wizard","folder":{"name":"Wizard folder"}}]}']);
    [$restoreStatus, $restoreResult] = $restore($checkpoint, $batchResult['setupFence']);
    $normal = [$prefStatus, $batchStatus, $restoreStatus, $restoreResult['restore']['verified'] ?? false,
        array_keys(readRawFolderMap('vm')), readTypePrefs('vm')['setupWizardCompleted']];

    $checkpoint = $create();
    $initialNative = "peer-app 17\r\n";
    file_put_contents($path, $initialNative);
    [$deferredStatus, $deferred] = $request('prefs.php', ['type' => 'docker',
        'prefs' => '{"dockerStartOrder":{"mode":"docker-page"}}', 'setupCheckpoint' => $checkpoint['name'],
        'setupFence' => $checkpoint['setupFence']]);
    $deferredUnchanged = file_get_contents($path) === $initialNative;
    $insideNativeWrite = static function (string $contents) use ($path): void {
        $code = 'file_put_contents(' . var_export($path, true) . ', ' . var_export($contents, true) . ');';
        $process = proc_open([PHP_BINARY, '-r', $code], [], $pipes);
        if (!is_resource($process) || proc_close($process) !== 0) throw new RuntimeException('Fixture native writer failed.');
    };
    $vmWrite = fvplusRunSetupAssistantMutation($checkpoint['name'], $deferred['setupFence'],
        static function () use ($insideNativeWrite): array {
            writeTypePrefs('vm', ['setupWizardCompleted' => true]);
            $insideNativeWrite("peer-during-mutation 12\n");
            return [];
        });
    $guardedNative = restoreGlobalRollbackSnapshot($checkpoint['name'], ['setupFence' => $vmWrite['setupFence'],
        'afterStage' => static function (string $stage) use ($insideNativeWrite): void {
            if ($stage === 'theme-workspace') $insideNativeWrite('peer-during-restore 15');
        }]);
    $nativeUntouched = file_get_contents($path) === 'peer-during-restore 15';
    $completionCheckpoint = $create();
    [, $completedPrefs] = $request('prefs.php', ['type' => 'docker', 'prefs' => '{"dockerStartOrder":{"mode":"docker-page"}}',
        'setupCheckpoint' => $completionCheckpoint['name'], 'setupFence' => $completionCheckpoint['setupFence']]);
    [$completionStatus, $completionSync] = $request('sync_order.php', ['type' => 'docker']);
    $native = [$deferredStatus, $deferred['setupNeedsDockerSync'], $deferredUnchanged, $guardedNative['verified'], $nativeUntouched,
        $completedPrefs['setupNeedsDockerSync'], $completionStatus, $completionSync['syncOutcome'] ?? '',
        file_get_contents($path)];
    seedState('initial');

    $rejections = [];
    foreach (['prefs', 'folders', 'theme'] as $peer) {
        $checkpoint = $create();
        [, $acknowledged] = $prefs($checkpoint, $checkpoint['setupFence']);
        if ($peer === 'prefs') {
            $rules = [['id' => 'peer-rule', 'folderId' => 'initial', 'name' => 'Peer rule', 'enabled' => true,
                'pattern' => '^peer', 'kind' => 'name_regex', 'effect' => 'include', 'type' => 'vm']];
            $request('prefs.php', ['type' => 'vm', 'prefs' => json_encode(['autoRules' => $rules])]);
        } elseif ($peer === 'folders') {
            writeRawFolderMap('docker', ['peer' => ['name' => 'Peer folder']]);
        } else {
            $workspace = readThemeWorkspace();
            $workspace['profiles'][0]['layers']['global']['customCss'] = '.peer { opacity: .8; }';
            writeThemeWorkspace($workspace);
        }
        $current = fvplusSetupAssistantFence($checkpoint['name']);
        [$nextWriteStatus] = $prefs($checkpoint, $acknowledged['setupFence']);
        [$guardedStatus] = $restore($checkpoint, $acknowledged['setupFence']);
        $preserved = fvplusSetupAssistantFence($checkpoint['name']) === $current;
        [$manualStatus, $manualResult] = $request('backup.php', ['action' => 'rollback_restore_named', 'name' => $checkpoint['name'],
            'reviewHash' => hash_file('sha256', getGlobalRollbackSnapshotPath($checkpoint['name']))]);
        $rejections[$peer] = [$nextWriteStatus, $guardedStatus, $preserved, $manualStatus, $manualResult['restore']['verified'] ?? false];
    }
    echo json_encode(['normal' => $normal, 'native' => $native, 'rejections' => $rejections], JSON_THROW_ON_ERROR);
    exit;
}

if ($operation === 'fresh-checkpoint-retention') {
    seedState('archived');
    writeTypePrefs('vm', ['backupSchedule' => ['retention' => 1]]);
    $old = createBackupSnapshot('vm', 'manual');
    $future = gmdate('Y-m-d\TH:i:s', time() + 600) . '.000000+00:00';
    $oldPath = getBackupSnapshotPath('vm', $old['name']);
    $payload = readJsonObjectFile($oldPath);
    $payload['createdAt'] = $future;
    writeJsonObjectAtomic($oldPath, $payload);

    $checkpoint = createGlobalRollbackSnapshot('manual', [], false);
    $globalPayload = readJsonObjectFile(getGlobalRollbackSnapshotPath($checkpoint['name']));
    $globalPayload['createdAt'] = $future;
    for ($i = 0; $i < FVPLUS_GLOBAL_ROLLBACK_HISTORY_MAX; $i++) {
        writeJsonObjectAtomic(getGlobalRollbackSnapshotPath("global-20990101-000000-aged-$i.json"), $globalPayload);
    }
    writeRawFolderMap('vm', ['current' => ['name' => 'Latest stored folders']]);
    $backup = createBackupSnapshot('vm', 'manual-diagnostics');
    $global = createGlobalRollbackSnapshot('manual-diagnostics');
    $currentBackup = getBackupSnapshotPath('vm', $backup['name']);
    $currentGlobal = getGlobalRollbackSnapshotPath($global['name']);
    echo json_encode([
        'backupRetained' => is_file($currentBackup) && isset(readBackupSnapshot('vm', $backup['name'])['folders']['current']),
        'globalRetained' => is_file($currentGlobal) && isset(readJsonObjectFile($currentGlobal)['types']['vm']['folders']['current']),
        'priorTypePruned' => $backup['pruned'] === [$old['name']],
        'globalCount' => count(listGlobalRollbackSnapshots()),
        'globalLimit' => FVPLUS_GLOBAL_ROLLBACK_HISTORY_MAX
    ], JSON_THROW_ON_ERROR);
    exit;
}

if (in_array($operation, ['rollback-select-latest', 'rollback-select-previous'], true)) {
    seedState('original');
    $original = createGlobalRollbackSnapshot('manual');
    $originalPath = getGlobalRollbackSnapshotPath($original['name']);
    $originalHash = hash_file('sha256', $originalPath);
    $damaged = [];
    foreach (['20990101', '20990102'] as $date) {
        $name = "global-$date-000000-broken.json";
        $damaged[] = $name;
        writeJsonObjectAtomic(getGlobalRollbackSnapshotPath($name), [
            'rollbackSchemaVersion' => FVPLUS_GLOBAL_ROLLBACK_SCHEMA_VERSION,
            'createdAt' => substr($date, 0, 4) . '-01-' . substr($date, 6) . 'T00:00:00+00:00',
            'types' => ['docker' => ['folders' => false], 'vm' => ['folders' => []]]
        ]);
    }
    seedState('current');
    $paths = fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath()]);
    $before = fvplusEnvironmentCaptureFiles($paths);
    $rows = listGlobalRollbackSnapshots();
    $restore = $operation === 'rollback-select-previous' ? 'restorePreviousGlobalRollbackSnapshot' : 'restoreLatestGlobalRollbackSnapshot';
    $conflict = false;
    try { $restore($damaged[0]); } catch (FVPlusConfigConflictException $error) { $conflict = true; }
    $untouched = $before === fvplusEnvironmentCaptureFiles($paths) && $rows === listGlobalRollbackSnapshots();
    $applied = $restore($original['name']);
    echo json_encode(['rows' => array_column($rows, 'restorable', 'name'), 'originalName' => $original['name'],
        'staleConfirmationRejected' => $conflict && $untouched, 'selected' => $applied['name'],
        'verified' => $applied['verified'], 'folderIds' => array_keys(readRawFolderMap('vm')),
        'originalRestorable' => hash_file('sha256', $originalPath) === $originalHash], JSON_THROW_ON_ERROR);
    exit;
}

if (in_array($operation, ['rule-preview-retention', 'folder-transfer-retention', 'editor-bulk-retention'], true)) {
    $type = 'vm';
    writeRawFolderMap($type, ['target' => ['name' => 'Fixture target', 'icon' => 'original.svg']]);
    writeTypePrefs($type, ['backupSchedule' => ['enabled' => false, 'retention' => 1], 'autoRules' => [
        ['id' => 'fixture-rule', 'kind' => 'name_regex', 'pattern' => '^fixture$', 'folderId' => 'target']
    ]]);
    $oldName = 'vm-20200101-000000-manual.json';
    $oldPath = getBackupSnapshotPath($type, $oldName);
    writeJsonObjectAtomic($oldPath, ['folders' => ['historical' => ['name' => 'Older recovery point']]]);
    touch($oldPath, 1577836800);
    $oldHash = hash_file('sha256', $oldPath);
    $paths = fvplusTypeTransactionPaths($type, false);
    $before = fvplusEnvironmentCaptureFiles($paths);
    eval('namespace DeferredBackupBoundary;
        function writeRawFolderMap(string $type, array $folders): void {
            if (empty($GLOBALS["deferred_backup_write_fault"])) { \\writeRawFolderMap($type, $folders); return; }
            putenv("FVPLUS_STORAGE_FAILURE_INJECTION=1"); putenv("FVPLUS_STORAGE_FAILURE_STAGE=rename");
            try { \\writeRawFolderMap($type, $folders); }
            finally { putenv("FVPLUS_STORAGE_FAILURE_INJECTION"); putenv("FVPLUS_STORAGE_FAILURE_STAGE"); }
        }');
    $files = match ($operation) {
        'rule-preview-retention' => ['lib.rules-apply.php', 'lib.folder-rules.php'],
        'editor-bulk-retention' => ['lib.folder-rules.php'],
        default => ['lib.folder-settings-transfer.php']
    };
    foreach ($files as $file) {
        $body = str_replace('__DIR__', var_export($server, true), file_get_contents($server . '/' . $file));
        eval('namespace DeferredBackupBoundary; use \\RuntimeException; use \\Throwable;' . substr($body, 5));
    }
    $inventory = ['fixture' => []];
    $revision = readConfigMetadata($type, false)['folderRevision'];
    $staleProtected = null;
    $apply = match ($operation) {
        'rule-preview-retention' => static function () use ($type, $inventory): array {
            $preview = DeferredBackupBoundary\fvplusBuildRulePreview($type, $inventory);
            return DeferredBackupBoundary\fvplusApplyRulePreview($type, $preview['digest'], $inventory);
        },
        'editor-bulk-retention' => static fn(): array =>
            DeferredBackupBoundary\bulkAssignItemsToFolders($type, [['folderId' => 'target', 'items' => ['fixture']]], $inventory, $revision, true),
        default => static fn(): array => DeferredBackupBoundary\applySelectiveFolderSettings($type, ['target'],
            ['icon' => 'new.svg'], ['categories' => ['appearance']])
    };
    if ($operation === 'editor-bulk-retention') {
        $staleProtected = false;
        try {
            DeferredBackupBoundary\bulkAssignItemsToFolders($type, [['folderId' => 'target', 'items' => ['fixture']]], $inventory, $revision + 1, true);
        } catch (FVPlusConfigConflictException $error) {
            $staleProtected = $before === fvplusEnvironmentCaptureFiles($paths)
                && array_column(listBackupSnapshots($type), 'name') === [$oldName]
                && hash_file('sha256', $oldPath) === $oldHash;
        }
    }
    $error = '';
    $GLOBALS['deferred_backup_write_fault'] = true;
    try { $apply(); } catch (Throwable $failure) { $error = $failure->getMessage(); }
    $GLOBALS['deferred_backup_write_fault'] = false;
    $failure = ['error' => $error, 'configUnchanged' => $before === fvplusEnvironmentCaptureFiles($paths),
        'previousRetained' => is_file($oldPath) && hash_file('sha256', $oldPath) === $oldHash,
        'archives' => count(listBackupSnapshots($type))];
    $result = $apply();
    $current = readRawFolderMap($type)['target'];
    echo json_encode(['failure' => $failure, 'staleProtected' => $staleProtected, 'oldName' => $oldName, 'backup' => $result['backup'],
        'remaining' => array_column(listBackupSnapshots($type), 'name'),
        'applied' => $operation === 'folder-transfer-retention' ? $current['icon'] === 'new.svg' : $current['containers'] === ['fixture']], JSON_THROW_ON_ERROR);
    exit;
}

if (in_array($operation, ['backup-prune-fault', 'checkpoint-collision', 'checkpoint-prune-fault', 'checkpoint-reader', 'export-reader'], true)) {
    $GLOBALS['checkpoint_boundary_root'] = $root;
    $GLOBALS['checkpoint_boundary_pause'] = in_array($operation, ['checkpoint-reader', 'export-reader'], true);
    eval('namespace CheckpointBoundary;
        function gmdate(string $format, ?int $timestamp = null): string {
            return $format === "Ymd-His" ? "20260101-000000" : \\gmdate($format, $timestamp);
        }
        function unlink(string $path): bool {
            return $path === ($GLOBALS["checkpoint_boundary_unlink"] ?? "") ? false : \\unlink($path);
        }
        function readRawFolderMap(string $type, bool $requireVerified = false, bool $preserveHierarchy = false): array {
            $value = \\readRawFolderMap($type, $requireVerified, $preserveHierarchy);
            if ($type === "docker" && !empty($GLOBALS["checkpoint_boundary_pause"])) {
                $GLOBALS["checkpoint_boundary_pause"] = false; $root = $GLOBALS["checkpoint_boundary_root"];
                file_put_contents($root . "/reader-paused", "yes"); $deadline = microtime(true) + 15;
                while (!is_file($root . "/release-reader")) {
                    if (microtime(true) > $deadline) throw new \\RuntimeException("Snapshot barrier timeout.");
                    usleep(10000);
                }
            }
            return $value;
        }');
    if ($operation === 'backup-prune-fault') {
        $body = str_replace('__DIR__', var_export($server, true), file_get_contents($server . '/lib.backup-snapshots.php'));
        eval('namespace CheckpointBoundary; use \\RuntimeException; use \\Throwable;' . substr($body, 5));
        mkdir(getBackupsDirPath(), 0700, true);
        foreach (['new', 'blocked', 'stale', 'safety'] as $index => $reason) {
            $path = getBackupSnapshotPath('vm', "vm-$reason.json");
            writeJsonObjectAtomic($path, ['fixture' => ['name' => 'Fixture']]);
            touch($path, time() - $index * 120);
        }
        $GLOBALS['checkpoint_boundary_unlink'] = getBackupSnapshotPath('vm', 'vm-blocked.json');
        $removed = CheckpointBoundary\pruneBackupSnapshots('vm', 2, ['vm-safety.json']);
        $remaining = array_column(listBackupSnapshots('vm'), 'name');
        echo json_encode(compact('removed', 'remaining'), JSON_THROW_ON_ERROR); exit;
    }
    if ($operation === 'export-reader') {
        $body = str_replace('__DIR__', var_export($server, true), file_get_contents($server . '/lib.environment-snapshot.php'));
        eval('namespace CheckpointBoundary; use \\RuntimeException; use \\Throwable;' . substr($body, 5));
        echo json_encode(CheckpointBoundary\exportEnvironmentSnapshotPayload(), JSON_THROW_ON_ERROR); exit;
    }
    $module = is_file($server . '/lib.global-rollback.php') ? 'lib.global-rollback.php' : 'lib.backup-schedule.php';
    $modules = [$module];
    if (is_file($server . '/lib.global-rollback-restore.php')) $modules[] = 'lib.global-rollback-restore.php';
    foreach ([...$modules, 'lib.environment-transaction.php'] as $file) {
        $body = str_replace('__DIR__', var_export($server, true), file_get_contents($server . '/' . $file));
        eval('namespace CheckpointBoundary; use \\RuntimeException; use \\Throwable; use \\DateTimeImmutable; use \\DateTimeZone;' . substr($body, 5));
    }
    if ($operation === 'checkpoint-reader') {
        CheckpointBoundary\createGlobalRollbackSnapshot('concurrent'); echo '{}'; exit;
    }
    if ($operation === 'checkpoint-prune-fault') {
        seedState('target'); $rows = [];
        foreach (['old', 'middle', 'new'] as $index => $reason) {
            $rows[] = CheckpointBoundary\createGlobalRollbackSnapshot($reason);
            touch(getGlobalRollbackSnapshotPath($rows[$index]['name']), time() - 100 + $index);
        }
        $blocked = getGlobalRollbackSnapshotPath($rows[0]['name']);
        $GLOBALS['checkpoint_boundary_unlink'] = $blocked;
        $removed = CheckpointBoundary\pruneGlobalRollbackSnapshots(2);
        echo json_encode(['removed' => $removed, 'blocked' => $rows[0]['name'], 'blockedRetained' => is_file($blocked),
            'remaining' => count(listGlobalRollbackSnapshots())], JSON_THROW_ON_ERROR); exit;
    }
    seedState('target'); $first = CheckpointBoundary\createGlobalRollbackSnapshot('before-global-rollback');
    $firstPath = getGlobalRollbackSnapshotPath($first['name']); $firstHash = hash_file('sha256', $firstPath);
    seedState('current'); $second = CheckpointBoundary\createGlobalRollbackSnapshot('before-global-rollback');
    // Force exact timestamp and filetime ties independently of the host clock precision.
    $secondPath = getGlobalRollbackSnapshotPath($second['name']);
    $secondPayload = json_decode(file_get_contents($secondPath), true);
    $secondPayload['createdAt'] = $first['createdAt'];
    writeJsonObjectAtomic($secondPath, $secondPayload);
    touch($firstPath, time() - 200); touch($secondPath, time() - 200);
    clearstatcache();
    $rows = CheckpointBoundary\listGlobalRollbackSnapshots();
    $unique = $first['name'] !== $second['name'];
    $latestCorrect = ($rows[0]['name'] ?? '') === $second['name'];
    $previousCorrect = ($rows[1]['name'] ?? '') === $first['name'];
    $before = fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath()]));
    $error = '';
    try {
        CheckpointBoundary\restoreGlobalRollbackSnapshot($first['name'], ['afterStage' => static function (string $stage): void {
            if ($stage === 'docker-folders') throw new RuntimeException('Injected checkpoint collision failure.');
        }]);
    } catch (Throwable $failure) { $error = $failure->getMessage(); }
    echo json_encode(['unique' => $unique, 'latestCorrect' => $latestCorrect, 'previousCorrect' => $previousCorrect,
        'targetBytesRetained' => $firstHash === hash_file('sha256', $firstPath),
        'configRestored' => $before === fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath()])),
        'error' => $error], JSON_THROW_ON_ERROR); exit;
}
if ($operation === 'checkpoint-writer') {
    withConfigMutationLock(static function (): void { seedState('writer'); });
    file_put_contents($root . '/writer-finished', 'yes'); echo '{}'; exit;
}
if ($operation === 'setup-order-sync-writer') {
    $result = syncContainerOrder('docker');
    file_put_contents($root . '/writer-finished', 'yes');
    echo json_encode($result, JSON_THROW_ON_ERROR);
    exit;
}

if ($operation === 'seed-export') {
    seedState('initial'); echo '{}'; exit;
}
if ($operation === 'export-current') {
    echo json_encode(exportEnvironmentSnapshotPayload(), JSON_THROW_ON_ERROR); exit;
}

if ($operation === 'environment-retention') {
    seedState('older');
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        writeTypePrefs($type, ['backupSchedule' => ['retention' => 1], 'dockerStartOrder' => ['mode' => 'unmanaged']]);
        $old[$type] = createBackupSnapshot($type, 'manual')['name'];
    }
    $checkpoint = createGlobalRollbackSnapshot('previous-manual-point')['name'];
    for ($index = 1; $index < FVPLUS_GLOBAL_ROLLBACK_HISTORY_MAX; ++$index) {
        copy(getGlobalRollbackSnapshotPath($checkpoint), getGlobalRollbackSnapshotPath("global-20260101-000000-copy-$index.json"));
    }
    $globalBefore = array_column(listGlobalRollbackSnapshots(), 'name');
    foreach (FVPLUS_ALLOWED_TYPES as $type) writeRawFolderMap($type, ['current' => ['name' => 'Current']]);
    $target = exportEnvironmentSnapshotPayload();
    $target['types']['vm']['folders'] = ['target' => ['name' => 'Target']];
    $before = fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths());
    $error = '';
    try {
        applyEnvironmentSnapshotTransaction($target, '', ['syncDockerOrder' => false, 'afterStage' => static function (string $stage): void {
            if ($stage === 'verified') throw new RuntimeException('Injected late environment failure.');
        }]);
    } catch (RuntimeException $failure) { $error = $failure->getMessage(); }
    $unchanged = $before === fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths());
    $oldTypesPreserved = is_file(getBackupSnapshotPath('docker', $old['docker']))
        && is_file(getBackupSnapshotPath('vm', $old['vm']));
    $oldGlobalsPreserved = array_diff($globalBefore, array_column(listGlobalRollbackSnapshots(), 'name')) === [];
    $result = applyEnvironmentSnapshotTransaction($target, '', ['syncDockerOrder' => false]);
    $afterSuccess = count(listGlobalRollbackSnapshots()) === FVPLUS_GLOBAL_ROLLBACK_HISTORY_MAX
        && is_file(getGlobalRollbackSnapshotPath($result['rollback']['name']));
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        $afterSuccess = $afterSuccess && count(listBackupSnapshots($type)) === 1
            && is_file(getBackupSnapshotPath($type, $result['types'][$type]['backup']['name']));
    }
    echo json_encode(compact('error', 'unchanged', 'oldTypesPreserved', 'oldGlobalsPreserved', 'afterSuccess'), JSON_THROW_ON_ERROR); exit;
}

if ($operation === 'environment-legacy-markers') {
    $legacy = $root . '/folder.view2';
    mkdir($legacy, 0700);
    file_put_contents($legacy . '/vm.json', json_encode(['legacy' => ['name' => 'Legacy VM folder']]));
    file_put_contents($legacy . '/vm.prefs.json', json_encode(['groupUnassignedItems' => true]));
    $target = ['types' => ['docker' => ['folders' => []], 'vm' => ['folders' => ['target' => ['name' => 'Target']]]]];
    $before = fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths());
    $error = '';
    try {
        applyEnvironmentSnapshotTransaction($target, '', ['syncDockerOrder' => false, 'afterStage' => static function (string $stage): void {
            if ($stage === 'vm-prefs') throw new RuntimeException('Injected legacy environment failure.');
        }]);
    } catch (RuntimeException $failure) { $error = $failure->getMessage(); }
    $unchanged = $before === fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths());
    $noMarkers = !is_file(getLegacyMigrationMarkerPath('vm', 'folders')) && !is_file(getLegacyMigrationMarkerPath('vm', 'prefs'));
    $legacyFolders = array_keys(readRawFolderMap('vm'));
    $legacyPrefs = readTypePrefs('vm')['groupUnassignedItems'];
    echo json_encode(compact('error', 'unchanged', 'noMarkers', 'legacyFolders', 'legacyPrefs'), JSON_THROW_ON_ERROR); exit;
}

if ($operation === 'rollback') {
    seedState('target'); $target = createGlobalRollbackSnapshot('fixture-target');
    $targetPath = getGlobalRollbackSnapshotPath($target['name']); touch($targetPath, time() - 300);
    // Fill retention so the selected oldest checkpoint would be pruned without protection.
    for ($index = 0; $index < FVPLUS_GLOBAL_ROLLBACK_HISTORY_MAX - 1; $index++) {
        $path = getGlobalRollbackSnapshotPath('global-20260101-000000-fill-' . $index . '.json');
        copy($targetPath, $path); touch($path, time() - 100 + $index);
    }
    seedState('current');
    file_put_contents(fvplusEnvironmentDockerAutostartPath(), "current-native 5\n");
    $capture = static fn(): array => fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath()]));
    $results = [];
    foreach (['captured', 'docker-folders', 'docker-prefs', 'vm-folders', 'vm-prefs', 'theme-workspace', 'docker-order', 'verified', 'readback'] as $stage) {
        $before = $capture(); $error = '';
        try {
            restoreGlobalRollbackSnapshot($target['name'], ['afterStage' => static function (string $actual) use ($stage): void {
                if ($stage === 'readback' && $actual === 'theme-workspace') {
                    writeRawFolderMap('docker', ['tampered' => ['name' => 'Tampered']]);
                } elseif ($actual === $stage) {
                    throw new RuntimeException('Injected global rollback ' . $stage . '.');
                }
            }]);
        } catch (Throwable $failure) { $error = $failure->getMessage(); }
        $results[$stage] = ['error' => $error, 'exactRestored' => $before === $capture(), 'targetRetained' => is_file($targetPath)];
    }
    $results['success'] = restoreGlobalRollbackSnapshot($target['name']);
    $results['targetApplied'] = array_keys(readRawFolderMap('docker')) === ['target']
        && array_keys(readRawFolderMap('vm')) === ['target'];
    $results['nativePreserved'] = file_get_contents(fvplusEnvironmentDockerAutostartPath()) === "current-native 5\n";
    $results['retention'] = count(listGlobalRollbackSnapshots());
    echo json_encode($results, JSON_THROW_ON_ERROR); exit;
}
if ($operation === 'envelopes') {
    seedState('current'); $valid = exportEnvironmentSnapshotPayload();
    $cases = [];
    $cases['wrong-kind'] = array_replace($valid, ['kind' => 'wrong']);
    $cases['future-schema'] = array_replace($valid, ['schemaVersion' => 999]);
    $cases['string-schema'] = array_replace($valid, ['schemaVersion' => '1']);
    $cases['missing-kind'] = $valid; unset($cases['missing-kind']['kind']);
    $cases['missing-type'] = $valid; unset($cases['missing-type']['types']['vm']);
    $cases['missing-folders'] = $valid; unset($cases['missing-folders']['types']['vm']['folders']);
    $cases['invalid-folders'] = $valid; $cases['invalid-folders']['types']['vm']['folders'] = 'bad';
    $cases['invalid-folder-record'] = $valid; $cases['invalid-folder-record']['types']['vm']['folders'] = ['bad' => null];
    $cases['invalid-folder-id'] = $valid; $cases['invalid-folder-id']['types']['vm']['folders'] = ['bad folder id' => ['name' => 'Bad']];
    $cases['duplicate-folder-id'] = $valid; $cases['duplicate-folder-id']['types']['vm']['folders'] = ['x' => [], ' x ' => []];
    $cases['invalid-membership'] = $valid; $cases['invalid-membership']['types']['vm']['folders'] = ['x' => ['containers' => [['bad']]]];
    $cases['missing-prefs'] = $valid; unset($cases['missing-prefs']['types']['docker']['prefs']);
    $cases['invalid-prefs'] = $valid; $cases['invalid-prefs']['types']['docker']['prefs'] = 'bad';
    $cases['wrapped-prefs'] = $valid; $cases['wrapped-prefs']['types']['docker']['prefs'] = [$valid['types']['docker']['prefs']];
    $cases['wrapped-schedule'] = $valid; $cases['wrapped-schedule']['types']['vm']['prefs']['backupSchedule'] = [['enabled' => true]];
    $cases['invalid-rules'] = $valid; $cases['invalid-rules']['types']['docker']['prefs']['autoRules'] = ['bad'];
    $cases['missing-theme'] = $valid; unset($cases['missing-theme']['themeWorkspace']);
    $capture = static fn(): array => fvplusEnvironmentCaptureFiles(fvplusEnvironmentTransactionPaths());
    $results = [];
    foreach ($cases as $name => $payload) {
        $before = $capture(); $results[$name] = [];
        foreach (['decode', 'preview', 'import'] as $entry) {
            $error = '';
            try {
                if ($entry === 'decode') decodeEnvironmentSnapshotPayloadString(json_encode($payload));
                elseif ($entry === 'preview') previewEnvironmentSnapshotPayload($payload);
                else importEnvironmentSnapshotPayload($payload);
            } catch (Throwable $failure) { $error = $failure->getMessage(); }
            $results[$name][$entry] = ['rejected' => $error !== '', 'unchanged' => $before === $capture()];
        }
    }
    $results['validRoundtrip'] = decodeEnvironmentSnapshotPayloadString(json_encode($valid)) === $valid;
    $results['internalPartialAccepted'] = count(normalizeEnvironmentSnapshotPayload(['types' => ['docker' => ['folders' => []]]])['types']) === 2;
    $checkpoint = createGlobalRollbackSnapshot('invalid-folder-fixture')['name'];
    $path = getGlobalRollbackSnapshotPath($checkpoint);
    $saved = readJsonObjectFile($path);
    foreach (['invalid-folder-record', 'invalid-folder-id', 'duplicate-folder-id', 'invalid-membership',
        'invalid-prefs', 'wrapped-prefs', 'wrapped-schedule', 'invalid-rules'] as $name) {
        $malformed = $saved;
        $malformed['types'] = $cases[$name]['types'];
        writeJsonObjectAtomic($path, $malformed);
        $before = $capture(); $backupNames = array_column(listGlobalRollbackSnapshots(), 'name');
        $error = '';
        try { restoreLatestGlobalRollbackSnapshot(); }
        catch (RuntimeException $failure) { $error = $failure->getMessage(); }
        $results[$name]['global-rollback'] = ['rejected' => $error !== '' && listGlobalRollbackSnapshots()[0]['restorable'] === false,
            'unchanged' => $before === $capture() && $backupNames === array_column(listGlobalRollbackSnapshots(), 'name')];
    }
    echo json_encode($results, JSON_THROW_ON_ERROR); exit;
}
if ($operation === 'legacy-member-keys') {
    $names = [str_repeat('a', 64) . '1', str_repeat('a', 64) . '2'];
    $members = array_fill_keys($names, ['legacy' => true]);
    $result = [];
    foreach (['docker', 'vm'] as $type) {
        $path = getFolderFilePath($type);
        $source = ['f' => ['name' => 'Folder', 'containers' => $members, 'hidden_preview' => $members,
            'member_identities' => array_fill_keys($names, ['kind' => 'vm', 'uuid' => 'fixture'])]];
        writeJsonObjectWithLastGood($path, $source);
        $live = readRawFolderMap($type);
        $result[$type] = [$live['f']['containers'], $live['f']['hiddenPreviewMembers'], array_keys($live['f']['memberIdentities']),
            $live === readJsonObjectFile($path), $live === readJsonObjectFile(getLastGoodJsonPath($path)),
            $live === readRawFolderMap($type)];
    }
    echo json_encode($result, JSON_THROW_ON_ERROR); exit;
}
if ($operation === 'seed-read') {
    seedState('initial');
    file_put_contents(getFolderFilePath('docker'), '{"old":{"name":"Old"}}');
    file_put_contents(getTypePrefsPath('docker'), '{"sortMode":"manual"}');
    file_put_contents(getThemeWorkspacePath(), '{"variables":{},"customCss":".old {}"}');
    echo '{}'; exit;
}
$kind = $argv[4];
if ($operation === 'writer') {
    if ($kind === 'folders') writeRawFolderMap('docker', ['current' => ['name' => 'Current']]);
    elseif ($kind === 'prefs') writeTypePrefs('docker', ['sortMode' => 'alpha']);
    else { $workspace = defaultThemeWorkspace(); $workspace['profiles'][0]['layers']['global']['customCss'] = '.current {}'; writeThemeWorkspace($workspace); }
    file_put_contents($root . '/writer-finished', 'yes'); echo '{}'; exit;
}
if ($operation === 'reader') {
    $GLOBALS['boundary_root'] = $root;
    eval('namespace ReadBoundary; function pauseRead(): void {
        static $paused = false; if ($paused) return; $paused = true;
        $root = $GLOBALS["boundary_root"]; file_put_contents($root . "/reader-paused", "yes");
        $deadline = microtime(true) + 15;
        while (!is_file($root . "/release-reader")) { if (microtime(true) > $deadline) throw new \\RuntimeException("Reader barrier timeout."); usleep(10000); }
    }
    function normalizeFolderMapPayload($value): array { pauseRead(); return \\normalizeFolderMapPayload($value); }
    function normalizeTypePrefs($value): array { pauseRead(); return \\normalizeTypePrefs($value); }
    function normalizeThemeWorkspacePayload($value): array { pauseRead(); return \\normalizeThemeWorkspacePayload($value); }');
    $file = ['folders' => 'lib.php', 'prefs' => 'lib.prefs.php', 'theme' => 'lib.theme-workspace.php'][$kind];
    $function = ['folders' => 'readRawFolderMap', 'prefs' => 'readTypePrefs', 'theme' => 'readThemeWorkspace'][$kind];
    preg_match('/    function ' . $function . '\([^\n]+\{[\s\S]*?\n    \}/', file_get_contents($server . '/' . $file), $matches);
    eval('namespace ReadBoundary; use \\RuntimeException; use \\Throwable;' . $matches[0]);
    call_user_func('ReadBoundary\\' . $function, 'docker');
    echo '{}'; exit;
}
if ($operation === 'read-final') {
    $current = $kind === 'folders' ? array_keys(readRawFolderMap('docker')) === ['current']
        : ($kind === 'prefs' ? readTypePrefs('docker')['sortMode'] === 'alpha'
            : strpos(json_encode(readThemeWorkspace()), '.current {}') !== false);
    echo json_encode(['current' => $current]); exit;
}
throw new RuntimeException('Unsupported fixture operation.');
