<?php

// Stored assignments are what Apply moves. Live locations additionally reflect
// identity checks, native labels/regexes and the FolderView3 ownership policy.
function fvplusRuleOwnerLocations(array $folders, array $snapshot, bool $explain): array {
    $manual = $effective = $owners = [];
    foreach ($folders as $id => $folder) $owners[$id] = ['folderId' => (string)$id, 'folderName' => $folder['name']];
    foreach ($snapshot['byFolder'] as $id => $folder) {
        foreach ($folder['manualMembers'] as $name) $manual[$name][] = $owners[$id];
        if (!$explain) continue;
        $ancestors = [];
        for ($parent = $folder['parentId']; $parent !== '' && isset($owners[$parent]) && !isset($ancestors[$parent]);
            $parent = $folders[$parent]['parentId']) $ancestors[$parent] = $owners[$parent];
        $location = $owners[$id] + ['ancestors' => array_reverse(array_values($ancestors))];
        $explicit = array_fill_keys($snapshot['matchCache'][$id]['explicit'], true);
        $stored = array_fill_keys($folder['manualMembers'], true);
        foreach ($folder['liveMembers'] as $name) {
            $sources = $folder['reasonsByName'][$name];
            if ($sources === ['legacy']) {
                // The compatibility bucket combines every migrated source. Check
                // identity before attributing a same-name replacement to a manual link.
                $matchesManual ??= fvplusManualMemberMatcher($snapshot['type'], $snapshot['factsByName']);
                $label = $snapshot['type'] === 'docker'
                    ? getFolderLabelValueFromLabels(dockerInfoLabelsForName($snapshot['factsByName'], $name)) : '';
                $sources[] = isset($stored[$name]) && $matchesManual($folders[$id], $name)
                    ? 'manual' : ($label !== '' && $label === $owners[$id]['folderName'] ? 'label' : 'rule');
            } elseif (!isset($explicit[$name])) $sources = array_values(array_diff($sources, ['manual']));
            $effective[$name][] = $location + ['sources' => $sources];
        }
    }
    return [$manual, $effective, $owners];
}

function fvplusRuleMaintenance(string $type, array $folders, array $rules, array $issues, array $matches): array {
    $maintenance = $seen = $disabled = [];
    foreach ($rules as $index => $rule) {
        $label = str_starts_with($rule['kind'], 'label');
        $signature = serialize([$rule['effect'], $rule['effect'] === 'exclude' ? '' : $rule['folderId'], $rule['kind'],
            $label ? [$rule['labelKey'], $rule['labelValue']] : [$rule['pattern'], fvplusRuleUsesLegacyRegex($rule)]]);
        $maintenance[$index] = ['index' => $index, 'ruleId' => $rule['id'], 'matchCount' => 0, 'winCount' => 0,
            'flags' => $rule['enabled'] ? [] : ['disabled'], 'shadowedBy' => [], 'duplicateOf' => $seen[$signature] ?? null];
        if ($rule['enabled']) $seen[$signature] ??= $index;
        else $disabled[$index] = ['enabled' => true] + $rule;
    }
    // Surface repairs for disabled rules without making them eligible or blocking Apply.
    if ($disabled) $issues = array_merge($issues, fvplusCompileRuleSet($disabled, $type, $folders)['issues']);
    foreach ($issues as $issue) if (isset($issue['index'])) $maintenance[$issue['index']]['flags'][] = $issue['code'];
    foreach ($matches as $indices) {
        $winner = $indices[0];
        $maintenance[$winner]['winCount']++;
        foreach ($indices as $index) {
            $maintenance[$index]['matchCount']++;
            if ($index !== $winner) $maintenance[$index]['shadowedBy'][$winner] = $winner;
        }
    }
    foreach ($maintenance as &$entry) {
        sort($entry['shadowedBy'], SORT_NUMERIC);
        if (!$entry['flags'] && !$entry['winCount']) $entry['flags'][] = $entry['matchCount'] ? 'redundant' : 'zero-matches';
    }
    return $maintenance;
}

function fvplusRuleOutcome(array $decision, array $owners): array {
    $target = $decision['assignedRule']['folderId'] ?? '';
    return ['result' => $target !== '' ? 'assigned' : ($decision['blockedBy'] ? 'blocked' : 'unassigned'),
        'folderId' => $target, 'folderName' => $owners[$target]['folderName'] ?? '', 'ruleId' => $decision['matchedRule']['id'] ?? ''];
}

function fvplusReviewRuleDecisions(string $type, array $folders, array $rules, array $info, ?array $previous, bool $explain): array {
    $matches = $rows = $assignments = [];
    $record = static function (string $name, int $index) use (&$matches): void { $matches[$name][] = $index; };
    $snapshot = fvplusBuildMembershipSnapshot($type, $folders, $rules, $info, onMatch: $explain ? $record : null);
    [$manual, $effective, $owners] = fvplusRuleOwnerLocations($folders, $snapshot, $explain);
    if ($previous !== null) [, $priorLocations] = fvplusRuleOwnerLocations($folders, $previous, true);
    foreach ($snapshot['decisionsByName'] as $name => $decision) {
        $outcome = fvplusRuleOutcome($decision, $owners);
        $target = $outcome['folderId'];
        $current = $manual[$name] ?? [];
        $proposed = $target === '' ? $current : [$owners[$target]];
        $apply = $previous === null && $current !== $proposed;
        if ($apply) $assignments[$target][] = (string)$name;
        if (!$explain) continue;
        $change = $target === '' ? ($decision['blockedBy'] ? 'blocked' : 'unmatched')
            : (!$current ? 'new' : ($current === $proposed ? 'unchanged' : 'move'));
        $locations = $effective[$name] ?? [];
        $conflict = count($current) > 1 || count($locations) > 1;
        $details = [];
        foreach ($matches[$name] ?? [] as $position => $index) {
            $rule = $rules[$index];
            $excluded = $rule['effect'] === 'exclude';
            $folderId = $excluded ? '' : $rule['folderId'];
            if ($folderId !== $target) $conflict = true;
            $details[] = ['index' => $index, 'ruleId' => $rule['id'], 'kind' => $rule['kind'], 'effect' => $rule['effect'],
                'folderId' => $folderId, 'folderName' => $owners[$folderId]['folderName'] ?? '',
                'reason' => $position ? 'lower-priority' : ($excluded ? 'excluded' : 'winner')];
        }
        $row = $outcome + ['item' => (string)$name, 'matchedRule' => $decision['matchedRule'], 'apply' => $apply,
            'currentOwners' => $current, 'proposedOwners' => $proposed, 'effectiveOwners' => $locations,
            'change' => $change, 'conflict' => $conflict, 'matches' => $details];
        if ($previous !== null) {
            $before = fvplusRuleOutcome($previous['decisionsByName'][$name], $owners);
            $row['previous'] = $before + ['effectiveOwners' => $priorLocations[$name] ?? []];
            $row['orderChanged'] = $outcome !== $before || $locations !== $row['previous']['effectiveOwners'];
        }
        $rows[] = $row;
    }
    $groups = [];
    foreach ($assignments as $id => $items) $groups[] = ['folderId' => (string)$id, 'items' => $items];
    return ['rows' => $rows, 'assignments' => $groups, 'issues' => $snapshot['issues'],
        'maintenance' => $explain ? fvplusRuleMaintenance($type, $folders, $rules, $snapshot['issues'], $matches) : [],
        'ready' => $previous === null && !in_array('invalid-predicate', array_column($snapshot['issues'], 'code'), true)];
}
