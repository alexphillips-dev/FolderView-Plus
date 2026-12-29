<?php
if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST' && ($_REQUEST['action'] ?? '') === 'run_schedule') {
    require_once __DIR__ . '/lib.backup-lifecycle.php';
    $backupLifecycleLock = fvplusAcquireBackupLifecycleLock();
    if ($backupLifecycleLock === null) {
        http_response_code(503);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['ok' => false, 'error' => 'FolderView Plus configuration is busy. Please retry the action.']);
        return;
    }
}
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

fvplus_json_try(function (): array {
    $action = (string)($_REQUEST['action'] ?? 'list');
    $mutatingActions = [
        'run_schedule',
        'create',
        'restore',
        'restore_settings',
        'restore_latest',
        'restore_latest_undo',
        'delete',
        'delete_all',
        'rollback_checkpoint',
        'rollback_restore_latest',
        'rollback_restore_previous',
        'rollback_restore_named',
        'rollback_restore_setup'
    ];
    $guardedReadActions = ['download_post', 'preview_restore'];
    if (in_array($action, $mutatingActions, true)) {
        requireMutationRequestGuard();
    }
    if (in_array($action, $guardedReadActions, true)) {
        requireMutationRequestGuard();
    }

    if ($action === 'rollback_list') {
        return [
            'snapshots' => listGlobalRollbackSnapshots(true)
        ];
    }

    if ($action === 'rollback_checkpoint') {
        $reason = (string)($_POST['reason'] ?? 'manual');
        return [
            'rollback' => $reason === 'setup_assistant_apply'
                ? fvplusCreateSetupAssistantCheckpoint() : createGlobalRollbackSnapshot($reason),
            'snapshots' => listGlobalRollbackSnapshots()
        ];
    }

    if ($action === 'rollback_restore_latest' || $action === 'rollback_restore_previous') {
        $name = isset($_POST['expectedName']) ? (string)$_POST['expectedName'] : null;
        $reviewHash = array_key_exists('reviewHash', $_POST) ? (is_string($_POST['reviewHash']) ? $_POST['reviewHash'] : '') : null;
        return [
            'restore' => $action === 'rollback_restore_previous'
                ? restorePreviousGlobalRollbackSnapshot($name, $reviewHash)
                : restoreLatestGlobalRollbackSnapshot($name, $reviewHash),
            'snapshots' => listGlobalRollbackSnapshots()
        ];
    }

    if ($action === 'rollback_restore_named' || $action === 'rollback_restore_setup') {
        $options = $action === 'rollback_restore_setup' ? ['setupFence' => $_POST['setupFence'] ?? null]
            : ['reviewHash' => is_string($_POST['reviewHash'] ?? null) ? $_POST['reviewHash'] : ''];
        return [
            'restore' => restoreGlobalRollbackSnapshot((string)($_POST['name'] ?? ''), $options),
            'snapshots' => listGlobalRollbackSnapshots()
        ];
    }

    if ($action === 'run_schedule') {
        $requestedType = (string)($_POST['type'] ?? '');
        $report = runScheduledBackups($requestedType !== '' ? $requestedType : null);
        if ($report['failedTypes'] !== []) {
            return ['ok' => false, 'error' => 'Scheduled backup run failed.', ...$report];
        }
        return ['schedules' => $report['schedules']];
    }

    $type = ensureType((string)((in_array($action, $mutatingActions, true) || in_array($action, $guardedReadActions, true))
        ? ($_POST['type'] ?? '')
        : ($_REQUEST['type'] ?? '')));

    $streamBackupDownload = static function (string $downloadType, string $name): void {
        $downloadType = ensureType($downloadType);
        $path = getBackupSnapshotPath($downloadType, $name);
        if (!file_exists($path)) {
            throw new RuntimeException('Backup file not found.');
        }
        try {
            appendDiagnosticsHistoryEvent('backup_download', $downloadType, [
                'name' => basename($path),
                'mode' => 'post_nonce'
            ], 'ok', 'server');
        } catch (Throwable $err) {
            // Non-fatal.
        }
        header_remove('Content-Type');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, no-store, max-age=0');
        header('Content-Type: application/json');
        header('Content-Disposition: attachment; filename="' . basename($path) . '"');
        header('Content-Length: ' . (string)filesize($path));
        readfile($path);
        exit;
    };

    if ($action === 'download_post') {
        $name = (string)($_POST['name'] ?? '');
        $streamBackupDownload($type, $name);
    }

    if ($action === 'create') {
        $reason = (string)($_POST['reason'] ?? 'manual');
        return [
            'backup' => createBackupSnapshot($type, $reason)
        ];
    }

    if ($action === 'preview_restore' || $action === 'restore_settings') {
        $name = is_string($_POST['name'] ?? null) ? $_POST['name'] : '';
        $reviewHash = is_string($_POST['reviewHash'] ?? null) ? $_POST['reviewHash'] : '';
        if ($action === 'preview_restore') {
            return ['preview' => fvplusPreviewBackupRestore($type, $name, $reviewHash)];
        }
        $groups = is_string($_POST['groups'] ?? null) ? json_decode($_POST['groups'], false, 3) : null;
        $destinationHash = is_string($_POST['destinationHash'] ?? null) ? $_POST['destinationHash'] : '';
        return ['restore' => fvplusRestoreBackupSettings($type, $name, $reviewHash, $destinationHash, $groups)];
    }

    if ($action === 'restore') {
        $name = (string)($_POST['name'] ?? '');
        $options = ['createSafetyBackup' => normalizeBool($_POST['createSafetyBackup'] ?? false)];
        if (array_key_exists('reviewHash', $_POST)) {
            $options['reviewHash'] = is_string($_POST['reviewHash']) ? $_POST['reviewHash'] : '';
        }
        if (array_key_exists('destinationHash', $_POST)) {
            $options['destinationHash'] = is_string($_POST['destinationHash']) ? $_POST['destinationHash'] : '';
        }
        if (array_key_exists('expectedFolderRevision', $_POST)) {
            $expected = $_POST['expectedFolderRevision'];
            if (!is_scalar($expected) || !ctype_digit((string)$expected) || (int)$expected < 1) {
                throw new RuntimeException('Invalid expected configuration revision.');
            }
            $options['expectedFolderRevision'] = (int)$expected;
        }
        return [
            'restore' => restoreBackupSnapshot($type, $name, $options)
        ];
    }

    if ($action === 'restore_latest') {
        return [
            'restore' => restoreLatestBackupSnapshot(
                $type,
                isset($_POST['expectedName']) ? (string)$_POST['expectedName'] : null,
                isset($_POST['reviewHash']) ? (string)$_POST['reviewHash'] : null,
                array_key_exists('destinationHash', $_POST) ? (is_string($_POST['destinationHash']) ? $_POST['destinationHash'] : '') : null
            )
        ];
    }

    if ($action === 'preview_undo') return ['target' => restoreLatestUndoBackupSnapshot($type, preview: true)];

    if ($action === 'restore_latest_undo') {
        return [
            'restore' => restoreLatestUndoBackupSnapshot($type, false,
                is_string($_POST['expectedName'] ?? null) ? $_POST['expectedName'] : '',
                is_string($_POST['reviewHash'] ?? null) ? $_POST['reviewHash'] : '')
        ];
    }

    if ($action === 'list') {
        try {
            $schedule = getTypeBackupSchedule($type);
        } catch (FVPlusConfigUnavailableException $error) {
            // Valid saved snapshots remain available to recover a damaged preference file.
            $schedule = null;
        }
        return [
            'backups' => listBackupSnapshots($type, true, $backupSetHash),
            'backupSetHash' => $backupSetHash,
            'schedule' => $schedule
        ];
    }

    if ($action === 'read') {
        $name = (string)($_REQUEST['name'] ?? '');
        return [
            'snapshot' => fvplusJsonTypeConfig(readBackupSnapshot($type, $name))
        ];
    }

    if ($action === 'delete' || $action === 'delete_all') {
        return withConfigMutationLock(static function () use ($type, $action): array {
            $expected = $_POST['backupSetHash'] ?? null;
            $name = (string)($_POST['name'] ?? '');
            $snapshots = listBackupSnapshots($type, true, $current);
            if (!is_string($expected) || $current === null || !hash_equals($current, $expected)
                || ($action === 'delete' && !in_array($name, array_column($snapshots, 'name'), true))) {
                throw new FVPlusConfigConflictException('The selected backup changed. Refresh and try again.');
            }
            $deleted = $action === 'delete' ? deleteBackupSnapshot($type, $name) : deleteAllBackupSnapshots($type, $snapshots);
            return [
                'deleted' => $deleted,
                'backups' => listBackupSnapshots($type, true, $next),
                'backupSetHash' => $next
            ];
        });
    }

    throw new RuntimeException('Unsupported action.');
});
