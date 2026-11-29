import test from 'node:test';
import assert from 'node:assert/strict';
import { runInventoryRepair } from './helpers/runtime-inventory-fixture.mjs';

const names = ['outside', 'member-a', 'member-b', 'nested', 'compose'];
const docker = names.map((name, index) => ({
    Id: String(index + 1).repeat(64), Names: [`/${name}`], Image: 'fixture/image:latest', State: 'exited',
    Labels: { 'net.unraid.docker.managed': name === 'compose' ? 'composeman' : 'dockerman' }
}));
const dockerFolders = {
    parent: { name: 'Parent', containers: ['member-a', 'member-b', 'compose'] },
    child: { name: 'Child', parentId: 'parent', containers: ['nested'] },
    sibling: { name: 'Sibling', containers: ['outside'] }
};
const target = (name, autostart = true) => ({ name, id: docker.find(entry => entry.Names[0] === `/${name}`).Id, autostart });
const nativeAutostart = 'outside 19\r\nmember-a 7\nnested 51\nmember-b 65\r\ncompose 90\nstale 39\n';
const outsideScope = 'outside 19\r\nnested 51\ncompose 90\nstale 39\n';
const run = (overrides = {}) => runInventoryRepair({
    type: 'docker', scenario: 'healthy', operation: 'runtime-start-toggle',
    folderId: 'parent', scope: 'folder', enabled: '0', targets: [target('member-a'), target('member-b')],
    docker, dockerFolders, nativeAutostart, ...overrides
});

test('a folder autostart action preserves byte-for-byte records outside its direct managed members', () => {
    for (const mode of ['docker-page', 'unmanaged']) {
        const result = run({ plan: { mode } });
        assert.equal(result.responseStatus, 200);
        assert.equal(result.response?.enabled, false);
        assert.equal(result.response?.changedCount, 2);
        assert.equal(result.native, outsideScope);
        assert.equal(result.nativeMode, result.nativeModeBefore);
    }
    const repeated = run({ nativeAutostart: outsideScope });
    assert.equal(repeated.response?.changedCount, 0);
    assert.equal(repeated.native, outsideScope);
});

test('a preview autostart action edits only the reviewed container in its direct folder', () => {
    const result = run({ scope: 'container', targets: [target('member-b')] });
    assert.equal(result.responseStatus, 200);
    assert.equal(result.response?.changedCount, 1);
    assert.equal(result.native, nativeAutostart.replace('member-b 65\r\n', ''));
});

test('a managed batch transfers only its own wait across folders when its enabled tail changes', () => {
    const plan = { mode: 'custom-batches', containerWaits: { nested: 99 }, batches: [{
        id: 'batch', delay: 30, items: ['outside', 'member-b'].map(name => ({ type: 'container', name }))
    }] };
    const disabled = run({ plan, nativeAutostart: nativeAutostart.replace('member-b 65', 'member-b 30'),
        batchWaitState: { active: { 'member-b': { applied: 'member-b 30', original: 'member-b 65' } } } });
    assert.equal(disabled.responseStatus, 200);
    assert.equal(disabled.response?.changedCount, 2);
    assert.equal(disabled.native, outsideScope.replace('outside 19', 'outside 30'));
    assert.deepEqual(disabled.batchWaitState.active, { outside: { applied: 'outside 30', original: 'outside 19' } });

    const enabled = run({ plan, scope: 'container', enabled: '1', targets: [target('member-b', false)],
        nativeAutostart: disabled.native, batchWaitState: disabled.batchWaitState });
    assert.equal(enabled.responseStatus, 200);
    assert.equal(enabled.response?.changedCount, 1);
    assert.match(enabled.native, /^member-b 30$/m);
    assert.equal(enabled.native.replace('member-b 30\n', ''), outsideScope);
    assert.deepEqual(enabled.batchWaitState.active, { 'member-b': { applied: 'member-b 30', original: 'member-b' } });
});

test('folder and preview autostart reject changed identities, scope or reviewed state without a native write', () => {
    for (const overrides of [
        { targets: [target('member-a'), { ...target('member-b'), id: 'f'.repeat(64) }] },
        { targets: [target('member-a')] },
        { targets: [target('member-a'), target('member-b'), target('compose')] },
        { targets: [target('member-a', false), target('member-b')] },
        { scope: 'container', targets: [target('nested')] },
        { scenario: 'failed-list' },
        { syncLock: 'held' },
        { failNativeWrite: true },
        { withoutToken: true }
    ]) {
        const result = run(overrides);
        assert.equal(result.response?.ok, false, JSON.stringify(overrides));
        assert.equal(result.native, nativeAutostart, JSON.stringify(overrides));
    }
    const duplicate = run({ targets: [target('member-a'), target('member-a')] });
    assert.equal(duplicate.response?.ok, false);
    assert.equal(duplicate.native, nativeAutostart);
});

test('explicit first enable can create autostart, while a missing disable and an unreadable path leave it alone', () => {
    const targets = [target('member-a', false), target('member-b', false)];
    const off = run({ nativeAutostartMissing: true, targets });
    assert.equal(off.responseStatus, 200);
    assert.equal(off.response?.changedCount, 0);
    assert.equal(off.native, null);

    const on = run({ nativeAutostartMissing: true, targets, enabled: '1' });
    assert.equal(on.responseStatus, 200);
    assert.equal(on.response?.changedCount, 2);
    assert.equal(on.native, 'member-a\nmember-b\n');

    const unreadable = run({ nativeAutostartUnreadable: true, targets, enabled: '1' });
    assert.equal(unreadable.response?.ok, false);
    assert.equal(unreadable.native, null);
});
