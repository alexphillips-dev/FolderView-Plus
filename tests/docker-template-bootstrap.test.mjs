import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const phpPath = value => JSON.stringify(value.replaceAll('\\', '/'));

test('Docker runtime GET restores template metadata when the plugin first loads the Unraid SDK', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-docker-template-bootstrap-'));
    const host = path.join(root, 'host');
    const config = path.join(root, 'config');
    const fixtureServer = path.join(root, 'server');
    const sdk = path.join(host, 'plugins/dynamix.docker.manager/include/DockerClient.php');
    const cache = path.join(root, 'cache/docker-template-index/cache.json');
    try {
        for (const dir of [config, path.dirname(sdk), path.join(host, 'templates-user'), path.join(host, 'templates-default')]) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.copyFileSync('tests/fixtures/docker-template-host.php', sdk);
        const templatePath = path.join(host, 'templates-user/fixture.xml');
        fs.writeFileSync(templatePath, '<Container><Name>fixture-managed</Name><Repository>fixture/image:latest</Repository><Shell>bash</Shell></Container>');
        fs.writeFileSync(path.join(host, 'templates-default/compose.xml'),
            '<Container><Name>fixture-compose</Name><Repository>fixture/image:latest</Repository></Container>');
        fs.cpSync(server, fixtureServer, { recursive: true });
        fs.cpSync(path.join(server, '../langs'), path.join(root, 'langs'), { recursive: true });
        const lib = fs.readFileSync(path.join(server, 'lib.php'), 'utf8');
        assert.ok(lib.includes("$cacheRoot = '/tmp/folderview.plus-cache';"));
        fs.writeFileSync(path.join(fixtureServer, 'lib.php'),
            lib.replace("$cacheRoot = '/tmp/folderview.plus-cache';", `$cacheRoot = ${phpPath(path.join(root, 'cache'))};`));

        const endpoint = path.join(fixtureServer, 'read_info.php');
        const endpointSource = fs.readFileSync(endpoint, 'utf8');
        const installedLib = '/usr/local/emhttp/plugins/folderview.plus/server/lib.php';
        assert.ok(endpointSource.includes(installedLib));
        fs.writeFileSync(endpoint, endpointSource.replace(installedLib, path.join(fixtureServer, 'lib.php').replaceAll('\\', '/')));
        const request = `
            $_SERVER['REQUEST_METHOD'] = 'GET';
            $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
            $_SERVER['SCRIPT_FILENAME'] = ${phpPath(endpoint)};
            $_GET = $_REQUEST = ['type' => 'docker', 'mode' => 'full', 'nocache' => '1'];
            ob_start();
            require ${phpPath(endpoint)};
            $body = ob_get_clean();
            $globals = [
                'docroot' => $GLOBALS['docroot'] ?? null,
                'driver' => $GLOBALS['driver'] ?? null,
                'dockercfg' => $GLOBALS['dockercfg'] ?? null
            ];
            echo json_encode([http_response_code() ?: 200, json_decode($body, true), fvplus_get_host_dependency_status(), $globals]);
        `;
        const [status, body, dependencies, globals] = JSON.parse(execFileSync('php', ['-r', request], {
            encoding: 'utf8', timeout: 15000, env: { ...process.env,
                FVPLUS_TEST_CONFIG_DIR: config, FVPLUS_TEST_SOURCE_DIR: fixtureServer, FVPLUS_TEST_DOCUMENT_ROOT: host }
        }));
        assert.equal(status, 200, JSON.stringify(body));
        assert.equal(dependencies.docker.loaded, true);
        assert.equal(path.normalize(body['fixture-managed'].info.template?.path ?? ''), templatePath,
            'a managed container with a matching user template must carry its Edit target');
        assert.equal(globals.docroot, host);
        assert.deepEqual(globals.driver, { 'fixture-net': 'bridge' });
        assert.deepEqual(globals.dockercfg, { fixture: true });
        assert.equal(body['fixture-managed'].info.Shell, 'bash');
        assert.equal(body['fixture-no-template'].info.template, null);
        assert.equal(body['fixture-compose'].info.template, null);
        const index = JSON.parse(fs.readFileSync(cache, 'utf8'));
        assert.deepEqual(Object.keys(index.templates).sort(), ['fixture-compose|fixture/image:latest', 'fixture-managed|fixture/image:latest']);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
