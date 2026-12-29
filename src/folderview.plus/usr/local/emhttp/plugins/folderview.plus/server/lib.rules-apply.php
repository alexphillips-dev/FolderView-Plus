<?php
require_once __DIR__ . '/lib.rules-review.php';
require_once __DIR__ . '/lib.rules-order.php';

// Stateful boundary: previews never migrate, repair, back up or write configuration.
function fvplusReadRulePreviewSource(string $type): array {
    $type = ensureType($type);
    $values = []; $hashes = [];
    foreach (['folders' => getFolderFilePath($type), 'prefs' => getTypePrefsPath($type), 'metadata' => getConfigMetadataPath($type)] as $key => $path) {
        $raw = is_file($path) ? @file_get_contents($path) : null;
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        if (($key !== 'metadata' || $raw !== null) && !is_array($decoded)) {
            throw new RuntimeException('Configuration is unavailable. Reload Settings before previewing rules.');
        }
        $values[$key] = $decoded ?? [];
        $hashes[$key] = is_string($raw) ? hash('sha256', $raw) : '';
    }
    foreach ($values['prefs']['autoRules'] ?? [] as $rule) {
        if (!is_array($rule) || trim((string)($rule['id'] ?? '')) === '') {
            throw new RuntimeException('Configuration is unavailable. Reload Settings before previewing rules.');
        }
    }
    $folders = normalizeFolderMapPayload($values['folders'], false);
    $prefs = normalizeTypePrefs($values['prefs']);
    if (jsonObjectsDiffer($folders, $values['folders']) || jsonObjectsDiffer($prefs, $values['prefs'])) {
        throw new RuntimeException('Configuration is unavailable. Reload Settings before previewing rules.');
    }
    // Match the runtime's definition order without syncing or rewriting stored preferences.
    $ordered = reorderFolderMapByPrefs($type, normalizeFolderParentLinks($folders), $prefs);
    return ['folders' => $ordered, 'rules' => $prefs['autoRules'], 'prefs' => $prefs,
        'prefsRevision' => normalizeConfigMetadata($values['metadata'], $type)['prefsRevision'], 'hashes' => $hashes];
}

function fvplusBuildRulePreview(string $type, ?array $verifiedInventory = null, ?array $order = null, bool $explain = true): array {
    $type = ensureType($type);
    $source = fvplusReadRulePreviewSource($type);
    $info = $verifiedInventory ?? fvplusReadRepairInventory($type);
    [$rules, $digest] = fvplusRulePlanInputs($type, $source, $info, $order);
    $previous = $order === null ? null : fvplusBuildMembershipSnapshot($type, $source['folders'], $source['rules'], $info);
    $review = fvplusReviewRuleDecisions($type, $source['folders'], $rules, $info, $previous, $explain);
    return $review + ['currentOrder' => array_column($source['rules'], 'id'), 'order' => array_column($rules, 'id'),
        'prefsRevision' => $source['prefsRevision'], ($order === null ? 'digest' : 'orderDigest') => $digest];
}

function fvplusApplyRulePreview(string $type, string $expectedDigest, ?array $verifiedInventory = null): array {
    $type = ensureType($type);
    if (!preg_match('/^[a-f0-9]{64}$/', $expectedDigest)) throw new RuntimeException('Invalid preview digest.');
    return withConfigMutationLock(static function () use ($type, $expectedDigest, $verifiedInventory): array {
        $info = $verifiedInventory ?? fvplusReadRepairInventory($type);
        $preview = fvplusBuildRulePreview($type, $info, explain: false);
        if (!hash_equals($expectedDigest, $preview['digest'])) throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
        if (!$preview['ready']) throw new RuntimeException('Correct invalid rules before applying the preview.');
        if (!$preview['assignments']) return ['assignedCount' => 0, 'results' => [], 'backup' => null];
        return bulkAssignItemsToFolders($type, $preview['assignments'], $info, safetyBackupReason: 'before-rule-preview-assign');
    });
}

function fvplusValidateRuleChanges(string $type, array $current, array $next): void {
    if ($current === $next) return;
    $changed = []; $remaining = array_map(static function ($rule) { if (is_array($rule)) ksort($rule); return $rule; }, $current);
    foreach ($next as $rule) {
        $comparison = $rule; if (is_array($comparison)) ksort($comparison);
        $index = array_search($comparison, $remaining, true);
        if ($index !== false) { unset($remaining[$index]); continue; }
        if (!is_array($rule) || !in_array($rule['effect'] ?? 'include', FVPLUS_RULE_EFFECTS, true)) throw new RuntimeException('Correct invalid rules before saving.');
        foreach (['id', 'folderId', 'effect', 'kind', 'pattern', 'labelKey', 'labelValue', 'source', 'regexMode'] as $key) {
            if (array_key_exists($key, $rule) && !is_string($rule[$key])) throw new RuntimeException('Correct invalid rules before saving.');
        }
        if (array_key_exists('regexMode', $rule) && !fvplusRuleUsesLegacyRegex($rule)) throw new RuntimeException('Correct invalid rules before saving.');
        if (!is_string($rule['id'] ?? null) || trim($rule['id']) === '' || (array_key_exists('enabled', $rule) && !is_bool($rule['enabled']))) throw new RuntimeException('Correct invalid rules before saving.');
        $sameId = array_filter($next, static fn($entry): bool => is_array($entry) && ($entry['id'] ?? null) === $rule['id']);
        if (count($sameId) > 1) throw new RuntimeException('Correct invalid rules before saving.');
        $changed[] = $rule;
    }
    $compiled = fvplusCompileRuleSet($changed, $type, readRawFolderMap($type));
    if ($compiled['issues']) throw new RuntimeException('Correct invalid rules before saving.');
}

function fvplusValidateRulePredicateRequest(array $request): bool {
    $type = ensureType((string)($request['type'] ?? ''));
    $kind = $request['kind'] ?? null;
    $pattern = $request['pattern'] ?? null;
    $mode = $request['regexMode'] ?? '';
    if (!is_string($kind) || !is_string($pattern) || strlen($pattern) > 65536
        || !in_array($mode, ['', 'legacy', 'legacy-folder'], true)
        || ($mode !== '' && $kind !== 'name_regex')) {
        return false;
    }
    if ($mode === 'legacy-folder') return fvplusLegacyFolderRegexIsValid($pattern);
    return fvplusCompileRuleSet([['kind' => $kind, 'pattern' => $pattern, 'regexMode' => $mode]], $type)['issues'] === [];
}
