import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const fixture = path.resolve('tests/fixtures/editor-save-history.php');

test('editor commits before FastCGI completion and appends history once under the mutation lock', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-editor-history-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const dir of ['config', 'source', 'host']) fs.mkdirSync(path.join(root, dir));
    const config = path.join(root, 'config');
    const token = 'fixture-request-token-123456';
    fs.writeFileSync(path.join(config, 'request.token'), token);
    const read = file => JSON.parse(fs.readFileSync(path.join(config, file), 'utf8'));
    const run = (endpoint, post, mode = 'inline') => {
        fs.writeFileSync(path.join(root, 'request.json'), JSON.stringify({ endpoint, post: { token, ...post } }));
        return JSON.parse(execFileSync('php', [fixture, server, root, mode], {
            encoding: 'utf8', timeout: 30000,
            env: { ...process.env, FVPLUS_TEST_CONFIG_DIR: config, FVPLUS_TEST_SOURCE_DIR: path.join(root, 'source'),
                FVPLUS_TEST_STORAGE_DIR: root, FVPLUS_TEST_SECURITY_STATE_PATH: path.join(root, 'security/state.json') }
        }));
    };
    let transaction = 0;
    const save = (mode, name, id, expectedRevision) => {
        const endpoint = id ? 'update.php' : 'create.php';
        const issued = run('security.php', { action: 'issue_nonce', endpoint });
        return run(endpoint, { type: 'vm', id, expectedRevision, content: JSON.stringify({ name }),
            _fv_nonce: issued.response.nonce, _fv_transaction: `tx-editor-history-${++transaction}` }, mode);
    };

    let id;
    let revision;
    let events = [];
    for (const mode of ['success', 'finish-false', 'finish-error', 'inline', 'history-error']) {
        const result = save(mode, mode, id, revision);
        assert.equal(result.status, 200);
        assert.equal(result.response.ok, true);
        const folders = read('vm.json');
        const action = id ? 'folder_update' : 'folder_create';
        [id] = Object.keys(folders);
        assert.equal(folders[id].name, mode);
        revision = result.response.metadata.folderRevision;
        if (mode === 'inline') {
            assert.deepEqual(result.finished, []);
        } else {
            assert.deepEqual(result.finished, [{ response: result.response, sessionClosed: true, locked: true,
                journal: false, folders, metadata: result.response.metadata, events }]);
            assert.equal(result.locked, false);
        }
        const next = read('diagnostics.history.json');
        if (mode === 'history-error') {
            assert.deepEqual(next, events);
        } else {
            assert.equal(next.length, events.length + 1);
            assert.equal(next.at(-1).action, action);
            assert.equal(next.at(-1).transactionId, result.response.transactionId);
        }
        events = next;
    }
    const stale = save('success', 'stale', id, revision - 1);
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.finished, []);
    assert.deepEqual(read('diagnostics.history.json'), events);
});
