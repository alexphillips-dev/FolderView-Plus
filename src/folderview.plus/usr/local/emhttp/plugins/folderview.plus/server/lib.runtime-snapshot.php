<?php
require_once __DIR__ . '/lib.folder-membership.php';

require_once __DIR__ . '/lib.config-json.php';

const FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION = 1;
const FVPLUS_RUNTIME_SNAPSHOT_KIND = 'runtime_snapshot';
const FVPLUS_RUNTIME_CONFIG_BOOTSTRAP_KIND = 'runtime_config_bootstrap';

function normalizeRuntimeSnapshotMode(string $mode): string {
    $normalized = strtolower(trim($mode));
    return in_array($normalized, ['config', 'state', 'full', 'check'], true) ? $normalized : 'state';
}

function normalizeRuntimeSnapshotSinceToken(string $value): string {
    $normalized = strtolower(trim($value));
    return preg_match('/^[a-f0-9]{64}$/', $normalized) ? $normalized : '';
}

function runtimeSnapshotBool($value): bool {
    if (is_bool($value)) {
        return $value;
    }
    if (is_int($value) || is_float($value)) {
        return (int)$value === 1;
    }
    return in_array(strtolower(trim((string)$value)), ['1', 'true', 'yes', 'on', 'running', 'started'], true);
}

function runtimeSnapshotStateProjection(string $type, array $runtime): array {
    $safeType = ensureType($type);
    $projection = [];
    foreach ($runtime as $key => $entry) {
        if (!is_array($entry)) {
            continue;
        }
        $name = trim((string)($entry['name'] ?? $entry['Name'] ?? $key));
        if ($name === '') {
            continue;
        }
        if ($safeType === 'vm') {
            $projection[$name] = [
                'identity' => trim((string)($entry['uuid'] ?? '')),
                'state' => strtolower(trim((string)($entry['state'] ?? 'unknown'))),
                'autostart' => runtimeSnapshotBool($entry['autostart'] ?? false)
            ];
            continue;
        }

        $stateNode = is_array($entry['info']['State'] ?? null) ? $entry['info']['State'] : [];
        $running = array_key_exists('running', $entry)
            ? runtimeSnapshotBool($entry['running'])
            : runtimeSnapshotBool($stateNode['Running'] ?? false);
        $paused = array_key_exists('paused', $entry)
            ? runtimeSnapshotBool($entry['paused'])
            : runtimeSnapshotBool($stateNode['Paused'] ?? false);
        $state = strtolower(trim((string)($entry['state'] ?? '')));
        if ($state === '') {
            $state = $running ? ($paused ? 'paused' : 'running') : 'stopped';
        }
        $identity = fvplusRuntimeMemberIdentityFacts('docker', $entry);
        $labels = $entry['Labels'] ?? $entry['info']['Config']['Labels'] ?? [];
        $labels = is_array($labels) ? $labels : []; ksort($labels, SORT_STRING);
        $projection[$name] = [
            'labels' => $labels,
            'image' => (string)($entry['image'] ?? $entry['Image'] ?? $entry['info']['Config']['Image'] ?? ''),
            'identity' => $identity['containerId'],
            'incompleteInventory' => $identity['incompleteInventory'],
            'identityImage' => $identity['image'],
            'templateFingerprint' => $identity['templateFingerprint'],
            'state' => $state,
            'running' => $running,
            'paused' => $paused,
            'autostart' => runtimeSnapshotBool($entry['autostart'] ?? $stateNode['Autostart'] ?? false),
            'updated' => $entry['Updated'] ?? $stateNode['Updated'] ?? null,
            'isRebuildReady' => is_bool($entry['isRebuildReady'] ?? null) ? $entry['isRebuildReady'] : null
        ];
    }
    ksort($projection, SORT_NATURAL | SORT_FLAG_CASE);
    return $projection;
}

function fvplusOrderRuntimeNames(array $names, array $savedOrder): array {
    $rank = [];
    foreach (array_values($savedOrder) as $index => $name) {
        $name = trim((string)$name);
        if ($name !== '' && !isset($rank[$name])) $rank[$name] = $index;
    }
    // Equal ranks keep the caller's order. Every live item omitted from the
    // saved list follows the saved items, even if many saved slots are stale.
    usort($names, static fn(string $left, string $right): int =>
        ($rank[$left] ?? PHP_INT_MAX) <=> ($rank[$right] ?? PHP_INT_MAX));
    return $names;
}

function runtimeSnapshotSignature(string $type, array $runtime, ?array $projection = null): string {
    $projection ??= runtimeSnapshotStateProjection($type, $runtime);
    $encoded = json_encode($projection, JSON_UNESCAPED_SLASHES);
    return hash('sha256', is_string($encoded) ? $encoded : '[]');
}

function runtimeSnapshotOrderFromEntities(string $type, array $runtime, array $savedOrder, ?array $projection = null): array {
    $projection ??= runtimeSnapshotStateProjection($type, $runtime);
    return $projection ? fvplusOrderRuntimeNames(array_map('strval', array_keys($projection)), $savedOrder) : [];
}

function readRuntimeSnapshotConfigUnlocked(string $type, ?array $dockerLiveNames = null): array {
    $safeType = ensureType($type);
    ['folders' => $folders, 'prefs' => $prefs] = readOrderedFolderConfigUnlocked($safeType);
    $nativeSavedOrder = $safeType === 'docker' ? readDockerNativePageOrder() : json_decode(readUserPrefs($safeType), true);
    $nativeSavedOrder = is_array($nativeSavedOrder) ? array_values($nativeSavedOrder) : [];
    $order = $safeType === 'docker'
        ? composeDockerSavedOrder($nativeSavedOrder, $folders, $prefs, $dockerLiveNames ?? [])
        : $nativeSavedOrder;
    if (!is_array($order)) {
        $order = [];
    }
    $metadata = readConfigMetadata($safeType, true);
    return [
        'folders' => $folders,
        'prefs' => $prefs,
        'order' => array_values($order),
        'nativeSavedOrder' => $nativeSavedOrder,
        'metadata' => $metadata
    ];
}

function readRuntimeSnapshotConfig(string $type, ?array $dockerLiveNames = null): array {
    $safeType = ensureType($type);
    return withConfigMutationLock(static function () use ($safeType, $dockerLiveNames): array {
        return readRuntimeSnapshotConfigUnlocked($safeType, $dockerLiveNames);
    });
}

function buildRuntimeConfigSnapshotFromConfig(string $type, array $config): array {
    $safeType = ensureType($type);
    $runtimeSignature = runtimeSnapshotSignature($safeType, []);
    $snapshotToken = runtimeSnapshotToken($safeType, $config, [], $runtimeSignature);
    $metadata = is_array($config['metadata'] ?? null) ? $config['metadata'] : [];
    return fvplusJsonTypeConfig([
        'kind' => FVPLUS_RUNTIME_SNAPSHOT_KIND,
        'schemaVersion' => FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION,
        'type' => $safeType,
        'mode' => 'config',
        'generatedAt' => gmdate('c'),
        'durationMs' => 0,
        'snapshotToken' => $snapshotToken,
        'runtimeSignature' => $runtimeSignature,
        'notModified' => false,
        'payloadIncluded' => true,
        'runtimeIncluded' => false,
        'revisions' => [
            'folder' => max(0, (int)($metadata['folderRevision'] ?? 0)),
            'prefs' => max(0, (int)($metadata['prefsRevision'] ?? 0))
        ],
        'counts' => [
            'folders' => count((array)($config['folders'] ?? [])),
            'entities' => 0,
            'order' => count((array)($config['order'] ?? []))
        ],
        'folders' => is_array($config['folders'] ?? null) ? $config['folders'] : [],
        'order' => array_values(is_array($config['order'] ?? null) ? $config['order'] : []),
        'nativeSavedOrder' => $config['nativeSavedOrder'],
        'unraidOrder' => [],
        'prefs' => is_array($config['prefs'] ?? null) ? $config['prefs'] : [],
        'metadata' => $metadata
    ]);
}

function buildRuntimeConfigBootstrapSnapshot(): array {
    $startedAt = microtime(true);
    $configs = withConfigMutationLock(static function (): array {
        return [
            'docker' => readRuntimeSnapshotConfigUnlocked('docker'),
            'vm' => readRuntimeSnapshotConfigUnlocked('vm')
        ];
    });
    $snapshots = [];
    foreach (['docker', 'vm'] as $type) {
        $snapshots[$type] = buildRuntimeConfigSnapshotFromConfig($type, $configs[$type]);
    }
    return [
        'kind' => FVPLUS_RUNTIME_CONFIG_BOOTSTRAP_KIND,
        'schemaVersion' => FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION,
        'mode' => 'config',
        'generatedAt' => gmdate('c'),
        'durationMs' => max(0, (int)round((microtime(true) - $startedAt) * 1000)),
        'types' => ['docker', 'vm'],
        'snapshots' => $snapshots
    ];
}

function runtimeSnapshotToken(string $type, array $config, array $unraidOrder, string $runtimeSignature): string {
    $metadata = is_array($config['metadata'] ?? null) ? $config['metadata'] : [];
    $identity = [
        'schemaVersion' => FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION,
        'type' => ensureType($type),
        'folderRevision' => max(0, (int)($metadata['folderRevision'] ?? 0)),
        'prefsRevision' => max(0, (int)($metadata['prefsRevision'] ?? 0)),
        'folderSha256' => strtolower(trim((string)($metadata['folderSha256'] ?? ''))),
        'prefsSha256' => strtolower(trim((string)($metadata['prefsSha256'] ?? ''))),
        'order' => array_values(is_array($config['order'] ?? null) ? $config['order'] : []),
        'unraidOrder' => array_values($unraidOrder),
        'runtimeSignature' => $runtimeSignature
    ];
    $encoded = json_encode($identity, JSON_UNESCAPED_SLASHES);
    return hash('sha256', is_string($encoded) ? $encoded : '[]');
}

function buildRuntimeSnapshot(
    string $type,
    string $mode = 'state',
    string $sinceToken = '',
    bool $preferLiveUpdateStatus = false,
    ?int $ttlSeconds = null,
    bool $forceRefresh = false,
    bool $includeState = false,
    bool $vmPage = false
): array {
    $startedAt = microtime(true);
    $safeType = ensureType($type);
    $safeMode = normalizeRuntimeSnapshotMode($mode);
    $safeSinceToken = normalizeRuntimeSnapshotSinceToken($sinceToken);
    if ($safeMode === 'config') {
        $runtime = [];
    } elseif ($safeMode === 'full') {
        // The VM tab omits health metrics. Never populate the shared full cache with that subset.
        $runtime = $safeType === 'vm' && $vmPage
            ? readInfo('vm', vmPage: true)
            : readInfoCached($safeType, 'full', $ttlSeconds, $forceRefresh);
    } else {
        $runtime = $preferLiveUpdateStatus
            ? readInfoState($safeType, true)
            : readInfoCached($safeType, 'state', $ttlSeconds, $forceRefresh || $safeMode === 'check');
    }
    if (!is_array($runtime)) {
        $runtime = [];
    }

    $dockerLiveNames = $safeType === 'docker' && $safeMode !== 'config' ? array_map('strval', array_keys($runtime)) : null;
    $config = readRuntimeSnapshotConfig($safeType, $dockerLiveNames);
    $projection = runtimeSnapshotStateProjection($safeType, $runtime);
    $unraidOrder = runtimeSnapshotOrderFromEntities($safeType, $runtime, $config['nativeSavedOrder'], $projection);
    $runtimeSignature = runtimeSnapshotSignature($safeType, $runtime, $projection);
    unset($projection);
    $snapshotToken = runtimeSnapshotToken($safeType, $config, $unraidOrder, $runtimeSignature);
    $metadata = is_array($config['metadata'] ?? null) ? $config['metadata'] : [];
    $notModified = $safeMode === 'check'
        && $safeSinceToken !== ''
        && hash_equals($snapshotToken, $safeSinceToken);
    // Opt-in callers can reconcile this same read instead of fetching state a second time.
    if ($safeMode === 'check' && $includeState && !$notModified) $safeMode = 'state';
    $response = [
        'kind' => FVPLUS_RUNTIME_SNAPSHOT_KIND,
        'schemaVersion' => FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION,
        'type' => $safeType,
        'mode' => $safeMode,
        'generatedAt' => gmdate('c'),
        'durationMs' => max(0, (int)round((microtime(true) - $startedAt) * 1000)),
        'snapshotToken' => $snapshotToken,
        'runtimeSignature' => $runtimeSignature,
        'notModified' => $notModified,
        'payloadIncluded' => $safeMode !== 'check',
        'runtimeIncluded' => $safeMode !== 'config' && $safeMode !== 'check',
        'revisions' => [
            'folder' => max(0, (int)($metadata['folderRevision'] ?? 0)),
            'prefs' => max(0, (int)($metadata['prefsRevision'] ?? 0))
        ],
        'counts' => [
            'folders' => count((array)($config['folders'] ?? [])),
            'entities' => count($runtime),
            'order' => count((array)($config['order'] ?? []))
        ]
    ];
    if ($safeMode === 'check') {
        return $response;
    }
    $response['folders'] = is_array($config['folders'] ?? null) ? $config['folders'] : [];
    $response['order'] = array_values(is_array($config['order'] ?? null) ? $config['order'] : []);
    $response['nativeSavedOrder'] = $config['nativeSavedOrder'];
    $response['unraidOrder'] = $unraidOrder;
    $response['prefs'] = is_array($config['prefs'] ?? null) ? $config['prefs'] : [];
    $response['metadata'] = $metadata;
    if ($safeMode !== 'config') {
        $response['runtime'] = fvplusJsonKeyedMap($runtime);
    }
    return fvplusJsonTypeConfig($response);
}
