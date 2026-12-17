<?php

// Lock order is lifecycle (shared), configuration (exclusive), then feature locks.
function fvplusAcquireBackupLifecycleLock(bool $forConfigMutation = false) {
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
    if (!@flock($lock, LOCK_SH | LOCK_NB)) return null;
    // Isolated CLI storage fixtures can bootstrap without installing a package.
    if ($forConfigMutation && ($testConfigDir ?? '') !== '') return $lock;
    // A request still running after removal must not recreate the config directory.
    $versionPath = "$configDir/version";
    clearstatcache(true, $versionPath);
    return trim((string)@file_get_contents($versionPath)) !== '' ? $lock : null;
}
