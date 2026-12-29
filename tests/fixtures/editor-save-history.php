<?php
// Run the actual endpoint under CLI with an optional FastCGI response boundary.
$mode = $argv[3];
$finished = [];
if ($mode !== 'inline') {
    session_save_path($argv[2]);
    session_start();
    function fastcgi_finish_request(): bool {
        global $finished, $mode;
        $type = $_POST['type'];
        $finished[] = [
            'response' => json_decode(ob_get_contents(), true, 512, JSON_THROW_ON_ERROR),
            'sessionClosed' => session_status() !== PHP_SESSION_ACTIVE,
            'locked' => is_resource($GLOBALS['fvplus_config_mutation_lock_handle'] ?? null),
            'journal' => file_exists(fvplusConfigJournalPath()),
            'folders' => readJsonObjectFile(getFolderFilePath($type)),
            'metadata' => readJsonObjectFile(getConfigMetadataPath($type)),
            'events' => readJsonObjectFile(diagnosticsHistoryPath()) ?? []
        ];
        if ($mode === 'history-error') {
            putenv('FVPLUS_STORAGE_FAILURE_INJECTION=1');
            putenv('FVPLUS_STORAGE_FAILURE_STAGE=temp-write');
        }
        if ($mode === 'finish-error') throw new RuntimeException('Fixture FastCGI error');
        return $mode !== 'finish-false';
    }
}
ob_start();
require __DIR__ . '/config-only-bootstrap.php';
$result = json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR);
echo json_encode($result + ['finished' => $finished,
    'locked' => is_resource($GLOBALS['fvplus_config_mutation_lock_handle'] ?? null)
], JSON_THROW_ON_ERROR);
