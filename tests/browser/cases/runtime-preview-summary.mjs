import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createDockerBadgeHost } from '../helpers/folder-badges-host.mjs';
import { installTooltipsterFixture } from '../helpers/tooltipster-fixture.mjs';
import { registerDashboardPreviewRendering } from '../helpers/dashboard-preview-rendering.mjs';
import { installDashboardLoadingFixture } from './dashboard-tile-loading.mjs';
import { dashboardFixtureRows, membershipSnapshot, nativeMarkupFor } from '../helpers/dashboard-membership-host.mjs';

const scripts = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts';
const endpoint = '**/plugins/folderview.plus/server/docker_runtime_preview.php';
const id = 'a'.repeat(64);

async function installDashboardEntry(page, baseUrl, { stopped = false } = {}) {
    await page.route('**/plugins/dynamix.docker.manager/images/question.png',
        route => route.fulfill({ path: path.join(scripts, '../images/folder-icon.png') }));
    await page.goto(`${baseUrl}/dashboard-layout`, { waitUntil: 'load' });
    await page.evaluate(installTooltipsterFixture);
    await page.evaluate(() => {
        document.head.insertAdjacentHTML('beforeend', '<meta name="fv-request-token" content="fixture-dashboard-request-token">');
        document.body.insertAdjacentHTML('beforeend', '<span id="fixture-preview-member" data-fv-runtime-name="fixture"><span class="hand" tabindex="0">Synthetic Dashboard member</span></span>');
    });
    for (const name of [
        'folderviewplus.request-diagnostics.js', 'folderviewplus.request-transport.js', 'folderviewplus.request.js',
        'runtime.preview-summary.js', 'docker.runtime.preview-data.js', 'folderviewplus.runtime-state.js', 'folderviewplus.membership.js', 'dashboard.runtime-surface.js', 'dashboard.advanced-preview.js'
    ]) await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${name}` });
    const source = fs.readFileSync(path.join(scripts, 'dashboard.js'), 'utf8');
    const start = source.indexOf('const attachDashboardAdvancedPreviewIfEnabled =');
    const end = source.indexOf('const appendDashboardDockerMemberQuickActions =', start);
    const normalizeStart = source.indexOf('const normalizeDashboardRuntimeInfoMap =');
    const normalizeEnd = source.indexOf('const getDashboardRuntimeStateMeta =', normalizeStart);
    assert.ok(start >= 0 && end > start && normalizeStart >= 0 && normalizeEnd > normalizeStart);
    await page.addScriptTag({ content: `(() => {
        const $ = window.jQuery;
        const dashboardRuntimeSurfaceModule = window.FolderViewPlusDashboardRuntimeSurface;
        const dashboardAdvancedPreviewApi = window.FolderViewPlusDashboardAdvancedPreview.createApi({window, document, $});
        const getDashboardRuntimeStateMeta = () => ({active: ${!stopped}, paused: false});
        ${source.slice(normalizeStart, normalizeEnd)}
        const dashboardRuntimeInfoByType = {docker: normalizeDashboardRuntimeInfoMap('docker', {fixture: {
            id: '${id.slice(0, 12)}', fullContainerId: '${id}'
        }})};
        const dashboardDockerCpuCores = 1;
        const getDashboardAdvancedPreviewSettings = () => ({ previewContext: 'advanced', previewTrigger: 'click', previewGraph: 0 });
        const resolveDashboardPreviewActionPrefs = () => ({});
        ${source.slice(start, end)}
        const $member = $('#fixture-preview-member');
        const origin = $member.children('.hand')[0];
        origin.setAttribute('onclick', 'window.fixtureNativeClicks = (window.fixtureNativeClicks || 0) + 1');
        window.eventControl = ({ action }) => { (window.fixtureActions ||= []).push(action); };
        attachDashboardAdvancedPreviewIfEnabled($member, dashboardRuntimeInfoByType.docker.fixture, {});
        window.fixtureSetPreviewState = (state, refresh = false) => {
            dashboardRuntimeInfoByType.docker.fixture.info.State = { Running: state !== 'stopped', Paused: state === 'paused' };
            if (refresh) dashboardAdvancedPreviewApi.refreshAdvancedPreview(origin);
        };
        window.fixtureDetachPreview = () => dashboardAdvancedPreviewApi.detachAll();
        window.fixtureChangeRuntimeIdentity = () => {
            dashboardRuntimeInfoByType.docker.fixture = {fullContainerId: 'b'.repeat(64)};
            $member.attr('data-fv-runtime-state', 'replaced');
        };
    })();` });
    return page.locator('#fixture-preview-member > .hand');
}

const payload = value => ({ ok: true, summary: {
    composeProject: value,
    composeService: 'service-name',
    restartPolicy: 'always',
    networkMode: 'container',
    environment: [
        { name: 'PUBLIC_NAME', overridden: true, value: 'never-render-value' },
        { name: 'OTHER_NAME', overridden: null },
        { name: '<i>forbidden</i>', overridden: false }
    ]
} });

async function captureRequests(page) {
    const pending = [];
    const record = [];
    await page.route(endpoint, route => {
        const item = { request: route.request(), respond: project => route.fulfill({ json: payload(project) }) };
        const index = pending.push(item) - 1;
        record[index]?.(item);
    });
    return {
        count: () => pending.length,
        at: index => pending[index] || new Promise(resolve => { record[index] = resolve; })
    };
}

export const registerRuntimePreviewSummaryCases = ({ test, baseUrl }) => {
    registerDashboardPreviewRendering({ test, baseUrl });
    test('Runtime preview summary loads lazily through the Docker folder tooltip', async ({ page }) => {
        const host = await createDockerBadgeHost(page);
        Object.assign(host.folders.direct.settings, { preview: 1, context: 2, context_trigger: 0 });
        const member = host.runtime[host.folders.direct.containers[0]];
        member.fullContainerId = member.id;
        member.id = member.id.slice(0, 12);
        delete member.info;
        await page.addInitScript({ content: `document.addEventListener('DOMContentLoaded', () => {
            if (!window.jQuery) return;
            (${installTooltipsterFixture.toString()})();
            const load = window.loadlist;
            window.loadlist = (...args) => {
                const result = load(...args);
                document.querySelectorAll('#docker_list > tr > td.ct-name > span.outer > img').forEach(img => {
                    const hand = document.createElement('span');
                    hand.className = 'hand';
                    img.before(hand);
                    hand.append(img);
                });
                return result;
            };
        });` });
        const pending = await captureRequests(page);
        try {
            await page.goto(host.url, { waitUntil: 'load' });
            const trigger = page.locator(`#folder-preview-${member.id}`).first();
            await trigger.click();
            const details = page.locator('.fv-runtime-preview-summary');
            await details.waitFor();
            assert.equal(await details.evaluate(() => window.FolderViewPlusFoundationModules.runtimeMenuDiagnostics.read().find(entry => entry.source === 'plugin-preview')?.editOffered), false);
            assert.equal(await details.evaluate(node => node.open), false);
            assert.equal(pending.count(), 0);
            const outgoing = page.waitForRequest(endpoint);
            await details.locator('summary').click();
            await outgoing;
            const { request, respond } = await pending.at(0);
            assert.equal(request.method(), 'GET');
            assert.equal(request.headers()['x-fv-container'], member.fullContainerId);
            assert.equal(request.headers()['x-fv-surface'], 'docker');
            assert.equal(request.headers()['x-fv-request'], '1');
            assert.ok(request.headers()['x-fv-token']);
            await respond('docker-project');
            await details.getByText('docker-project', { exact: true }).waitFor();
            assert.ok(await details.getByText('Overridden', { exact: true }).count());
            assert.doesNotMatch(await details.innerText(), /never-render-value|forbidden/);
            const preview = page.locator('.preview-outbox');
            await preview.evaluate(node => {
                window.fixturePreviewNodes = ['.status-autostart input', '.info-tabs', 'canvas', '.status-stats', '.fv-runtime-preview-summary']
                    .map(selector => node.querySelector(selector));
            });
            await page.evaluate(() => window.fixtureDockerBadges.state('stopped'));
            await preview.locator('[data-action="start"]').waitFor();
            assert.equal(await preview.evaluate(node => window.fixturePreviewNodes.every(element => element && node.contains(element))), true);
            assert.equal(await details.evaluate(node => node.open), true);
            assert.match(await details.textContent(), /docker-project/);
            assert.equal(pending.count(), 1);
            await trigger.evaluate(node => window.jQuery(node).tooltipster('close'));
            await details.waitFor({ state: 'detached' });
            await trigger.click();
            assert.equal(await details.evaluate(node => node.open), false);
            assert.equal(pending.count(), 1);
        } finally {
            await page.unrouteAll({ behavior: 'ignoreErrors' });
            await page.goto('about:blank');
            await host.close();
        }
    }, { skipAccessibility: true });

    test('Runtime preview summary drops stale Dashboard data on close, privacy and identity replacement', async ({ page }) => {
        const trigger = await installDashboardEntry(page, baseUrl);
        const pending = await captureRequests(page);
        const details = page.locator('.fv-runtime-preview-summary');
        const toggle = () => details.locator('summary').press('Enter');
        const expectRequest = async index => {
            const request = page.waitForRequest(endpoint);
            await toggle();
            await request;
            return pending.at(index);
        };
        await trigger.click();
        assert.equal(await details.evaluate(node => node.open), false);
        assert.equal(pending.count(), 0);
        const initial = await expectRequest(0);
        const { request } = initial;
        assert.equal(request.headers()['x-fv-container'], id);
        assert.equal(request.headers()['x-fv-surface'], 'dashboard');
        assert.equal(request.postData(), null);
        assert.equal(new URL(request.url()).search, '');
        const aborted = page.waitForEvent('requestfailed', failed => failed === request);
        await trigger.evaluate(node => window.jQuery(node).tooltipster('close'));
        await details.waitFor({ state: 'detached' });
        await aborted;
        await trigger.click();
        await (await expectRequest(1)).respond('current-project');
        await details.getByText('current-project', { exact: true }).waitFor();
        await initial.respond('stale-project').catch(() => {});
        assert.doesNotMatch(await details.innerText(), /stale-project/);
        await page.evaluate(() => document.body.classList.add('fvplus-privacy-docker-dashboard'));
        await details.waitFor({ state: 'hidden' });
        assert.doesNotMatch(await details.textContent(), /current-project|PUBLIC_NAME/);
        assert.equal(await details.evaluate(node => node.open), false);
        await page.evaluate(() => document.body.classList.remove('fvplus-privacy-docker-dashboard'));
        await details.waitFor();
        await (await expectRequest(2)).respond('restored-project');
        await details.getByText('restored-project', { exact: true }).waitFor();
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
        await details.waitFor();
        assert.equal(await details.evaluate(node => node.open), false);
        await (await expectRequest(3)).respond('after-restore');
        await details.getByText('after-restore', { exact: true }).waitFor();
        await page.evaluate(() => window.fixtureChangeRuntimeIdentity());
        await page.waitForFunction(() => !document.querySelector('.fv-runtime-preview-summary')?.open);
        await toggle();
        await details.getByText('Runtime details unavailable.', { exact: true }).waitFor();
        assert.equal(pending.count(), 4);
        const diagnostics = await page.evaluate(() => JSON.stringify([
            window.FolderViewPlusRequest.diagnostics(), window.FolderViewPlusRequest.failureDiagnostics()
        ]));
        assert.doesNotMatch(diagnostics, /PUBLIC_NAME|current-project|fixture-dashboard-request-token/);
        assert.ok(!diagnostics.includes(id));
    }, { skipAccessibility: true });

    test('Runtime preview summary follows Dashboard lifecycle and restores its native trigger', async ({ page }) => {
        const trigger = await installDashboardEntry(page, baseUrl, { stopped: true });
        const preview = page.locator('.fv-dashboard-advanced-preview');
        await page.evaluate(() => window.fixtureSetPreviewState('running'));
        await trigger.click();
        await preview.getByText('started', { exact: true }).waitFor();
        const stop = preview.getByRole('link', { name: 'Stop', exact: true });
        await stop.waitFor();
        await page.evaluate(() => window.fixtureSetPreviewState('stopped'));
        await stop.click();
        assert.deepEqual(await page.evaluate(() => window.fixtureActions || []), []);
        await page.evaluate(() => window.fixtureSetPreviewState('paused', true));
        await preview.getByText('paused', { exact: true }).waitFor();
        await preview.getByRole('link', { name: 'Resume', exact: true }).click();
        await page.waitForFunction(() => window.fixtureActions?.join(',') === 'resume');
        assert.equal(await page.evaluate(() => window.fixtureNativeClicks || 0), 0);
        await page.evaluate(() => window.fixtureDetachPreview());
        await preview.waitFor({ state: 'detached' });
        await trigger.click();
        assert.equal(await page.evaluate(() => window.fixtureNativeClicks), 1);
    }, { skipAccessibility: true });
    test('Runtime preview summary refreshes Dashboard template links and masks the detached preview', async ({ page }) => {
        await page.clock.install();
        const fixture = await installDashboardLoadingFixture(page, baseUrl, {
            nativeMarkup: type => nativeMarkupFor(type, dashboardFixtureRows[type])
        });
        await page.evaluate(installTooltipsterFixture);
        const initial = membershipSnapshot('docker', dashboardFixtureRows.docker);
        const member = initial.runtime['fixture-docker'];
        const fullId = member.id.padEnd(64, 'f');
        const fallback = 'http://192.0.2.1:8080/';
        const liveUrl = 'http://192.0.2.2:8080/';
        Object.assign(member, { fullContainerId: fullId, state: 'stopped', running: false,
            Labels: { 'net.unraid.docker.icon': '/plugin/images/folder-icon.png' }, info: {
            Config: { Image: 'fixture/image:latest', DigestReference: 'fixture/image:stable@sha256:abcd' },
            State: { Running: false, WebUi: fallback, WebUiHydrationPending: false },
            Ports: [{ PrivateIP: '192.0.2.2', PrivatePort: 8080, PublicIP: '192.0.2.1', PublicPort: 8081 }]
        } });
        Object.assign(initial.prefs, { runtimePrefsSchema: 10, liveRefreshEnabled: true, liveRefreshSeconds: 10 });
        Object.assign(initial.prefs.dashboard, { previewContext: 'advanced', previewGraph: 0, privacyMode: true,
            privacyMaskNames: true, privacyMaskLocalIps: true, privacyMaskPorts: false });
        initial.folders['docker-group'].settings.preview_webui = true;
        const state = { ...initial.runtime, 'fixture-docker': {
            id: member.id, fullContainerId: fullId, state: 'running', running: true, manager: 'dockerman',
            Updated: true, autostart: true, WebUi: '', webuiHydrationPending: true
        } };
        const matchMode = mode => url => url.pathname.endsWith('/runtime_snapshot.php')
            && url.searchParams.get('mode') === mode && url.searchParams.get('type') === 'docker';
        const reply = { ok: true, kind: 'runtime_snapshot', schemaVersion: 1, type: 'docker',
            snapshotToken: 'b'.repeat(64), revisions: { folder: 1, prefs: 1 } };
        await page.route(matchMode('check'), route => route.fulfill({ json: { ...reply, notModified: false } }));
        await page.route(matchMode('state'), route => route.fulfill({ json: { ...reply, runtime: state } }));
        let resolveDetails;
        const detailsRequested = new Promise(resolve => { resolveDetails = resolve; });
        await page.route('**/server/read_info.php?**', route => resolveDetails(route));
        await fixture.load();
        fixture.settle('docker', 0, 1, false, initial);
        fixture.settle('vm', 0, 1);
        await fixture.waitForState('docker', 'ready');
        const compactLink = fixture.widget('docker').locator('.fv-dashboard-member-webui');
        assert.equal(await compactLink.getAttribute('href'), null, 'Stopped containers cannot open WebUI');
        await fixture.widget('docker').getByRole('button', { name: 'Native fixture-docker control' }).click();
        const preview = page.locator('.fv-dashboard-advanced-preview');
        assert.match(await preview.textContent(), /stable@sha256:abcd/);
        assert.match(await preview.locator('.appname').evaluate(node => getComputedStyle(node).filter), /^blur\(/);
        assert.match(await preview.locator('img').evaluate(node => getComputedStyle(node).filter), /^blur\(/);
        const filters = selector => preview.locator(selector).evaluateAll(nodes => nodes.map(node => getComputedStyle(node).filter));
        assert.deepEqual((await filters('.fvplus-privacy-lan-ip-value')).map(value => value.startsWith('blur(')), [true, true]);
        assert.deepEqual(await filters('.fvplus-privacy-lan-port-value'), ['none', 'none']);
        await page.evaluate(() => document.body.classList.add('fvplus-privacy-docker-dashboard-mask-ports'));
        assert.deepEqual((await filters('.fvplus-privacy-lan-port-value')).map(value => value.startsWith('blur(')), [true, true]);
        await page.clock.fastForward(11000);
        const details = await detailsRequested;
        assert.equal(await compactLink.getAttribute('href'), null);
        assert.equal(await preview.locator('.fv-dashboard-advanced-preview-actions a[href="' + fallback + '"]').count(), 0);
        await details.fulfill({ json: { 'fixture-docker': {
            Id: fullId, info: { State: { Running: true, WebUi: liveUrl } }
        } } });
        await page.waitForFunction(url => document.querySelector('.fv-dashboard-member-webui')?.getAttribute('href') === url, liveUrl);
        assert.equal(await preview.locator('.fv-dashboard-advanced-preview-actions a[href="' + liveUrl + '"]').count(), 1);
    }, { skipAccessibility: true });
};
