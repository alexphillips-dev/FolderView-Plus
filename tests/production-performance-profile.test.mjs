import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { idleCpuPercent, validateProfile, profileViewports, profileTable } from '../scripts/lib/production-perf-profile.mjs';
import { runProductionPerformance } from '../scripts/production_performance_benchmarks.mjs';

test('both screen sizes require budgets for every page and reject missing samples and regressions', () => {
    const budgets = JSON.parse(fs.readFileSync('scripts/production_perf_profile_budgets.json'));
    for (const key of Object.keys(profileViewports)) for (const surface of ['settings', 'docker', 'vm', 'dashboard']) {
        const limits = budgets[key][surface];
        assert.deepEqual(validateProfile(limits, limits), []);
        for (const metric of ['readyMs', 'interactionMs', 'requests', 'scriptRequests', 'responseBytes',
            'heapBytes', 'liveObservers', 'listeners', 'activeIntervals']) {
            assert.throws(() => validateProfile({ ...limits, [metric]: undefined }, limits), /Invalid profile/);
            assert.equal(validateProfile({ ...limits, [metric]: limits[metric] + 1 }, limits).length, 1);
        }
    }
    assert.throws(() => validateProfile({}, {}), /Missing/);
    assert.match(profileTable({}), /interactionMs.*liveObservers/);
});

test('CPU percentages use elapsed time and reject unavailable or reversed clocks', () => {
    const start = { Timestamp: 10, ThreadTime: 5 };
    assert.equal(idleCpuPercent(start, { Timestamp: 12, ThreadTime: 5.5 }), 25);
    assert.throws(() => idleCpuPercent(start, start), /CPU/);
    assert.throws(() => idleCpuPercent(start, { Timestamp: 12 }), /CPU/);
    assert.throws(() => idleCpuPercent(start, { Timestamp: 12, ThreadTime: 3 }), /CPU/);
});

test('profile comparisons cannot overwrite startup baselines, change inventory or bypass regular checks', async () => {
    await assert.rejects(runProductionPerformance({ profile: 'desktop', updateBaseline: true }), /baseline update/);
    await assert.rejects(runProductionPerformance({ profile: 'phone', scenarioName: 'extreme' }), /normal inventory/);
    await assert.rejects(runProductionPerformance({ profile: 'unknown' }), /desktop/);
    await assert.rejects(runProductionPerformance({ collect: true }), /requires a profile/);
});
