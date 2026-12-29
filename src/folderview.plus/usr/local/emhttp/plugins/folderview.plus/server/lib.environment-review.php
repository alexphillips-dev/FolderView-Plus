<?php

// Compare and fingerprint the same captured bytes. Ordinary config readers may migrate or repair files.
function fvplusEnvironmentReviewState(string $sourceHash): array {
    $files = []; $stamps = [];
    $paths = fvplusEnvironmentTransactionPaths([fvplusEnvironmentDockerAutostartPath(), dockerBatchWaitStatePath()]);
    foreach (fvplusEnvironmentCaptureFiles($paths) as $file) {
        $files[$file['path']] = $file;
        $stamps[hash('sha256', $file['path'])] = fvplusConfigJournalFileStamp($file);
    }
    return [hash('sha256', json_encode([$sourceHash, $stamps], JSON_THROW_ON_ERROR)), $files];
}

function fvplusEnvironmentReviewRead(array $files, string $path, string $section): array {
    $present = false;
    foreach ([$path, getLastGoodJsonPath($path)] as $candidate) {
        if (!isset($files[$candidate])) throw new FVPlusConfigUnavailableException('Unable to refresh the current folder configuration.');
        if (!$files[$candidate]['exists']) continue;
        $present = true;
        $value = json_decode($files[$candidate]['content'], true);
        if (!is_array($value)) continue;
        if ($section === 'folders') {
            try {
                fvplusAssertSnapshotFolderMap($value, 'Unable to refresh the current folder configuration.');
            } catch (RuntimeException $error) {
                continue;
            }
        } elseif ($value && array_is_list($value)) continue;
        return $value;
    }
    if ($present) throw new FVPlusConfigUnavailableException('Unable to refresh the current folder configuration.');
    return [];
}

function fvplusReviewFolderChanges(array $current, array $saved): array {
    $changes = [];
    $unchanged = 0;
    foreach (array_keys($current + $saved) as $id) {
        $before = $current[$id] ?? null;
        $after = $saved[$id] ?? null;
        $fields = [];
        if ($before !== null && $after !== null) {
            foreach (array_keys($before + $after) as $key) {
                if (array_key_exists($key, $before) && array_key_exists($key, $after)
                    && fvplus_security_canonicalize($before[$key]) === fvplus_security_canonicalize($after[$key])) continue;
                $fields[] = match ($key) {
                    'name', 'parentId', 'icon', 'settings', 'actions' => $key,
                    'containers', 'memberIdentities', 'hiddenPreviewMembers' => 'containers',
                    default => 'other'
                };
            }
            if (!$fields) {
                $unchanged++;
                continue;
            }
        }
        $changes[] = [
            'id' => (string)$id, 'name' => $after['name'] ?? $before['name'],
            'change' => $before === null ? 'added' : ($after === null ? 'removed' : 'changed'),
            'fields' => array_values(array_unique($fields))
        ];
    }
    return ['folders' => $changes, 'unchangedCount' => $unchanged];
}

function fvplusEnvironmentReviewFolders(string $type, array $current, array $incoming): array {
    $byId = array_column(fvplusReviewFolderChanges($current, $incoming)['folders'], null, 'id');
    $changes = ['added' => 0, 'removed' => 0, 'changed' => 0, 'unchanged' => 0];
    $details = []; $detailCount = 0; $missing = 0;
    $matches = null;
    // Availability is advisory. An unavailable service must never count as an empty inventory.
    if (array_filter(array_column($incoming, 'containers'))) {
        try {
            $matches = fvplusManualMemberMatcher($type, fvplusReadRepairInventory($type));
        } catch (Throwable $error) {
            $missing = null;
        }
    }
    // Use ordinal labels instead of sending folder names, IDs, member identities or actions.
    $ordinal = 0;
    foreach ($current + $incoming as $id => $_) {
        ++$ordinal;
        $old = $current[$id] ?? null; $next = $incoming[$id] ?? null;
        $status = $byId[$id]['change'] ?? 'unchanged';
        ++$changes[$status];
        $before = $old['containers'] ?? []; $after = $next['containers'] ?? [];
        $unresolved = 0;
        if ($matches) {
            foreach ($after as $name) if (!$matches($next, (string)$name)) ++$unresolved;
            $missing += $unresolved;
        }
        if ($status === 'unchanged' && !$unresolved) continue;
        ++$detailCount;
        if (count($details) < 20) {
            $details[] = ['ordinal' => $ordinal, 'status' => $status, 'fields' => $byId[$id]['fields'] ?? [],
                'before' => count($before), 'after' => count($after),
                'added' => count(array_diff($after, $before)), 'removed' => count(array_diff($before, $after)),
                'missing' => $missing === null ? null : $unresolved];
        }
    }
    return $changes + ['current' => count($current), 'incoming' => count($incoming), 'missing' => $missing,
        'detailCount' => $detailCount, 'details' => $details];
}

function fvplusEnvironmentReview(array $target, array $files): array {
    $review = [];
    foreach (FVPLUS_ALLOWED_TYPES as $type) {
        $folders = normalizeFolderMapPayload(fvplusEnvironmentReviewRead($files, getFolderFilePath($type), 'folders'), false);
        $prefs = normalizeTypePrefs(fvplusEnvironmentReviewRead($files, getTypePrefsPath($type), 'prefs'));
        $next = $target['types'][$type];
        $changed = 0;
        foreach (array_unique(array_merge(array_keys($prefs), array_keys($next['prefs']))) as $key) {
            if (($prefs[$key] ?? null) !== ($next['prefs'][$key] ?? null)) ++$changed;
        }
        $review[$type] = fvplusEnvironmentReviewFolders($type, $folders, $next['folders']) + [
            'changedPreferences' => $changed,
            'currentRules' => count($prefs['autoRules']), 'incomingRules' => count($next['prefs']['autoRules']),
            'rulesChanged' => $prefs['autoRules'] !== $next['prefs']['autoRules'],
            'defaultsChanged' => $prefs['folderDefaults'] !== $next['prefs']['folderDefaults'],
            'orderChanged' => $prefs['sortMode'] !== $next['prefs']['sortMode'] || $prefs['manualOrder'] !== $next['prefs']['manualOrder'],
            'startOrderChanged' => $type === 'docker' && $prefs['dockerStartOrder'] !== $next['prefs']['dockerStartOrder']
        ];
    }
    $workspace = normalizeThemeWorkspacePayload(fvplusEnvironmentReviewRead($files, getThemeWorkspacePath(), 'workspace'));
    $next = $target['themeWorkspace'];
    $review['themeWorkspace'] = [
        'current' => count($workspace['themes']), 'incoming' => count($next['themes']),
        'changed' => jsonObjectsDiffer($workspace, $next), 'activeChanged' => $workspace['activeThemeId'] !== $next['activeThemeId'],
        'profilesChanged' => $workspace['profiles'] !== $next['profiles'] || $workspace['activeProfileId'] !== $next['activeProfileId']
    ];
    return $review;
}
