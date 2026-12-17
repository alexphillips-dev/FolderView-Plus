import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = file => {
    const maps = [];
    class TrackingMap extends Map {
        constructor(...args) {
            super(...args);
            maps.push(this);
        }
    }
    const module = { exports: {} };
    const window = {};
    vm.runInNewContext(fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/' + file, 'utf8'),
        { module, window, Map: TrackingMap, console });
    return { api: module.exports, retained: key => maps.some(map => map.has(key)) };
};

test('transport forgets settled keys without accepting a late decode after key reuse', async () => {
    const { api, retained } = load('runtime.transport.core.js');
    const pending = [];
    const client = api.createClient({ fetch: () => new Promise(resolve => pending.push(resolve)) });
    const staleKey = 'per-member';
    const query = () => client.query('query Fixture { __typename }', {}, { staleKey });
    const reply = value => ({ ok: true, status: 200, json: async () => ({ data: { value } }) });
    const { promise, resolve } = Promise.withResolvers();
    const first = query();
    pending.shift()({ ok: true, json: () => promise });
    await new Promise(done => setImmediate(done));
    const second = query();
    pending.shift()(reply(2));
    assert.equal((await second).value, 2);
    assert.equal(retained(staleKey), false);
    const third = query();
    resolve({ data: { value: 1 } });
    await assert.rejects(first, error => error.category === 'stale-response');
    assert.equal(retained(staleKey), true);
    pending.shift()(reply(3));
    assert.equal((await third).value, 3);
    assert.equal(retained(staleKey), false);
    const failed = query();
    pending.shift()({ ok: false, status: 500, json: async () => ({}) });
    await assert.rejects(failed, error => error.category === 'service-unavailable');
    assert.equal(retained(staleKey), false);
});

test('action keys live only through queued work and do not become current again on reuse', async () => {
    const { api, retained } = load('runtime.shared-primitives.js');
    const key = 'pin:fixture';
    const runner = api.createSafeUiActionRunner({ onError() {} });
    const gate = Promise.withResolvers();
    let firstIntent;
    const first = runner.run(key, intent => {
        firstIntent = intent;
        return gate.promise;
    });
    await assert.rejects(runner.run(key, () => {}, {
        queueIfBusy: true, onIntent() { throw new Error('Optimistic UI failed'); }
    }), /Optimistic UI failed/);
    assert.ok(firstIntent.isLatest());
    const next = runner.run(key, intent => intent.isLatest(), { queueIfBusy: true });
    assert.equal(firstIntent.isLatest(), false);
    assert.ok(retained(key));
    gate.resolve();
    await first;
    assert.equal((await next).value, true);
    assert.equal(retained(key), false);
    const result = await runner.run(key, intent => !firstIntent.isLatest() && intent.isLatest());
    assert.equal(result.value, true);
    assert.equal(retained(key), false);
    await assert.rejects(runner.run(key, () => {}, { onIntent() { throw new Error('Initial failure'); } }));
    assert.equal(retained(key), false);
});
