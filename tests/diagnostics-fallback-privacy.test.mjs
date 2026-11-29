import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash, webcrypto } from 'node:crypto';

const scripts = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const activitySource = fs.readFileSync(scripts + 'folderviewplus.activity-diagnostics.js', 'utf8');
const telemetrySource = fs.readFileSync(scripts + 'folderviewplus.support-bundle-telemetry.js', 'utf8');
const secrets = ['SyntheticPrivateHost', 'SyntheticSecret', 'SyntheticVm', 'SyntheticPath'];
const createHarness = (collector = 'missing', options = {}) => {
    const downloads = [], errors = [], clipboard = [];
    const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    const location = { href: 'https://SyntheticPrivateHost/Settings?token=SyntheticSecret', pathname: '/Settings' };
    const navigator = { clipboard: { writeText: async text => clipboard.push(text) } };
    const window = { document, location, navigator, addEventListener() {},
        downloadFile: (_name, text) => downloads.push(JSON.parse(text)), showError: (...args) => errors.push(args) };
    if (options.requests) window.FolderViewPlusRequest = { diagnostics: () => options.requests };
    if (options.crypto) window.crypto = options.crypto;
    if (options.uiState) window.FolderViewPlusUiStateDiagnostics = { collect: () => options.uiState };
    if (collector === 'partial') window.FolderViewPlusSupportBundleTelemetry = { createApi: () => ({}) };
    const context = vm.createContext({ window, globalThis: window, document, location, navigator, URL, console,
        setTimeout: () => 0, clearTimeout() {}, $: () => ({ length: 0 }), prefsByType: {}, fatalBanner: null,
        localStorage: { getItem: key => key === 'fv.support.bundle.docker.bulkUpdateTrace.v1' && options.dockerTrace
            ? JSON.stringify(options.dockerTrace) : null },
        getEffectiveThemeCompatibilityMode: () => 'auto',
        apiGetJson: async url => ({ ok: true, bundle: {
            bundleMeta: { privacyMode: new URL(url, 'https://fixture.invalid').searchParams.get('privacy') },
            pluginState: { docker: { counts: { folders: 3 } } },
            healthAndHistory: { summary: { issueCount: 2 } },
            ...structuredClone(options.bundle || {})
        } }), apiPostText: async () => {}, describeTrackedEvent: () => '' });
    if (collector === 'healthy') vm.runInContext(telemetrySource, context);
    vm.runInContext(activitySource, context);
    const api = window.FolderViewPlusDiagnostics;
    api.recordRequestErrorTelemetry('GET', '/private/SyntheticPath?token=SyntheticSecret', new Error('SyntheticVm rejected SyntheticSecret'));
    return { api, downloads, errors, clipboard };
};

for (const collector of ['missing', 'partial']) {
    test(`sanitized diagnostics exports omit raw browser data when telemetry is ${collector}`, async () => {
        const fixture = createHarness(collector);
        await fixture.api.exportSupportBundleByMode();
        await fixture.api.exportDiagnosticsByMode();
        await fixture.api.copyIssueReport();
        assert.equal(fixture.downloads.length, 2);
        assert.equal(fixture.clipboard.length, 1);
        assert.deepEqual(fixture.errors, []);
        for (const payload of fixture.downloads) {
            assert.equal(payload.bundleMeta.privacyMode, 'sanitized');
            assert.equal(payload.pluginState.docker.counts.folders, 3);
            assert.equal(payload.healthAndHistory.summary.issueCount, 2);
            assert.deepEqual(payload.uiTelemetry, {});
        }
        for (const secret of secrets) {
            assert.equal(JSON.stringify(fixture.downloads).includes(secret), false, secret);
            assert.equal(fixture.clipboard[0].includes(secret), false, secret);
        }
        assert.equal(fixture.api.getRequestErrorDiagnosticsSnapshot().last.message, 'SyntheticVm rejected SyntheticSecret');
    });
}

test('explicit full diagnostics retains browser evidence when the telemetry module is missing', async () => {
    const fixture = createHarness();
    await fixture.api.exportSupportBundleByMode('full');
    assert.equal(fixture.downloads.length, 1);
    assert.equal(fixture.downloads[0].bundleMeta.privacyMode, 'full');
    for (const secret of secrets) assert.equal(JSON.stringify(fixture.downloads[0]).includes(secret), true);
    assert.deepEqual(fixture.errors, []);
});

test('healthy telemetry keeps the established redactor and browser section for sanitized exports', async () => {
    const fixture = createHarness('healthy');
    await fixture.api.exportSupportBundleByMode();
    assert.equal(fixture.downloads.length, 1);
    assert.ok(fixture.downloads[0].uiTelemetry.requestErrors);
    assert.ok(fixture.downloads[0].redactionManifest.privacySelfCheck);
    assert.deepEqual(fixture.errors, []);
    assert.equal(JSON.stringify(fixture.downloads[0]).includes('https://SyntheticPrivateHost/Settings?token=SyntheticSecret'), false);
});

const v3 = (mode = 'sanitized', check = 'passed') => ({
    bundleMeta: { bundleVersion: 3, privacyMode: mode, bundleSaltHash: '375c4e3a5fd82bc1' },
    incidentSummary: { status: 'healthy' },
    incidentTimeline: { events: [], retainedCount: 0, omittedCount: 0 },
    captureStatus: { server: { status: 'captured', capturedAt: null },
        browser: { status: 'pending', capturedAt: null }, timeline: { status: 'empty', capturedAt: null } },
    redactionManifest: { mode, serverPrivacySelfCheck: { scope: 'server', status: check, violationCount: 0 } }
});

for (const crypto of [undefined, webcrypto]) {
    test('v3 links matching server, request and UI evidence ' + (crypto ? 'with Web Crypto' : 'on plain HTTP'), async () => {
        const bundle = v3();
        const traceId = 'fv-mkcbc3dy-ae376fe0';
        const transactionId = 'tx-mkcbc3dy-ae376fe0';
        const correlationId = 'link-' + createHash('sha256').update('fvplus-support-v3:' + bundle.bundleMeta.bundleSaltHash + ':' + traceId)
            .digest('hex').slice(0, 32);
        const serverEvent = { source: 'autostart', surface: 'docker', operation: 'disable-folder', outcome: 'verified',
            timestamp: '2026-11-29T01:00:00Z', correlationId, beforeEntryCount: 32, afterEntryCount: 29 };
        bundle.incidentTimeline.events.push(serverEvent);
        bundle.incidentTimeline.retainedCount = 1;
        const request = { at: '2026-11-29T01:00:00.100Z', method: 'POST', phase: 'request', outcome: 'ok',
            endpoint: '/plugins/folderview.plus/server/docker_start_order.php', traceId, transactionId };
        const unrelated = { ...request, traceId: 'fv-mkcbc3dz-ae376fe1', outcome: 'error' };
        const dockerTrace = { entries: [{ at: '2026-11-29T01:00:00.200Z', eventType: 'autostartUiVerification',
            details: { id: traceId, outcome: 'confirmed' } }] };
        const fixture = createHarness('healthy', { bundle, requests: [request, unrelated], dockerTrace, crypto });
        await fixture.api.exportSupportBundleByMode();
        assert.deepEqual(fixture.errors, []);
        assert.equal(fixture.downloads.length, 1);
        const [download] = fixture.downloads;
        assert.equal(download.bundleMeta.bundleVersion, 3);
        assert.equal(download.captureStatus.browser.status, 'captured');
        assert.equal(download.redactionManifest.privacySelfCheck.scope, 'bundle');
        assert.equal(download.redactionManifest.privacySelfCheck.status, 'passed');
        assert.deepEqual(download.incidentTimeline.events.filter(entry => entry.correlationId === correlationId).map(entry => entry.operation),
            ['autostart-ui-verification', 'docker-startup-request', 'disable-folder']);
        assert.equal(download.incidentTimeline.events.find(entry => entry.outcome === 'error').correlationId, undefined);
        assert.doesNotMatch(JSON.stringify(download), /fv-mkcbc3dy|tx-mkcbc3dy|fv-mkcbc3dz|SyntheticVm/);
        await fixture.api.copyIssueReport();
        assert.match(fixture.clipboard[0], /Bundle version: 3/);
    });
}

test('v3 reports truncated browser detail without changing source counters', async () => {
    const requests = Array.from({ length: 34 }, (_, index) => ({ at: '2026-11-29T01:00:00.000Z',
        traceId: 'fv-mkcbc3dy-' + index.toString(16), phase: 'request', outcome: 'ok' }));
    const fixture = createHarness('healthy', { bundle: v3(), requests });
    await fixture.api.exportSupportBundleByMode();
    const [download] = fixture.downloads;
    assert.equal(download.uiTelemetry.requestActivity.count, 34);
    assert.equal(download.uiTelemetry.requestActivity.entries.length, 30);
    assert.equal(download.captureStatus.browserRequests.omittedCount, 4);
    assert.equal(download.captureStatus.browserRequests.status, 'truncated');
    assert.ok(download.redactionManifest.truncatedFields.includes('uiTelemetry.requestActivity.entries'));
});

test('v3 removes private route segments and blocks suspicious browser object keys', async () => {
    const request = { at: '2026-11-29T01:00:00.000Z', phase: 'request', outcome: 'ok',
        endpoint: '/Devices/SyntheticVm?token=SyntheticSecret' };
    const fixture = createHarness('healthy', { bundle: v3(), requests: [request] });
    await fixture.api.exportSupportBundleByMode();
    assert.equal(fixture.downloads[0].uiTelemetry.requestActivity.entries[0].endpoint, '[route omitted]');
    assert.doesNotMatch(JSON.stringify(fixture.downloads[0]), /SyntheticVm|SyntheticSecret/);

    const unsafe = createHarness('healthy', { bundle: v3(), uiState: { 'https://SyntheticPrivateHost/SyntheticVm': true } });
    await unsafe.api.exportSupportBundleByMode();
    assert.deepEqual(unsafe.downloads[0].uiTelemetry, {});
    assert.doesNotMatch(JSON.stringify(unsafe.downloads[0]), /SyntheticPrivateHost|SyntheticVm/);
});

test('v3 keeps server evidence when browser collection is unavailable or unsafe', async () => {
    for (const collector of ['missing', 'partial', 'healthy']) {
        const fixture = createHarness(collector, { bundle: v3(), uiState: { description: '10.25.50.75' } });
        await fixture.api.exportSupportBundleByMode();
        const [download] = fixture.downloads;
        assert.equal(download.captureStatus.server.status, 'captured');
        assert.equal(download.captureStatus.browser.status, 'unavailable');
        assert.deepEqual(download.uiTelemetry, {});
        assert.doesNotMatch(JSON.stringify(download), /10\.25\.50\.75/);
    }
});

test('v3 blocks unchecked, unsafe and mode-mismatched server responses before download', async () => {
    const unsafe = { ...v3(), system: { request: { injected: 'https://fixture.invalid/?token=SyntheticSecret' } } };
    for (const bundle of [v3('sanitized', 'failed'), v3('full', 'not-applicable'), unsafe]) {
        const fixture = createHarness('healthy', { bundle });
        await fixture.api.exportSupportBundleByMode();
        assert.deepEqual(fixture.downloads, []);
        assert.equal(fixture.errors.length, 1);
        assert.doesNotMatch(fixture.errors[0][1].message, /SyntheticSecret/);
    }
    const full = createHarness('healthy', { bundle: v3('full', 'not-applicable') });
    await full.api.exportSupportBundleByMode('full');
    assert.equal(full.downloads[0].redactionManifest.privacySelfCheck.status, 'not-applicable');
    assert.match(JSON.stringify(full.downloads[0]), /SyntheticSecret/);
});
