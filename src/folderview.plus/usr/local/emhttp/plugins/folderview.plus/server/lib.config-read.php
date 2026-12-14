<?php

function fvplusReadVerifiedConfigPayload(string $path, callable $validate): array {
    $unavailable = false;
    foreach ([$path, getLastGoodJsonPath($path)] as $index => $candidate) {
        try {
            $file = fvplusTransactionCaptureFile($candidate);
        } catch (Throwable $error) {
            $unavailable = true;
            continue;
        }
        if (!$file['exists']) continue;
        $unavailable = true;
        $value = json_decode($file['content'], true);
        if (is_array($value) && $validate($value)) return [$value, $index !== 0];
    }
    if ($unavailable) {
        throw new FVPlusConfigUnavailableException('Unable to refresh the current folder configuration.');
    }
    return [null, false];
}
