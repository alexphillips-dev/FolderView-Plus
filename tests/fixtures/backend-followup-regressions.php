<?php
namespace Followup {
    function gmdate(string $format, ?int $timestamp = null): string {
        if ($format !== 'Ymd-His') return \gmdate($format, $timestamp);
        $probe = fopen(\getConfigMutationLockPath(), 'c+');
        $available = flock($probe, LOCK_EX | LOCK_NB);
        if ($available) flock($probe, LOCK_UN);
        fclose($probe);
        $GLOBALS['allocationLocked'] = !$available;
        return '20261104-000000';
    }
    function resolveCustomIconUploadSource(): array {
        return ['tmpPath' => $GLOBALS['root'] . '/incoming.svg', 'extension' => 'svg',
            'originalName' => 'fixture.svg', 'isHttpUpload' => false, 'cleanupPath' => ''];
    }
    function writeCustomIconMetadataIndex(array $meta): void {
        \writeCustomIconMetadataIndex($meta);
        if (($GLOBALS['uploadFault'] ?? '') === 'metadata') {
            $GLOBALS['uploadFault'] = '';
            throw new \RuntimeException('Injected upload metadata failure');
        }
    }
    function fvplusCopyCustomIconStorageFile(string $from, string $to): bool {
        if (($GLOBALS['uploadFault'] ?? '') === 'mirror') {
            $GLOBALS['uploadFault'] = '';
            return false;
        }
        return \fvplusCopyCustomIconStorageFile($from, $to);
    }
    function syncContainerOrder(string $type): array {
        $outcome = $GLOBALS['templateSyncOutcome'];
        if ($outcome === 'exception') throw new \RuntimeException('Synthetic unavailable host.');
        return ['syncOutcome' => $outcome];
    }
}
namespace ThemeRemovalFixture {
    function unlink(string $path): bool {
        return $path !== ($GLOBALS['blockedCss'] ?? '') && \unlink($path);
    }
    function writeDurableFileAtomic(string $path, string $contents): array {
        $GLOBALS['themeFixtureWrites'][] = $path;
        return \writeDurableFileAtomic($path, $contents);
    }
}
namespace BulkEndpointFixture {
    function fvplus_json_try(callable $handler): void {
        $GLOBALS['bulkEndpoint'] = $handler;
    }
    function requireMutationRequestGuard(): void {
        \acquireConfigMutationLock(); // Simulate the completed authorization boundary.
    }
    function executeFolderRuntimeAction($type, $action, $items, $folderId): array {
        $other = fopen(\getConfigMutationLockPath(), 'c+');
        $independentConfig = flock($other, LOCK_EX | LOCK_NB);
        fclose($other);
        $peer = fopen(\getConfigMutationLockPath() . ".runtime-$type", 'c+');
        $sameActionSerialized = !flock($peer, LOCK_EX | LOCK_NB);
        fclose($peer);
        return compact('type', 'action', 'items', 'folderId', 'independentConfig', 'sameActionSerialized');
    }
}
namespace RuntimeOrderFixture {
    class DockerClient {
        public function getDockerContainers(): array { return array_map(static fn(string $name): array => ['Name' => $name], $GLOBALS['fixtureOrderNames']); }
        public function getContainerDetails(string $identity): array { return $GLOBALS['fixtureDockerTarget']; }
    }
    class Libvirt {
        public function connect(): bool { return true; }
        public function get_domains(): array { return $GLOBALS['fixtureOrderNames']; }
        public function get_domain_by_name(string $name): string { return $name; }
        public function domain_get_uuid(string $name): string { return $GLOBALS['fixtureVmTarget']['uuid']; }
        public function domain_get_info(string $name): array { return ['state' => $GLOBALS['fixtureVmTarget']['state']]; }
        public function domain_state_translate(string $state): string { return $state; }
    }
    function fvplusReadDockerHostValue(callable $callback, bool $legacy = false): array { return $callback(); }
}
namespace {
    $server = $argv[1]; $root = $argv[2]; $mode = $argv[3];
    foreach (['config', 'source/images/custom', 'host'] as $dir) mkdir("$root/$dir", 0700, true);
    putenv("FVPLUS_TEST_CONFIG_DIR=$root/config");
    putenv("FVPLUS_TEST_SOURCE_DIR=$root/source");
    $_SERVER['DOCUMENT_ROOT'] = "$root/host";
    require "$server/lib.php";
    if ($mode === 'backup') {
        $source = str_replace('__DIR__', var_export($server, true), substr(file_get_contents("$server/lib.backup-snapshots.php"), 5));
        eval('namespace Followup; use \\RuntimeException; use \\Throwable; use \\DateTimeImmutable; use \\DateTimeZone;' . $source);
        $names = [];
        for ($index = 0; $index < 12; $index++) {
            writeRawFolderMap('vm', ['fixture-' . $index => ['name' => 'Fixture ' . $index]]);
            $names[] = \Followup\createBackupSnapshot('vm', 'manual')['name'];
        }
        $first = readBackupSnapshot('vm', $names[0]);
        $latest = listBackupSnapshots('vm')[0];
        $pruned = pruneBackupSnapshots('vm', 2);
        $remaining = array_column(listBackupSnapshots('vm'), 'name');
        $prefsFirst = \Followup\createBackupSnapshot('vm', 'before-prefs-update')['name'];
        $prefsSecond = \Followup\createBackupSnapshot('vm', 'before-prefs-update')['name'];
        $recentBeforeDelete = findRecentPrefsBackupSnapshot('vm', 30);
        unlink(getBackupSnapshotPath('vm', $prefsFirst));
        $recentAfterDelete = findRecentPrefsBackupSnapshot('vm', 30);
        $coalesced = createCoalescedPrefsBackupSnapshot('vm', 30);
        echo json_encode(['unique' => count(array_unique($names)), 'firstFolders' => array_keys($first['folders']),
            'latest' => $latest['name'], 'expectedLatest' => $names[11], 'remaining' => $remaining,
            'expectedRemaining' => [$names[11], $names[10]], 'pruned' => count($pruned), 'locked' => $GLOBALS['allocationLocked'],
            'recentBeforeDelete' => $recentBeforeDelete['name'], 'recentAfterDelete' => $recentAfterDelete['name'],
            'expectedRecent' => $prefsSecond, 'coalesced' => $coalesced]);
    } elseif ($mode === 'upload') {
        require "$server/lib.custom-icon-endpoint-foundation.php";
        require "$server/lib.custom-icon-validation.php";
        require "$server/lib.custom-icon-actions.php";
        $runtime = fvplusCustomIconRuntimeDirPath();
        $mirror = ($argv[4] ?? '') === 'mirror';
        if ($mirror) {
            if (is_link($runtime)) unlink($runtime);
            if (!is_dir($runtime)) mkdir($runtime, 0700, true);
            file_put_contents("$runtime/!unmanaged.txt", 'keep');
        }
        $old = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>';
        $new = str_replace('rect', 'path', $old); // Equal size and same-second mtime must still replace the mirror.
        $target = customIconDirPath() . '/fixture.svg';
        file_put_contents($target, $old);
        $meta = syncCustomIconMetadataIndex(customIconDirPath());
        $meta['fixture.svg']['mime'] = 'image/svg+xml';
        writeCustomIconMetadataIndex($meta);
        fvplusEnsureCustomIconStorageReady(false);
        if ($mirror) copy(customIconMetadataPath(), "$runtime/.metadata.json");
        $paths = [$target, customIconMetadataPath(), getLastGoodJsonPath(customIconMetadataPath())];
        if ($mirror) $paths = array_merge($paths, ["$runtime/fixture.svg", "$runtime/.metadata.json"]);
        $before = array_map('fvplusTransactionCaptureFile', $paths);
        file_put_contents("$root/incoming.svg", $new);
        $source = str_replace('__DIR__', var_export($server, true), substr(file_get_contents("$server/lib.custom-icon-actions.php"), 5));
        eval('namespace Followup; use \\RuntimeException; use \\Throwable;' . $source);
        $_POST = ['replace' => '1', 'dedupe' => '0'];
        $GLOBALS['uploadFault'] = $argv[5] ?? '';
        $error = ''; $result = null;
        try { $result = \Followup\handleCustomIconUploadAction(); }
        catch (Throwable $failure) { $error = $failure->getMessage(); }
        clearstatcache();
        $restored = $before === array_map('fvplusTransactionCaptureFile', $paths);
        if ($error !== '') $result = \Followup\handleCustomIconUploadAction();
        echo json_encode(['error' => $error, 'restored' => $restored, 'replaced' => $result['replaced'],
            'persistentNew' => file_get_contents($target) === $new, 'publicNew' => file_get_contents("$runtime/fixture.svg") === $new,
            'metadataHash' => readCustomIconMetadataIndex()['fixture.svg']['hash'], 'expectedHash' => hash('sha256', $new)]);
    } elseif ($mode === 'icon-authority') {
        $runtime = fvplusCustomIconRuntimeDirPath();
        $persistent = fvplusCustomIconDirPath();
        if (is_link($runtime)) unlink($runtime);
        if (!is_dir($runtime)) mkdir($runtime, 0700, true);
        $marker = "$runtime/" . FVPLUS_CUSTOM_ICON_MIRROR_MARKER;
        if (is_file($marker)) unlink($marker); // Model a directory created by a version before the marker.
        file_put_contents("$runtime/!unmanaged.txt", 'keep');
        file_put_contents("$runtime/icon.svg", 'old');
        file_put_contents("$runtime/legacy.svg", 'adopt this');
        file_put_contents("$persistent/icon.svg", 'restored newer bytes');
        touch("$runtime/icon.svg", 100);
        touch("$persistent/icon.svg", 200);
        $first = fvplusEnsureCustomIconStorageReady(false);
        $persistentWins = file_get_contents("$persistent/icon.svg") === 'restored newer bytes'
            && file_get_contents("$runtime/icon.svg") === 'restored newer bytes';
        $legacyAdopted = file_get_contents("$persistent/legacy.svg") === 'adopt this';
        unlink("$persistent/legacy.svg");
        file_put_contents("$persistent/icon.svg", 'kkkkkkkkkkkkkkkkkkkk'); // Same byte count as the current mirror.
        touch("$persistent/icon.svg", 100);
        clearstatcache();
        $second = fvplusEnsureCustomIconStorageReady(false);
        echo json_encode(['first' => $first['migratedFileCount'], 'second' => $second['migratedFileCount'],
            'mode' => $second['publicMode'], 'ready' => $second['publicReady'], 'persistentWins' => $persistentWins,
            'legacyAdopted' => $legacyAdopted, 'legacyPruned' => !is_file("$runtime/legacy.svg") && !is_file("$persistent/legacy.svg"),
            'equalSizeRepaired' => file_get_contents("$persistent/icon.svg") === file_get_contents("$runtime/icon.svg")]);
    } elseif (in_array($mode, ['theme-removal', 'theme-bootstrap'], true)) {
        $active = defaultThemeWorkspace();
        $active['profiles'][0]['layers']['global']['customCss'] = '.fixture { opacity: .8; }';
        $cssFiles = array_map('fvplusThemeWorkspaceGeneratedCssPath', ['docker', 'vm', 'dashboard']);
        $files = array_merge($cssFiles, [getThemeWorkspacePath(), getLastGoodJsonPath(getThemeWorkspacePath())]);
        $source = '';
        foreach (['lib.theme-workspace.php', 'lib.theme-workspace-render.php', 'lib.theme-update-plan.php'] as $file) {
            // The module dependencies are already loaded. Keep this writer in the namespace for fault injection.
            $source .= "\n" . preg_replace('/^require_once __DIR__ .*;\r?$/m', '', substr(file_get_contents("$server/$file"), 5));
        }
        eval('namespace ThemeRemovalFixture; use \FVPlusStorageException; use \RuntimeException; use \Throwable;' . $source);
        if ($mode === 'theme-bootstrap') {
            // Model an inactive workspace with obsolete, readable generated CSS.
            writeDurableFileAtomic($cssFiles[1], '.fixture { opacity: .8; }');
            $snapshots = array_map('fvplusTransactionCaptureFile', $files);
            $GLOBALS['blockedCss'] = $cssFiles[1];
            $storage = file_get_contents("$server/lib.custom-icon-storage.php");
            $entry = substr($storage, strpos($storage, "    if ((!defined('FVPLUS_THEME_WORKSPACE_REQUEST')"));
            $bootstrap = static function () use ($entry): void {
                eval('namespace ThemeRemovalFixture; use \Throwable;' . $entry);
            };
            $bootstrap();
            $unchanged = $snapshots === array_map('fvplusTransactionCaptureFile', $files);
            $issues = diagnosticsBuildPathHealth('vm', 'sanitized')['issues'];
            unset($GLOBALS['blockedCss']);
            $bootstrap();
            $recovered = !is_file($cssFiles[1]) && empty($GLOBALS['fvplus_theme_bootstrap_repair_failed']);

            writeThemeWorkspace($active);
            $GLOBALS['themeFixtureWrites'] = [];
            $bootstrap();
            $steadyStateWrites = count($GLOBALS['themeFixtureWrites']);
            $expected = file_get_contents($cssFiles[0]);
            writeDurableFileAtomic($cssFiles[0], '.fixture { opacity: .4; }');
            $bootstrap();
            echo json_encode(['unchanged' => $unchanged, 'issues' => $issues, 'recovered' => $recovered,
                'steadyStateWrites' => $steadyStateWrites, 'repairWrites' => array_map('basename', $GLOBALS['themeFixtureWrites']),
                'repairedBytes' => file_get_contents($cssFiles[0]) === $expected]);
            return;
        }
        writeThemeWorkspace($active);
        $snapshots = array_map('fvplusTransactionCaptureFile', $files);
        $GLOBALS['blockedCss'] = $cssFiles[1];
        $rejected = false;
        try { \ThemeRemovalFixture\writeThemeWorkspace(defaultThemeWorkspace()); }
        catch (FVPlusStorageException $error) { $rejected = true; }
        $restored = $snapshots === array_map('fvplusTransactionCaptureFile', $files);
        unset($GLOBALS['blockedCss']);
        \ThemeRemovalFixture\writeThemeWorkspace(defaultThemeWorkspace());
        \ThemeRemovalFixture\writeThemeWorkspace(defaultThemeWorkspace());
        echo json_encode(['rejected' => $rejected, 'restored' => $restored,
            'removed' => array_filter($cssFiles, 'is_file') === [], 'workspaceReset' => readThemeWorkspace(false) === defaultThemeWorkspace()]);
    } elseif ($mode === 'templates') {
        $functions = file_get_contents("$server/lib.php");
        $start = strpos($functions, '    function getTemplatePath(');
        $end = strpos($functions, '    function checkRemotePluginUpdate(');
        eval('namespace Followup; use \RuntimeException; use \Throwable;' . substr($functions, $start, $end - $start));
        $legacy = [['name' => 'Same'], ['name' => 'Same'], ['name' => 'Same', 'id' => 'existing']];
        writeJsonObjectWithLastGood(getTemplatePath('docker'), $legacy);
        $ids = array_column(readFolderTemplates('docker'), 'id');
        $stable = $ids === array_column(readFolderTemplates('docker'), 'id') && count(array_unique($ids)) === 3
            && readFolderTemplates('docker', true, false) === $legacy;
        \Followup\deleteFolderTemplate('docker', $ids[0]);
        $persisted = array_column(readFolderTemplates('docker', true, false), 'id') === [$ids[1], 'existing'];
        $created = '2022-01-01T00:00:00+00:00'; $updated = '2023-01-01T00:00:00+00:00';
        writeFolderTemplates('docker', [['id' => 'template', 'name' => 'Template', 'regex' => '^new', 'createdAt' => $created, 'updatedAt' => $updated]]);
        writeRawFolderMap('docker', ['folder' => ['name' => 'Folder', 'regex' => '^old', 'createdAt' => $created, 'updatedAt' => $updated]]);
        \Followup\createFolderTemplateFromFolder('docker', 'folder', 'Unrelated');
        $saved = readFolderTemplates('docker')[0];
        $outcomes = [];
        foreach (['failed', 'queued', 'synced', 'unmanaged', 'exception'] as $outcome) {
            $GLOBALS['templateSyncOutcome'] = $outcome;
            $outcomes[] = \Followup\applyFolderTemplateToFolder('docker', 'template', 'folder')['dockerOrderSync'];
        }
        $target = readRawFolderMap('docker')['folder'];
        writeRawFolderMap('docker', ['folder' => array_replace($target, ['updatedAt' => $updated])]);
        \Followup\applyFolderTemplateToFolder('docker', 'template', 'folder');
        echo json_encode(['stable' => $stable, 'persisted' => $persisted, 'outcomes' => $outcomes, 'created' => $saved['createdAt'], 'templateUpdated' => $saved['updatedAt'],
            'targetRegex' => $target['regex'], 'targetUpdated' => $target['updatedAt'],
            'unchangedTimestamp' => readRawFolderMap('docker')['folder']['updatedAt'] === $updated]);
    } elseif ($mode === 'runtime-lock') {
        $source = file_get_contents("$server/bulk_folder_action.php");
        eval('namespace BulkEndpointFixture; use \FVPlusStorageException; use \RuntimeException;'
            . substr($source, strpos($source, 'fvplus_json_try(')));
        $_POST = ['type' => 'docker', 'runtimeAction' => 'stop', 'items' => '["sample"]', 'folderId' => 'fixture'];
        $result = ($GLOBALS['bulkEndpoint'])()['result'];
        $other = fopen(getConfigMutationLockPath() . '.runtime-docker', 'c+');
        $released = flock($other, LOCK_EX | LOCK_NB);
        $busyRejected = false;
        try { ($GLOBALS['bulkEndpoint'])(); } catch (FVPlusStorageException $error) { $busyRejected = true; }
        fclose($other);
        echo json_encode($result + ['released' => $released, 'busyRejected' => $busyRejected]);
    } elseif ($mode === 'runtime-target') {
        $source = file_get_contents("$server/lib.runtime-info.php");
        $start = strpos($source, '    function fvplusReadRuntimeActionTargetState(');
        $end = strpos($source, '    function readUnraidOrder(', $start);
        eval('namespace RuntimeOrderFixture;' . substr($source, $start, $end - $start));
        $lv = new \RuntimeOrderFixture\Libvirt();
        $dockerId = str_repeat('a', 64);
        $vmId = '12345678-1234-1234-1234-123456789abc';
        $GLOBALS['fixtureDockerTarget'] = ['Id' => $dockerId, 'Name' => '/sample', 'State' => ['Running' => true, 'Paused' => true]];
        $GLOBALS['fixtureVmTarget'] = ['uuid' => $vmId, 'state' => 'running'];
        $state = static fn(string $type, string $identity): ?string =>
            \RuntimeOrderFixture\fvplusReadRuntimeActionTargetState($type, 'sample', $identity);
        $results = [
            'dockerState' => $state('docker', $dockerId), 'vmState' => $state('vm', $vmId),
            'dockerReplacement' => $state('docker', str_repeat('b', 64)),
            'vmReplacement' => $state('vm', '12345678-1234-1234-1234-123456789abd')
        ];
        $GLOBALS['fixtureDockerTarget']['Name'] = '/renamed';
        $results['renamedDocker'] = $state('docker', $dockerId);
        echo json_encode($results);
    } elseif ($mode === 'native-order') {
        $prefsRoot = "$root/native";
        $saved = array_merge(['1', '01'], array_fill(0, 20, 'stale-folder'), ['late', 'true']);
        $ini = '';
        foreach ($saved as $slot => $name) $ini .= "$slot=\"$name\"\n";
        foreach (['dockerMan', 'dynamix.vm.manager'] as $dir) {
            mkdir("$prefsRoot/$dir", 0700, true);
            file_put_contents("$prefsRoot/$dir/userprefs.cfg", $ini);
        }
        $GLOBALS['fixtureOrderNames'] = ['01', '1', 'unranked-b', 'unranked-a', 'late', 'true'];
        $source = file_get_contents("$server/lib.runtime-info.php");
        $start = strpos($source, '    function readUnraidOrder(');
        $end = strpos($source, '    // The entries Unraid', $start);
        $source = str_replace(['"/boot/config/plugins"', '__DIR__'], [var_export($prefsRoot, true), var_export($server, true)],
            substr($source, $start, $end - $start));
        eval('namespace RuntimeOrderFixture;' . $source);
        echo json_encode([\RuntimeOrderFixture\readUnraidOrder('docker'), \RuntimeOrderFixture\readUnraidOrder('vm')]);
    } elseif ($mode === 'profiles') {
        $name = str_repeat(hex2bin('e4b8ad'), 27);
        $member = str_repeat(hex2bin('f09f9880'), 41);
        $profiles = fvplusNormalizeWebuiProfiles(array_fill(0, 12, ['name' => $name, 'containers' => [$member]]));
        writeRawFolderMap('vm', ['fixture' => ['name' => 'Fixture', 'settings' => ['webui_profiles' => $profiles]]]);
        $reloaded = readRawFolderMap('vm')['fixture']['settings']['webui_profiles'];
        echo json_encode(['profiles' => $profiles, 'reloaded' => $reloaded, 'stable' => $profiles === fvplusNormalizeWebuiProfiles($profiles)], JSON_THROW_ON_ERROR);
    }
}
