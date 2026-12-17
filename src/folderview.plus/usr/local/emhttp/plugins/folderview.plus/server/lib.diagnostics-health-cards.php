<?php
    function diagnosticsReadRuntimeReportInventory(array $types, array $configPaths = []): array {
        $runtime = diagnosticsReadRuntimeInventory($configPaths);
        $detailsByType = $templateDiscovery = [];
        foreach ($types as $type) {
            $detailsByType[$type] = [];
            if (($runtime['states'][$type] ?? '') !== 'ready') continue;
            try {
                $details = fvplusReadDockerHostValue(static function () use ($type, &$templateDiscovery): array {
                    return $type === 'docker' ? readInfo($type, $templateDiscovery) : readInfo($type);
                }, true);
                $expected = array_fill_keys($runtime['memberNames'][$type], true);
                if (count($expected) !== count($details) || array_diff_key($expected, $details)) fvplusRuntimeInventoryFailure();
                $detailsByType[$type] = $details;
            } catch (Throwable $error) {
                $runtime['states'][$type] = 'unavailable';
                if ($type === 'docker') $templateDiscovery = [];
            }
        }
        return $runtime + ['detailsByType' => $detailsByType, 'templateDiscovery' => $templateDiscovery];
    }

    function diagnosticsReadRuntimeInventory(array $configPaths = []): array {
        $states = $memberNames = [];
        foreach (['docker' => ['/boot/config/docker.cfg', 'DOCKER_ENABLED'], 'vm' => ['/boot/config/domain.cfg', 'SERVICE']] as $type => [$defaultPath, $key]) {
            $path = (string)($configPaths[$type] ?? $defaultPath);
            $config = @file_get_contents($path);
            $setting = is_string($config) && preg_match('/^\s*' . $key . '\s*=\s*["\']?([a-z]+)["\']?\s*$/mi', $config, $matches)
                ? strtolower($matches[1]) : '';
            $enabled = $setting === ($type === 'docker' ? 'yes' : 'enable');
            if ($setting === ($type === 'docker' ? 'no' : 'disable')) {
                $states[$type] = 'disabled';
                continue;
            }
            try {
                if ($type === 'docker' && class_exists('DockerClient')) {
                    $containers = fvplusReadRuntimeEntityList('docker', new DockerClient(), true);
                    $memberNames[$type] = array_map(static fn(array $container): string => ltrim($container['Names'][0], '/'), $containers);
                } elseif ($type === 'vm' && class_exists('Libvirt')) {
                    $memberNames[$type] = fvplusReadRuntimeEntityList('vm', new Libvirt(), true);
                }
            } catch (Throwable $error) {
                // Only a bounded state is included in diagnostics and support bundles.
            }
            $states[$type] = isset($memberNames[$type]) ? 'ready' : ($enabled ? 'unavailable' : 'unknown');
        }
        return ['states' => $states, 'memberNames' => $memberNames];
    }

    function diagnosticsBackupReadiness(array $typesData, ?int $now = null): array {
        $now = $now ?? time();
        $states = [];
        foreach (['docker', 'vm'] as $type) {
            $data = is_array($typesData[$type] ?? null) ? $typesData[$type] : [];
            $backup = is_array($data['lastBackup'] ?? null) ? $data['lastBackup'] : null;
            $schedule = is_array($data['backupSchedule'] ?? null) ? $data['backupSchedule'] : [];
            $created = $backup ? strtotime((string)($backup['createdAt'] ?? '')) : false;
            $ageHours = $created !== false && $created > 0 ? max(0, (int)floor(($now - $created) / 3600)) : null;
            $coverageAge = function_exists('backupScheduleCoverageAge') ? backupScheduleCoverageAge($schedule, $backup, $now, $ageHours) : $ageHours;
            $state = 'ready';
            if (($data['configurationAvailable'] ?? true) === false) {
                $state = 'unknown';
            } elseif ((int)($data['folderCount'] ?? 0) === 0) {
                $state = 'empty';
            } elseif ($backup === null) {
                $state = 'missing';
            } elseif ((int)($backup['count'] ?? 0) <= 0 || (int)($backup['size'] ?? 0) <= 0 || $ageHours === null) {
                $state = 'invalid';
            } elseif (($schedule['enabled'] ?? false) === true && $coverageAge > max(1, (int)($schedule['intervalHours'] ?? 24)) + 1) {
                $state = 'overdue';
            }
            $states[$type] = ['state' => $state, 'ageHours' => $ageHours, 'scheduled' => ($schedule['enabled'] ?? false) === true,
                'unchanged' => $coverageAge < $ageHours && ($schedule['skipReason'] ?? '') === 'unchanged-config'];
        }
        return $states;
    }

    function diagnosticsBuildBackupReadinessCard(array $typesData): array {
        $states = diagnosticsBackupReadiness($typesData);
        $warnings = count(array_filter($states, static fn(array $row): bool => in_array($row['state'], ['missing', 'invalid', 'overdue'], true)));
        $hasUnknown = in_array('unknown', array_column($states, 'state'), true);
        $hasReady = in_array('ready', array_column($states, 'state'), true);
        $status = $warnings > 0 ? 'warning' : ($hasReady && !$hasUnknown ? 'healthy' : 'info');
        return diagnosticsBuildSummaryCard('backup_readiness', 'Backup readiness', $status,
            $status === 'warning' ? 'Backups need attention.' : ($hasUnknown ? 'Backup coverage could not be verified.'
                : ($hasReady ? 'Backup snapshots are available.' : 'No folders to back up.')),
            'Check Docker and VM backup status.', ['count' => $warnings, 'states' => $states]);
    }

    function diagnosticsBuildRuntimeConnectivityCard(array $runtimeConnectivity): array {
        $states = [];
        foreach (['docker', 'vm'] as $type) {
            $state = (string)($runtimeConnectivity[$type] ?? 'unknown');
            $states[$type] = in_array($state, ['ready', 'unavailable', 'disabled', 'unknown'], true) ? $state : 'unknown';
        }
        $warnings = count(array_filter($states, static fn(string $state): bool => $state === 'unavailable'));
        $status = $warnings > 0 ? 'warning' : (in_array('unknown', $states, true) || in_array('disabled', $states, true) ? 'info' : 'healthy');
        return diagnosticsBuildSummaryCard('runtime_connectivity', 'Live runtime connectivity', $status,
            $status === 'warning' ? 'A runtime is unavailable.' : ($status === 'healthy' ? 'Runtime connection succeeded.' : 'Review Docker and VM runtime status.'),
            'Check Docker and VM runtime status.', ['count' => $warnings, 'states' => $states]);
    }

    function diagnosticsBuildSummaryOutcome(int $errorCount, int $warningCount, int $totalIssues, bool $hasInformationalCard): array {
        $status = diagnosticsSummaryStatusFromCounts($errorCount, $warningCount);
        if ($status === 'healthy' && $hasInformationalCard) {
            $status = 'info';
        }
        $headline = $totalIssues > 0
            ? sprintf('Detected %d issue(s) that may affect FolderView Plus.', $totalIssues)
            : ($warningCount > 0
                ? 'Plugin is healthy, but there are a few follow-up items.'
                : ($status === 'info' ? 'Some checks are informational.' : 'No major plugin health issues detected.'));
        $detail = $totalIssues > 0
            ? 'Start with the suggested fixes below. If the problem continues, copy the issue report or export a support bundle.'
            : ($warningCount > 0
                ? 'Review the warning cards below, then decide if any follow-up is needed.'
                : ($status === 'info' ? 'Review checks that are disabled or could not be verified.' : 'Use support exports only if you need to share diagnostics with someone else.'));
        return ['status' => $status, 'headline' => $headline, 'detail' => $detail];
    }
