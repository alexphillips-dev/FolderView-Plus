<?php

function fvplusDockerIdentityId($value): string {
    $id = strtolower((string)preg_replace('/^sha256:/i', '', trim((string)$value)));
    return preg_match('/^(?:[a-f0-9]{12}|[a-f0-9]{64})$/D', $id) ? $id : '';
}

function fvplusRuntimeMemberIdentityFacts(string $type, array $item): array {
    if ($type === 'vm') return ['uuid' => strtolower(trim((string)($item['uuid'] ?? $item['UUID'] ?? $item['id'] ?? '')))];
    $labels = $item['info']['Config']['Labels'] ?? $item['Config']['Labels'] ?? $item['Labels'] ?? $item['labels'] ?? [];
    $ids = array_values(array_filter(array_map('fvplusDockerIdentityId', [
        $item['fullContainerId'] ?? '', $item['info']['Id'] ?? '', $item['Id'] ?? '', $item['id'] ?? '', $item['shortId'] ?? ''
    ])));
    $full = array_values(array_filter($ids, static fn(string $id): bool => strlen($id) === 64));
    $id = $full[0] ?? $ids[0] ?? '';
    foreach ($ids as $other) {
        if (!str_starts_with($id, $other)) { $id = ''; break; }
    }
    return [
        'containerId' => $id,
        'composeProject' => trim((string)($labels['com.docker.compose.project'] ?? '')),
        'composeService' => trim((string)($labels['com.docker.compose.service'] ?? '')),
        'templateFingerprint' => strtolower(trim((string)($item['templateFingerprint'] ?? '')))
    ];
}

function fvplusMemberIdentityPrefixCounts(array $identities): array {
    $counts = [];
    foreach ($identities as $identity) {
        $id = fvplusDockerIdentityId($identity['containerId'] ?? '');
        if ($id === '') continue;
        $prefix = substr($id, 0, 12);
        $counts[$prefix] = ($counts[$prefix] ?? 0) + 1;
    }
    return $counts;
}

function fvplusMatchesSavedMemberIdentity(string $type, ?array $saved, array $live, array $prefixCounts, bool $sameName = true): bool {
    if ($saved === null) return $sameName;
    if ($type === 'vm') {
        $uuid = strtolower(trim((string)($saved['uuid'] ?? $saved['id'] ?? '')));
        return $uuid !== '' && $uuid === ($live['uuid'] ?? '');
    }
    $left = fvplusDockerIdentityId($saved['containerId'] ?? $saved['container_id'] ?? $saved['id'] ?? '');
    $right = fvplusDockerIdentityId($live['containerId'] ?? '');
    if ($left !== '' && $right !== '') {
        $prefix = substr($left, 0, 12);
        if (strlen($left) === 64 && strlen($right) === 64 ? $left === $right
            : ($prefix === substr($right, 0, 12) && ($prefixCounts[$prefix] ?? 0) === 1)) return true;
    }
    if (!$sameName || $right === '') return false;
    $template = strtolower(trim((string)($saved['templateFingerprint'] ?? '')));
    if (preg_match('/^[a-f0-9]{64}$/D', $template) && $template === ($live['templateFingerprint'] ?? '')) return true;
    $project = (string)($saved['composeProject'] ?? $saved['compose_project'] ?? ''); $service = (string)($saved['composeService'] ?? '');
    if ($project === '' && $service === '') return !preg_match('/^[a-f0-9]{64}$/D', $template) && preg_match('/^[a-f0-9]{64}$/D', (string)($live['templateFingerprint'] ?? '')) === 1;
    return $project !== '' && $service !== '' && $project === ($live['composeProject'] ?? '') && $service === ($live['composeService'] ?? '');
}

function fvplusManualMemberMatcher(string $type, array $info): Closure {
    $identity = array_map(static fn(array $item): array => $item['identity'] ?? fvplusRuntimeMemberIdentityFacts($type, $item), $info);
    $prefixCounts = fvplusMemberIdentityPrefixCounts($identity);
    return static function (array $folder, string $name) use ($type, $identity, $prefixCounts): bool {
        $saved = $folder['memberIdentities'][$name] ?? $folder['member_identities'][$name] ?? null;
        return isset($identity[$name]) && fvplusMatchesSavedMemberIdentity($type, is_array($saved) ? $saved : null, $identity[$name], $prefixCounts);
    };
}

function applyFolderMemberIdentityPatches(string $type, array $patches, ?array $runtimeInfo = null): array {
    $type = ensureType($type);
    return withConfigMutationLock(static function () use ($type, $patches, $runtimeInfo): array {
        $fileData = readRawFolderMap($type);
        $runtimeInfo ??= $patches ? readInfoState($type) : [];
        $live = array_map(static fn(array $item): array => fvplusRuntimeMemberIdentityFacts($type, $item), $runtimeInfo);
        $prefixCounts = fvplusMemberIdentityPrefixCounts($live);
        $claimed = array_fill_keys(array_merge(...array_column($fileData, 'containers')), true);
        $changedFolderIds = [];
        $renameCount = 0;
        $identityCount = 0;
        foreach ($patches as $rawFolderId => $rawPatch) {
            $folderId = normalizeFolderIdValue($rawFolderId);
            if ($folderId === '' || !is_array($rawPatch) || !is_array($fileData[$folderId] ?? null)) {
                continue;
            }
            $folder = normalizeFolderContentPayload((array)$fileData[$folderId]);
            $previous = is_array($rawPatch['previousIdentities'] ?? null) ? $rawPatch['previousIdentities'] : [];
            $base = normalizeFolderContentPayload(['containers' => array_keys($previous), 'memberIdentities' => $previous]);
            $eligible = [];
            foreach ($folder['containers'] as $name) {
                if (array_key_exists($name, $previous)
                    && ($folder['memberIdentities'][$name] ?? null) === ($base['memberIdentities'][$name] ?? null)) {
                    $eligible[$name] = true;
                }
            }
            $incomingIdentities = is_array($rawPatch['memberIdentities'] ?? null) ? $rawPatch['memberIdentities'] : [];
            $verified = [];
            foreach ($incomingIdentities as $memberName => $incoming) {
                if (!isset($live[$memberName]) || !is_array($incoming)
                    || !fvplusMatchesSavedMemberIdentity($type, $incoming, $live[$memberName], $prefixCounts, false)) continue;
                if ($type === 'docker') {
                    foreach (['containerId', 'composeProject', 'composeService', 'templateFingerprint'] as $key) $incoming[$key] = $live[$memberName][$key];
                } else $incoming['uuid'] = $live[$memberName]['uuid'];
                $candidate = normalizeFolderContentPayload(['containers' => [(string)$memberName], 'memberIdentities' => [$memberName => $incoming]]);
                if (isset($candidate['memberIdentities'][$memberName])) $verified[$memberName] = $candidate['memberIdentities'][$memberName];
            }
            $renames = is_array($rawPatch['renames'] ?? null) ? $rawPatch['renames'] : [];
            foreach ($renames as $rawOldName => $rawNewName) {
                $oldName = truncateUtf8String(trim((string)$rawOldName), 512);
                $newName = truncateUtf8String(trim((string)$rawNewName), 512);
                if ($oldName === '' || $newName === '' || $oldName === $newName) {
                    continue;
                }
                $oldIndex = array_search($oldName, $folder['containers'], true);
                $oldIdentity = $folder['memberIdentities'][$oldName] ?? null;
                if ($oldIndex === false || !isset($eligible[$oldName]) || isset($claimed[$newName])
                    || !isset($verified[$newName]) || $oldIdentity === null
                    || !fvplusMatchesSavedMemberIdentity($type, $oldIdentity, $live[$newName], $prefixCounts, false)
                    || (isset($live[$oldName]) && fvplusMatchesSavedMemberIdentity($type, $oldIdentity, $live[$oldName], $prefixCounts))) {
                    continue;
                }
                $matches = array_filter($live, static fn(array $identity): bool =>
                    fvplusMatchesSavedMemberIdentity($type, $oldIdentity, $identity, $prefixCounts, false));
                if (count($matches) !== 1) continue;
                $folder['containers'][$oldIndex] = $newName;
                $claimed[$newName] = $eligible[$newName] = true;
                $folder['hiddenPreviewMembers'] = array_map(static function ($name) use ($oldName, $newName) {
                    return $name === $oldName ? $newName : $name;
                }, normalizeFolderMembers($folder['hiddenPreviewMembers'] ?? []));
                foreach ($folder['actions'] as &$action) {
                    if (!is_array($action)) {
                        continue;
                    }
                    foreach (['containers', 'conatiners'] as $targetKey) {
                        if (!is_array($action[$targetKey] ?? null)) {
                            continue;
                        }
                        $action[$targetKey] = array_map(static function ($name) use ($oldName, $newName) {
                            return trim((string)$name) === $oldName ? $newName : trim((string)$name);
                        }, $action[$targetKey]);
                    }
                }
                unset($action);
                $profiles = fvplusNormalizeWebuiProfiles($folder['settings']['webui_profiles'] ?? []);
                foreach ($profiles as &$profile) $profile['containers'] = array_values(array_unique(array_map(static fn($name) => $name === $oldName ? $newName : $name, $profile['containers'])));
                unset($profile); $folder['settings']['webui_profiles'] = $profiles;
                if (is_array($folder['memberIdentities'][$oldName] ?? null)) {
                    $folder['memberIdentities'][$newName] = $folder['memberIdentities'][$oldName];
                    unset($folder['memberIdentities'][$oldName]);
                }
                $renameCount++;
            }
            foreach ($folder['containers'] as $memberName) {
                $identity = $verified[$memberName] ?? null;
                if (!isset($eligible[$memberName]) || $identity === null
                    || !fvplusMatchesSavedMemberIdentity($type, $folder['memberIdentities'][$memberName] ?? null,
                        $live[$memberName], $prefixCounts)) {
                    continue;
                }
                if (($folder['memberIdentities'][$memberName] ?? null) !== $identity) {
                    $folder['memberIdentities'][$memberName] = $identity;
                    $identityCount++;
                }
            }
            $nextFolder = normalizeFolderContentPayload($folder);
            if (jsonObjectsDiffer($fileData[$folderId], $nextFolder)) {
                $nextFolder['updatedAt'] = gmdate('c');
                $fileData[$folderId] = $nextFolder;
                $changedFolderIds[] = $folderId;
            }
        }
        if (count($changedFolderIds) > 0) {
            writeRawFolderMap($type, $fileData);
            try {
                appendDiagnosticsHistoryEvent('member_identity_reconcile', $type, [
                    'folderIds' => $changedFolderIds,
                    'renameCount' => $renameCount,
                    'identityCount' => $identityCount
                ], 'ok', 'runtime');
            } catch (Throwable $err) {
                // Keep automatic reconciliation non-fatal.
            }
        }
        return [
            'changedFolderIds' => $changedFolderIds,
            'renameCount' => $renameCount,
            'identityCount' => $identityCount,
            'metadata' => readConfigMetadata($type, true)
        ];
    });
}
