<?php

function fvplusPrepareEnvironmentRecovery(string $reason, array $nativeFiles, array &$typeResults, bool &$checkpointAvailable): array {
    $rollback = null;
    try {
        $rollback = createGlobalRollbackSnapshot('before-' . $reason, [], false,
            $nativeFiles['autostart']['before'] ?? null, $nativeFiles['batchWaits']['before'] ?? null);
        $checkpointAvailable = true;
    } catch (FVPlusConfigUnavailableException $error) {
        if ($reason !== 'global-rollback') throw $error;
    }

    $retention = [];
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        try {
            $retention[$type] = getTypeBackupRetention($type);
            $typeResults[$type] = ['backup' => createBackupSnapshot($type, 'transaction-' . $reason, false)];
        } catch (FVPlusConfigUnavailableException $error) {
            if ($reason !== 'global-rollback') throw $error;
            $typeResults[$type] = ['backup' => null];
        }
    }
    return [$rollback, $retention];
}

function fvplusPrepareBackupRestoreCheckpoint(string $type, bool $preserveHierarchy, bool $captureTemplates, bool $editorUndo): ?array {
    $options = ['preserveHierarchy' => $preserveHierarchy];
    if ($captureTemplates) $options['templateRecords'] = readFolderTemplates($type, requireAvailable: true, normalize: false);
    try {
        return createBackupSnapshot($type, 'before-restore-' . bin2hex(random_bytes(6)), false, $options);
    } catch (FVPlusConfigUnavailableException $error) {
        // A reviewed saved backup can recover a state that cannot be archived as a usable checkpoint.
        if ($editorUndo) throw $error;
        return null;
    }
}
