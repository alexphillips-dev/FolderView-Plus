<?php
$requestStartedAt = microtime(true);
define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");
$bootstrapFinishedAt = microtime(true);

$editorHistory = [];
fvplus_json_try(function () use ($requestStartedAt, $bootstrapFinishedAt, &$editorHistory): array {
    requireMutationRequestGuard();
    $guardFinishedAt = microtime(true);
    $type = ensureType((string)($_POST['type'] ?? ''));
    $content = (string)($_POST['content'] ?? '');
    $id = (string)($_POST['id'] ?? '');
    if ($type === '' || $content === '' || $id === '') {
        throw new RuntimeException('Missing required parameters.');
    }

    $operationId = fvplusEditorOperationId($_POST);
    $metadata = updateFolder($type, $content, $id, $_POST['expectedRevision'] ?? '', $editorOrder,
        ($_POST['deferOrder'] ?? '') === '1', $editorHistory, $operationId, $savedRevision);
    return ['metadata' => $metadata, 'editorOrder' => $editorOrder,
        ...($operationId === null ? [] : ['editorOperationId' => $operationId, 'savedRevision' => $savedRevision ?? $metadata['folderRevision']]), 'timings' => [
        'bootstrapMs' => max(0, min(600000, (int)round(($bootstrapFinishedAt - $requestStartedAt) * 1000))),
        'guardMs' => max(0, min(600000, (int)round(($guardFinishedAt - $bootstrapFinishedAt) * 1000))),
        'saveMs' => max(0, min(600000, (int)round((microtime(true) - $guardFinishedAt) * 1000)))
    ]];
});
fvplusFinishEditorHistory($editorHistory);
