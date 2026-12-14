<?php
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

fvplus_json_try(function (): array {
    requireMutationRequestGuard();
    $type = ensureType((string)($_POST['type'] ?? ''));
    $orderRaw = (string)($_POST['order'] ?? '[]');
    $order = json_decode($orderRaw, true);
    if (!is_array($order) || !array_is_list($order)) {
        throw new RuntimeException('Invalid order payload.');
    }

    $reordered = reorderFoldersByIdList(
        $type,
        $order,
        $_POST['expectedRevision'] ?? '',
        $_POST['expectedPrefsRevision'] ?? '',
        ($_POST['forceManual'] ?? '') === '1',
        $metadata,
        $dockerOrderSync,
        $prefs
    );
    return [
        'order' => array_map('strval', array_keys($reordered)),
        'metadata' => $metadata,
        'prefs' => $prefs,
        'dockerOrderSync' => $dockerOrderSync
    ];
});
