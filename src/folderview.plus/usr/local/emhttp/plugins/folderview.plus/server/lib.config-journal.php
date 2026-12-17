<?php

function fvplusConfigJournalPath(): string {
    global $configDir;
    return "$configDir/.config-transaction.json";
}

function fvplusConfigJournalTargets(): array {
    $paths = fvplusEnvironmentTransactionPaths();
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        $templates = getTemplatePath($type);
        array_push($paths, $templates, getLastGoodJsonPath($templates), getBackupsDirPath() . "/.$type-undo.json");
    }
    $paths[] = dockerBatchWaitStatePath();
    return array_combine(array_map('basename', $paths), $paths);
}

function fvplusConfigJournalFileStamp(array $file): string {
    return hash('sha256', json_encode([$file['exists'], $file['mode'], hash('sha256', $file['content'])], JSON_THROW_ON_ERROR));
}

function fvplusPersistConfigJournal(array $files): void {
    $storageResult = getDurableStorageRuntimeSnapshot();
    writeDurableFileAtomic(fvplusConfigJournalPath(), json_encode(['schemaVersion' => 1, 'files' => $files], JSON_THROW_ON_ERROR), ['mode' => 0600]);
    $GLOBALS['fvplus_durable_storage_snapshot'] = $storageResult;
}

function fvplusClearConfigJournal(): void {
    $path = fvplusConfigJournalPath();
    if (@unlink($path)) fvplusFlushDirectoryBestEffort(dirname($path));
}

function fvplusConfigJournalEntry(array $snapshot): array {
    return ['exists' => $snapshot['exists'], 'mode' => $snapshot['mode'], 'bytes' => base64_encode($snapshot['content'])];
}

function fvplusTransactionRecordFileWrites(array &$writes): Closure {
    return static function (array $before, array $after) use (&$writes): void {
        $path = $before['path'];
        $lastWrite = $writes[$path] ?? [];
        // Keep a peer's update if it superseded the previous sync pass.
        $original = ($lastWrite['restoreIfMatches'] ?? null) === $before ? $lastWrite : $before;
        $writes[$path] = ['restoreIfMatches' => $after] + $original;
    };
}

function fvplusWithConfigWriteJournal(array $primaries, callable $operation): void {
    $mirrors = [];
    foreach ($primaries as $primary) {
        $path = $primary['path'];
        try {
            $mirrors[$path] = fvplusTransactionCaptureFile(getLastGoodJsonPath($path));
        } catch (Throwable $error) {
            // An unavailable mirror can remain unchanged while its primary is committed.
        }
    }
    fvplusWithConfigJournal(array_merge($primaries, array_values($mirrors)), static fn() => $operation($mirrors));
}

function fvplusCompensateConfigWrite(array $before, Throwable $error): never {
    $failureSnapshot = getDurableStorageRuntimeSnapshot();
    try {
        fvplusTransactionRestoreAfterFailure($before, $error, 'fvplusTransactionRestoreFiles');
    } catch (Throwable $rollbackError) {
        throw new FVPlusConfigWriteRollbackException($rollbackError->getMessage(), 0, $error);
    } finally {
        $GLOBALS['fvplus_durable_storage_snapshot'] = $failureSnapshot;
    }
    throw $error;
}

function fvplusRecordConfigJournalNativeWrite(array $before, array $after): void {
    if (!isset($GLOBALS['fvplus_config_journal'])) return;
    $path = $before['path'];
    $native = $path === fvplusEnvironmentDockerAutostartPath();
    $key = $native ? 'native-autostart' : basename($path);
    $setup = str_starts_with($key, 'global-') && getGlobalRollbackSnapshotPath($key) === $path
        && (json_decode($before['content'], true)['reason'] ?? null) === 'setup_assistant_apply';
    if (!$native && !$setup && $path !== dockerBatchWaitStatePath()) {
        throw new FVPlusStorageException('Native Docker autostart verification failed.');
    }
    $files = $GLOBALS['fvplus_config_journal'];
    $entry = $files[$key] ?? [];
    if (!in_array(fvplusConfigJournalFileStamp($before), $entry['written'] ?? [], true)) {
        $entry = fvplusConfigJournalEntry($before) + ['pathHash' => hash('sha256', $path), 'written' => []];
    }
    $entry['written'][] = fvplusConfigJournalFileStamp($after);
    $files[$key] = $entry;
    fvplusPersistConfigJournal($files);
    $GLOBALS['fvplus_config_journal'] = $files;
    if (fvplusTransactionCaptureFile($path) !== $before) {
        throw new FVPlusConfigConflictException('Docker start order sync failed');
    }
}

function fvplusRestoreConfigJournal(array $files): void {
    $targets = fvplusConfigJournalTargets();
    $paths = [];
    $nativePath = null;
    foreach ($files as $key => $entry) {
        $path = $key === 'native-autostart' ? fvplusEnvironmentDockerAutostartPath() : ($targets[$key] ?? null);
        $exists = $entry['exists'] ?? null;
        $mode = $entry['mode'] ?? null;
        $bytes = is_string($entry['bytes'] ?? null) ? base64_decode($entry['bytes'], true) : false;
        $setup = str_starts_with((string)$key, 'global-') && $bytes !== false
            && (json_decode($bytes, true)['reason'] ?? null) === 'setup_assistant_apply';
        if ($setup) $path = getGlobalRollbackSnapshotPath($key);
        $conditional = $setup || $key === 'native-autostart' || $path === dockerBatchWaitStatePath();
        if ($path === null || $bytes === false || !is_bool($exists)
            || ($exists ? !is_int($mode) || $mode < 0 || $mode > 0777 : $mode !== null || $bytes !== '')
            || ($conditional && (!is_string($entry['pathHash'] ?? null) || !is_array($entry['written'] ?? null)))) {
            throw new FVPlusStorageException('Request failed.');
        }
        if ($conditional && !hash_equals(hash('sha256', $path), $entry['pathHash'])) continue;
        if ($key === 'native-autostart') $nativePath = $path;
        $paths[] = [['path' => $path, 'exists' => $exists, 'content' => $bytes, 'mode' => $mode], $conditional ? $entry['written'] : null];
    }

    $nativeLock = $nativePath === null ? null : fvplusTryDockerNativeAutostartLock($nativePath);
    if ($nativePath !== null && $nativeLock === null) throw new FVPlusStorageException('FolderView Plus configuration is busy. Please retry the action.');
    try {
        $restore = [];
        foreach ($paths as [$before, $written]) {
            $current = fvplusTransactionCaptureFile($before['path']);
            if ($current === $before) continue;
            if ($written !== null && !in_array(fvplusConfigJournalFileStamp($current), $written, true)) continue;
            $restore[] = $written === null ? $before : $before + ['restoreIfMatches' => $current];
        }
        fvplusTransactionRestoreFiles($restore);
    } finally {
        if (is_resource($nativeLock)) fclose($nativeLock);
    }
}

function fvplusRecoverInterruptedConfigWrite(): void {
    $path = fvplusConfigJournalPath();
    clearstatcache(true, $path);
    if (!file_exists($path) && !is_link($path)) return;
    if (defined('FVPLUS_READ_ONLY_REQUEST') && FVPLUS_READ_ONLY_REQUEST === true) {
        throw new FVPlusStorageException('FolderView Plus configuration is busy. Please retry the action.');
    }
    $stored = json_decode(fvplusTransactionCaptureFile($path)['content'], true);
    if (($stored['schemaVersion'] ?? null) !== 1 || !is_array($stored['files'] ?? null)) {
        throw new FVPlusStorageException('Request failed.');
    }
    if ($stored['files'] !== []) {
        fvplusRestoreConfigJournal($stored['files']);
        fvplusPersistConfigJournal([]);
    }
    fvplusClearConfigJournal();
}

function fvplusWithConfigJournal(array $snapshots, callable $operation) {
    $outer = !isset($GLOBALS['fvplus_config_journal']);
    $before = $GLOBALS['fvplus_config_journal'] ?? [];
    $files = $before;
    $targets = fvplusConfigJournalTargets();
    foreach ($snapshots as $snapshot) {
        $path = $snapshot['path'];
        $key = basename($path);
        if (($targets[$key] ?? null) !== $path || $path === dockerBatchWaitStatePath()) {
            throw new FVPlusStorageException('Request failed.');
        }
        $files[$key] ??= fvplusConfigJournalEntry($snapshot);
    }
    if ($outer || $files !== $before) fvplusPersistConfigJournal($files);
    $GLOBALS['fvplus_config_journal'] = $files;
    try {
        $result = $operation();
        if ($outer) {
            // A completed marker survives an interruption before cleanup.
            fvplusPersistConfigJournal([]);
            fvplusClearConfigJournal();
        }
        return $result;
    } catch (Throwable $error) {
        if ($outer) {
            $storageResult = getDurableStorageRuntimeSnapshot();
            try {
                fvplusRecoverInterruptedConfigWrite();
            } catch (Throwable $recoveryError) {
                // Leave the durable preimage for the next request if recovery is still unavailable.
            } finally {
                $GLOBALS['fvplus_durable_storage_snapshot'] = $storageResult;
            }
        }
        throw $error;
    } finally {
        if ($outer) unset($GLOBALS['fvplus_config_journal']);
    }
}
