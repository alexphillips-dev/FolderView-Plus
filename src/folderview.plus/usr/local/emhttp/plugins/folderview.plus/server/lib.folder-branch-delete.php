<?php

function applyFolderBranchDeletion(string $type, array $operations, $expectedRevision): array {
    $rawRoot = $operations['deleteBranch'] ?? null;
    $rootId = is_string($rawRoot) ? normalizeFolderIdValue($rawRoot) : '';
    $preview = $operations['preview'] ?? false;
    if ($type !== 'docker' || $rootId === '' || !is_bool($preview)
        || array_diff(array_keys($operations), ['deleteBranch', 'preview'])
        || (!$preview && (!is_scalar($expectedRevision) || !ctype_digit((string)$expectedRevision)))) {
        throw new RuntimeException('Invalid folder branch deletion request.');
    }

    return withConfigMutationLock(static function () use ($type, $rootId, $preview, $expectedRevision): array {
        $metadata = $preview ? readConfigMetadata($type, true, false)
            : assertExpectedConfigRevision($type, 'folder', $expectedRevision);
        $folders = normalizeFolderParentLinks(readRawFolderMap($type, false, !$preview));
        if (!isset($folders[$rootId])) {
            throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
        }
        $children = [];
        foreach ($folders as $id => $folder) {
            $parentId = normalizeFolderParentIdValue($folder['parentId'] ?? '');
            if ($parentId !== '') $children[$parentId][] = (string)$id;
        }
        $branchIds = [$rootId];
        for ($index = 0; $index < count($branchIds); $index++) {
            foreach ($children[$branchIds[$index]] ?? [] as $childId) {
                $branchIds[] = $childId;
            }
        }
        assertBatchFolderOperationCount($branchIds, [], []);
        if ($preview) {
            return [
                'folderRevision' => $metadata['folderRevision'],
                'folders' => array_map(static fn(string $id): array => [
                    'id' => $id,
                    'name' => (string)($folders[$id]['name'] ?? $id)
                ], $branchIds)
            ];
        }
        return applyFolderBatchOperations($type, [
            'deletes' => array_reverse($branchIds),
            'backupReason' => 'before-delete-branch'
        ], $expectedRevision);
    });
}
