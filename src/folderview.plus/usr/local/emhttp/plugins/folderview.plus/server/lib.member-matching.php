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
        'incompleteInventory' => ($item['incompleteInventory'] ?? false) === true,
        'manager' => strtolower(trim((string)($labels['net.unraid.docker.managed'] ?? ''))),
        'image' => trim((string)($item['identityImage'] ?? $item['info']['Config']['Image'] ?? $item['Config']['Image'] ?? $item['Image'] ?? $item['image'] ?? '')),
        'composeProject' => trim((string)($labels['com.docker.compose.project'] ?? '')),
        'composeService' => trim((string)($labels['com.docker.compose.service'] ?? '')),
        'templateFingerprint' => strtolower(trim((string)($item['templateFingerprint'] ?? '')))
    ];
}

function fvplusMemberIdentityPrefixCounts(array $identities): array {
    $counts = [];
    foreach ($identities as $identity) {
        $id = fvplusDockerIdentityId($identity['containerId'] ?? '');
        // The empty prefix marks an inventory with unidentified containers.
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
    // The original may still exist under another name. Never bypass a prefix collision.
    if (!$sameName || $right === '' || !empty($live['incompleteInventory']) || ($left !== '' && isset($prefixCounts[substr($left, 0, 12)]))) return false;
    $template = strtolower(trim((string)($saved['templateFingerprint'] ?? '')));
    $project = (string)($saved['composeProject'] ?? $saved['compose_project'] ?? '');
    $service = (string)($saved['composeService'] ?? '');
    if ($template !== '' && (!preg_match('/^[a-f0-9]{64}$/D', $template) || $template !== ($live['templateFingerprint'] ?? ''))) return false;
    if ($project !== '' && $project !== ($live['composeProject'] ?? '')) return false;
    if ($service !== '' && ($project === '' || $service !== ($live['composeService'] ?? ''))) return false;
    if ($template !== '' || $service !== '') return true;

    // Weak identities need the same repository and a unique full ID from the current inventory.
    if ($left === '' || isset($prefixCounts['']) || strlen($right) !== 64 || ($prefixCounts[substr($right, 0, 12)] ?? 0) !== 1) return false;
    $repository = fvplusMemberImageRepository((string)($saved['image'] ?? $saved['Image'] ?? ''));
    if ($repository === '' || $repository !== fvplusMemberImageRepository((string)($live['image'] ?? ''))) return false;
    $manager = $live['manager'] ?? '';
    if ($project !== '') return ($live['templateFingerprint'] ?? '') === '' && $manager !== 'dockerman';
    return strlen($left) === 12 && ($manager === '' || $manager === 'dockerman') && ($live['composeProject'] ?? '') === '' && ($live['composeService'] ?? '') === ''
        && preg_match('/^[a-f0-9]{64}$/D', (string)($live['templateFingerprint'] ?? '')) === 1;
}

function fvplusMemberImageRepository(string $image): string {
    $image = trim($image);
    if (preg_match('/^(?:sha256:|[a-f0-9]{12,64}$)/iD', $image)) return '';
    $name = (string)preg_replace(['/@sha256:[a-f0-9]{64}$/iD', '/:\w[\w.-]{0,127}$/D'], '', $image);
    return preg_match('~^(?:[a-z0-9.-]+:[0-9]+/)?[a-z0-9]+(?:[._/-]+[a-z0-9]+)*$~D', $name) ? $name : '';
}
