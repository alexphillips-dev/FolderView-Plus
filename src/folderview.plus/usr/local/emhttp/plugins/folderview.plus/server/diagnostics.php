<?php
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

fvplus_json_try(function (): ?array {
    $action = (string)($_REQUEST['action'] ?? 'report');
    $privacyMode = normalizeDiagnosticsPrivacyMode((string)($_REQUEST['privacy'] ?? FVPLUS_DIAGNOSTICS_DEFAULT_PRIVACY));
    $mutatingActions = ['track_event', 'sync_docker_order', 'normalize_prefs', 'repair_config_metadata', 'repair_paths', 'repair_missing_custom_icons', 'repair_orphaned_members', 'create_backup'];
    if (in_array($action, $mutatingActions, true)) {
        requireMutationRequestGuard();
    }

    if ($action === 'track_event') {
        $eventType = substr(trim((string)($_POST['eventType'] ?? '')), 0, 80);
        if ($eventType === '') {
            throw new RuntimeException('Event type is required.');
        }
        $type = null;
        if (isset($_POST['type']) && $_POST['type'] !== '') {
            $type = ensureType((string)$_POST['type']);
        }
        $status = substr((string)($_POST['status'] ?? 'ok'), 0, 32);
        $source = substr((string)($_POST['source'] ?? 'ui'), 0, 32);
        $detailsRaw = $_POST['details'] ?? null;
        if (is_string($detailsRaw) && strlen($detailsRaw) > 32768) {
            throw new RuntimeException('Details payload is too large.');
        }
        $details = [];
        if (is_string($detailsRaw) && $detailsRaw !== '') {
            $parsed = json_decode($detailsRaw, true);
            if (is_array($parsed)) {
                $details = $parsed;
            }
        } elseif (is_array($detailsRaw)) {
            $details = $detailsRaw;
        }
        $event = appendDiagnosticsHistoryEvent($eventType, $type, $details, $status, $source);
        return [
            'event' => $event
        ];
    }

    if ($action === 'report') {
        return [
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'support_bundle') {
        // A stale webGUI tab would append browser evidence without the v3 privacy check.
        if ($privacyMode === 'sanitized' && getRequestHeaderValue('X-FV-Trace') !== ''
            && getRequestHeaderValue('X-FV-Support-Bundle-Client') !== '3') {
            fvplus_json_error('The secured download client is unavailable. Refresh the page and try again.', 409, [
                'errorKey' => 'common.repair.the-secured-download-client-is-unavailable-refresh-the-page-and-t-e1ff23'
            ]);
            return null;
        }
        return [
            'bundle' => getSupportBundleV3Snapshot($privacyMode)
        ];
    }

    if ($action === 'support_bundle_preview') {
        return [
            'bundle' => getSupportBundlePreviewSnapshot($privacyMode)
        ];
    }

    if ($action === 'sync_docker_order') {
        $sync = fvplusRespondToDockerOrderSync('docker');
        if ($sync === null) return null;
        return [
            'syncOutcome' => $sync['syncOutcome'],
            'message' => match ($sync['syncOutcome']) {
                'synced' => 'Docker order sync completed.',
                'unmanaged' => 'Unraid owns the start order.',
                default => 'FolderView Plus configuration is busy. Please retry the action.'
            },
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'normalize_prefs') {
        withConfigMutationLock(static function (): void {
            $paths = array_merge(fvplusTypeTransactionPaths('docker', false), fvplusTypeTransactionPaths('vm', false));
            $snapshots = fvplusEnvironmentCaptureFiles($paths);
            fvplusWithConfigJournal($snapshots, static function (): void {
                $prefs = ['docker' => readTypePrefs('docker'), 'vm' => readTypePrefs('vm')];
                foreach ($prefs as $type => $value) {
                    writeTypePrefs($type, $value);
                }
            });
        });
        return [
            'message' => 'Preferences normalized and rewritten.',
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'repair_config_metadata') {
        $metadata = [];
        foreach (['docker', 'vm'] as $type) {
            $metadata[$type] = rebuildConfigMetadata($type);
        }
        return [
            'message' => 'Configuration metadata rebuilt and reconciled.',
            'metadata' => $metadata,
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'repair_paths') {
        $repair = repairPluginPaths();
        return [
            'message' => 'Plugin paths repaired.',
            'repair' => $repair,
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'repair_missing_custom_icons') {
        $repair = fvplusRepairMissingCustomIconReferences();
        return [
            'message' => 'Missing custom icon references repaired.',
            'repair' => $repair,
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'repair_orphaned_members') {
        $type = ensureType((string)($_POST['type'] ?? ''));
        $repair = fvplusRepairOrphanedMemberReferences($type);
        return [
            'message' => 'Orphaned member references removed.',
            'repair' => $repair,
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    if ($action === 'create_backup') {
        $type = ensureType((string)($_POST['type'] ?? ''));
        $backup = createBackupSnapshot($type, 'manual-diagnostics');
        return [
            'backup' => $backup,
            'diagnostics' => getDiagnosticsSnapshot($privacyMode)
        ];
    }

    throw new RuntimeException('Unsupported action.');
});
