<?php
define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

$editorHistory = [];
fvplus_json_try(function () use (&$editorHistory): array {
    requireMutationRequestGuard();
    $type = ensureType((string)($_POST['type'] ?? ''));
    $content = (string)($_POST['content'] ?? '');
    if ($type === '' || $content === '') {
        throw new RuntimeException('Missing required parameters.');
    }

    $metadata = updateFolder($type, $content, '', '', $editorOrder, ($_POST['deferOrder'] ?? '') === '1', $editorHistory);
    return ['metadata' => $metadata, 'editorOrder' => $editorOrder];
});
fvplusFinishEditorHistory($editorHistory);
