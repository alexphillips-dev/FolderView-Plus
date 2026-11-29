<?php

function fvplusApplyDockerAutostartTargets(array $context, array $targets, bool $enabled, array &$evidence): int {
    $original = $context['autoStartContent'];
    if ($original === null) {
        $evidence['outcome'] = 'unavailable';
        throw new FVPlusConfigConflictException('Docker start order sync failed');
    }
    $changed = [];
    $reviewChanged = false;
    $ownership = $context['batchWaitOwnership'];
    foreach ($targets as $name => $target) {
        $wasEnabled = isset($context['autoStartMap'][$name]);
        if ($wasEnabled !== $enabled) $changed[$name] = true;
        if ($target['autostart'] !== null && $target['autostart'] !== $wasEnabled) $reviewChanged = true;
    }
    $next = $original;
    if ($changed !== []) {
        if ($reviewChanged) throw new FVPlusConfigConflictException('Docker start order sync failed');

        $priorPlan = buildDockerStartOrderPlan($context);
        $nextContext = $context;
        foreach ($changed as $name => $_) {
            if ($enabled) $nextContext['autoStartMap'][$name] = (string)$name;
            else unset($nextContext['autoStartMap'][$name]);
        }
        $plan = buildDockerStartOrderPlan($nextContext);
        $lines = fvplusUpdateDockerAutostartLines($context['autoStartLines'], $plan['autostartOrder'], $changed, $enabled);
        if ($plan['managed']) {
            $affected = dockerAutostartToggleWaitScope($changed, $priorPlan, $plan, $ownership);
            $reconciled = applyDockerStartOrderSequenceWaits($lines, $plan['sequence'], $ownership, $affected);
            $lines = $reconciled['lines'];
            $ownership = $reconciled['ownership'];
        }
        $next = implode('', $lines);
    }
    $failure = writeDockerStartOrderChanges($context, $next, $ownership);
    $changedCount = count($changed);
    completeDockerAutostartDiagnostics($evidence, $failure, $changedCount,
        $evidence['beforeEntryCount'] + ($enabled ? $changedCount : -$changedCount), $next !== $original);
    if ($failure !== null) {
        throw new FVPlusConfigConflictException('Docker start order sync failed');
    }
    return $changedCount;
}

function fvplusUpdateDockerAutostartLines(array $lines, array $order, array $changed, bool $enabled): array {
    $lineName = static fn(string $line): string => preg_split('/\s+/', trim($line), 2)[0] ?? '';
    if (!$enabled) {
        return array_filter($lines, static fn(string $line): bool => !isset($changed[$lineName($line)]));
    }
    // Insert each new record before its next existing neighbor without reordering the existing bytes.
    $nextName = '';
    $insertions = [];
    foreach (array_reverse($order) as $name) {
        if (isset($changed[$name])) $insertions[$nextName][] = $name . "\n";
        else $nextName = $name;
    }
    $result = [];
    foreach ($lines as $line) {
        $name = $lineName($line);
        if ($name !== '' && isset($insertions[$name])) {
            array_push($result, ...array_reverse($insertions[$name]));
            unset($insertions[$name]);
        }
        $result[] = $line;
    }
    if (isset($insertions[''])) {
        $last = array_key_last($result);
        if ($last !== null && !str_ends_with($result[$last], "\n")) $result[$last] .= "\n";
        array_push($result, ...array_reverse($insertions['']));
    }
    return $result;
}
