<?php
// Environment requests own workspace access and apply reviewed writes inside their transaction.
define('FVPLUS_THEME_WORKSPACE_REQUEST', true);
$environmentAction = $_REQUEST['action'] ?? 'export';
if (in_array($environmentAction, ['detect_folderview3', 'preview_folderview3', 'preview'], true)) {
    define('FVPLUS_READ_ONLY_REQUEST', true);
}
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

fvplus_json_try(function (): array {
    $action = (string)($_REQUEST['action'] ?? 'export');
    $mutatingActions = ['apply', 'apply_folderview3'];
    if (in_array($action, $mutatingActions, true)) {
        requireMutationRequestGuard();
    }

    if ($action === 'export') {
        $snapshot = exportEnvironmentSnapshotPayload();
        $summary = buildEnvironmentSnapshotSummary($snapshot);
        $snapshot['types'] = array_map('fvplusJsonTypeConfig', $snapshot['types']);
        try {
            appendDiagnosticsHistoryEvent('environment_export', null, [
                'dockerCount' => (int)($summary['docker']['folderCount'] ?? 0),
                'vmCount' => (int)($summary['vm']['folderCount'] ?? 0),
                'managedThemeCount' => (int)($summary['themeWorkspace']['managedThemeCount'] ?? 0)
            ], 'ok', 'server');
        } catch (Throwable $err) {
            // Non-fatal.
        }
        return [
            'snapshot' => $snapshot,
            'summary' => $summary
        ];
    }

    if ($action === 'detect_folderview3') {
        return [
            'detection' => detectFolderView3Installation()
        ];
    }

    if (in_array($action, ['preview_folderview3', 'apply_folderview3'], true)) {
        $sourceKind = strtolower(trim((string)($_POST['sourceKind'] ?? 'export'))) === 'installed' ? 'installed' : 'export';
        $sourceName = (string)($_POST['fileName'] ?? '');
        try {
            $bundle = $sourceKind === 'installed' ? fvplusFolderView3ReadInstalledBundle() : decodeFolderView3BundlePayloadString((string)($_POST['payload'] ?? ''));
            if ($action === 'preview_folderview3') return ['report' => previewFolderView3Migration($bundle, $sourceName)];
        } catch (Throwable $error) {
            if ($action === 'apply_folderview3') {
                recordFolderView3DiagnosticsOutcome(['operation' => 'apply', 'sourceKind' => $sourceKind, 'phase' => 'validation', 'outcome' => 'validation-rejected', 'nativeAutostartRequested' => normalizeBool($_POST['includeNativeAutostart'] ?? false, false)]);
            }
            throw $error;
        }
        return [
            'migration' => applyFolderView3Migration(
                $bundle,
                $sourceName,
                (string)($_POST['expectedDigest'] ?? ''),
                normalizeBool($_POST['includeNativeAutostart'] ?? false, false),
                ['sourceKind' => $sourceKind]
            )
        ];
    }

    $raw = (string)($_POST['payload'] ?? '');
    $payload = decodeEnvironmentSnapshotPayloadString($raw);
    // Normalizing legacy exports may mint missing rule IDs. Bind the original upload.
    $sourceHash = hash('sha256', $raw);
    $sourceName = (string)($_POST['fileName'] ?? '');

    if ($action === 'preview') {
        return previewEnvironmentSnapshotPayload($payload, $sourceName, $sourceHash);
    }

    if ($action === 'apply') {
        return [
            'import' => importEnvironmentSnapshotPayload($payload, $sourceName,
                is_string($_POST['expectedDigest'] ?? null) ? $_POST['expectedDigest'] : '', $sourceHash)
        ];
    }

    throw new RuntimeException('Unsupported environment snapshot action.');
});
