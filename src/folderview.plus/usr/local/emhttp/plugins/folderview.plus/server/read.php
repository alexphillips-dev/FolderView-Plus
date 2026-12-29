<?php
define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");

header('Content-Type: text/plain');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

try {
    fvplus_enforce_current_api_contract();
    $type = ensureType((string)($_GET['type'] ?? $_REQUEST['type'] ?? ''));
    $operationId = fvplusEditorOperationId($_GET);
    $review = $operationId !== null && ($_GET['reviewDraft'] ?? '') === '1' && ($_GET['includeMetadata'] ?? '') === '1';
    if ($operationId !== null && !$review) {
        $metadata = readConfigMetadata($type, true, false, true);
        echo json_encode(fvplusEditorOperationStatus($metadata, $operationId), JSON_THROW_ON_ERROR);
        return;
    }
    $treeIntegrity = !$review && (string)($_GET['treeIntegrity'] ?? '') === '1';
    [$foldersJson, $metadata, $reviewStatus] = withConfigMutationLock(static function () use ($type, $treeIntegrity, $review, $operationId): array {
        if ($treeIntegrity) {
            $metadata = readConfigMetadata($type, true, false);
            unset($metadata['prefsMutationReceipt']);
            return [
                json_encode(fvplusJsonKeyedMap(readFolderMapForTreeIntegrity($type)), JSON_THROW_ON_ERROR),
                $metadata, null
            ];
        }
        $folders = readFolder($type);
        $metadata = readConfigMetadata($type, true, true, $review);
        // Compare against the same locked revision that supplied the folders.
        $status = $review ? fvplusEditorOperationStatus($metadata, $operationId)
            + ['createId' => fvplusEditorCreateId($type, $operationId)] : null;
        unset($metadata['editorReceipts']);
        return [$folders, $metadata, $status];
    });
    if (!headers_sent()) {
        header('X-FV-Config-Schema: ' . (string)($metadata['schemaVersion'] ?? FVPLUS_CONFIG_METADATA_SCHEMA_VERSION));
        header('X-FV-Folder-Revision: ' . (string)($metadata['folderRevision'] ?? 0));
        header('X-FV-Prefs-Revision: ' . (string)($metadata['prefsRevision'] ?? 0));
    }
    $includeMetadata = $treeIntegrity || (string)($_GET['includeMetadata'] ?? '') === '1';
    if ($includeMetadata) {
        $folders = json_decode($foldersJson);
        echo json_encode([
            'ok' => true,
            'folders' => $folders ?? [],
            ...($review ? ['review' => $reviewStatus] : []),
            'metadata' => $metadata
        ], JSON_UNESCAPED_SLASHES);
    } else {
        echo $foldersJson;
    }
} catch (Throwable $e) {
    http_response_code($e instanceof FVPlusConfigUnavailableException ? 503 : 400);
    echo json_encode([
        'ok' => false,
        'error' => $e->getMessage(),
        ...($e instanceof FVPlusConfigUnavailableException
            ? ['requestFailure' => ['source' => 'folderview-plus', 'reasonCode' => 'config-unavailable']] : [])
    ]);
}
?>
