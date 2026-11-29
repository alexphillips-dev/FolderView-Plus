<?php
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.php");
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.docker-autostart-toggle.php");
require_once("/usr/local/emhttp/plugins/folderview.plus/server/lib.docker-autostart-cleanup.php");

fvplus_json_try(function (): ?array {
    $action = strtolower(trim((string)($_REQUEST['action'] ?? 'preview')));
    if ($action === 'sync') {
        requireMutationRequestGuard();
        return fvplusRespondToDockerOrderSync('docker');
    }
    if ($action === 'autostart') {
        requireMutationRequestGuard();
        $name = $_POST['container'] ?? null;
        $enabled = $_POST['enabled'] ?? null;
        if (!is_string($name) || !preg_match('/\A[a-zA-Z0-9][a-zA-Z0-9_.-]{0,254}\z/', $name)
            || !in_array($enabled, ['0', '1'], true)) {
            throw new InvalidArgumentException('Invalid Docker autostart request.');
        }
        return setDockerStartOrderAutostart($name, $enabled === '1');
    }
    if ($action === 'runtime_autostart') {
        requireMutationRequestGuard();
        $scope = $_POST['scope'] ?? null;
        $folderId = $_POST['folderId'] ?? null;
        $enabled = $_POST['enabled'] ?? null;
        if (!in_array($scope, ['folder', 'container'], true)
            || !is_string($folderId) || $folderId === '' || normalizeFolderIdValue($folderId) !== $folderId
            || !in_array($enabled, ['0', '1'], true)) {
            throw new InvalidArgumentException('Invalid Docker autostart request.');
        }
        $targets = fvplusParseDockerAutostartTargets($_POST['targets'] ?? null);
        if ($scope === 'container' && count($targets) !== 1) {
            throw new InvalidArgumentException('Invalid Docker autostart request.');
        }
        return fvplusSetDockerAutostartTargets($targets, $enabled === '1', $folderId, $scope === 'folder');
    }
    if ($action === 'review_autostart_cleanup' || $action === 'cleanup_autostart') {
        requireMutationRequestGuard();
        return $action === 'review_autostart_cleanup'
            ? fvplusReviewDockerAutostartCleanup()
            : fvplusApplyDockerAutostartCleanup($_POST['reviewToken'] ?? null);
    }

    $preview = dockerStartOrderPreview();
    return [
        'preview' => $preview
    ];
});
