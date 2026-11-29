<?php

// Acquire the shared install lock before the common bootstrap can create config files.
function fvplusAcquireBackupLifecycleLock() {
    $configDir = '/boot/config/plugins/folderview.plus';
    $lockPath = '/run/folderview.plus-install.lock';
    if (PHP_SAPI === 'cli') {
        $testConfigDir = trim((string)getenv('FVPLUS_TEST_CONFIG_DIR'));
        if ($testConfigDir !== '') {
            $configDir = $testConfigDir;
            $lockPath = dirname($configDir) . '/install.lock';
        }
    }
    $lock = @fopen($lockPath, 'r') ?: @fopen($lockPath, 'a');
    if ($lock === false) return null;
    if (!@flock($lock, LOCK_SH | LOCK_NB)) {
        fclose($lock);
        return null;
    }
    $versionPath = "$configDir/version";
    clearstatcache(true, $versionPath);
    if (trim((string)@file_get_contents($versionPath)) === '') {
        fclose($lock);
        return null;
    }
    return $lock;
}
