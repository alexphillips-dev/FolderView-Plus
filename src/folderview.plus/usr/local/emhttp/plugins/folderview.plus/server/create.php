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

    $operationId = fvplusEditorOperationId($_POST);
    $metadata = updateFolder($type, $content, '', $_POST['expectedRevision'] ?? '', $editorOrder,
        ($_POST['deferOrder'] ?? '') === '1', $editorHistory, $operationId, $savedRevision);
    return ['metadata' => $metadata, 'editorOrder' => $editorOrder,
        ...($operationId === null ? [] : ['editorOperationId' => $operationId, 'savedRevision' => $savedRevision ?? $metadata['folderRevision']])];
});
fvplusFinishEditorHistory($editorHistory);
