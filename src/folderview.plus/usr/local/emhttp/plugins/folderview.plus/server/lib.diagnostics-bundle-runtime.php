<?php

function diagnosticsBuildSupportBundleRuntimeEntityDetails(string $type, array $stateSnapshot, array &$redactor): array {
    $details = is_array($stateSnapshot['entityDetails'] ?? null) ? $stateSnapshot['entityDetails'] : [];
    $entries = [];
    $fieldPath = 'runtimeState.' . $type . '.entityDetails.entries.*';
    $sanitized = ($redactor['mode'] ?? 'sanitized') !== 'full';
    $stateKinds = $type === 'vm' ? ['started', 'paused', 'stopped', 'unknown'] : ['started', 'paused', 'stopped'];
    foreach (array_values(is_array($details['entries'] ?? null) ? $details['entries'] : []) as $entry) {
        if (!is_array($entry)) {
            continue;
        }
        $name = (string)($entry['name'] ?? '');
        $manager = trim((string)($entry['manager'] ?? ''));
        if ($sanitized) $manager = diagnosticsSanitizedDockerManager($manager);
        $updated = array_key_exists('updated', $entry) && is_bool($entry['updated']) ? (bool)$entry['updated'] : null;
        $entries[] = [
            'name' => diagnosticsSupportBundleRedactScalar($redactor, $fieldPath . '.name', $name),
            'nameHash' => diagnosticsSupportBundleHashValue($redactor, $fieldPath . '.nameHash', $name),
            'state' => in_array((string)($entry['state'] ?? ''), $stateKinds, true)
                ? (string)$entry['state']
                : ($type === 'vm' ? 'unknown' : 'stopped'),
            'assigned' => (bool)($entry['assigned'] ?? false),
            'manager' => $manager !== '' ? $manager : null,
            'managed' => (bool)($entry['managed'] ?? false),
            'updated' => $updated,
            'updateState' => in_array((string)($entry['updateState'] ?? ''), ['available', 'upToDate', 'unknown'], true)
                ? (string)$entry['updateState']
                : 'unknown',
            'provenance' => [
                'managerSource' => in_array((string)($entry['provenance']['managerSource'] ?? ''), ['infoState', 'topLevelFallback', 'missing'], true)
                    ? (string)$entry['provenance']['managerSource']
                    : 'missing',
                'updateSource' => in_array((string)($entry['provenance']['updateSource'] ?? ''), ['infoState', 'topLevelFallback', 'missing'], true)
                    ? (string)$entry['provenance']['updateSource']
                    : 'missing'
            ],
            'renderExpectations' => [
                'statusToken' => in_array((string)($entry['renderExpectations']['statusToken'] ?? ''), ['compose', 'thirdParty', 'updateReady', 'upToDate', 'available', 'unknown'], true)
                    ? (string)$entry['renderExpectations']['statusToken']
                    : 'unknown',
                'action' => in_array((string)($entry['renderExpectations']['action'] ?? ''), ['none', 'applyUpdate', 'forceUpdate'], true)
                    ? (string)$entry['renderExpectations']['action']
                    : 'none',
                'actionRequiresAdvancedView' => array_key_exists('actionRequiresAdvancedView', (array)($entry['renderExpectations'] ?? []))
                    ? (bool)$entry['renderExpectations']['actionRequiresAdvancedView']
                    : ((string)($entry['renderExpectations']['action'] ?? '') === 'forceUpdate'),
                'forceUpdateEligible' => (bool)($entry['renderExpectations']['forceUpdateEligible'] ?? false)
            ]
        ];
    }
    if ((bool)($details['truncated'] ?? false)) {
        diagnosticsSupportBundleMarkRedaction($redactor, 'truncatedFields', 'runtimeState.' . $type . '.entityDetails.entries');
    }
    $managerCounts = is_array($stateSnapshot['managerCounts'] ?? null) ? $stateSnapshot['managerCounts'] : [];
    if ($sanitized) {
        $counts = [];
        foreach ($managerCounts as $label => $count) {
            $category = $label === 'unclassified' ? $label : diagnosticsSanitizedDockerManager((string)$label);
            if ($category === '') $category = 'unclassified';
            $counts[$category] = ($counts[$category] ?? 0) + max(0, (int)$count);
        }
        $managerCounts = $counts;
    }
    return [
        'total' => (int)($details['total'] ?? count($entries)),
        'maxEntries' => (int)($details['maxEntries'] ?? count($entries)),
        'truncated' => (bool)($details['truncated'] ?? false),
        'managerCounts' => $managerCounts,
        'entries' => $entries
    ];
}

function diagnosticsBuildSupportBundleRuntimeTypeSection(string $type, array $typeData, array &$redactor): array {
    $stateSnapshot = is_array($typeData['stateSnapshot'] ?? null) ? $typeData['stateSnapshot'] : [];
    if (empty($stateSnapshot) || ($stateSnapshot['available'] ?? true) === false || ($typeData['configurationAvailable'] ?? true) === false) {
        return ['configurationAvailable' => $typeData['configurationAvailable'] ?? true, 'runtimeSnapshotAvailable' => false, 'snapshotSource' => 'serverDiagnostics'];
    }
    $folders = [];
    foreach (array_values(is_array($stateSnapshot['folders'] ?? null) ? $stateSnapshot['folders'] : []) as $index => $folder) {
        if (!is_array($folder)) {
            continue;
        }
        $fieldPath = 'runtimeState.' . $type . '.folderHierarchySummary.folders.*';
        $folderId = (string)($folder['folderId'] ?? '');
        $parentId = (string)($folder['parentId'] ?? '');
        $folderName = (string)($folder['folderName'] ?? '');
        $memberItems = array_values(is_array($folder['members']['items'] ?? null) ? $folder['members']['items'] : []);
        $folder['folderId'] = diagnosticsSupportBundleRedactFolderIdValue($redactor, $type, $fieldPath . '.folderId', $folderId);
        $folder['parentId'] = diagnosticsSupportBundleRedactFolderIdValue($redactor, $type, $fieldPath . '.parentId', $parentId);
        $folder['folderName'] = diagnosticsSupportBundleRedactScalar($redactor, $fieldPath . '.folderName', $folderName);
        $folder['folderNameHash'] = diagnosticsSupportBundleHashValue($redactor, $fieldPath . '.folderNameHash', $folderName !== '' ? $folderName : $folderId);
        if (!isset($folder['members']) || !is_array($folder['members'])) {
            $folder['members'] = [];
        }
        $folder['settings'] = [
            'previewUpdate' => (bool)($folder['settings']['previewUpdate'] ?? false),
            'hideUpdateColumn' => (bool)($folder['settings']['hideUpdateColumn'] ?? false)
        ];
        if ($type === 'docker') {
            $managerTypes = array_map('strval', is_array($folder['renderExpectations']['managerTypes'] ?? null)
                ? $folder['renderExpectations']['managerTypes'] : []);
            if (($redactor['mode'] ?? 'sanitized') !== 'full') {
                $managerTypes = array_values(array_unique(array_map('diagnosticsSanitizedDockerManager', $managerTypes)));
            }
            $folder['renderExpectations'] = [
                'updateColumnVisible' => (bool)($folder['renderExpectations']['updateColumnVisible'] ?? false),
                'statusToken' => in_array((string)($folder['renderExpectations']['statusToken'] ?? ''), ['compose', 'composeAndThirdParty', 'thirdParty', 'updateReady', 'upToDate'], true)
                    ? (string)$folder['renderExpectations']['statusToken']
                    : 'upToDate',
                'action' => in_array((string)($folder['renderExpectations']['action'] ?? ''), ['none', 'applyUpdate', 'forceUpdate'], true)
                    ? (string)$folder['renderExpectations']['action']
                    : 'none',
                'actionRequiresAdvancedView' => array_key_exists('actionRequiresAdvancedView', (array)($folder['renderExpectations'] ?? []))
                    ? (bool)$folder['renderExpectations']['actionRequiresAdvancedView']
                    : in_array((string)($folder['renderExpectations']['action'] ?? ''), ['applyUpdate', 'forceUpdate'], true),
                'forceUpdateEligible' => (bool)($folder['renderExpectations']['forceUpdateEligible'] ?? false),
                'managerTypes' => array_values(array_filter($managerTypes, static function ($value): bool {
                    return trim($value) !== '';
                }))
            ];
        }
        if (($redactor['mode'] ?? FVPLUS_DIAGNOSTICS_DEFAULT_PRIVACY) === 'full') {
            $folder['members']['items'] = array_slice(array_map('strval', $memberItems), 0, 40);
        } else {
            $folder['members']['itemHashes'] = array_slice(array_values(array_map(
                static function ($name) use (&$redactor, $fieldPath): ?string {
                    return diagnosticsSupportBundleHashValue($redactor, $fieldPath . '.members.itemHashes.*', (string)$name);
                },
                $memberItems
            )), 0, 40);
            $folder['members']['items'] = [];
            diagnosticsSupportBundleMarkRedaction($redactor, 'omittedFields', $fieldPath . '.members.items');
        }
        $folders[$index] = $folder;
    }

    $foldersPath = (string)($typeData['folderPath'] ?? '');
    $prefsPath = (string)($typeData['prefsPath'] ?? '');

    return [
        'runtimeSnapshotAvailable' => true,
        'snapshotSource' => 'serverDiagnostics',
        'entitySummary' => [
            'total' => (int)($stateSnapshot['totalItems'] ?? 0),
            'assigned' => (int)($stateSnapshot['assignedItems'] ?? 0),
            'unassigned' => (int)($stateSnapshot['unassignedItems'] ?? 0),
            'states' => is_array($stateSnapshot['stateCounts'] ?? null) ? $stateSnapshot['stateCounts'] : []
        ],
        'folderHierarchySummary' => [
            'rootFolderCount' => (int)($stateSnapshot['rootFolderCount'] ?? 0),
            'nestedFolderCount' => (int)($stateSnapshot['nestedFolderCount'] ?? 0),
            'maxDepth' => (int)($stateSnapshot['maxDepth'] ?? 0),
            'folders' => $folders
        ],
        'entityDetails' => diagnosticsBuildSupportBundleRuntimeEntityDetails($type, $stateSnapshot, $redactor),
        'updateStateSummary' => is_array($stateSnapshot['updateCounts'] ?? null) ? $stateSnapshot['updateCounts'] : [],
        'preflight' => [
            'foldersPath' => diagnosticsSupportBundleRedactScalar($redactor, 'runtimeState.' . $type . '.preflight.foldersPath', $foldersPath, true),
            'foldersPathHash' => diagnosticsSupportBundleHashValue($redactor, 'runtimeState.' . $type . '.preflight.foldersPathHash', $foldersPath),
            'prefsPath' => diagnosticsSupportBundleRedactScalar($redactor, 'runtimeState.' . $type . '.preflight.prefsPath', $prefsPath, true),
            'prefsPathHash' => diagnosticsSupportBundleHashValue($redactor, 'runtimeState.' . $type . '.preflight.prefsPathHash', $prefsPath),
            'foldersExists' => (bool)($typeData['foldersExists'] ?? false),
            'prefsExists' => (bool)($typeData['prefsExists'] ?? false)
        ]
    ];
}

function diagnosticsBuildSupportBundleRuntimeStateSection(array $diagnostics, array &$redactor): array {
    $types = is_array($diagnostics['types'] ?? null) ? $diagnostics['types'] : [];
    $docker = is_array($types['docker'] ?? null) ? $types['docker'] : [];
    $discovery = is_array($docker['templateDiscovery'] ?? null) ? $docker['templateDiscovery'] : [];
    $lookup = $discovery['lookupStatus'] ?? null;
    $cache = $discovery['cacheStatus'] ?? null;
    $templateDiscovery = [
        'lookupStatus' => in_array($lookup, ['enumeration-failed', 'empty', 'index-failed', 'ready'], true) ? $lookup : 'not-run',
        'cacheStatus' => in_array($cache, ['hit', 'miss', 'rebuilt'], true) ? $cache : 'not-checked'
    ];
    foreach (['templateFileCount', 'indexedTemplateCount', 'eligibleContainerCount', 'matchedContainerCount'] as $key) {
        $count = $discovery[$key] ?? null;
        $templateDiscovery[$key] = is_int($count) && $count >= 0 ? $count : null;
    }
    $detectedConflicts = fvplus_detect_runtime_plugin_conflicts();
    return [
        'docker' => diagnosticsBuildSupportBundleRuntimeTypeSection('docker', $docker, $redactor) + ['templateDiscovery' => $templateDiscovery],
        'vm' => diagnosticsBuildSupportBundleRuntimeTypeSection('vm', is_array($types['vm'] ?? null) ? $types['vm'] : [], $redactor),
        'conflicts' => [
            'runtimeSafeMode' => count($detectedConflicts) > 0,
            'detected' => $detectedConflicts
        ]
    ];
}
