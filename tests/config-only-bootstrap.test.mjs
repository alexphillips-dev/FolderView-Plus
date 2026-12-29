import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const fixture = path.resolve('tests/fixtures/config-only-bootstrap.php');
const token = 'fixture-request-token-123456';

function withHostFixture(callback) {
    const base = fs.realpathSync(os.tmpdir());
    const root = fs.mkdtempSync(path.join(base, 'fvplus-config-bootstrap-'));
    const host = path.join(root, 'host');
    for (const directory of ['config', 'source', 'host']) fs.mkdirSync(path.join(root, directory));
    fs.writeFileSync(path.join(root, 'config/request.token'), token);
    const helpers = path.join(host, 'webGui/include/Helpers.php');
    fs.mkdirSync(path.dirname(helpers), { recursive: true });
    fs.writeFileSync(helpers, '<?php // Host helpers remain available to configuration endpoints.');
    for (const [name, relative] of [
        ['docker', 'plugins/dynamix.docker.manager/include/DockerClient.php'],
        ['libvirt', 'plugins/dynamix.vm.manager/include/libvirt_helpers.php']
    ]) {
        const sdk = path.join(host, relative);
        fs.mkdirSync(path.dirname(sdk), { recursive: true });
        fs.writeFileSync(sdk, `<?php
file_put_contents(getenv('FVPLUS_BOOTSTRAP_PROBE'), "${name}\\n", FILE_APPEND);
throw new RuntimeException('Host SDK bootstrap is unavailable in this fixture.');`);
    }
    const run = request => {
        fs.writeFileSync(path.join(root, 'request.json'), JSON.stringify(request));
        return JSON.parse(execFileSync('php', [fixture, server, root], { encoding: 'utf8', timeout: 30000,
            env: { ...process.env, FVPLUS_TEST_CONFIG_DIR: path.join(root, 'config'),
                FVPLUS_TEST_SOURCE_DIR: path.join(root, 'source'), FVPLUS_TEST_STORAGE_DIR: root,
                FVPLUS_TEST_SECURITY_STATE_PATH: path.join(root, 'security/state.json'),
                FVPLUS_TEST_DOCKER_AUTOSTART_FILE: path.join(root, 'config/autostart'),
                FVPLUS_BOOTSTRAP_PROBE: path.join(root, 'sdk-attempts.jsonl') }
        }));
    };
    try {
        callback({ root, run });
    } finally {
        assert.equal(path.dirname(fs.realpathSync(root)), base);
        fs.rmSync(root, { recursive: true, force: true });
    }
}

test('only the explicit boolean configuration mode skips host SDK bootstrap', () => {
    for (const configOnly of [undefined, false, 1, 'true', true]) {
        withHostFixture(({ run }) => {
            const result = run({ operation: 'bootstrap', ...(configOnly === undefined ? {} : { configOnly }) });
            assert.deepEqual(result.sdkAttempts, configOnly === true ? [] : ['docker', 'libvirt']);
            assert.equal(result.dependencies.helpers.loaded, true);
            if (configOnly !== true) {
                assert.equal(result.dependencies.docker.loaded, false);
                assert.equal(result.dependencies.libvirt.loaded, false);
            }
        });
    }
});

test('the runtime read_info endpoint retains host SDK bootstrap and reports unavailable SDKs', () => {
    withHostFixture(({ run }) => {
        const result = run({ endpoint: 'read_info.php', get: { type: 'docker', mode: 'state', liveupdate: '1' } });
        assert.deepEqual(result.sdkAttempts, ['docker', 'libvirt']);
        assert.equal(result.dependencies.docker.loaded, false);
        assert.equal(result.dependencies.libvirt.loaded, false);
        assert.equal(result.status, 400);
        assert.equal(result.response.ok, false);
    });
});

test('Docker and VM editor pages and folder reads bootstrap without host SDK initialization', () => {
    withHostFixture(({ root, run }) => {
        for (const type of ['docker', 'vm']) {
            fs.writeFileSync(path.join(root, `config/${type}.json`), JSON.stringify({ fixture: {
                name: 'Fixture', containers: ['fixture-member'], settings: { preview_rows: 2 }
            } }));
            const get = { type, id: 'fixture' };
            const page = run({ operation: 'editor-page', get });
            assert.deepEqual(page.sdkAttempts, []);
            assert.equal(page.dependencies.helpers.loaded, true);
            assert.equal(page.response.form, true);
            assert.equal(page.response.submitModule, true);
            assert.equal(page.response.context.pageType, type);
            assert.equal(page.response.context.resolvedId, 'fixture');
            assert.equal(page.response.context.bootstrapContext.folder.name, 'Fixture');
            const legacy = run({ endpoint: 'read.php', get });
            assert.deepEqual(legacy.sdkAttempts, []);
            assert.equal(legacy.response.fixture.name, 'Fixture');
            const read = run({ endpoint: 'read.php', get: { ...get, includeMetadata: '1' } });
            assert.deepEqual(read.sdkAttempts, []);
            assert.equal(read.response.ok, true);
            assert.equal(read.response.folders.fixture.settings.preview_rows, 2);
            assert.ok(Number.isInteger(read.response.metadata.folderRevision));
        }
    });
});

for (const type of ['docker', 'vm']) test(`${type} editor commits are discoverable and replayed without duplicate writes`, () => {
    withHostFixture(({ root, run }) => {
        let transaction = 0;
        const read = get => run({ endpoint: 'read.php', get: { type, ...get } }).response;
        const status = editorOperationId => read({ editorOperationId });
        const mutate = (endpoint, post) => {
            const nonce = run({ endpoint: 'security.php', post: { token, action: 'issue_nonce', endpoint } }).response.nonce;
            // Beacon delivery has body markers but no custom request headers.
            const result = run({ endpoint, requestMarker: false, post: { token, type, _fv_request: '1', ...post, _fv_nonce: nonce,
                _fv_transaction: `tx-editor-receipt-${++transaction}` } });
            assert.deepEqual(result.sdkAttempts, []);
            assert.equal(result.response.metadata?.editorReceipts, undefined);
            return result;
        };
        const editorOperationId = 'a'.repeat(32);
        const initial = { name: 'Private fixture value', containers: ['alpha'] };
        const create = { editorOperationId, expectedRevision: '0', deferOrder: '1', content: JSON.stringify(initial) };
        assert.deepEqual(status(editorOperationId), { ok: true, editorOperationId, state: 'unknown', folderRevision: 0 });
        assert.equal(status('bad').ok, false);
        assert.equal(mutate('create.php', { ...create, _fv_request: undefined }).status, 403);
        assert.equal(mutate('create.php', { ...create, editorOperationId: ['bad'] }).status, 400);
        assert.equal(mutate('create.php', { ...create, expectedRevision: undefined }).status, 400);
        const created = mutate('create.php', create).response;
        assert.equal(created.editorOperationId, editorOperationId);
        assert.equal(created.savedRevision, 1);
        assert.equal(created.metadata.folderRevision, 1);
        assert.equal(created.editorOrder, type === 'docker' ? 'pending' : 'unchanged');
        assert.deepEqual(status(editorOperationId), { ok: true, editorOperationId, state: 'committed', folderRevision: 1, savedRevision: 1 });
        const snapshot = read({ includeMetadata: '1' });
        assert.equal(snapshot.metadata.editorReceipts, undefined);
        const [id] = Object.keys(snapshot.folders);
        const file = name => path.join(root, 'config', name);
        const raw = name => fs.readFileSync(file(name), 'utf8');
        const sidecar = `${type}.metadata.json`;
        const persisted = () => [`${type}.json`, sidecar, `${sidecar}.lastgood`, 'diagnostics.history.json'].map(raw);
        const before = persisted();
        assert.equal(raw(sidecar).includes(editorOperationId), false);
        assert.equal(raw(sidecar).includes(initial.name), false);
        assert.equal(mutate('create.php', create).response.editorOrder, created.editorOrder);
        for (const post of [{ content: '{}' }, { expectedRevision: '1' }, { deferOrder: '0' }, { editorOperationId: 'b'.repeat(32) }]) {
            assert.equal(mutate('create.php', { ...create, ...post }).status, 409);
        }
        assert.equal(mutate('update.php', { ...create, id }).status, 409);
        assert.deepEqual(persisted(), before);

        const noop = { ...create, id, editorOperationId: 'b'.repeat(32), expectedRevision: '1' };
        const unchanged = mutate('update.php', noop).response;
        assert.equal(unchanged.metadata.folderRevision, 1);
        assert.equal(status(noop.editorOperationId).state, 'committed');
        assert.equal(raw(`${type}.json`), before[0]);
        assert.equal(raw('diagnostics.history.json'), before[3]);
        const update = { ...noop, editorOperationId: 'c'.repeat(32), content: JSON.stringify({ ...initial, name: 'Renamed' }) };
        const changed = mutate('update.php', update).response;
        assert.equal(changed.editorOperationId, update.editorOperationId);
        assert.equal(changed.metadata.folderRevision, 2);
        const after = persisted();
        assert.equal(mutate('update.php', update).response.metadata.folderRevision, 2);
        assert.equal(mutate('update.php', { ...update, id: 'other' }).status, 409);
        const replayed = mutate('create.php', create).response;
        assert.equal(replayed.editorOrder, 'unchanged');
        assert.equal(replayed.savedRevision, 1);
        assert.equal(replayed.metadata.folderRevision, 2);
        assert.equal(mutate('update.php', noop).response.metadata.folderRevision, 2);
        assert.deepEqual(persisted(), after);
        assert.deepEqual(status(editorOperationId), { ok: true, editorOperationId, state: 'committed', folderRevision: 2, savedRevision: 1 });
        const review = read({ editorOperationId, includeMetadata: '1', reviewDraft: '1' });
        assert.deepEqual(review.review, { ...status(editorOperationId), createId: id });
        assert.equal(review.folders[id].name, 'Renamed');
        assert.equal(review.metadata.folderRevision, review.review.folderRevision);
        assert.equal(review.metadata.editorReceipts, undefined);
        assert.equal(mutate('update.php', { ...update, expectedRevision: '1', editorOperationId: 'f'.repeat(32) }).status, 409);

        const metadata = JSON.parse(raw(sidecar));
        for (const entry of Object.values(metadata.editorReceipts)) entry.saved -= 86401;
        fs.writeFileSync(file(sidecar), JSON.stringify(metadata));
        assert.equal(status(editorOperationId).state, 'unknown');
        assert.equal(mutate('create.php', create).status, 409);
        assert.equal(raw(`${type}.json`), after[0]);
    });
});

test('losing both metadata copies cannot duplicate or overwrite a protected create', () => {
    withHostFixture(({ root, run }) => {
        const type = 'vm';
        const endpoint = 'create.php';
        const editorOperationId = 'e'.repeat(32);
        const status = () => run({ endpoint: 'read.php', get: { type, editorOperationId } }).response;
        const file = path.join(root, 'config/vm.json');
        fs.writeFileSync(file, '{}');
        const expectedRevision = String(status().folderRevision);
        assert.equal(expectedRevision, '1');
        let transaction = 0;
        const create = name => {
            const nonce = run({ endpoint: 'security.php', post: { token, action: 'issue_nonce', endpoint } }).response.nonce;
            return run({ endpoint, post: { token, type, editorOperationId, expectedRevision, content: JSON.stringify({ name }),
                _fv_nonce: nonce, _fv_transaction: `tx-editor-collision-${++transaction}` } });
        };
        assert.equal(create('First').response.savedRevision, 2);
        const committed = fs.readFileSync(file, 'utf8');
        assert.match(Object.keys(JSON.parse(committed))[0], /^[A-Za-z0-9]{20}$/);
        for (const suffix of ['', '.lastgood']) fs.writeFileSync(path.join(root, `config/vm.metadata.json${suffix}`), '{');
        assert.deepEqual(status(), { ok: true, editorOperationId, state: 'unknown', folderRevision: 1 });
        assert.equal(create('First').status, 409);
        assert.equal(create('Other').status, 409);
        assert.equal(status().state, 'unknown');
        assert.equal(fs.readFileSync(file, 'utf8'), committed);
    });
});

test('durable editor order survives later saves and failed sync, acknowledges only the matching work', () => {
    withHostFixture(({ root, run }) => {
        let transaction = 0;
        const mutate = (endpoint, post) => {
            const nonce = run({ endpoint: 'security.php', post: { token, action: 'issue_nonce', endpoint } }).response.nonce;
            return run({ endpoint, post: { token, type: 'docker', ...post, _fv_nonce: nonce,
                _fv_transaction: `tx-editor-order-${++transaction}` } }).response;
        };
        const read = () => run({ endpoint: 'read.php', get: { type: 'docker', includeMetadata: '1' } }).response;
        const sync = revision => mutate('sync_order.php', { pendingDockerOrderRevision: String(revision) });
        const initial = { name: 'Fixture', containers: ['fixture-member'] };
        const editorOperationId = 'd'.repeat(32);
        const create = mutate('create.php', { content: JSON.stringify(initial), deferOrder: '1',
            editorOperationId, expectedRevision: String(read().metadata.folderRevision) });
        assert.equal(create.editorOrder, 'pending');
        const first = create.metadata.folderRevision;
        assert.equal(create.metadata.pendingDockerOrderRevision, first);
        const id = Object.keys(read().folders)[0];
        const update = (expectedRevision, content) => mutate('update.php', {
            id, expectedRevision, content: JSON.stringify(content), deferOrder: '1'
        });
        const changed = update(first, { ...initial, containers: ['second'] });
        assert.equal(changed.editorOrder, 'pending');
        const second = changed.metadata.folderRevision;
        assert.ok(second > first);
        const appearance = update(second, { ...initial, containers: ['second'], icon: '/fixture.png' });
        assert.equal(appearance.editorOrder, 'unchanged');
        assert.equal(appearance.metadata.pendingDockerOrderRevision, second);
        assert.ok(appearance.metadata.folderRevision > second);
        assert.equal(update(second, initial).ok, false, 'a conflict cannot replace pending work');
        assert.equal(sync(first).syncOutcome, 'superseded');
        assert.equal(sync(0).ok, false);
        assert.equal(sync(second).syncOutcome, 'failed', 'SDK unavailable');
        assert.equal(read().metadata.pendingDockerOrderRevision, second);
        fs.writeFileSync(path.join(root, 'config/docker.prefs.json'), JSON.stringify({ dockerStartOrder: { mode: 'unmanaged' } }));
        assert.equal(sync(second).syncOutcome, 'unmanaged');
        assert.equal(run({ endpoint: 'read.php', get: { type: 'docker', editorOperationId } }).response.state, 'committed');
        const current = read().metadata;
        assert.equal(current.pendingDockerOrderRevision, undefined);
        assert.equal(current.folderRevision, appearance.metadata.folderRevision);
        assert.equal(sync(second).syncOutcome, 'superseded');
        // Restore a working SDK and exercise the real native writer against isolated files.
        fs.writeFileSync(path.join(root, 'host/plugins/dynamix.docker.manager/include/DockerClient.php'), `<?php
            class DockerUtil {
                static function loadJSON($file) { return []; }
                static function ensureImageTag($image) { return $image; }
            }
            class DockerClient {
                function getDockerJSON($url, $method, &$status, $callback, $unchunk) {
                    $status = true;
                    $callback(json_encode([
                        ['HostConfig' => ['NetworkMode' => 'host'], 'Names' => ['/alpha'], 'Id' => str_repeat('a', 64)],
                        ['HostConfig' => ['NetworkMode' => 'host'], 'Names' => ['/beta'], 'Id' => str_repeat('b', 64)]
                    ]));
                }
                function getDockerContainers() { return [['Name' => 'alpha'], ['Name' => 'beta']]; }
            }`);
        fs.writeFileSync(path.join(root, 'config/docker.prefs.json'), '{}');
        const native = path.join(root, 'config/autostart');
        const before = 'alpha 7\nbeta 3\nunknown 8\n';
        fs.writeFileSync(native, before);
        const ordered = update(current.folderRevision, { ...initial, containers: ['beta', 'alpha'] });
        assert.equal(ordered.editorOrder, 'pending');
        assert.equal(fs.readFileSync(native, 'utf8'), before);
        assert.equal(sync(ordered.metadata.folderRevision).syncOutcome, 'synced');
        assert.equal(sync(ordered.metadata.folderRevision).syncOutcome, 'superseded');
        assert.equal(fs.readFileSync(native, 'utf8'), 'beta 3\nalpha 7\nunknown 8\n');
        assert.equal(read().metadata.pendingDockerOrderRevision, undefined);
        const vm = mutate('create.php', { type: 'vm', content: JSON.stringify(initial), deferOrder: '1' });
        assert.equal(vm.editorOrder, 'unchanged');
        assert.equal(vm.metadata.pendingDockerOrderRevision, undefined);
    });
});

test('nonce, create, and appearance update persist with revision and replay guards without host SDKs', () => {
    withHostFixture(({ root, run }) => {
        let transaction = 0;
        const endpoint = (name, post) => {
            const result = run({ endpoint: name, post: { token, ...post } });
            assert.deepEqual(result.sdkAttempts, []);
            assert.equal(result.dependencies.helpers.loaded, true);
            return result;
        };
        const nonce = target => {
            const result = endpoint('security.php', { action: 'issue_nonce', endpoint: target });
            assert.equal(result.response.ok, true);
            return result.response.nonce;
        };
        const mutate = (name, post, issuedNonce = nonce(name)) => endpoint(name, {
            ...post, _fv_nonce: issuedNonce, _fv_transaction: `tx-config-bootstrap-${++transaction}`
        });
        for (const type of ['docker', 'vm']) {
            const initial = { name: 'Fixture', containers: ['fixture-member'], settings: { preview_rows: 2 } };
            const created = mutate('create.php', { type, content: JSON.stringify(initial) });
            assert.equal(created.status, 200);
            assert.equal(created.response.ok, true);
            assert.equal(created.response.editorOrder, type === 'docker' ? 'required' : 'unchanged');
            const config = path.join(root, 'config', `${type}.json`);
            const saved = JSON.parse(fs.readFileSync(config, 'utf8'));
            const [id] = Object.keys(saved);
            const changed = { ...initial, settings: { preview_rows: 4 } };
            const revision = created.response.metadata.folderRevision;
            const once = nonce('update.php');
            const updated = mutate('update.php', { type, id, expectedRevision: revision,
                content: JSON.stringify(changed) }, once);
            assert.equal(updated.status, 200);
            assert.equal(updated.response.editorOrder, 'unchanged');
            assert.equal(updated.response.metadata.folderRevision, revision + 1);
            for (const key of ['bootstrapMs', 'guardMs', 'saveMs']) {
                assert.ok(Number.isInteger(updated.response.timings[key]) && updated.response.timings[key] >= 0
                    && updated.response.timings[key] <= 600000);
            }
            const persisted = JSON.parse(fs.readFileSync(config, 'utf8'))[id];
            assert.equal(persisted.settings.preview_rows, 4);
            assert.deepEqual(persisted.containers, initial.containers);
            assert.equal(persisted.createdAt, saved[id].createdAt);
            assert.deepEqual(JSON.parse(fs.readFileSync(`${config}.lastgood`, 'utf8'))[id], persisted);
            const committed = fs.readFileSync(config, 'utf8');
            const stale = mutate('update.php', { type, id, expectedRevision: revision,
                content: JSON.stringify(initial) });
            assert.equal(stale.status, 409);
            assert.equal(stale.response.ok, false);
            const replay = mutate('update.php', { type, id,
                expectedRevision: updated.response.metadata.folderRevision, content: JSON.stringify(initial) }, once);
            assert.equal(replay.status, 409);
            assert.equal(replay.response.requestFailure.reasonCode, 'nonce-stale');
            const invalid = mutate('update.php', { type, id,
                expectedRevision: updated.response.metadata.folderRevision, content: JSON.stringify(initial) }, 'invalid');
            assert.equal(invalid.status, 409);
            assert.equal(invalid.response.requestFailure.reasonCode, 'nonce-invalid');
            assert.equal(fs.readFileSync(config, 'utf8'), committed);
        }
    });
});

test('single-folder writes reject a deleted parent and changed invalid regex without rewriting historical patterns', () => {
    withHostFixture(({ root, run }) => {
        let transaction = 0;
        const mutate = (endpoint, post) => {
            const issued = run({ endpoint: 'security.php', post: { token, action: 'issue_nonce', endpoint } });
            assert.equal(issued.status, 200);
            return run({ endpoint, post: { ...post, token, _fv_nonce: issued.response.nonce,
                _fv_transaction: `tx-config-regex-${++transaction}` } });
        };
        for (const type of ['docker', 'vm']) {
            const read = () => run({ endpoint: 'read.php', get: { type, includeMetadata: '1' } }).response;
            const create = folder => mutate('create.php', { type, content: JSON.stringify(folder) });
            assert.equal(create({ name: 'Parent' }).status, 200);
            const [parentId] = Object.keys(read().folders);
            assert.equal(create({ name: 'Child', parentId, regex: ' ^fixture$' }).status, 200);
            let snapshot = read();
            const [childId, child] = Object.entries(snapshot.folders).find(([, folder]) => folder.name === 'Child');
            assert.equal(child.parentId, parentId);
            assert.equal(child.regex, ' ^fixture$');
            assert.equal(mutate('delete.php', { type, id: parentId, expectedRevision: snapshot.metadata.folderRevision }).status, 200);
            assert.equal(create({ name: 'Stale child', parentId }).status, 409);
            assert.equal(create({ name: 'Oversized', regex: '(?:' + 'x'.repeat(1021) + ')' }).status, 400);
            assert.equal(create({ name: 'Oversized UTF-8', regex: 'é'.repeat(513) }).status, 400);
            assert.equal(create({ name: 'Invalid', regex: '(?<=fixture-.*)app' }).status, 400);
            snapshot = read();
            assert.deepEqual(Object.keys(snapshot.folders), [childId]);

            // Represent a historically accepted expression that the current compiler cannot use.
            const configured = path.join(root, 'config', `${type}.json`);
            snapshot.folders[childId].regex = '(?<=fixture-.*)app';
            fs.writeFileSync(configured, JSON.stringify(snapshot.folders));
            snapshot = read();
            const update = folder => mutate('update.php', { type, id: childId, content: JSON.stringify(folder),
                expectedRevision: snapshot.metadata.folderRevision });
            assert.equal(update({ ...snapshot.folders[childId], name: 'Retained' }).status, 200);
            snapshot = read();
            assert.equal(snapshot.folders[childId].regex, '(?<=fixture-.*)app');
            assert.equal(update({ ...snapshot.folders[childId], regex: '(?<!fixture-.*)app' }).status, 400);
            assert.equal(read().folders[childId].regex, '(?<=fixture-.*)app');
        }
    });
});

test('the private read-only predicate check uses the guarded-save compiler for both rule modes', () => {
    withHostFixture(({ root, run }) => {
        const cases = [['^fixture$', true], [' ^fixture$', true], ['(?<=fixture-.*)app', false]];
        const blocked = run({ endpoint: 'rule_preview.php', requestMarker: false, post: { token,
            action: 'validate_predicate', type: 'docker', kind: 'name_regex', pattern: '^fixture$' } });
        assert.equal(blocked.status, 403);
        for (const type of ['docker', 'vm']) {
            for (const regexMode of ['', 'legacy-folder']) {
                for (const [pattern, valid] of cases) {
                    const response = run({ endpoint: 'rule_preview.php', post: { token, action: 'validate_predicate',
                        type, kind: 'name_regex', pattern, regexMode } });
                    assert.equal(response.status, 200);
                    assert.equal(response.response.ok, true);
                    assert.equal(response.response.valid, valid);
                    assert.deepEqual(response.sdkAttempts, []);
                }
            }
        }
        assert.equal(fs.existsSync(path.join(root, 'security/state.json')), false);
        assert.deepEqual(fs.readdirSync(path.join(root, 'config')).filter(file => file.endsWith('.json')), []);
        const issued = run({ endpoint: 'security.php', post: { token, action: 'issue_nonce', endpoint: 'rule_preview.php' } });
        assert.equal(issued.status, 200);
        const apply = run({ endpoint: 'rule_preview.php', post: { token, type: 'vm', expectedDigest: 'invalid',
            _fv_nonce: issued.response.nonce, _fv_transaction: 'tx-rule-preview-apply' } });
        assert.equal(apply.status, 400);
        assert.equal(apply.response.error, 'Invalid preview digest.');
    });
});
