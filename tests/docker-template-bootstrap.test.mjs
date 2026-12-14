import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const phpPath = value => JSON.stringify(value.replaceAll('\\', '/'));

test('Docker runtime GET loads template metadata and support bundles capture typed lookup outcomes', () => {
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
        const fixtureLib = path.join(fixtureServer, 'lib.php');
        fs.writeFileSync(fixtureLib,
            lib.replace("$cacheRoot = '/tmp/folderview.plus-cache';", `$cacheRoot = ${phpPath(path.join(root, 'cache'))};`));

        const installedLib = '/usr/local/emhttp/plugins/folderview.plus/server/lib.php';
        for (const name of ['read_info.php', 'diagnostics.php']) {
            const endpoint = path.join(fixtureServer, name);
            const source = fs.readFileSync(endpoint, 'utf8');
            assert.ok(source.includes(installedLib));
            fs.writeFileSync(endpoint, source.replace(installedLib, fixtureLib.replaceAll('\\', '/')));
        }
        const runPhp = (code, overrides = {}) => JSON.parse(execFileSync('php', ['-d', 'allow_url_fopen=0', '-r', `
            $_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
            ${code}
        `], {
            encoding: 'utf8', timeout: 15000, env: {
                ...process.env, FVPLUS_TEST_CONFIG_DIR: config, FVPLUS_TEST_SOURCE_DIR: fixtureServer, FVPLUS_TEST_DOCUMENT_ROOT: host, ...overrides
            }
        }));
        const request = (name, query, overrides) => runPhp(`
            $_SERVER['REQUEST_METHOD'] = 'GET';
            $_SERVER['SCRIPT_FILENAME'] = ${phpPath(path.join(fixtureServer, name))};
            parse_str(${JSON.stringify(query)}, $_GET);
            $_REQUEST = $_GET;
            ob_start();
            require $_SERVER['SCRIPT_FILENAME'];
            $body = ob_get_clean();
            $globals = [
                'docroot' => $GLOBALS['docroot'] ?? null,
                'driver' => $GLOBALS['driver'] ?? null,
                'dockercfg' => $GLOBALS['dockercfg'] ?? null
            ];
            echo json_encode([http_response_code() ?: 200, json_decode($body, true), fvplus_get_host_dependency_status(), $globals, DockerTemplates::$lookupCount]);
        `, overrides);
        const [status, body, dependencies, globals, lookupCount] = request('read_info.php', 'type=docker&mode=full&nocache=1');
        assert.equal(status, 200, JSON.stringify(body));
        assert.equal(lookupCount, 1);
        assert.deepEqual(Object.keys(body).sort(), ['fixture-compose', 'fixture-managed', 'fixture-no-template']);
        assert.equal(dependencies.docker.loaded, true);
        assert.equal(path.normalize(body['fixture-managed'].info.template?.path ?? ''), templatePath,
            'a managed container with a matching user template must carry its Edit target');
        assert.equal(globals.docroot, host);
        assert.deepEqual(globals.driver, { 'fixture-net': 'bridge' });
        assert.deepEqual(globals.dockercfg, { fixture: true });
        assert.equal(body['fixture-managed'].info.Shell, 'bash');
        assert.equal(body['fixture-no-template'].info.template, null);
        assert.equal(body['fixture-compose'].info.template, null);
        assert.match(body['fixture-managed'].templateFingerprint, /^[a-f0-9]{64}$/);
        assert.equal(body['fixture-compose'].templateFingerprint || '', '');
        const [, state] = request('read_info.php', 'type=docker&mode=state&nocache=1');
        assert.equal(state['fixture-managed'].templateFingerprint, body['fixture-managed'].templateFingerprint);
        assert.equal(state['fixture-compose'].templateFingerprint, '');
        const index = JSON.parse(fs.readFileSync(cache, 'utf8'));
        assert.deepEqual(Object.keys(index.templates).sort(), ['fixture-compose|fixture/image:latest', 'fixture-managed|fixture/image:latest']);

        const duplicateTemplate = path.join(host, 'templates-user/fixture-duplicate.xml');
        const defaultOnly = path.join(host, 'templates-default/default-only.xml');
        fs.copyFileSync(templatePath, duplicateTemplate);
        fs.writeFileSync(defaultOnly, '<Container><Name>fixture-no-template</Name><Repository>fixture/image:latest</Repository></Container>');
        const [, unverified] = request('read_info.php', 'type=docker&mode=state&nocache=1');
        assert.equal(unverified['fixture-managed'].templateFingerprint, '');
        assert.equal(unverified['fixture-no-template'].templateFingerprint, '');
        fs.unlinkSync(duplicateTemplate);
        fs.unlinkSync(defaultOnly);
        request('read_info.php', 'type=docker&mode=full&nocache=1');

        const readDiscovery = (privacy, overrides) => {
            const [response, payload, , , reads] = request('diagnostics.php', `action=support_bundle&privacy=${privacy}`, overrides);
            assert.equal(response, 200);
            assert.equal(reads, overrides?.FVPLUS_FIXTURE_TEMPLATE_INVENTORY_UNAVAILABLE ? 0 : 1);
            assert.equal(payload.bundle.bundleMeta.bundleVersion, 3);
            assert.equal(payload.bundle.bundleMeta.privacyMode, privacy);
            assert.equal('templateDiscovery' in payload.bundle.runtimeState.vm, false);
            return payload.bundle.runtimeState.docker.templateDiscovery;
        };
        const ready = {
            lookupStatus: 'ready', cacheStatus: 'hit', templateFileCount: 2, indexedTemplateCount: 2,
            eligibleContainerCount: 2, matchedContainerCount: 1
        };
        assert.deepEqual(readDiscovery('sanitized'), ready);
        fs.unlinkSync(cache);
        assert.deepEqual(readDiscovery('full'), { ...ready, cacheStatus: 'rebuilt' });
        assert.deepEqual(readDiscovery('full', { FVPLUS_FIXTURE_TEMPLATE_ENUMERATION_ERROR: '1' }), {
            ...ready, lookupStatus: 'enumeration-failed', cacheStatus: 'not-checked',
            templateFileCount: null, indexedTemplateCount: null, matchedContainerCount: 0
        });
        const failedTemplate = path.join(host, 'templates-user/failure.xml');
        fs.writeFileSync(failedTemplate, '<Container><Name>fixture-index-error</Name><Repository>fixture-index-error/image:latest</Repository></Container>');
        assert.deepEqual(readDiscovery('sanitized'), {
            ...ready, lookupStatus: 'index-failed', cacheStatus: 'miss', templateFileCount: 3,
            indexedTemplateCount: null, matchedContainerCount: 0
        });
        fs.unlinkSync(failedTemplate);
        fs.unlinkSync(templatePath);
        fs.unlinkSync(path.join(host, 'templates-default/compose.xml'));
        assert.deepEqual(readDiscovery('sanitized'), {
            ...ready, lookupStatus: 'empty', cacheStatus: 'not-checked', templateFileCount: 0,
            indexedTemplateCount: null, matchedContainerCount: 0
        });
        const unavailable = {
            lookupStatus: 'not-run', cacheStatus: 'not-checked', templateFileCount: null, indexedTemplateCount: null,
            eligibleContainerCount: null, matchedContainerCount: null
        };
        assert.deepEqual(readDiscovery('sanitized', { FVPLUS_FIXTURE_TEMPLATE_INVENTORY_UNAVAILABLE: '1' }), unavailable);
        assert.deepEqual(runPhp(`
            require ${phpPath(fixtureLib)};
            $redactor = diagnosticsCreateSupportBundleRedactor('full');
            $bundle = diagnosticsBuildSupportBundleRuntimeStateSection(['types' => ['docker' => ['templateDiscovery' => [
                'lookupStatus' => '/private/template/path', 'cacheStatus' => 'private name',
                'templateFileCount' => '42', 'indexedTemplateCount' => [], 'matchedContainerCount' => -1,
                'error' => 'private error text'
            ]]]], $redactor);
            echo json_encode($bundle['docker']['templateDiscovery']);
        `), unavailable);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
