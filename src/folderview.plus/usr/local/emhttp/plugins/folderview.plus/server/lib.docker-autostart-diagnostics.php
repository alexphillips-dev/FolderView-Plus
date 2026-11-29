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

function readDockerAutostartDiagnosticsHistory(?string &$status = null, bool $includeTrace = false): array {
    $path = dockerAutostartDiagnosticsHistoryPath();
    $bytes = is_file($path) && !is_link($path) ? @file_get_contents($path, false, null, 0, 65537) : false;
    $stored = is_string($bytes) && strlen($bytes) <= 65536 && str_starts_with(ltrim($bytes), '[')
        ? json_decode($bytes, true) : null;
    $history = is_array($stored) && array_is_list($stored) ? array_slice($stored, -FVPLUS_DOCKER_AUTOSTART_HISTORY_LIMIT) : [];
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
        if ($includeTrace && ($trace = diagnosticsBundleV3ClientTrace($entry['traceId'] ?? null)) !== null) {
            $row['traceId'] = $trace;
        }
        $safe[] = $row;
    }
    $status = $safe !== [] ? 'captured' : 'empty';
    if (($stored === null && (file_exists($path) || is_link($path) || !is_readable(dirname($path))))
        || ($stored !== null && $stored !== [] && $safe === [])) {
        $status = 'unavailable';
    }
    return $safe;
}

function recordDockerAutostartDiagnostics(array $entry): void {
    try {
        // Callers hold the configuration mutation lock while recording the outcome.
        $history = readDockerAutostartDiagnosticsHistory(includeTrace: true);
        $latest = end($history);
        if ($entry['outcome'] === 'no-change' || $entry['outcome'] === 'unmanaged' || $entry['outcome'] === 'queued') {
            if (is_array($latest) && array_diff_assoc($entry, $latest) === []) return;
        }
        $trace = diagnosticsBundleV3ClientTrace(diagnosticsCurrentTraceId());
        if ($trace !== null) $entry['traceId'] = $trace;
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

function buildDockerAutostartDiagnostics(?array &$traces = null): array {
    $snapshot = fvplusReadDockerAutostartSnapshot([]);
    $history = array_reverse(readDockerAutostartDiagnosticsHistory($historyStatus, true));
    $traces = [];
    foreach ($history as $index => &$entry) {
        if (isset($entry['traceId'])) $traces[$index] = $entry['traceId'];
        unset($entry['traceId']);
    }
    unset($entry);
    return [
        'state' => $snapshot['autoStartState'],
        'entryCount' => dockerAutostartDiagnosticsEntryCount($snapshot),
        'historyStatus' => $historyStatus,
        'recentOperations' => $history
    ];
}
