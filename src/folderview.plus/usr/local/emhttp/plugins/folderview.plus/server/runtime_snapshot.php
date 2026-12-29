<?php
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");
require_once('/usr/local/emhttp/plugins/folderview.plus/server/lib.runtime-snapshot.php');

emitNoCachePageHeaders();

fvplus_json_try(function (): array {
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
        throw new RuntimeException('Unsupported method.');
    }
    $mode = normalizeRuntimeSnapshotMode((string)($_GET['mode'] ?? $_REQUEST['mode'] ?? 'state'));
    $requestedType = strtolower(trim((string)($_GET['type'] ?? $_REQUEST['type'] ?? '')));
    if ($requestedType === 'all') {
        if ($mode !== 'config') {
            throw new RuntimeException('Combined runtime snapshots only support config mode.');
        }
        if (!headers_sent()) {
            header('X-FV-Runtime-Snapshot-Schema: ' . FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION);
        }
        return buildRuntimeConfigBootstrapSnapshot();
    }
    $type = ensureType($requestedType);
    $since = (string)($_GET['since'] ?? $_REQUEST['since'] ?? '');
    $forceRefresh = normalizeBool((string)($_GET['nocache'] ?? $_REQUEST['nocache'] ?? '0'), false);
    $preferLiveUpdateStatus = $type === 'docker'
        && $mode !== 'full'
        && $mode !== 'config'
        && normalizeBool((string)($_GET['liveupdate'] ?? $_REQUEST['liveupdate'] ?? '0'), false);
    $ttl = null;
    if (isset($_GET['ttl']) || isset($_REQUEST['ttl'])) {
        $ttl = max(0, min(30, (int)($_GET['ttl'] ?? $_REQUEST['ttl'] ?? 0)));
    }
    $includeState = $mode === 'check' && ($_GET['includeState'] ?? '') === '1';
    $vmPage = $type === 'vm' && $mode === 'full' && ($_GET['vmPage'] ?? '') === '1';
    $snapshot = buildRuntimeSnapshot($type, $mode, $since, $preferLiveUpdateStatus, $ttl, $forceRefresh, $includeState, $vmPage);
    if (!headers_sent()) {
        header('X-FV-Runtime-Snapshot-Schema: ' . FVPLUS_RUNTIME_SNAPSHOT_SCHEMA_VERSION);
        header('X-FV-Runtime-Snapshot-Token: ' . (string)($snapshot['snapshotToken'] ?? ''));
    }
    return $snapshot;
});
