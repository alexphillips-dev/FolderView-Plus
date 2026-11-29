<?php
function fvplusReadDockerAutostartSnapshot(array $containerNames): array {
    $path = fvplusEnvironmentDockerAutostartPath();
    try {
        $native = fvplusTransactionCaptureFile($path);
        $content = $native['content'];
        $exists = $native['exists'];
    } catch (Throwable $error) {
        $content = null;
        $exists = null;
    }
    $lines = is_string($content) ? preg_split('/(?<=\n)/', $content, -1, PREG_SPLIT_NO_EMPTY) : [];
    $knownNames = array_fill_keys($containerNames, true);
    $records = [];
    $unverifiedNames = [];
    foreach ($lines as $line) {
        $name = preg_split('/\s+/', trim($line), 2)[0] ?? '';
        if ($name === '') continue;
        if (isset($knownNames[$name])) {
            $records[$name] ??= trim($line);
        } else {
            $unverifiedNames[$name] = true;
        }
    }
    return [
        'autoStartFile' => $path,
        'autoStartFileExists' => $exists,
        'autoStartState' => match (true) {
            $content === null => 'unreadable',
            !$exists => 'missing',
            $records === [] && $unverifiedNames === [] => 'empty',
            default => 'ready'
        },
        'autoStartContent' => $content,
        'autoStartLines' => $lines,
        'autoStartMap' => $records,
        'staleAutostart' => array_map('strval', array_keys($unverifiedNames))
    ];
}

function fvplusTryDockerNativeAutostartLock(string $nativePath) {
    // Native writers share this stable sidecar across atomic replacements.
    $lockPath = $nativePath . '.lock';
    fvplusAssertDurableWriteTarget($lockPath);
    if (file_exists($lockPath) && !is_file($lockPath)) return null;
    $lock = @fopen($lockPath, 'c+b');
    if (!is_resource($lock)) return null;
    if (@flock($lock, LOCK_EX | LOCK_NB)) return $lock;
    fclose($lock);
    return null;
}
