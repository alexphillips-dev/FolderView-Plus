import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const libPhp = [
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php',
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.folder-mutations.php'
].map(read).join('\n');
const prefsPhp = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/prefs.php');
const validationPhp = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.validation.php');

test('server wires dedicated validation helpers for API payload boundaries', () => {
    assert.match(libPhp, /function fvplus_safe_require_once\(string \$key, string \$path\): bool/);
    assert.match(libPhp, /fvplus_safe_require_once\('validation', '\/usr\/local\/emhttp\/plugins\/folderview\.plus\/server\/lib\.validation\.php'\);/);
    assert.match(libPhp, /fvplus_assert_folder_payload_shape\(\$decodedContent\);/);
    assert.match(prefsPhp, /fvplus_assert_prefs_payload_shape\(\$decoded\);/);
    assert.match(prefsPhp, /Invalid prefs payload: expected JSON object\./);
});

test('validation helper module defines folder and prefs schema guards', () => {
    assert.match(validationPhp, /function fvplus_assert_folder_payload_shape\(array \$payload\): void/);
    assert.match(validationPhp, /fvplus_assert_folder_actions\(\$payload\['actions'\], 'folder'\)/);
    assert.match(validationPhp, /function fvplus_assert_folder_settings_payload_shape\(array \$payload\): void/);
    assert.match(validationPhp, /Invalid folder settings payload: '.*' is not allowed\./);
    assert.match(validationPhp, /fvplus_assert_folder_actions\(\$payload\['actions'\], 'folder settings'\)/);
    assert.match(validationPhp, /function fvplus_assert_prefs_payload_shape\(array \$payload\): void/);
    assert.doesNotMatch(validationPhp, /'viewMode'/);
    assert.match(validationPhp, /Invalid prefs payload: 'autoRules' must be an array\./);
    assert.match(validationPhp, /fvplus_validation_assert_assoc_map\(\$payload\['expandedFolderState'\], 'expandedFolderState'/);
});

const plugin = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus');
const require = createRequire(import.meta.url);
const utils = require(path.join(plugin, 'scripts/folderviewplus.utils.js'));
const normalization = require(path.join(plugin, 'scripts/folderviewplus.utils-normalization.js'));

test('modern and legacy imports reject excessive actions before a partial folder or plan can be returned', () => {
    assert.equal(normalization.MAX_FOLDER_ACTIONS, 200);
    for (const count of [199, 200, 201, 250]) {
        const folder = { name: 'Test', actions: Array.from({ length: count }, (_, id) => ({ name: 'Action ' + id })) };
        const folders = { valid: { name: 'Valid' }, test: folder };
        const meta = { type: 'docker', schemaVersion: 1 };
        const normalized = normalization.normalizeFolderRecord(folder);
        assert.equal(normalized?.actions.length, count > 200 ? undefined : count);
        for (const payload of [folder, { folder }, { folders }, { docker: folders }, folders,
            { ...meta, mode: 'single', folder }, { ...meta, mode: 'full', folders }]) {
            const result = utils.parseImportPayload(payload, 'docker');
            assert.equal(result.ok, count <= 200);
            if (result.ok) assert.deepEqual((result.folder || result.folders.test).actions, folder.actions);
        }
    }
});

test('folder writes, settings transfers, defaults and snapshots enforce the same action boundary as import', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-action-limits-'));
    try {
        const results = JSON.parse(execFileSync('php', [], { cwd: path.join(plugin, 'server'), encoding: 'utf8',
            env: { ...process.env, FVPLUS_TEST_CONFIG_DIR: path.join(root, 'config'), FVPLUS_TEST_SOURCE_DIR: path.join(root, 'runtime'), FVPLUS_TEST_DOCUMENT_ROOT: root },
            input: `<?php
                define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);
                $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
                require 'lib.php';
                $results = [];
                foreach ([199, 200, 201, 250] as $count) {
                    $item = ['actions' => array_fill(0, $count, ['type' => 1, 'name' => 'Fixture'])];
                    foreach ([
                        fn() => fvplus_assert_folder_payload_shape($item),
                        fn() => fvplus_assert_folder_settings_payload_shape($item),
                        fn() => fvplus_assert_prefs_payload_shape(['folderDefaults' => ['profile' => $item]]),
                        fn() => fvplusAssertSnapshotFolderMap(['test' => $item], 'Invalid'),
                        fn() => count(normalizeFolderContentPayload($item)['actions']),
                    ] as $check) {
                        try { $results[$count][] = $check() ?? true; }
                        catch (RuntimeException $error) { $results[$count][] = false; }
                    }
                }
                echo json_encode($results, JSON_THROW_ON_ERROR);`
        }));
        for (const count of [199, 200, 201, 250]) {
            assert.deepEqual(results[count], count <= 200 ? [true, true, true, true, count] : Array(5).fill(false));
        }
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
