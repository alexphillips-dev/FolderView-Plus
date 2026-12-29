<?php

function fvplusRulePlanInputs(string $type, array $source, array $info, ?array $order): array {
    $rules = $source['rules'];
    $inputs = [$source['hashes'], fvplusRulesInputDigest($type, $source['folders'], $rules, $info)];
    if ($order !== null) {
        $byId = array_column($rules, null, 'id');
        if (!array_is_list($order) || count($order) !== count($rules) || count($byId) !== count($rules)) {
            throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
        }
        $rules = [];
        foreach ($order as $id) {
            if (!is_string($id) || !isset($byId[$id])) {
                throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
            }
            $rules[] = $byId[$id];
            unset($byId[$id]);
        }
        // Bind the draft to both the original priority and the complete proposed
        // permutation. This digest can never authorize manual assignments.
        $inputs[] = ['order' => $order];
    }
    return [$rules, hash('sha256', json_encode($inputs, JSON_THROW_ON_ERROR))];
}

function fvplusSaveRuleOrder(string $type, array $order, mixed $expectedRevision, mixed $expectedDigest, ?array $verifiedInventory = null): array {
    $type = ensureType($type);
    if (!is_scalar($expectedRevision) || !ctype_digit((string)$expectedRevision) || (int)$expectedRevision < 1) {
        throw new RuntimeException('Invalid expected configuration revision.');
    }
    if (!is_string($expectedDigest) || !preg_match('/^[a-f0-9]{64}$/D', $expectedDigest)) throw new RuntimeException('Invalid preview digest.');
    return withConfigMutationLock(static function () use ($type, $order, $expectedRevision, $expectedDigest, $verifiedInventory): array {
        $source = fvplusReadRulePreviewSource($type);
        $metadata = assertExpectedConfigRevision($type, 'prefs', $expectedRevision, readConfigMetadata($type, true, false));
        [$rules, $digest] = fvplusRulePlanInputs($type, $source, $verifiedInventory ?? fvplusReadRepairInventory($type), $order);
        if (!hash_equals($digest, $expectedDigest)) {
            throw new FVPlusConfigConflictException('The preview changed. Run the preview again before applying.');
        }
        $prefs = $source['prefs'];
        $changed = $rules !== $source['rules'];
        if ($changed) {
            fvplusValidateRuleChanges($type, $source['rules'], $rules);
            $prefs['autoRules'] = $rules;
            $prefs = writeTypePrefs($type, $prefs);
            $metadata = readConfigMetadata($type, false, false);
            if ($type === 'docker') {
                try { $sync = syncContainerOrder($type)['syncOutcome']; }
                catch (Throwable $error) { $sync = 'failed'; }
            }
            try {
                appendDiagnosticsHistoryEvent('prefs_update', $type, ['patchFieldCount' => 1, 'configChanged' => true,
                    'ruleCount' => count($rules), 'backupRequired' => false, 'backupCreated' => false], 'ok', 'server');
            } catch (Throwable $error) {
                // Optional diagnostics cannot invalidate a committed preference write.
            }
        }
        unset($metadata['prefsMutationReceipt']);
        return fvplusJsonTypeConfig(['prefs' => $prefs, 'metadata' => $metadata, 'configChanged' => $changed,
            'backup' => null, ... (isset($sync) ? ['dockerOrderSync' => $sync] : [])]);
    });
}

function fvplusRuleOrderRequest(string $type, array $request): array {
    $order = is_string($request['order'] ?? null) ? json_decode($request['order'], false, 3) : null;
    if (!is_array($order)) throw new RuntimeException('Correct invalid rules before saving.');
    if ($request['action'] === 'preview_order') return ['preview' => fvplusBuildRulePreview($type, order: $order)];
    return fvplusSaveRuleOrder($type, $order, $request['expectedRevision'] ?? null, $request['expectedRuleOrderDigest'] ?? null);
}
