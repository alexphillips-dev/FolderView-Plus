<?php

// Retry evidence is private to the metadata sidecar and its existing atomic journal.
const FVPLUS_EDITOR_RECEIPT_LIMIT = 32;
const FVPLUS_EDITOR_RECEIPT_TTL = 86400;

function fvplusEditorOperationId(array $request): ?string {
    if (!array_key_exists('editorOperationId', $request)) return null;
    $id = $request['editorOperationId'];
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D', $id)) throw new InvalidArgumentException('Invalid client mutation id.');
    return $id;
}

function fvplusNormalizeEditorReceipts(array $incoming, array &$metadata): void {
    $entries = $incoming['editorReceipts'] ?? null;
    if (!is_array($entries)) return;
    $now = time();
    foreach (array_slice($entries, -FVPLUS_EDITOR_RECEIPT_LIMIT, null, true) as $key => $entry) {
        if (!is_string($key) || !preg_match('/^[a-f0-9]{64}$/D', $key) || !is_array($entry)) continue;
        [$digest, $revision] = [$entry['digest'] ?? null, $entry['revision'] ?? null];
        [$order, $saved] = [$entry['order'] ?? null, $entry['saved'] ?? null];
        if (!is_string($digest) || !preg_match('/^[a-f0-9]{64}$/D', $digest)
            || !is_int($revision) || $revision < 0 || $revision > $metadata['folderRevision']
            || !in_array($order, ['unchanged', 'unmanaged', 'required', 'pending'], true)
            || !is_int($saved) || $saved > $now || $saved <= $now - FVPLUS_EDITOR_RECEIPT_TTL) continue;
        $metadata['editorReceipts'][$key] = compact('digest', 'revision', 'order', 'saved');
    }
}

function fvplusEditorRequestReceipt(string $operationId, string $type, string $id, $expectedRevision,
    string $content, bool $deferOrder): array {
    if ((!is_string($expectedRevision) && !is_int($expectedRevision))
        || !ctype_digit((string)$expectedRevision) || (string)(int)$expectedRevision !== (string)$expectedRevision) {
        throw new InvalidArgumentException('Invalid expected configuration revision.');
    }
    $token = getConfiguredRequestToken();
    if ($token === '') throw new FVPlusSecurityRequestException('Request token is unavailable.', 503, 'plugin-token-unavailable');
    $base = (int)$expectedRevision;
    $identity = [$type, $id === '' ? 'create' : 'update', $id, $operationId, $base, $deferOrder, hash('sha256', $content)];
    return ['key' => hash('sha256', $operationId), 'base' => $base,
        'digest' => hash_hmac('sha256', json_encode($identity, JSON_THROW_ON_ERROR), $token)];
}

function fvplusReplayEditorReceipt(array $receipt, array $metadata, ?string &$editorOrder, ?int &$savedRevision): ?array {
    $entry = $metadata['editorReceipts'][$receipt['key']] ?? null;
    if (!$entry) return null;
    if (!hash_equals($entry['digest'], $receipt['digest'])) {
        throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
    }
    // Acknowledge the original commit without resurrecting completed or superseded native work.
    ['revision' => $savedRevision, 'order' => $editorOrder] = $entry;
    if ($savedRevision !== $metadata['folderRevision']
        || ($editorOrder === 'pending' && ($metadata['pendingDockerOrderRevision'] ?? null) !== $entry['revision'])) {
        $editorOrder = 'unchanged';
    }
    unset($metadata['editorReceipts']);
    return $metadata;
}

function fvplusRecordEditorReceipt(array &$metadata, array $receipt, string $order, bool $changed): void {
    // Also fence a repair or an external write detected after the initial revision check.
    if ($metadata['folderRevision'] !== $receipt['base']) {
        throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
    }
    $metadata['editorReceipts'][$receipt['key']] = ['digest' => $receipt['digest'],
        'revision' => $metadata['folderRevision'] + (int)$changed, 'order' => $order, 'saved' => time()];
}

function fvplusEditorCreateId(string $type, string $operationId): string {
    return substr(strtr(base64_encode(hash('sha256', "create:$type:$operationId", true)), '+/', 'AZ'), 0, 20);
}

function fvplusEditorOperationStatus(array $metadata, string $operationId): array {
    $entry = $metadata['editorReceipts'][hash('sha256', $operationId)] ?? null;
    return ['ok' => true, 'editorOperationId' => $operationId, 'folderRevision' => $metadata['folderRevision']]
        + ($entry ? ['state' => 'committed', 'savedRevision' => $entry['revision']] : ['state' => 'unknown']);
}
