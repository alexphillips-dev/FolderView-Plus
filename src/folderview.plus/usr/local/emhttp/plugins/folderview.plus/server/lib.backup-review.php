<?php

// Bind the reviewed bytes to this named backup and the same live configuration.
function fvplusCheckBackupReview(string $type, string $name, string $reviewHash, ?string $destinationHash): array {
    $paths = fvplusTypeTransactionPaths($type);
    if ($type === 'docker') $paths[] = dockerBatchWaitStatePath();
    $templates = getTemplatePath($type);
    array_push($paths, $templates, getLastGoodJsonPath($templates));
    $files = array_column(fvplusEnvironmentCaptureFiles($paths), null, 'path');
    $stamps = array_map('fvplusConfigJournalFileStamp', array_values($files));
    $hash = hash('sha256', json_encode([$type, $name, $reviewHash, $stamps], JSON_THROW_ON_ERROR));
    if ($reviewHash === '' || ($destinationHash !== null && !hash_equals($hash, $destinationHash))) {
        throw new FVPlusConfigConflictException('The selected backup changed. Refresh and try again.');
    }
    return [$hash, $files];
}

// Only existing display settings may flow from a snapshot. Older backups can
// omit settings, which must leave today's values alone rather than reset them.
function fvplusBackupSettingsPatches(string $type, array $current, array $snapshot, ?array $provided): array {
    if ($provided === null) return [];
    $saved = $snapshot['prefs'];
    $docker = $type === 'docker';
    $groups = [
        'view' => ['hideEmptyFolders', 'groupUnassignedItems', 'appColumnWidth', 'themeCompatibilityMode',
            ...($docker ? ['dockerRowPlacement', 'pageViewMode', 'pageTitle'] : [])],
        'status' => ['badges', 'status'],
        'dashboard' => ['dashboard'],
        'health' => ['health'],
        'settingsTable' => ['settingsTable']
    ];
    $sections = [
        'dashboard' => ['layout', 'expandToggle', 'greyscale', 'folderLabel',
            ...($docker ? ['previewContext', 'previewTrigger', 'previewGraph', 'previewGraphTime'] : [])],
        'health' => ['cardsEnabled', 'runtimeBadgeEnabled', ...($docker
            ? ['warnStoppedPercent', 'criticalStoppedPercent', 'profile', 'updatesMode', 'allStoppedMode']
            : ['vmResourceWarnVcpus', 'vmResourceCriticalVcpus', 'vmResourceWarnGiB', 'vmResourceCriticalGiB'])],
        'badges' => $docker ? ['running', 'stopped', 'updates'] : ['running', 'stopped']
    ];
    $patches = [];
    foreach ($groups as $group => $keys) {
        foreach ($keys as $key) {
            if (!isset($provided[$key])) continue;
            $value = $saved[$key];
            if (is_array($value)) {
                $allowed = $sections[$key] ?? array_keys($value);
                $changes = array_intersect_key($value, $provided[$key], array_flip($allowed));
                if ($key === 'settingsTable' && isset($changes['columns'])) {
                    $schema = readJsonObjectFile(__DIR__ . '/../schemas/settings-table.schema.json');
                    $columns = array_filter($schema['types'][$type] ?? [], static fn($entry) => $entry['hideable']);
                    if (!$columns) throw new RuntimeException('Restore failed.');
                    $allowedColumns = array_flip(array_column($columns, 'key'));
                    $changes['columns'] = array_replace($current[$key]['columns'],
                        array_intersect_key(array_filter($changes['columns'], 'is_bool'), $allowedColumns));
                }
                $value = array_replace($current[$key], $changes);
            }
            if ($value !== $current[$key]) $patches[$group][$key] = $value;
        }
    }
    return $patches;
}

function fvplusBackupReviewInputs(string $type, string $name, string $reviewHash, array $files): array {
    $path = getBackupSnapshotPath($type, $name);
    if (is_link($path) || is_link(dirname($path))) throw new RuntimeException('Invalid backup file name.');
    $snapshot = readBackupSnapshot($type, $name, $reviewHash, $provided);
    // Ordinary reads can initialize, migrate or repair files. Keep review read-only.
    $folders = normalizeFolderMapPayload(fvplusEnvironmentReviewRead($files, getFolderFilePath($type), 'folders'), false);
    $current = normalizeTypePrefs(fvplusEnvironmentReviewRead($files, getTypePrefsPath($type), 'prefs'));
    return [$snapshot, $folders, $current, fvplusBackupSettingsPatches($type, $current, $snapshot, $provided)];
}

function fvplusPreviewBackupRestore(string $type, string $name, string $reviewHash): array {
    $type = ensureType($type);
    return withConfigMutationLock(static function () use ($type, $name, $reviewHash): array {
        [$destinationHash, $files] = fvplusCheckBackupReview($type, $name, $reviewHash, null);
        [$snapshot, $folders, , $patches] = fvplusBackupReviewInputs($type, $name, $reviewHash, $files);
        $saved = normalizeFolderMapPayload($snapshot['folders'], empty($snapshot['preserveHierarchy']));
        $groups = [];
        foreach ($patches as $id => $patch) $groups[] = ['id' => $id, 'keys' => array_keys($patch)];
        return [
            'name' => $name, 'reviewHash' => $reviewHash, 'destinationHash' => $destinationHash,
            'templatesIncluded' => isset($snapshot['templates']),
            ...fvplusReviewFolderChanges($folders, $saved),
            'prefsAvailable' => $snapshot['prefs'] !== null, 'groups' => $groups
        ];
    });
}

function fvplusRestoreBackupSettings(string $type, string $name, string $reviewHash, string $destinationHash, mixed $groups, array $options = []): array {
    $type = ensureType($type);
    return withConfigMutationLock(static function () use ($type, $name, $reviewHash, $destinationHash, $groups, $options): array {
        [, $files] = fvplusCheckBackupReview($type, $name, $reviewHash, $destinationHash);
        [, $folders, $current, $patches] = fvplusBackupReviewInputs($type, $name, $reviewHash, $files);
        if (!is_array($groups) || !$groups || !array_is_list($groups) || count($groups) > count($patches)) {
            throw new RuntimeException('Invalid restore selection.');
        }
        $next = $current;
        foreach ($groups as $group) {
            if (!is_string($group) || !isset($patches[$group])) throw new RuntimeException('Invalid restore selection.');
            $next = array_replace($next, $patches[$group]);
            unset($patches[$group]);
        }
        $next = normalizeTypePrefs($next);
        $before = array_values(array_intersect_key($files, array_flip(fvplusTypeTransactionPaths($type, false))));
        $backup = fvplusWithConfigJournal($before, static function () use ($type, $folders, $current, $next, $options, $before): array {
            $safety = createBackupSnapshot($type, 'before-restore-settings', false, ['preserveHierarchy' => true]);
            try {
                $checkpoint = readBackupSnapshot($type, $safety['name']);
                if ($checkpoint['prefs'] !== $current || $checkpoint['folders'] !== $folders) throw new RuntimeException('Restore failed.');
                writeTypePrefs($type, $next, recoveryWrite: true);
                fvplusEnvironmentTransactionStage($options, 'prefs');
                $path = getTypePrefsPath($type);
                // A recovery read could silently substitute the mirror for a damaged primary.
                $metadataPath = getConfigMetadataPath($type);
                $metadata = readJsonObjectFile($metadataPath);
                $revision = ($checkpoint['configurationMetadata']['prefsRevision'] ?? -1) + 1;
                if (readJsonObjectFile($path) !== $next || readJsonObjectFile(getLastGoodJsonPath($path)) !== $next
                    || !$metadata || readJsonObjectFile(getLastGoodJsonPath($metadataPath)) !== $metadata
                    || empty($metadata['prefsSha256']) || $metadata['prefsSha256'] !== configMetadataHashFromPath($path)
                    || $revision < 1 || ($metadata['prefsRevision'] ?? null) !== $revision
                    || ($metadata['prefsRecoveryRevision'] ?? null) !== $revision
                    || readFolderMapForTreeIntegrity($type) !== $folders) throw new RuntimeException('Restore failed.');
                return $safety;
            } catch (Throwable $error) {
                fvplusTransactionRestoreAfterFailure($before, $error, 'fvplusTransactionRestoreFiles');
                @unlink(getBackupSnapshotPath($type, $safety['name']));
                throw $error;
            }
        });
        try {
            $backup['pruned'] = pruneBackupSnapshots($type, $current['backupSchedule']['retention'], [$backup['name'], $name]);
            appendDiagnosticsHistoryEvent('backup_restore', $type, [
                'prefsRestored' => true, 'scope' => 'settings', 'groups' => $groups, 'phase' => 'verified'
            ], 'ok', 'server');
        } catch (Throwable $error) {
            // Optional housekeeping must not change the committed result.
        }
        return ['name' => $name, 'restoredAt' => gmdate('c'), 'prefsRestored' => true, 'groups' => $groups,
            'backup' => $backup, 'verified' => true];
    });
}
