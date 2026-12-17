<?php
$server = $argv[1]; $root = $argv[2];
$_SERVER['DOCUMENT_ROOT'] = "$root/host";
$request = json_decode(file_get_contents($argv[3] ?? "$root/request.json"), true, 512, JSON_THROW_ON_ERROR);
if (empty($request['noAuthority'])) $_SERVER['HTTP_HOST'] = 'fixture.test';
if (($request['runtimeMode'] ?? 'copy') === 'copy') {
    @mkdir("$root/source/images/custom", 0770, true);
    $unmanaged = !empty($request['runtimeMetadata']) ? '!fixture-unmanaged.txt' : 'fixture-unmanaged.txt';
    file_put_contents("$root/source/images/custom/$unmanaged", 'keep');
}
require "$server/lib.php";
require "$server/lib.custom-icon-endpoint-foundation.php";
require "$server/lib.custom-icon-validation.php";
require $request['originalActions'] ?? "$server/lib.custom-icon-actions.php";
if (!empty($request['waitStart'])) {
    file_put_contents("$root/" . $request['ready'], 'ready');
    $deadline = microtime(true) + 15;
    while (!file_exists("$root/" . $request['waitStart'])) {
        if (microtime(true) > $deadline) throw new RuntimeException('Fixture start timeout');
        usleep(10000);
    }
}

function iconFixtureState(string $root): array {
    $result = [];
    foreach (["$root/config", "$root/source/images/custom"] as $base) {
        $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS));
        foreach ($iterator as $entry) {
            if (!$entry->isFile() || strpos($entry->getFilename(), '.lock') !== false) continue;
            $path = $entry->getPathname();
            $result[str_replace('\\', '/', substr($path, strlen($root) + 1))] = [base64_encode(file_get_contents($path)), fileperms($path) & 0777];
        }
    }
    ksort($result); return $result;
}

if (empty($request['skipSeed'])) {
    $customDir = customIconDirPath();
    @mkdir($customDir, 0770, true);
    @mkdir("$root/source/images/custom", 0770, true);
    file_put_contents("$customDir/before.png", base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j+X8AAAAASUVORK5CYII='));
    chmod("$customDir/before.png", 0640);
    if (!empty($request['collision'])) file_put_contents("$customDir/after.png", 'collision');
    foreach (['docker', 'vm'] as $type) {
        $folders = $request['kind'] === 'folder' && (($request['type'] ?? 'docker') === $type || !empty($request['bothRepairTypes']))
            ? ['fixture' => ['name' => 'Fixture folder', 'icon' => $request['reference'], 'containers' => []]] : [];
        writeRawFolderMap($type, $folders);
        $prefs = defaultTypePrefs();
        if (!empty($request['retainPriorArchives'])) $prefs['backupSchedule']['retention'] = 1;
        if (($request['type'] ?? 'docker') === $type && ($request['kind'] ?? '') === 'defaults') {
            $prefs['folderDefaults']['profile']['icon'] = $request['reference'];
        }
        if (($request['type'] ?? 'docker') === $type && ($request['kind'] ?? '') === 'group') {
            $prefs['folderGroups'] = [['id' => 'custom:fixture', 'name' => 'Fixture group', 'folders' => [['name' => 'Future folder', 'icon' => $request['reference']]]]];
        }
        writeTypePrefs($type, $prefs);
        if (($request['type'] ?? 'docker') === $type && ($request['kind'] ?? '') === 'group') {
            // Preserve legacy persisted aliases that current normalization would replace.
            $raw = readJsonObjectFile(getTypePrefsPath($type));
            $raw['folderGroups'][0]['folders'][0]['icon'] = $request['reference'];
            writeJsonObjectWithLastGood(getTypePrefsPath($type), $raw);
        }
        if (($request['type'] ?? 'docker') === $type && ($request['kind'] ?? '') === 'template') {
            writeFolderTemplates($type, [['id' => 'fixture-template', 'name' => 'Fixture template', 'icon' => $request['reference']]]);
        }
    }
    syncCustomIconMetadataIndex($customDir);
    syncCustomIconPublicRuntime();
    if (!empty($request['runtimeMetadata'])) {
        copy(customIconMetadataPath(), fvplusCustomIconRuntimeDirPath() . '/.metadata.json');
    }
}
if (!empty($request['seedOnly'])) { echo json_encode(['seeded' => true]); exit; }
if (!empty($request['holdSave'])) {
    withConfigMutationLock(static function () use ($root): void {
        file_put_contents("$root/save-locked", 'ready');
        $deadline = microtime(true) + 15;
        while (!file_exists("$root/release-save")) {
            if (microtime(true) > $deadline) throw new RuntimeException('Fixture release timeout');
            usleep(10000);
        }
        writeRawFolderMap('docker', ['concurrent' => ['name' => 'Concurrent folder', 'icon' => '/plugins/folderview.plus/images/custom/before.png', 'containers' => []]]);
    });
    echo json_encode(['saved' => true]); exit;
}
if (!empty($request['corrupt'])) file_put_contents(getTypePrefsPath('vm'), '{broken');
