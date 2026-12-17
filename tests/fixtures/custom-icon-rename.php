<?php
require_once __DIR__ . '/custom-icon-setup.php';

if (($request['action'] ?? '') === 'replace-outside-plugin') {
    $path = customIconDirPath() . '/before.png';
    $original = file_get_contents($path);
    $mtime = filemtime($path);
    $replacement = str_repeat('x', strlen($original));
    file_put_contents($path, $replacement);
    touch($path, $mtime);
    // Supply a fixture upload directly, isolating request staging and rate counters.
    eval('namespace IconUploadFixture;
        function resolveCustomIconUploadSource(): array {
            return ["tmpPath" => $GLOBALS["root"] . "/temp/new.png", "originalName" => "new.png", "extension" => "png"];
        }');
    $actions = str_replace('__DIR__', var_export($server, true), file_get_contents("$server/lib.custom-icon-actions.php"));
    eval('namespace IconUploadFixture; use \RuntimeException; use \Throwable;' . substr($actions, 5));
    file_put_contents("$root/temp/new.png", $original);
    $first = IconUploadFixture\handleCustomIconUploadAction();
    $second = IconUploadFixture\handleCustomIconUploadAction();
    $saved = readCustomIconMetadataIndex();
    echo json_encode(['first' => [$first['name'], $first['duplicate']], 'second' => [$second['name'], $second['duplicate']],
        'oldUpdated' => $saved['before.png']['hash'] === hash('sha256', $replacement) && $saved['before.png']['width'] === 0,
        'originalAvailable' => file_get_contents(customIconDirPath() . '/new.png') === $original
            && file_get_contents(fvplusCustomIconRuntimeDirPath() . '/new.png') === $original,
        'replacementIntact' => file_get_contents($path) === $replacement], JSON_THROW_ON_ERROR);
    exit;
}

// Concurrent tests inspect the final files after all writers exit. Traversing
// temporary transaction files during a rename can itself race the save.
$snapshot = static fn(): array => empty($request['waitStart']) ? iconFixtureState($root) : [];
$before = $snapshot();
$_POST = ['from' => 'before.png', 'to' => $request['to'] ?? 'after', 'selectedIcon' => $request['selectedIcon'] ?? '', 'name' => 'before.png'];
if (!empty($request['fault'])) {
    $GLOBALS['icon_fixture_fault'] = $request['fault'];
    eval('namespace IconRenameFault; use \\RuntimeException; use \\Throwable; '
        . substr(file_get_contents("$server/lib.custom-icon-rename.php"), 5));
    eval('namespace IconRenameFault;
        function writeCustomIconMetadataIndex(array $meta): void {
            \\writeCustomIconMetadataIndex($meta);
            if ($GLOBALS["icon_fixture_fault"] === "metadata") {
                $GLOBALS["icon_fixture_fault"] = "";
                throw new \\RuntimeException("Synthetic metadata failure after commit");
            }
        }
        function fvplusMirrorPersistentCustomIconsToRuntime(): array {
            $result = \\fvplusMirrorPersistentCustomIconsToRuntime();
            if ($GLOBALS["icon_fixture_fault"] === "mirror") {
                $GLOBALS["icon_fixture_fault"] = "";
                throw new \\RuntimeException("Synthetic mirror failure after publication");
            }
            return $result;
        }');
}
try {
    $response = !empty($request['contender'])
        ? withCustomIconLock(true, static function () use ($root): array {
            file_put_contents("$root/rename-locked", 'ready');
            return withConfigMutationLock('renameCustomIconUnlocked');
        })
        : (!empty($request['fault'])
        ? withCustomIconLock(true, static fn(): array => withConfigMutationLock('IconRenameFault\\renameCustomIconUnlocked'))
        : (($request['action'] ?? 'rename') === 'delete' ? handleCustomIconDeleteAction() : handleCustomIconRenameAction()));
    $error = null;
} catch (Throwable $failure) { $response = null; $error = $failure->getMessage(); }
echo json_encode(['error' => $error, 'response' => $response, 'runtimeLinked' => is_link(fvplusCustomIconRuntimeDirPath()),
    'before' => $before, 'after' => $snapshot()], JSON_THROW_ON_ERROR);
