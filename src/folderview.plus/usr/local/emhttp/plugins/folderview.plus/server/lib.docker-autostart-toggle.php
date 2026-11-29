<?php
require_once __DIR__ . '/lib.docker-autostart-records.php';

function setDockerStartOrderAutostart(string $name, bool $enabled): array {
    fvplusSetDockerAutostartTargets([$name => ['id' => null, 'autostart' => null]], $enabled);
    return ['enabled' => $enabled];
}

function fvplusParseDockerAutostartTargets($value): array {
    $targets = is_string($value) ? json_decode($value) : null;
    if (!is_array($targets) || $targets === [] || count($targets) > 5000) {
        throw new InvalidArgumentException('Invalid Docker autostart request.');
    }
    $parsed = [];
    foreach ($targets as $target) {
        $name = $target->name ?? null;
        $id = $target->id ?? null;
        $current = $target->autostart ?? null;
        if (!is_string($name) || !preg_match('/\A[a-zA-Z0-9][a-zA-Z0-9_.-]{0,254}\z/', $name)
            || !is_string($id) || !preg_match('/\A[a-f0-9]{64}\z/', $id)
            || (property_exists($target, 'autostart') && !is_bool($current)) || isset($parsed[$name])) {
            throw new InvalidArgumentException('Invalid Docker autostart request.');
        }
        $parsed[$name] = ['id' => $id, 'autostart' => $current];
    }
    return $parsed;
}

function fvplusSetDockerAutostartTargets(array $targets, bool $enabled, ?string $folderId = null, bool $wholeFolder = false): array {
    $operation = ($enabled ? 'enable-' : 'disable-') . ($wholeFolder ? 'folder' : 'container');
    return withConfigMutationLock(static fn(): array => withDockerAutostartDiagnostics($operation, count($targets),
        static function (array &$evidence) use ($targets, $enabled, $folderId, $wholeFolder): array {
        if ($folderId === null && !dockerStartOrderIsManaged()) {
            throw new FVPlusConfigConflictException('Unraid owns the start order.');
        }
        $lock = @fopen(dockerSyncOrderLockPath(), 'c+');
        if (!is_resource($lock)) {
            $evidence['outcome'] = 'busy';
            throw new FVPlusConfigConflictException('Docker start order sync failed');
        }
        try {
            if (!@flock($lock, LOCK_EX | LOCK_NB)) {
                $evidence['outcome'] = 'busy';
                throw new FVPlusConfigConflictException('Docker start order sync failed');
            }
            $evidence['outcome'] = 'unavailable';
            $inventory = fvplusReadRepairInventory('docker');
            $context = buildDockerStartOrderContext($inventory);
            $evidence['beforeEntryCount'] = dockerAutostartDiagnosticsEntryCount($context);
            $evidence['outcome'] = 'rejected';
            if ($folderId !== null) {
                $members = array_fill_keys($context['folderContainers']['folder-' . $folderId] ?? [], true);
                $eligible = array_filter($members, static fn($name) => ($inventory[$name]['manager'] ?? null) === 'dockerman', ARRAY_FILTER_USE_KEY);
                if (array_diff_key($targets, $eligible) !== [] || ($wholeFolder && array_diff_key($eligible, $targets) !== [])) {
                    throw new FVPlusConfigConflictException('Docker start order sync failed');
                }
            }
            foreach ($targets as $name => $target) {
                if (!isset($inventory[$name])) fvplusRuntimeInventoryFailure();
                if ($target['id'] !== null && ($inventory[$name]['fullContainerId'] ?? null) !== $target['id']) {
                    throw new FVPlusConfigConflictException('Docker start order sync failed');
                }
            }
            $changedCount = fvplusApplyDockerAutostartTargets($context, $targets, $enabled, $evidence);
            return ['enabled' => $enabled, 'changedCount' => $changedCount];
        } finally {
            fclose($lock);
        }
    }));
}
