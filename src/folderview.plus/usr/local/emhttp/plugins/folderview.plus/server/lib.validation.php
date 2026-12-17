<?php

const FVPLUS_MAX_FOLDER_ACTIONS = 200;

function fvplus_assert_folder_actions($actions, string $context): void {
    $settings = $context === 'folder settings';
    if (!is_array($actions)) {
        throw new RuntimeException($settings ? 'Invalid folder settings payload: actions must be an array.'
            : 'Invalid folder payload: actions must be an array.');
    }
    if (count($actions) > FVPLUS_MAX_FOLDER_ACTIONS) {
        throw new RuntimeException($settings ? 'Invalid folder settings payload: actions exceed maximum item count.'
            : 'Invalid folder payload: actions exceed maximum item count.');
    }
    foreach ($actions as $action) {
        if (!is_array($action)) {
            throw new RuntimeException($settings ? 'Invalid folder settings payload: each action must be an object.'
                : 'Invalid folder payload: each action must be an object.');
        }
    }
}

if (!function_exists('fvplus_validation_is_scalarish')) {
    function fvplus_validation_is_scalarish($value): bool {
        return is_string($value) || is_int($value) || is_float($value) || is_bool($value) || $value === null;
    }
}

if (!function_exists('fvplus_validation_assert_list_of_scalarish')) {
    function fvplus_validation_assert_list_of_scalarish($value, string $path, int $maxItems = 5000): void {
        if (!is_array($value)) {
            throw new RuntimeException("Invalid payload: '$path' must be an array.");
        }
        $count = 0;
        foreach ($value as $item) {
            $count += 1;
            if ($count > $maxItems) {
                throw new RuntimeException("Invalid payload: '$path' exceeds maximum item count.");
            }
            if (!fvplus_validation_is_scalarish($item)) {
                throw new RuntimeException("Invalid payload: '$path' entries must be scalar values.");
            }
        }
    }
}

    function validatePublicEnvironmentSnapshotPayload(array $payload): array {
        if (($payload['kind'] ?? null) !== FVPLUS_ENVIRONMENT_SNAPSHOT_KIND
            || ($payload['schemaVersion'] ?? null) !== FVPLUS_ENVIRONMENT_SNAPSHOT_SCHEMA_VERSION) {
            throw new RuntimeException('Environment snapshot format or schema version is unsupported.');
        }
        if (!is_array($payload['types'] ?? null) || !is_array($payload['themeWorkspace'] ?? null)) {
            throw new RuntimeException('Environment snapshot is missing required sections.');
        }
        foreach (FVPLUS_ALLOWED_TYPES as $type) {
            $entry = $payload['types'][$type] ?? null;
            if (!is_array($entry) || !is_array($entry['folders'] ?? null) || !is_array($entry['prefs'] ?? null)) {
                throw new RuntimeException('Environment snapshot is missing required type data.');
            }
            fvplusAssertSnapshotFolderMap($entry['folders'], 'Environment snapshot contains invalid folder data.');
        }
        return normalizeEnvironmentSnapshotPayload($payload);
    }

function fvplusDecodeLegacyMemberMaps(array $folder): ?array {
    // Decode name-keyed maps before generic nested object key limits are applied.
    foreach (['containers', 'hiddenPreviewMembers', 'hidden_preview', 'member_identities'] as $field) {
        $map = $folder[$field] ?? null;
        if (!is_array($map) || array_is_list($map)) continue;
        if (count($map) > folderNormalizationCollectionLimit($field)) return null;
        $identity = $field === 'member_identities';
        $limit = $identity ? folderNormalizationKeyLimit($field) : FVPLUS_MAX_FOLDER_STRING_BYTES;
        $names = [];
        foreach ($map as $name => $_) {
            $name = trim((string)$name);
            if ($name === '' || strlen($name) > $limit || isset($names[$name])) return null;
            $names[$name] = $name;
        }
        if (!$identity) $folder[$field] = array_values($names);
    }
    return $folder;
}

function fvplusAssertSnapshotFolderMap(array $folders, string $invalidFolder, ?string $invalidMembership = null): void {
    $ids = [];
    foreach ($folders as $id => $folder) {
        $safeId = normalizeFolderIdValue($id);
        if ($safeId === '' || isset($ids[$safeId]) || !is_array($folder)) {
            throw new RuntimeException($invalidFolder);
        }
        $ids[$safeId] = true;
        if (isset($folder['actions'])) fvplus_assert_folder_actions($folder['actions'], 'folder');
        if (fvplusDecodeLegacyMemberMaps($folder) === null) throw new RuntimeException($invalidMembership ?? $invalidFolder);
        foreach (['containers', 'hiddenPreviewMembers', 'hidden_preview'] as $key) {
            if (!isset($folder[$key])) continue;
            $members = $folder[$key];
            // Historical name-keyed maps use their keys even when their values are objects.
            if (!is_array($members) || (array_is_list($members)
                && array_filter($members, static fn($member): bool => !fvplus_validation_is_scalarish($member)))) {
                throw new RuntimeException($invalidMembership ?? $invalidFolder);
            }
        }
    }
}


if (!function_exists('fvplus_validation_assert_assoc_map')) {
    function fvplus_validation_assert_assoc_map($value, string $path, int $maxItems = 5000): void {
        if (!is_array($value)) {
            throw new RuntimeException("Invalid payload: '$path' must be an object/map.");
        }
        $count = 0;
        foreach ($value as $key => $entry) {
            $count += 1;
            if ($count > $maxItems) {
                throw new RuntimeException("Invalid payload: '$path' exceeds maximum item count.");
            }
            if (!is_string($key) && !is_int($key)) {
                throw new RuntimeException("Invalid payload: '$path' keys must be string-like.");
            }
            if (!fvplus_validation_is_scalarish($entry)) {
                throw new RuntimeException("Invalid payload: '$path' values must be scalar-like.");
            }
        }
    }
}

if (!function_exists('fvplus_assert_folder_payload_shape')) {
    function fvplus_assert_folder_payload_shape(array $payload): void {
        if (array_key_exists('name', $payload) && !fvplus_validation_is_scalarish($payload['name'])) {
            throw new RuntimeException('Invalid folder payload: name must be a scalar value.');
        }
        if (array_key_exists('icon', $payload) && !fvplus_validation_is_scalarish($payload['icon'])) {
            throw new RuntimeException('Invalid folder payload: icon must be a scalar value.');
        }
        if (array_key_exists('regex', $payload) && !fvplus_validation_is_scalarish($payload['regex'])) {
            throw new RuntimeException('Invalid folder payload: regex must be a scalar value.');
        }
        if (array_key_exists('parentId', $payload) && !fvplus_validation_is_scalarish($payload['parentId'])) {
            throw new RuntimeException('Invalid folder payload: parentId must be a scalar value.');
        }
        if (array_key_exists('containers', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['containers'], 'containers', 5000);
        }
        if (array_key_exists('hiddenPreviewMembers', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['hiddenPreviewMembers'], 'hiddenPreviewMembers', 5000);
        }
        if (array_key_exists('hidden_preview', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['hidden_preview'], 'hidden_preview', 5000);
        }
        if (array_key_exists('memberIdentities', $payload) && !is_array($payload['memberIdentities'])) {
            throw new RuntimeException('Invalid folder payload: memberIdentities must be an object.');
        }
        if (array_key_exists('settings', $payload) && !is_array($payload['settings'])) {
            throw new RuntimeException('Invalid folder payload: settings must be an object.');
        }
        if (array_key_exists('actions', $payload)) {
            fvplus_assert_folder_actions($payload['actions'], 'folder');
        }
    }
}

if (!function_exists('fvplus_assert_folder_settings_payload_shape')) {
    function fvplus_assert_folder_settings_payload_shape(array $payload): void {
        $allowedKeys = ['icon', 'settings', 'actions'];
        foreach ($payload as $key => $_value) {
            if (!in_array((string)$key, $allowedKeys, true)) {
                throw new RuntimeException("Invalid folder settings payload: '$key' is not allowed.");
            }
        }
        if (array_key_exists('icon', $payload) && !fvplus_validation_is_scalarish($payload['icon'])) {
            throw new RuntimeException('Invalid folder settings payload: icon must be a scalar value.');
        }
        if (array_key_exists('settings', $payload) && !is_array($payload['settings'])) {
            throw new RuntimeException('Invalid folder settings payload: settings must be an object.');
        }
        if (array_key_exists('actions', $payload)) {
            fvplus_assert_folder_actions($payload['actions'], 'folder settings');
        }
    }
}

if (!function_exists('fvplus_assert_prefs_payload_shape')) {
    function fvplus_assert_prefs_payload_shape(array $payload): void {
        // Associative JSON decoding represents both {} and [] as an empty PHP array.
        if ($payload !== [] && array_is_list($payload)) {
            throw new RuntimeException('Invalid prefs payload: expected JSON object.');
        }
        $scalarKeys = [
            'sortMode',
            'hideEmptyFolders',
            'groupUnassignedItems',
            'appColumnWidth',
            'dockerRowPlacement',
            'setupWizardCompleted',
            'settingsMode',
            'runtimePrefsSchema',
            'liveRefreshEnabled',
            'liveRefreshSeconds',
            'performanceProfile',
            'performanceMode',
            'lazyPreviewEnabled',
            'lazyPreviewThreshold'
        ];
        foreach ($scalarKeys as $key) {
            if (array_key_exists($key, $payload) && !fvplus_validation_is_scalarish($payload[$key])) {
                throw new RuntimeException("Invalid prefs payload: '$key' must be a scalar value.");
            }
        }

        if (array_key_exists('manualOrder', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['manualOrder'], 'manualOrder', 10000);
        }
        if (array_key_exists('pinnedFolderIds', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['pinnedFolderIds'], 'pinnedFolderIds', 10000);
        }
        if (array_key_exists('hiddenFolderIds', $payload)) {
            fvplus_validation_assert_list_of_scalarish($payload['hiddenFolderIds'], 'hiddenFolderIds', 10000);
        }
        if (array_key_exists('expandedFolderState', $payload)) {
            fvplus_validation_assert_assoc_map($payload['expandedFolderState'], 'expandedFolderState', 20000);
        }

        if (array_key_exists('folderGroups', $payload)) {
            if (!is_array($payload['folderGroups']) || count($payload['folderGroups']) > 30) {
                throw new RuntimeException("Invalid prefs payload: 'folderGroups' must contain at most 30 groups.");
            }
            foreach ($payload['folderGroups'] as $group) {
                if (!is_array($group) || !is_array($group['folders'] ?? null) || count($group['folders']) > 50) {
                    throw new RuntimeException('Invalid prefs payload: each folder group must contain at most 50 folders.');
                }
                foreach ($group['folders'] as $folder) {
                    if (!is_array($folder)) throw new RuntimeException('Invalid prefs payload: each group folder must be an object.');
                }
            }
            normalizeTypeFolderGroups($payload['folderGroups'], true);
        }

        $objectKeys = ['badges', 'dashboard', 'health', 'status', 'backupSchedule', 'dockerStartOrder', 'importPresets', 'pageTitle', 'settingsTable', 'folderDefaults'];
        if (isset($payload['folderDefaults']['profile']['actions'])) {
            fvplus_assert_folder_actions($payload['folderDefaults']['profile']['actions'], 'folder settings');
        }
        foreach ($objectKeys as $key) {
            if (array_key_exists($key, $payload) && (!is_array($payload[$key])
                || ($payload[$key] !== [] && array_is_list($payload[$key])))) {
                throw new RuntimeException("Invalid prefs payload: '$key' must be an object.");
            }
        }

        if (isset($payload['pageTitle'])) {
            foreach ($payload['pageTitle'] as $value) {
                if (!is_scalar($value) && $value !== null) throw new RuntimeException('Invalid page title preference value.');
            }
        }

        if (array_key_exists('autoRules', $payload)) {
            if (!is_array($payload['autoRules'])) {
                throw new RuntimeException("Invalid prefs payload: 'autoRules' must be an array.");
            }
            $ruleCount = 0;
            foreach ($payload['autoRules'] as $rule) {
                $ruleCount += 1;
                if ($ruleCount > 2000) {
                    throw new RuntimeException("Invalid prefs payload: 'autoRules' exceeds maximum item count.");
                }
                if (!is_array($rule)) {
                    throw new RuntimeException("Invalid prefs payload: each auto rule must be an object.");
                }
            }
        }

        if (array_key_exists('importPresets', $payload) && is_array($payload['importPresets'])) {
            $presets = $payload['importPresets'];
            if (array_key_exists('defaultId', $presets) && !fvplus_validation_is_scalarish($presets['defaultId'])) {
                throw new RuntimeException("Invalid prefs payload: 'importPresets.defaultId' must be a scalar value.");
            }
            if (array_key_exists('custom', $presets)) {
                if (!is_array($presets['custom'])) {
                    throw new RuntimeException("Invalid prefs payload: 'importPresets.custom' must be an array.");
                }
                foreach ($presets['custom'] as $row) {
                    if (!is_array($row)) {
                        throw new RuntimeException("Invalid prefs payload: each custom import preset must be an object.");
                    }
                }
            }
        }

        if (array_key_exists('dockerStartOrder', $payload) && is_array($payload['dockerStartOrder'])) {
            $plan = $payload['dockerStartOrder'];
            if (array_key_exists('batches', $plan)) {
                if (!is_array($plan['batches'])) {
                    throw new RuntimeException("Invalid prefs payload: 'dockerStartOrder.batches' must be an array.");
                }
                $batchCount = 0;
                foreach ($plan['batches'] as $batch) {
                    $batchCount += 1;
                    if ($batchCount > 100) {
                        throw new RuntimeException("Invalid prefs payload: 'dockerStartOrder.batches' exceeds maximum item count.");
                    }
                    if (!is_array($batch)) {
                        throw new RuntimeException("Invalid prefs payload: each Docker start-order batch must be an object.");
                    }
                    if (array_key_exists('items', $batch)) {
                        if (!is_array($batch['items'])) {
                            throw new RuntimeException("Invalid prefs payload: 'dockerStartOrder.batches.items' must be an array.");
                        }
                        foreach ($batch['items'] as $item) {
                            if (!is_array($item)) {
                                throw new RuntimeException("Invalid prefs payload: each Docker start-order item must be an object.");
                            }
                        }
                    }
                }
            }
        }
    }
}
