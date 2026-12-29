<?php
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

fvplus_json_try(function (): ?array {
    requireMutationRequestGuard();
    $type = ensureType((string)($_POST['type'] ?? ''));
    if (isset($_POST['setupCheckpoint']) || isset($_POST['setupFence'])) {
        $name = $_POST['setupCheckpoint'] ?? null;
        $fence = $_POST['setupFence'] ?? null;
        if ($type !== 'docker' || !is_string($name)) throw new FVPlusConfigConflictException('Docker start order sync failed');
        return withConfigMutationLock(static function () use ($name, $fence): array {
            fvplusAssertSetupAssistantFence($name, $fence);
            $path = getGlobalRollbackSnapshotPath($name);
            $original = fvplusTransactionCaptureFile($path)['content'];
            $checkpoint = json_decode($original, true);
            if (($checkpoint['reason'] ?? '') !== 'setup_assistant_apply' || isset($checkpoint['setupNativeUndo'])) {
                throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
            }
            return fvplusWithConfigJournal([], static function () use ($name, $path, $original, $checkpoint, $fence): array {
                $writes = [];
                $sync = syncContainerOrder('docker', fvplusTransactionRecordFileWrites($writes));
                if (!in_array($sync['syncOutcome'], ['synced', 'unmanaged'], true)) {
                    // A wait handoff may have written one file before the other failed.
                    throw new FVPlusConfigConflictException('Docker start order sync failed');
                }
                if ($writes !== []) {
                    // Record only this final sync, never a native state sampled at wizard startup.
                    $keys = ['nativeDockerAutostart' => fvplusEnvironmentDockerAutostartPath(),
                        'nativeDockerBatchWaits' => dockerBatchWaitStatePath()];
                    foreach ($keys as $key => $file) {
                        $write = $writes[$file] ?? null;
                        if ($write === null) continue;
                        $after = $write['restoreIfMatches'];
                        fvplusVerifyNativeAutostartTarget($file, $after);
                        $checkpoint['setupNativeUndo'][$key] = fvplusEncodeGlobalRollbackFile($write);
                        $checkpoint['setupNativeUndo']['expected'][$key] = hash('sha256', $file . fvplusConfigJournalFileStamp($after));
                    }
                    fvplusAssertSetupAssistantFence($name, $fence);
                    // Keep the previous Setup fence usable if the journal cannot commit.
                    $updated = json_encode($checkpoint, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
                    writeTrackedDockerOrderFile($path, $updated, null, 0600, $original, true);
                }
                return ['type' => 'docker', 'syncOutcome' => $sync['syncOutcome'], 'setupFence' => fvplusSetupAssistantFence($name)];
            });
        });
    }
    // The mutation guard holds the configuration lock through both native sync and acknowledgement.
    $pending = $_POST['pendingDockerOrderRevision'] ?? null;
    if ($pending !== null) {
        if ($type !== 'docker' || !is_string($pending) || !preg_match('/^[1-9][0-9]{0,18}$/D', $pending)) {
            throw new InvalidArgumentException('Invalid folder revision.');
        }
        $metadata = readConfigMetadata($type);
        if ((string)($metadata['pendingDockerOrderRevision'] ?? '') !== $pending) {
            return ['type' => $type, 'syncOutcome' => 'superseded'];
        }
    }
    $sync = fvplusRespondToDockerOrderSync($type, true);
    if ($sync === null) return null;
    if ($pending !== null && in_array($sync['syncOutcome'], ['synced', 'unmanaged'], true)) {
        // Native sync may have reconciled configuration. Never replace newer metadata.
        $metadata = readConfigMetadata($type, false, includeReceipts: true);
        if ((string)($metadata['pendingDockerOrderRevision'] ?? '') === $pending) {
            unset($metadata['pendingDockerOrderRevision']);
            writeConfigMetadata($type, $metadata);
        }
    }
    unset($sync['preview']);
    return ['type' => $type, ...$sync];
});
