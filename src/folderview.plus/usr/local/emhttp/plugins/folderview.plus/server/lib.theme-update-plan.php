<?php
function fvplusThemeUpdateCaptureFile(string $path): array {
    return fvplusTransactionCaptureFile($path);
}

function fvplusThemeUpdateRestoreFiles(array $snapshots): void {
    fvplusTransactionRestoreFiles($snapshots);
}

function fvplusThemeUpdateSnapshotPaths(bool $includeWorkspace): array {
    $paths = array_map(static fn(string $scope): string => fvplusThemeWorkspaceGeneratedCssPath($scope), ['docker', 'vm', 'dashboard']);
    if ($includeWorkspace) {
        $workspacePath = getThemeWorkspacePath();
        array_unshift($paths, $workspacePath, getLastGoodJsonPath($workspacePath));
    }
    return array_map(static fn(string $path): array => fvplusThemeUpdateCaptureFile($path), $paths);
}

function fvplusThemeWorkspaceBuildUpdatePlan(array $current, array $proposed): array {
    $before = normalizeThemeWorkspacePayload($current);
    $after = normalizeThemeWorkspacePayload($proposed);
    $changedScopes = [];
    foreach (['docker', 'vm', 'dashboard'] as $scope) {
        if (jsonObjectsDiffer(fvplusThemeProfileResolvedLayer($before, $scope), fvplusThemeProfileResolvedLayer($after, $scope))) {
            $changedScopes[] = $scope;
        }
    }
    return [
        'changed' => jsonObjectsDiffer($before, $after),
        'changedScopes' => $changedScopes,
        'profileCountBefore' => count((array)$before['profiles']),
        'profileCountAfter' => count((array)$after['profiles']),
        'themeCountBefore' => count((array)$before['themes']),
        'themeCountAfter' => count((array)$after['themes']),
        'activeProfileId' => (string)$after['activeProfileId']
    ];
}

function fvplusThemeWorkspaceApplyAtomic(array $workspace, bool $persistWorkspace = true): array {
    $normalized = normalizeThemeWorkspacePayload($workspace);
    return withConfigMutationLock(static function() use ($normalized, $persistWorkspace): array {
        $snapshots = fvplusThemeUpdateSnapshotPaths($persistWorkspace);
        $apply = static function () use ($normalized, $persistWorkspace, $snapshots): array {
            try {
                if ($persistWorkspace) {
                    writeJsonObjectWithLastGood(getThemeWorkspacePath(), $normalized);
                }
                writeThemeWorkspaceManagedAssetsUnprotected($normalized, array_column($snapshots, null, 'path'));
                return $normalized;
            } catch (Throwable $error) {
                $changed = array_filter($snapshots, static function (array $snapshot): bool {
                    try {
                        return fvplusThemeUpdateCaptureFile($snapshot['path']) !== $snapshot;
                    } catch (Throwable $_error) {
                        return true;
                    }
                });
                fvplusTransactionRestoreAfterFailure($changed, $error, static function(array $files): void { fvplusThemeUpdateRestoreFiles($files); });
                throw $error;
            }
        };
        return $persistWorkspace ? fvplusWithConfigJournal($snapshots, $apply) : $apply();
    });
}
