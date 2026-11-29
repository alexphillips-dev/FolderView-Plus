<?php
function fvplusBuildDockerAutostartCleanup(array $context, array $inventory): array {
    $names = [];
    if ($inventory !== [] && ($context['prefs']['dockerStartOrder']['mode'] ?? '') !== 'unmanaged') {
        $names = array_values(array_filter($context['staleAutostart'], static fn(string $name): bool =>
            preg_match('/\A[a-zA-Z0-9][a-zA-Z0-9_.-]{0,254}\z/', $name) === 1
        ));
    }
    return [
        'names' => $names,
        'reviewToken' => $names === [] ? null : hash('sha256', json_encode([hash('sha256', $context['autoStartContent']), $names], JSON_THROW_ON_ERROR))
    ];
}

function fvplusReviewDockerAutostartCleanup(): array {
    $inventory = fvplusReadRepairInventory('docker');
    return fvplusBuildDockerAutostartCleanup(buildDockerStartOrderContext($inventory), $inventory);
}

function fvplusApplyDockerAutostartCleanup($reviewToken): array {
    if (!is_string($reviewToken) || preg_match('/\A[a-f0-9]{64}\z/', $reviewToken) !== 1) {
        throw new FVPlusConfigConflictException('Docker start order sync failed');
    }
    return withConfigMutationLock(static function () use ($reviewToken): array {
        $lock = @fopen(dockerSyncOrderLockPath(), 'c+');
        if (!is_resource($lock)) throw new FVPlusConfigConflictException('Docker start order sync failed');
        try {
            if (!@flock($lock, LOCK_EX | LOCK_NB)) throw new FVPlusConfigConflictException('Docker start order sync failed');
            $inventory = fvplusReadRepairInventory('docker');
            $context = buildDockerStartOrderContext($inventory);
            $review = fvplusBuildDockerAutostartCleanup($context, $inventory);
            if ($review['reviewToken'] === null || !hash_equals($review['reviewToken'], $reviewToken)) {
                throw new FVPlusConfigConflictException('Docker start order sync failed');
            }
            $removals = array_fill_keys($review['names'], true);
            $lines = array_filter($context['autoStartLines'], static function (string $line) use ($removals): bool {
                $name = preg_split('/\s+/', trim($line), 2)[0] ?? '';
                return !isset($removals[$name]);
            });
            $ownership = array_diff_key($context['batchWaitOwnership'], $removals);
            if (writeDockerStartOrderChanges($context, implode('', $lines), $ownership) !== null) {
                throw new FVPlusConfigConflictException('Docker start order sync failed');
            }
            return ['removedCount' => count($removals)];
        } finally {
            fclose($lock);
        }
    });
}
