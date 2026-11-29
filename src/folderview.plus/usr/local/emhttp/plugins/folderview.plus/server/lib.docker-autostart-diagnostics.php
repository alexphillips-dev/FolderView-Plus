<?php
const FVPLUS_DOCKER_AUTOSTART_HISTORY_LIMIT = 20;

function dockerAutostartDiagnosticsHistoryPath(): string {
    global $configDir;
    return $configDir . '/docker-autostart-history.json';
}

function dockerAutostartDiagnosticsEntryCount(array $snapshot): ?int {
    return $snapshot['autoStartState'] === 'unreadable' ? null
        : count($snapshot['autoStartMap']) + count($snapshot['staleAutostart']);
}

function readDockerAutostartDiagnosticsHistory(): array {
    $history = array_slice(readJsonObjectFile(dockerAutostartDiagnosticsHistoryPath()) ?? [], -FVPLUS_DOCKER_AUTOSTART_HISTORY_LIMIT);
    $safe = [];
    foreach ($history as $entry) {
        if (!is_array($entry)) continue;
        $at = $entry['timestamp'] ?? null;
        $operation = $entry['operation'] ?? null;
        $outcome = $entry['outcome'] ?? null;
        if (!is_string($at) || !preg_match('/\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\z/', $at)
            || !in_array($operation, ['enable-folder', 'disable-folder', 'enable-container', 'disable-container', 'cleanup', 'order-sync'], true)
            || !in_array($outcome, ['verified', 'transaction-write-verified', 'no-change', 'rejected', 'unavailable',
                'busy', 'conflict', 'write-failed', 'unmanaged', 'queued'], true)) continue;
        $row = ['timestamp' => $at, 'operation' => $operation, 'outcome' => $outcome];
        foreach (['requestedCount', 'affectedCount', 'beforeEntryCount', 'afterEntryCount'] as $key) {
            $value = $entry[$key] ?? null;
            $row[$key] = is_int($value) && $value >= 0 ? $value : null;
        }
        $safe[] = $row;
    }
    return $safe;
}

function recordDockerAutostartDiagnostics(array $entry): void {
    try {
        // Callers hold the configuration mutation lock while recording the outcome.
        $history = readDockerAutostartDiagnosticsHistory();
        $latest = end($history);
        if ($entry['outcome'] === 'no-change' || $entry['outcome'] === 'unmanaged' || $entry['outcome'] === 'queued') {
            if (is_array($latest) && array_diff_assoc($entry, $latest) === []) return;
        }
        $history[] = ['timestamp' => gmdate('Y-m-d\TH:i:s\Z')] + $entry;
        writeDurableFileAtomic(dockerAutostartDiagnosticsHistoryPath(),
            json_encode(array_slice($history, -FVPLUS_DOCKER_AUTOSTART_HISTORY_LIMIT), JSON_THROW_ON_ERROR), ['mode' => 0600]);
    } catch (Throwable $error) { /* Diagnostics cannot change the mutation result. */ }
}

function withDockerAutostartDiagnostics(string $operation, ?int $requestedCount, callable $run): array {
    $entry = ['operation' => $operation, 'requestedCount' => $requestedCount, 'outcome' => 'rejected'];
    try {
        return $run($entry);
    } finally {
        recordDockerAutostartDiagnostics($entry);
    }
}

function completeDockerAutostartDiagnostics(array &$entry, ?string $failure, int $affectedCount, int $afterEntryCount,
    bool $nativeChanged, bool $transactional = false): void {
    if ($failure !== null) {
        $entry['outcome'] = match ($failure) {
            'docker_order_native_changed' => 'conflict',
            'docker_order_native_lock_unavailable' => 'busy',
            default => 'write-failed'
        };
        return;
    }
    $entry['outcome'] = !$nativeChanged ? 'no-change' : ($transactional ? 'transaction-write-verified' : 'verified');
    $entry['affectedCount'] = $affectedCount;
    $entry['afterEntryCount'] = $afterEntryCount;
}

function buildDockerAutostartDiagnostics(): array {
    $snapshot = fvplusReadDockerAutostartSnapshot([]);
    return [
        'state' => $snapshot['autoStartState'],
        'entryCount' => dockerAutostartDiagnosticsEntryCount($snapshot),
        'recentOperations' => array_reverse(readDockerAutostartDiagnosticsHistory())
    ];
}
