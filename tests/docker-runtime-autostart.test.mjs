import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

const withoutTimestamp = ({ timestamp, ...event }) => {
    assert.match(timestamp, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    return event;
};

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

test('a managed wait handoff leaves duplicate records and mixed line endings intact', () => {
    const plan = { mode: 'custom-batches', batches: [{
        id: 'batch', delay: 30, items: ['outside', 'member-b'].map(name => ({ type: 'container', name }))
    }] };
    const disabled = run({ plan, scope: 'container', targets: [target('member-b')],
        nativeAutostart: 'outside 19\r\nmember-b 30\noutside 7\n' });
    assert.equal(disabled.responseStatus, 200);
    assert.equal(disabled.native, 'outside 30\r\noutside 7\n');
    assert.deepEqual(disabled.batchWaitState.active, { outside: { applied: 'outside 30', original: 'outside 19' } });
    const enabled = run({ plan, scope: 'container', enabled: '1', targets: [target('member-b', false)],
        nativeAutostart: disabled.native, batchWaitState: disabled.batchWaitState });
    assert.equal(enabled.responseStatus, 200);
    assert.equal(enabled.native, 'outside 19\r\noutside 7\nmember-b 30\n');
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

test('support bundle persists scoped autostart outcomes with verified counts only', () => {
    const requestTraceId = 'fv-mtzgc6sh-11223344';
    const changed = run({ bundleAfter: 'sanitized', requestTraceId });
    const { state, entryCount, historyStatus, recentOperations } = changed.autostartDiagnostics;
    assert.equal(state, 'ready');
    assert.equal(entryCount, 4);
    assert.equal(historyStatus, 'captured');
    assert.deepEqual(recentOperations.map(withoutTimestamp), [{ operation: 'disable-folder', outcome: 'verified',
        requestedCount: 2, affectedCount: 2, beforeEntryCount: 6, afterEntryCount: 4 }]);
    assert.deepEqual(changed.incidentTimeline.events.find(event => event.source === 'autostart'), {
        ...recentOperations[0], source: 'autostart', surface: 'docker',
        correlationId: 'link-' + createHash('sha256')
            .update('fvplus-support-v3:' + changed.bundleSaltHash + ':' + requestTraceId).digest('hex').slice(0, 32)
    });
    assert.ok(Object.keys(changed.after).some(name => name.endsWith('docker-autostart-history.json')));

    for (const [overrides, outcome, affectedCount, beforeEntryCount, afterEntryCount] of [
        [{ nativeAutostart: outsideScope }, 'no-change', 0, 4, 4],
        [{ targets: [target('member-a')] }, 'rejected', null, 6, null],
        [{ nativeOrderLockHeld: true }, 'busy', null, 6, null]
    ]) {
        const result = run({ ...overrides, bundleAfter: 'sanitized' });
        assert.deepEqual(result.autostartDiagnostics.recentOperations.map(withoutTimestamp), [{
            operation: 'disable-folder', outcome, requestedCount: overrides.targets?.length ?? 2,
            affectedCount, beforeEntryCount, afterEntryCount
        }]);
    }

    const failedWrite = run({ bundleAfter: 'sanitized', blockBatchWaitWrite: true, plan: { mode: 'custom-batches',
        batches: [{ id: 'batch', delay: 30, items: ['outside', 'member-b'].map(name => ({ type: 'container', name })) }] } });
    assert.equal(failedWrite.response?.ok, false);
    assert.equal(failedWrite.native, nativeAutostart);
    assert.deepEqual(failedWrite.autostartDiagnostics.recentOperations.map(withoutTimestamp), [{
        operation: 'disable-folder', outcome: 'write-failed', requestedCount: 2,
        affectedCount: null, beforeEntryCount: 6, afterEntryCount: null
    }]);

    const unavailableHistory = run({ failAutostartHistory: true, bundleAfter: 'sanitized' });
    assert.equal(unavailableHistory.response?.changedCount, 2);
    assert.equal(unavailableHistory.native, outsideScope);
    assert.equal(unavailableHistory.autostartDiagnostics.historyStatus, 'unavailable');
    assert.deepEqual(unavailableHistory.autostartDiagnostics.recentOperations, []);

    const malformedHistory = run({ operation: 'preview', autostartHistory: { invalid: true }, bundleAfter: 'sanitized' });
    assert.equal(malformedHistory.autostartDiagnostics.historyStatus, 'unavailable');
    assert.deepEqual(malformedHistory.autostartDiagnostics.recentOperations, []);
});

test('support bundle reports cleanup and sync separately and distinguishes missing, empty and unreadable files', () => {
    const reviewToken = createHash('sha256').update(JSON.stringify([
        createHash('sha256').update(nativeAutostart).digest('hex'), ['stale']
    ])).digest('hex');
    const cleanup = run({ operation: 'cleanup-apply', reviewToken, bundleAfter: 'full' });
    assert.deepEqual(cleanup.autostartDiagnostics.recentOperations.map(withoutTimestamp), [{
        operation: 'cleanup', outcome: 'verified', requestedCount: 1, affectedCount: 1, beforeEntryCount: 6, afterEntryCount: 5
    }]);
    const sync = run({ operation: 'start-sync', bundleAfter: 'sanitized' });
    const [event] = sync.autostartDiagnostics.recentOperations.map(withoutTimestamp);
    assert.equal(event.operation, 'order-sync');
    assert.equal(event.outcome, 'verified');
    assert.equal(event.requestedCount, 5);
    assert.ok(event.affectedCount > 0 && event.affectedCount <= event.requestedCount);
    assert.equal(event.beforeEntryCount, 6);
    assert.equal(event.afterEntryCount, 6);

    const staleFirst = run({ operation: 'start-sync', dockerFolders: {},
        nativeAutostart: 'stale 39\noutside 19\n', bundleAfter: 'sanitized' });
    assert.equal(staleFirst.native, 'outside 19\nstale 39\n');
    assert.equal(staleFirst.autostartDiagnostics.recentOperations[0]?.affectedCount, 1);

    const transaction = run({ operation: 'batch', bundleAfter: 'sanitized' });
    assert.equal(transaction.response?.ok, true);
    assert.equal(transaction.autostartDiagnostics.recentOperations[0]?.outcome, 'transaction-write-verified');

    for (const [overrides, state, entryCount] of [
        [{ nativeAutostartMissing: true }, 'missing', 0],
        [{ nativeAutostart: '\r\n\n' }, 'empty', 0],
        [{ nativeAutostartUnreadable: true }, 'unreadable', null]
    ]) {
        const preview = run({ ...overrides, operation: 'preview', bundleAfter: 'sanitized' });
        assert.deepEqual(preview.autostartDiagnostics, { state, entryCount, historyStatus: 'empty', recentOperations: [] });
    }
});

test('support bundle bounds and allowlists stored autostart history in both export modes', () => {
    const autostartHistory = Array.from({ length: 21 }, (_, requestedCount) => ({
        timestamp: '2026-11-28T12:00:00Z', operation: 'disable-container', outcome: 'verified', requestedCount,
        affectedCount: 'PRIVATE_VALUE', beforeEntryCount: 1, afterEntryCount: 0, name: 'PRIVATE_VALUE'
    }));
    autostartHistory.push({ ...autostartHistory[0], operation: 'PRIVATE_VALUE' });
    for (const bundleAfter of ['sanitized', 'full']) {
        const { autostartDiagnostics } = run({ operation: 'preview', bundleAfter, autostartHistory });
        assert.equal(autostartDiagnostics.recentOperations.length, 19);
        assert.equal(autostartDiagnostics.recentOperations[0].requestedCount, 20);
        assert.equal(autostartDiagnostics.recentOperations.at(-1).requestedCount, 2);
        assert.equal(autostartDiagnostics.recentOperations[0].affectedCount, null);
        assert.doesNotMatch(JSON.stringify(autostartDiagnostics), /PRIVATE_VALUE/);
    }
});
