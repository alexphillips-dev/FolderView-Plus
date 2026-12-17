import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
const server = process.env.FVPLUS_CHANNEL_SERVER || path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const quote = value => `'${String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
test('installed update and diagnostics channel APIs share manifest parsing, precedence and safe defaults', () => {
    const base = fs.realpathSync(os.tmpdir()); const root = fs.mkdtempSync(path.join(base, 'fvplus-channel-contract-'));
    try {
        const fixtures = [
            { manifests: ['<PLUGINURL>https://fixture.invalid/dev/folderview.plus.plg</PLUGINURL>'], channel: 'dev' },
            { manifests: ['<!ENTITY pluginURL "https://fixture.invalid/main/folderview.plus.plg">'], channel: 'main' },
            { manifests: ['<!ENTITY pluginURL "https://fixture.invalid/DEV/folderview.plus.plg">'], channel: 'dev' },
            { manifests: ['malformed', '<PLUGINURL>https://fixture.invalid/dev/folderview.plus.plg</PLUGINURL>'], channel: 'dev' },
            { manifests: ['<!ENTITY pluginURL "https://fixture.invalid/main/folderview.plus.plg">', '<PLUGINURL>https://fixture.invalid/dev/folderview.plus.plg</PLUGINURL>'], channel: 'main' },
            { manifests: ['<PLUGINURL>https://fixture.invalid/unknown/folderview.plus.plg</PLUGINURL>'], channel: 'main' },
            { manifests: [], channel: 'main' }
        ];
        for (const [index, fixture] of fixtures.entries()) {
            const files = fixture.manifests.map((body, order) => {
                const file = path.join(root, `${index}-${order}.plg`); fs.writeFileSync(file, body); return file;
            });
            const code = `function readInstalledManifestPathCandidates(): array { return [${files.map(quote).join(',')}]; }
                require ${quote(path.join(server, 'lib.update-channel.php'))};
                require ${quote(path.join(server, 'lib.diagnostics-support-bundle.php'))};
                echo json_encode([resolveInstalledPluginChannel(), diagnosticsResolveSupportBundleChannel(), resolveInstalledPluginUpdateManifestUrl()]);`;
            const result = JSON.parse(execFileSync('php', ['-r', code], { encoding: 'utf8', timeout: 10000 }));
            assert.equal(result[0], fixture.channel); assert.equal(result[1], fixture.channel);
            assert.ok(result[2].endsWith(`/${fixture.channel}/folderview.plus.plg`));
        }
    } finally { assert.equal(path.dirname(fs.realpathSync(root)), base); fs.rmSync(root, { recursive: true, force: true }); }
});

test('installed update checks use the bounded GitHub fetch and reject unsuccessful responses before parsing', () => {
    const source = fs.readFileSync(path.join(server, 'lib.php'), 'utf8');
    const start = source.indexOf('    function checkRemotePluginUpdate(): array {');
    const end = source.indexOf('    function readFolder(', start);
    assert.ok(start >= 0 && end > start, 'locate the production update checker');
    const code = `
        function resolveInstalledPluginUpdateManifestUrl(): string {
            return 'https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/dev/folderview.plus.plg';
        }
        function readInstalledVersion(): string { return '2026.12.14.01'; }
        function fvplusFetchRemoteTextBounded(string $url, array $hosts, int $maxBytes, int $timeout): array {
            $GLOBALS['observed'] = [$url, $hosts, $maxBytes, $timeout];
            return $GLOBALS['response'];
        }
        ${source.slice(start, end)}
        $newVersion = '<!ENTITY version "2026.12.14.02">';
        $cases = [
            ['ok' => true, 'status' => 'HTTP/2 200', 'content' => $newVersion],
            ['ok' => true, 'status' => 'HTTP/1.1 503 Service Unavailable', 'content' => $newVersion],
            ['ok' => false, 'status' => 'HTTP/1.1 200 OK', 'content' => $newVersion],
            ['ok' => true, 'status' => 'HTTP/1.1 200 OK', 'content' => 'No version entity']
        ];
        foreach (['2028.02.29', '2026.12.14.100', '2026.02.29', '2027.13.01', '2027.01.00', 'next', '2027.1.01', '2027.01.01.1x', ''] as $version) {
            $cases[] = ['ok' => true, 'status' => 'HTTP/2 200', 'content' => '<!ENTITY version "' . $version . '">'];
        }
        $cases[] = ['ok' => true, 'status' => 'HTTP/2 200', 'content' => $newVersion . $newVersion];
        $results = [];
        foreach ($cases as $response) {
            $result = checkRemotePluginUpdate();
            $results[] = [$result['ok'], $result['updateAvailable'], $result['remoteVersion'], $result['error']];
        }
        echo json_encode(['observed' => $observed, 'results' => $results], JSON_THROW_ON_ERROR);
    `;
    const result = JSON.parse(execFileSync('php', ['-r', code], { encoding: 'utf8', timeout: 10000 }));
    assert.match(result.observed[0], /^https:\/\/raw\.githubusercontent\.com\/alexphillips-dev\/FolderView-Plus\/dev\/folderview\.plus\.plg\?_\=\d+$/);
    assert.deepEqual(result.observed.slice(1), [['raw.githubusercontent.com'], 2 * 1024 * 1024, 8]);
    assert.deepEqual(result.results, [
        [true, true, '2026.12.14.02', null],
        [false, false, null, 'Unable to fetch remote plugin manifest.'],
        [false, false, null, 'Unable to fetch remote plugin manifest.'],
        [false, false, null, 'Remote manifest did not include a version entity.'],
        [true, true, '2028.02.29', null],
        [true, true, '2026.12.14.100', null],
        ...Array(8).fill([false, false, null, 'Invalid remote plugin version.'])
    ]);
});

test('update surfaces no longer generate or register commands that clear rollback archives', () => {
    for (const name of ['folderviewplus', 'folderviewplus.actions-support', 'folderviewplus.updates']) {
        assert.doesNotMatch(fs.readFileSync(path.join(server, '../scripts', name + '.js'), 'utf8'),
            /showDevForceRefreshHelper|buildForceRefreshInstallScript|rm -f .*\.txz/);
    }
});
