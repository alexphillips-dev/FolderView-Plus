import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    compareSanitizedSupportBundles,
    renderSupportBundleComparisonMarkdown
} from '../scripts/lib/support_bundle_compare.mjs';

const bundle = (overrides = {}) => ({
    bundleMeta: { privacyMode: 'sanitized', schemaVersion: 2, pluginVersion: '2026.07.25.01' },
    system: { unraidVersion: '7.3.2', userAgent: 'private' },
    pluginState: { folderCount: 4, folderName: 'ui-aabbcc' },
    runtimeState: { docker: { status: 'healthy', renderedWidth: 900 } },
    redactionManifest: { mode: 'sanitized', hashedCount: 12 },
    ...overrides
});

const v3Bundle = (overrides = {}) => bundle({
    bundleMeta: { privacyMode: 'sanitized', bundleType: 'FolderViewPlusSupportBundle', bundleVersion: 3, schemaVersion: 2 },
    incidentSummary: { status: 'info', errorCount: 0, warningCount: 0, totalIssues: 0 },
    incidentTimeline: { events: [], retainedCount: 0, omittedCount: 0 },
    captureStatus: { server: { status: 'captured' }, browser: { status: 'pending' } },
    uiTelemetry: {},
    healthAndHistory: {},
    ...overrides
});

const runtime = (state, entryCount, historyStatus) => ({
    docker: { autostart: { state, entryCount, historyStatus, recentOperations: [] } }
});

const capturedBrowserManifest = {
    mode: 'sanitized',
    browserPrivacySelfCheck: { scope: 'uiTelemetry', status: 'passed', violationCount: 0 },
    privacySelfCheck: { scope: 'bundle', status: 'passed', violationCount: 0, browserStatus: 'captured' }
};

test('comparator reports bounded privacy-safe structural differences', () => {
    const report = compareSanitizedSupportBundles(
        bundle(),
        bundle({
            system: { unraidVersion: '7.2.0', userAgent: 'different-private' },
            pluginState: { folderCount: 5, folderName: 'ui-ddeeff' },
            runtimeState: { docker: { status: 'degraded', renderedWidth: 700 } }
        })
    );
    assert.ok(report.differences.some((row) => row.path === 'system.unraidVersion'));
    assert.ok(report.differences.some((row) => row.path === 'pluginState.folderCount'));
    assert.equal(report.differences.some((row) => /userAgent|folderName/.test(row.path)), false);
    const markdown = renderSupportBundleComparisonMarkdown(report);
    assert.match(markdown, /Support Bundle Comparison/);
    assert.doesNotMatch(markdown, /different-private|ui-ddeeff/);
});

test('comparator refuses full or unmanifested bundles', () => {
    assert.throws(
        () => compareSanitizedSupportBundles({ bundleMeta: { privacyMode: 'full' }, redactionManifest: { mode: 'full' } }, bundle()),
        /not a sanitized support bundle/
    );
    assert.throws(
        () => compareSanitizedSupportBundles({ bundleMeta: { privacyMode: 'sanitized' } }, bundle()),
        /redaction manifest/
    );
});

test('comparator includes refresh-loop, busy, API mismatch, mutation, and transfer regressions', () => {
    const telemetry = (loadlist, mutationRecords, transferBytes, status) => ({
        dockerDiagnostics: {
            refreshDiagnostics: {
                verdict: { status, fullReloads: loadlist, renders: loadlist },
                totals: { loadlist, listview: loadlist, requests: loadlist },
                apiMismatch: { observedCount: loadlist, providerOnlyCount: 0, runtimeOnlyCount: loadlist },
                nativeBusy: { passCount: loadlist, cycleCount: 1 },
                completedSessions: Array.from({ length: loadlist }, () => ({ privateName: 'ui-private' }))
            }
        },
        runtimePerformance: {
            surfaces: {
                docker: {
                    workload: {
                        mutations: { records: mutationRecords },
                        resources: { transferBytes }
                    }
                }
            }
        }
    });
    const report = compareSanitizedSupportBundles(
        bundle({ uiTelemetry: telemetry(1, 100, 2048, 'healthy') }),
        bundle({ uiTelemetry: telemetry(7, 8000, 1048576, 'confirmed') })
    );
    const paths = new Set(report.differences.map((row) => row.path));
    assert.equal(paths.has('uiTelemetry.dockerDiagnostics.refreshDiagnostics.verdict.status'), true);
    assert.equal(paths.has('uiTelemetry.dockerDiagnostics.refreshDiagnostics.totals.loadlist'), true);
    assert.equal(paths.has('uiTelemetry.dockerDiagnostics.refreshDiagnostics.apiMismatch.observedCount'), true);
    assert.equal(paths.has('uiTelemetry.dockerDiagnostics.refreshDiagnostics.nativeBusy.passCount'), true);
    assert.equal(paths.has('uiTelemetry.dockerDiagnostics.refreshDiagnostics.completedSessions[]#count'), true);
    assert.equal(paths.has('uiTelemetry.runtimePerformance.surfaces.docker.workload.mutations.records'), true);
    assert.equal(paths.has('uiTelemetry.runtimePerformance.surfaces.docker.workload.resources.transferBytes'), true);
    assert.doesNotMatch(JSON.stringify(report), /ui-private/);
});

test('saved v2 and v3 bundles compare autostart state changes with the same entry count', () => {
    for (const [left, right] of [[bundle, bundle], [bundle, v3Bundle], [v3Bundle, bundle], [v3Bundle, v3Bundle]]) {
        const report = compareSanitizedSupportBundles(
            left({ runtimeState: runtime('ready', 32, 'empty') }),
            right({ runtimeState: runtime('unreadable', 32, 'unavailable') })
        );
        assert.deepEqual(report.differences.find((row) => row.path === 'runtimeState.docker.autostart.state'), {
            path: 'runtimeState.docker.autostart.state', left: 'ready', right: 'unreadable'
        });
        assert.ok(report.differences.some((row) => row.path === 'runtimeState.docker.autostart.historyStatus'));
        assert.ok(!report.differences.some((row) => row.path === 'runtimeState.docker.autostart.entryCount'));
    }
});

test('v3 comparison includes bounded evidence and shows unknown counts separately from absent fields', () => {
    const v3 = v3Bundle({
        runtimeState: runtime('unreadable', null, 'unavailable'),
        incidentSummary: { status: 'warning', warningCount: 1, latestOperation: {
            source: 'autostart', surface: 'docker', operation: 'enable-folder', outcome: 'verified',
            affectedCount: 5, correlationId: 'private-timeline-value'
        } },
        incidentTimeline: { events: [{ detail: 'private-timeline-value' }], retainedCount: 1, omittedCount: 4 },
        captureStatus: {
            server: { status: 'captured' }, browser: { status: 'captured' },
            browserRequests: { status: 'truncated', omittedCount: 7 },
            dockerBulkTrace: { status: 'empty', omittedCount: 0 },
            dockerRequestTrace: { status: 'captured', omittedCount: 0 }
        },
        redactionManifest: capturedBrowserManifest,
        uiTelemetry: { dashboardVisual: { docker: {
            freshness: 'stale', latest: { layout: { preference: 'inset', folderGrid: { renderedColumns: 4 } } }
        } } }
    });
    const report = compareSanitizedSupportBundles(bundle({ runtimeState: {} }), v3);
    const paths = new Set(report.differences.map(({ path }) => path));
    for (const path of [
        'incidentSummary.status', 'incidentSummary.latestOperation.affectedCount', 'incidentSummary.latestOperation.outcome',
        'incidentTimeline.events[]#count', 'incidentTimeline.omittedCount',
        'captureStatus.browser.status', 'captureStatus.browserRequests.status', 'captureStatus.browserRequests.omittedCount',
        'captureStatus.dockerBulkTrace.status', 'captureStatus.dockerBulkTrace.omittedCount',
        'captureStatus.dockerRequestTrace.status', 'captureStatus.dockerRequestTrace.omittedCount',
        'uiTelemetry.dashboardVisual.docker.latest.layout.folderGrid.renderedColumns'
    ]) assert.equal(paths.has(path), true);
    assert.deepEqual(report.differences.find((row) => row.path === 'runtimeState.docker.autostart.entryCount'), {
        path: 'runtimeState.docker.autostart.entryCount', left: '(missing)', right: null
    });
    assert.doesNotMatch(JSON.stringify(report), /private-timeline-value/);
});

test('comparator ignores arbitrary keys and forged values in equivalent sanitized bundles', () => {
    const clean = bundle({ runtimeState: runtime('ready', 32, 'empty') });
    const forged = structuredClone(clean);
    forged.pluginState['private-folder-name'] = { count: 99 };
    forged.pluginState.privateKeys = { 'private-name': ['secret-item'] };
    forged.pluginState.folderCount = 'private-count';
    forged.system.unraidVersion = 'https://private.local';
    forged.bundleMeta.pluginVersion = '192.168.1.4';
    forged.runtimeState.docker.autostart.state = 'private-name';
    forged.runtimeState.docker.autostart.entryCount = -100;
    forged.runtimeState.docker.autostart.recentOperations.push({
        operation: 'https://private.local', outcome: 'private-outcome', affectedCount: ['secret-item']
    });
    const report = compareSanitizedSupportBundles(clean, forged);
    const serialized = `${JSON.stringify(report)}\n${renderSupportBundleComparisonMarkdown(report)}`;
    assert.doesNotMatch(serialized, /private|secret|192\.168\.1\.4|-100/);
    assert.equal(report.differences.some((row) => row.path === 'runtimeState.docker.autostart.state'), true);
    const selfComparison = compareSanitizedSupportBundles(clean, clean);
    assert.equal(selfComparison.differenceCount, 0);
    assert.match(renderSupportBundleComparisonMarkdown(selfComparison), /No differences/);
});

test('comparison requires supported export envelopes and rejects malformed or conflicting inputs', () => {
    const { bundleMeta } = v3Bundle();
    const cases = [
        [[], /not a support-bundle object/],
        [bundle({ redactionManifest: [] }), /redaction manifest/],
        [bundle({ redactionManifest: { mode: 'full' } }), /not a sanitized support bundle/],
        [v3Bundle({ bundleMeta: { ...bundleMeta, bundleVersion: 4 } }), /unsupported support-bundle version/],
        [v3Bundle({ bundleMeta: { ...bundleMeta, bundleType: 'other' } }), /unexpected support-bundle type/],
        [v3Bundle({ bundleMeta: { ...bundleMeta, previewOnly: true } }), /is a preview/],
        [v3Bundle({ redactionManifest: { mode: 'sanitized', previewOnly: true } }), /is a preview/],
        [v3Bundle({ captureStatus: undefined }), /incomplete v3 support-bundle envelope/],
        [v3Bundle({ incidentTimeline: { events: {} } }), /incomplete v3 support-bundle envelope/]
    ];
    for (const [input, error] of cases) assert.throws(() => compareSanitizedSupportBundles(input, bundle()), error);
});

test('v3 comparison accepts empty server-side telemetry and requires current validation for populated browser data', () => {
    const serverOnly = v3Bundle();
    const staleTelemetry = { requestActivity: { failures: 1, count: 8, retries: 2 } };
    const browserCapture = { server: { status: 'captured' }, browser: { status: 'captured' } };
    const browserArtifact = v3Bundle({
        uiTelemetry: staleTelemetry, captureStatus: browserCapture, redactionManifest: capturedBrowserManifest
    });
    const report = compareSanitizedSupportBundles(serverOnly, browserArtifact);
    assert.ok(report.differences.some((row) => row.path === 'uiTelemetry.requestActivity.failures' && row.right === 1));
    assert.ok(report.differences.some((row) => row.path === 'uiTelemetry.requestActivity.count' && row.right === 8));
    assert.ok(report.differences.some((row) => row.path === 'uiTelemetry.requestActivity.retries' && row.right === 2));
    const legacy = structuredClone(browserArtifact);
    legacy.uiTelemetry.requestActivity = { requests: 8, failures: 1, retries: 2 };
    assert.deepEqual(compareSanitizedSupportBundles(legacy, browserArtifact).differences, []);

    const unavailable = { ...browserCapture, browser: { status: 'unavailable' } };
    assert.doesNotThrow(() => compareSanitizedSupportBundles(serverOnly, v3Bundle({ captureStatus: unavailable })));
    for (const artifact of [
        v3Bundle({ uiTelemetry: staleTelemetry }),
        v3Bundle({ uiTelemetry: staleTelemetry, captureStatus: unavailable }),
        v3Bundle({ uiTelemetry: staleTelemetry, captureStatus: browserCapture }),
        { ...browserArtifact, captureStatus: unavailable },
        { ...browserArtifact, redactionManifest: { ...capturedBrowserManifest,
            privacySelfCheck: capturedBrowserManifest.browserPrivacySelfCheck } },
        { ...browserArtifact, redactionManifest: { ...capturedBrowserManifest,
            browserPrivacySelfCheck: { ...capturedBrowserManifest.browserPrivacySelfCheck, violationCount: 1 } } },
        { ...browserArtifact, redactionManifest: { ...capturedBrowserManifest,
            privacySelfCheck: { ...capturedBrowserManifest.privacySelfCheck, browserStatus: 'unavailable' } } }
    ]) assert.throws(() => compareSanitizedSupportBundles(artifact, serverOnly), /browser telemetry without v3 privacy validation/);
});

test('comparison distinguishes the latest autostart UI verification outcomes', () => {
    const bundleWithOutcome = (outcome) => v3Bundle({ incidentSummary: { latestOperation: {
        source: 'browser', surface: 'docker', operation: 'autostart-ui-verification', outcome
    } } });
    const report = compareSanitizedSupportBundles(bundleWithOutcome('confirmed'), bundleWithOutcome('mismatch'));
    assert.deepEqual(report.differences, [
        { path: 'incidentSummary.latestOperation.outcome', left: 'confirmed', right: 'mismatch' }
    ]);
});

test('CLI read and parse errors omit private filenames and malformed input excerpts', (context) => {
    const directory = mkdtempSync(join(tmpdir(), 'fvplus-bundle-comparison-'));
    context.after(() => rmSync(directory, { recursive: true, force: true }));
    const script = fileURLToPath(new URL('../scripts/compare_support_bundles.mjs', import.meta.url));
    const valid = join(directory, 'valid.json');
    const malformed = join(directory, 'private-malformed.json');
    const missing = join(directory, 'private-missing.json');
    writeFileSync(valid, JSON.stringify(bundle()));
    writeFileSync(malformed, 'private-malformed-input');

    const readError = spawnSync(process.execPath, [script, missing, valid], { encoding: 'utf8' });
    assert.equal(readError.status, 1);
    assert.match(readError.stderr, /Left support bundle could not be read/);
    assert.doesNotMatch(readError.stderr, /private-missing/);

    const parseError = spawnSync(process.execPath, [script, valid, malformed], { encoding: 'utf8' });
    assert.equal(parseError.status, 1);
    assert.match(parseError.stderr, /Right support bundle contains invalid JSON/);
    assert.doesNotMatch(parseError.stderr, /private-malformed/);
});
