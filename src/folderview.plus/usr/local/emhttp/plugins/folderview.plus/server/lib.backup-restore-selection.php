<?php
function restoreLatestBackupSnapshot(string $type, ?string $expectedName = null, ?string $reviewHash = null, ?string $destinationHash = null): array {
    $type = ensureType($type);
    return withConfigMutationLock(static function () use ($type, $expectedName, $reviewHash, $destinationHash): array {
        $snapshots = listBackupSnapshots($type, $reviewHash !== null);
        foreach ($snapshots as $snapshot) {
            if (($snapshot['count'] ?? 0) <= 0) continue;
            if ((isset($expectedName) && $snapshot['name'] !== $expectedName) || (isset($reviewHash) && !hash_equals($snapshot['reviewHash'], $reviewHash))) {
                throw new FVPlusConfigConflictException('The selected backup changed. Refresh and try again.');
            }
            return restoreBackupSnapshot($type, (string)$snapshot['name'], ['createSafetyBackup' => true,
                'reviewHash' => $reviewHash, 'destinationHash' => $destinationHash]);
        }
        throw new RuntimeException($snapshots === [] ? 'No backups available.' : 'No non-empty backups available.');
    });
}

function isUndoBackupReason(string $reason): bool {
    return preg_match('/^(before|pre|undo|transaction)-/', strtolower(trim($reason))) === 1;
}

function fvplusBackupUndoCurrentState(string $type): array {
    $metadata = readConfigMetadata($type, true, false);
    foreach (['folderRevision', 'folderSha256', 'prefsRevision', 'prefsSha256'] as $key) $state[$key] = $metadata[$key];
    $state['templatesSha256'] = hash('sha256', json_encode(readFolderTemplates($type, normalize: false), JSON_THROW_ON_ERROR));
    return $state;
}

function restoreLatestUndoBackupSnapshot(string $type, bool $preview = false, ?string $expectedName = null, ?string $reviewHash = null): array {
    $type = ensureType($type);
    return withConfigMutationLock(static function () use ($type, $preview, $expectedName, $reviewHash): array {
        $snapshots = listBackupSnapshots($type, true);
        $cursor = readJsonObjectFile(getBackupsDirPath() . "/.$type-undo.json");
        $consumed = isset($cursor['state']) && $cursor['state'] === fvplusBackupUndoCurrentState($type)
            ? array_intersect_assoc(array_filter((array)($cursor['checkpoints'] ?? []), 'is_string'),
                array_column($snapshots, 'reviewHash', 'name')) : [];
        foreach ($snapshots as $snapshot) {
            $name = $snapshot['name'];
            if (!isset($snapshot['count']) || !isUndoBackupReason($snapshot['reason']) || isset($consumed[$name])) continue;
            $consumed[$name] = $snapshot['reviewHash'];
            if (fvplusRestoreSafetyBackupMatchesCurrent($type, readBackupSnapshot($type, $name, $snapshot['reviewHash']))) continue;
            if ($preview) return $snapshot;
            if ($expectedName !== null && ($expectedName !== $name || $snapshot['reviewHash'] !== $reviewHash)) break;
            return restoreBackupSnapshot($type, $name, ['undoBackups' => $consumed, 'reviewHash' => $snapshot['reviewHash']]);
        }
        if ($expectedName !== null) throw new FVPlusConfigConflictException('The selected backup changed. Refresh and try again.');
        throw new RuntimeException('No undo-capable backups found.');
    });
}
