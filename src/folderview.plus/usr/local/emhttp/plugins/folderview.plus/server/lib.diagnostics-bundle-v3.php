<?php
const FVPLUS_SUPPORT_BUNDLE_VERSION = 3;
const FVPLUS_SUPPORT_BUNDLE_TIMELINE_LIMIT = 60;

function diagnosticsBundleV3Timestamp($value): ?string {
    if (!is_string($value) || !preg_match('/\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})\z/', $value)
        || strtotime($value) === false) return null;
    return $value;
}

function diagnosticsBundleV3ClientTrace($value): ?string {
    return is_string($value) && preg_match('/\Afv-[a-z0-9]{6,12}-[a-f0-9]{1,8}\z/', $value) ? $value : null;
}

function diagnosticsBundleV3CorrelationId($value, ?string $saltHash): ?string {
    $trace = diagnosticsBundleV3ClientTrace($value);
    return $trace === null ? null : 'link-' . substr(hash('sha256', 'fvplus-support-v3:' . ($saltHash ?? '') . ':' . $trace), 0, 32);
}

function diagnosticsBuildSupportBundleV3Timeline(array $bundle, array $history, array $autostartTraces, array &$redactor): array {
    $events = [];
    $saltHash = $bundle['bundleMeta']['bundleSaltHash'] ?? null;
    foreach (($bundle['runtimeState']['docker']['autostart']['recentOperations'] ?? []) as $index => $entry) {
        $event = $entry + ['source' => 'autostart', 'surface' => 'docker'];
        $correlationId = diagnosticsBundleV3CorrelationId($autostartTraces[$index] ?? null, $saltHash);
        if ($correlationId !== null) $event['correlationId'] = $correlationId;
        $events[] = $event;
    }
    $labelPolicy = $redactor;
    $labelPolicy['mode'] = 'sanitized';
    foreach ($history as $entry) {
        $timestamp = diagnosticsBundleV3Timestamp($entry['timestamp'] ?? null);
        $operation = is_string($entry['action'] ?? null) ? $entry['action'] : '';
        if ($timestamp === null || $operation === '' || in_array($operation, ['diagnostics_export', 'support_bundle_export'], true)
            || diagnosticsSupportBundleEventLabel($operation, 'action', 'incidentTimeline.events.*.operation', $labelPolicy) !== $operation) continue;
        $outcome = $entry['status'] ?? null;
        $surface = $entry['type'] ?? null;
        $event = [
            'timestamp' => $timestamp, 'source' => 'server',
            'surface' => in_array($surface, ['docker', 'vm'], true) ? $surface : null,
            'operation' => $operation,
            'outcome' => in_array($outcome, ['ok', 'warn', 'warning', 'error', 'skipped'], true) ? $outcome : 'unknown'
        ];
        $trace = $entry['traceId'] ?? null;
        $transaction = $entry['transactionId'] ?? null;
        $correlationId = diagnosticsBundleV3CorrelationId($trace, $saltHash);
        if ($correlationId !== null) $event['correlationId'] = $correlationId;
        if ($correlationId !== null || (is_string($trace) && preg_match('/\Afv-[a-f0-9]{16}\z/', $trace))) $event['traceId'] = $trace;
        if (is_string($transaction) && preg_match('/\Atx-(?:[a-f0-9]{24}|[a-z0-9]{6,12}-[a-f0-9]{1,8})\z/', $transaction)) {
            $event['transactionId'] = $transaction;
        }
        $events[] = diagnosticsProjectCorrelationIds($event, 'incidentTimeline.events.*', $redactor);
    }
    usort($events, static fn(array $left, array $right): int => strtotime($right['timestamp']) <=> strtotime($left['timestamp']));
    $omittedCount = max(0, count($events) - FVPLUS_SUPPORT_BUNDLE_TIMELINE_LIMIT)
        + max(0, (int)($bundle['healthAndHistory']['recentMutations']['retained'] ?? 0)
            - (int)($bundle['healthAndHistory']['recentMutations']['returned'] ?? 0));
    $events = array_slice($events, 0, FVPLUS_SUPPORT_BUNDLE_TIMELINE_LIMIT);
    return ['events' => $events, 'retainedCount' => count($events), 'omittedCount' => $omittedCount];
}

function diagnosticsBundleV3ServerLogLine(string $line): string {
    // Server messages can contain unstructured user input even after URL and path redaction.
    if (!preg_match('/\A\[([0-9TZ:+.-]{20,32})\](?: \[trace:[a-f0-9]{16}\])?(?: \[transaction:[a-f0-9]{16}\])?/', $line, $prefix)
        || diagnosticsBundleV3Timestamp($prefix[1]) === null) return '[message omitted]';
    return $prefix[0] . ' [message omitted]';
}

function diagnosticsBundleV3PrivateServerString(string $value, string $key): bool {
    if ($value === '') return false;
    if (in_array($key, ['traceId', 'transactionId', 'lastTraceId', 'lastTransactionId'], true)) {
        return !preg_match('/\A[a-f0-9]{16}\z/', $value);
    }
    $key = strtolower($key);
    if (in_array($key, ['userid', 'username', 'host', 'hostname', 'useragent', 'containername', 'vmname',
        'foldername', 'requesttoken', 'accesstoken', 'csrftoken', 'authorization', 'cookie', 'sessionid', 'password'], true)) return true;
    $publicUrl = '~\A(?:https://raw\.githubusercontent\.com/alexphillips-dev/FolderView-Plus/(?:main|dev|[a-f0-9]{40})/'
        . '(?:folderview\.plus\.plg|archive/folderview\.plus-[0-9.]+\.txz|asset-packs/folderview\.plus-icons-[0-9.]+\.txz)'
        . '|https://github\.com/alexphillips-dev/FolderView-Plus(?:/releases(?:/tag/v[0-9.]+)?|/issues(?:/[0-9]+|/new/choose)?)?)\z~';
    if (preg_match($publicUrl, $value)) return false;
    if (in_array($value, ['/Docker', '/VMs', '/Dashboard', '/Settings/FolderViewPlus'], true)) return false;
    if (in_array($key, ['ip', 'clientip', 'address'], true) && !str_ends_with($value, '::') && filter_var($value, FILTER_VALIDATE_IP)) return true;
    $decoded = rawurldecode($value);
    return preg_match('~(?:https?|ftp|file)://|(?:\A|\s|=)(?:[a-z]:[\\\\/]|\\\\\\\\|/[a-z0-9_./-])'
        . '|\b(?:authorization|set-cookie|cookie|password|(?:request|access|auth|csrf|session)[_-]?token)\s*[:=]'
        . '|\bbearer\s+[a-z0-9._-]+|\b(?:localhost|[a-z0-9-]+\.(?:local|lan|internal|localhost|test|example))(?![\w.-])'
        . '|(?<![a-f0-9:])(?:[a-f0-9]{2}:){5}[a-f0-9]{2}(?![a-f0-9:])'
        . '|(?<![\d.])(?:(?:10|127)(?:\.\d{1,3}){3}|(?:192\.168|172\.(?:1[6-9]|2[0-9]|3[01]))(?:\.\d{1,3}){2})(?![\d.])~i', $decoded) === 1;
}

function diagnosticsVerifySupportBundleV3ServerValue($value, string $path, string $key, array &$redactor, int &$violations) {
    if (is_string($value) && ($path === 'system.pathHealth.customIcons.path.path' || diagnosticsBundleV3PrivateServerString($value, $key))) {
        $violations++;
        diagnosticsSupportBundleMarkRedaction($redactor, 'omittedFields', $path);
        return '[redacted]';
    }
    if (!is_array($value) && !$value instanceof stdClass) return $value;
    $source = $value instanceof stdClass ? get_object_vars($value) : $value;
    $checked = [];
    foreach ($source as $entryKey => $entry) {
        if (is_string($entryKey) && diagnosticsBundleV3PrivateServerString($entryKey, '')) {
            $violations++;
            diagnosticsSupportBundleMarkRedaction($redactor, 'omittedFields', $path . '.*');
            continue;
        }
        $entryPath = ltrim($path . '.' . (is_int($entryKey) ? '*' : $entryKey), '.');
        $checked[$entryKey] = diagnosticsVerifySupportBundleV3ServerValue($entry, $entryPath, (string)$entryKey, $redactor, $violations);
    }
    return $value instanceof stdClass ? (object)$checked : $checked;
}

function diagnosticsCompleteSupportBundleV3(array $bundle, array &$redactor, array $history = [], array $autostartTraces = []): array {
    $meta = $bundle['bundleMeta'];
    $preview = ($meta['previewOnly'] ?? false) === true;
    $capturedAt = $preview ? null : $meta['generatedAt'];
    $summary = (array)($bundle['healthAndHistory']['summary'] ?? []);
    $timeline = diagnosticsBuildSupportBundleV3Timeline($bundle, $history, $autostartTraces, $redactor);
    $autostartHistory = $bundle['runtimeState']['docker']['autostart']['historyStatus'] ?? ($preview ? 'pending' : 'unavailable');
    $bundle = ['bundleMeta' => $meta, 'incidentSummary' => [
        'pluginVersion' => $meta['pluginVersion'], 'channel' => $meta['channel'],
        'buildIdentity' => [
            'packageVersion' => $meta['buildIdentity']['packageVersion'] ?? null,
            'manifestSha256' => $meta['buildIdentity']['manifestSha256'] ?? null,
            'sourceContentFingerprint' => $meta['buildIdentity']['sourceContentFingerprint'] ?? null
        ],
        'status' => $summary['status'] ?? 'unknown',
        'errorCount' => (int)($summary['errorCount'] ?? 0),
        'warningCount' => (int)($summary['warningCount'] ?? 0),
        'totalIssues' => (int)($summary['totalIssues'] ?? 0),
        'latestOperation' => $timeline['events'][0] ?? null
    ], 'incidentTimeline' => $timeline, 'captureStatus' => [
        'server' => ['status' => $preview ? 'pending' : 'captured', 'capturedAt' => $capturedAt],
        'browser' => ['status' => 'pending', 'capturedAt' => null],
        'autostartHistory' => ['status' => $autostartHistory, 'capturedAt' => $autostartHistory === 'unavailable' ? null : $capturedAt],
        'timeline' => ['status' => $preview ? 'pending' : ($timeline['omittedCount'] > 0 ? 'truncated' :
            ($timeline['events'] !== [] ? 'captured' : 'empty')), 'capturedAt' => $capturedAt]
    ]] + $bundle;
    $violations = 0;
    if ($meta['privacyMode'] === 'sanitized' && !$preview) {
        $lines = $bundle['healthAndHistory']['serverLogTail']['lines'] ?? [];
        if ($lines !== []) {
            $bundle['healthAndHistory']['serverLogTail']['lines'] = array_map(static fn(string $line): string => diagnosticsBundleV3ServerLogLine($line), $lines);
            diagnosticsSupportBundleMarkRedaction($redactor, 'omittedFields', 'healthAndHistory.serverLogTail.lines.*.message');
        }
        unset($bundle['redactionManifest']);
        $bundle = diagnosticsVerifySupportBundleV3ServerValue($bundle, '', '', $redactor, $violations);
        $bundle['redactionManifest'] = diagnosticsBuildSupportBundleRedactionManifestSection($redactor);
    }
    $bundle['redactionManifest']['serverPrivacySelfCheck'] = [
        'scope' => 'server', 'status' => $meta['privacyMode'] === 'sanitized' && !$preview
            ? ($violations === 0 ? 'passed' : 'redacted') : 'not-applicable', 'violationCount' => $violations
    ];
    return $bundle;
}
