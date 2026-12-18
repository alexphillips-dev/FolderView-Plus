import assert from 'node:assert/strict';
import { installDashboardLoadingFixture } from './dashboard-tile-loading.mjs';
import { installTooltipsterFixture } from '../helpers/tooltipster-fixture.mjs';
import { dashboardFixtureRows as rows, membershipSnapshot, nativeMarkupFor, loadReadyDashboardWidgets, runtimeSnapshotPayload } from '../helpers/dashboard-membership-host.mjs';

const nativeMarkup = type => nativeMarkupFor(type, rows[type]);
const dockerFull = url => url.pathname.endsWith('/runtime_snapshot.php') && url.searchParams.get('mode') === 'full' && url.searchParams.get('type') === 'docker';
const coordinatorState = type => window.FolderViewPlusPrefsStore.getDefaultCoordinator().getSnapshot(type);
const withDashboardPeer = async (page, baseUrl, run) => {
    const peer = await page.context().newPage();
    try {
        await peer.route('**/dashboard-layout-peer', route => route.fulfill({ body: '<title>Dashboard preferences peer</title>', contentType: 'text/html' }));
        await peer.goto(baseUrl + '/dashboard-layout-peer');
        await run(async (type, revision, changes, view = {}) => {
            const { prefs } = await page.evaluate(coordinatorState, type);
            Object.assign(prefs, view, { _metadata: { ...prefs._metadata, prefsRevision: revision } });
            Object.assign(prefs.dashboard, changes);
            await peer.evaluate(({ prefs, type }) => {
                const channel = window.dashboardFixtureChannel ||= new BroadcastChannel('fvplus-prefs-sync-v1');
                channel.postMessage({ sourceId: 'dashboard-layout-peer', action: 'committed', type, prefs });
            }, { prefs, type });
            await page.waitForFunction(({ type, revision }) =>
                window.FolderViewPlusPrefsStore.getDefaultCoordinator().getSnapshot(type).revision === revision, { type, revision });
        });
    } finally { await peer.close(); }
};

const previewFixture = async (page, baseUrl, previewContext) => {
    const fixture = await installDashboardLoadingFixture(page, baseUrl, {
        nativeMarkup: type => nativeMarkup(type).replace('id="abcdabcd0001"',
            'id="abcdabcd0001" onclick="window.fixtureNativeClicks = (window.fixtureNativeClicks || 0) + 1"')
    });
    const initial = membershipSnapshot('docker', rows.docker);
    Object.assign(initial.prefs.dashboard, { previewContext, previewGraph: 0 });
    initial.runtime['fixture-docker'].Labels = { 'net.unraid.docker.icon': '/plugin/images/folder-icon.png' };
    await page.evaluate(installTooltipsterFixture);
    await loadReadyDashboardWidgets(fixture, initial);
    const nativeButton = fixture.widget('docker').getByRole('button', { name: 'Native fixture-docker control' });
    return { fixture, initial, nativeButton };
};

export const registerDashboardPreferenceSyncCases = ({ test, baseUrl }) => {
    test('Dashboard lifecycle applies peer Legacy layout transitions to native rows', async ({ page }) => {
        const { fixture, initial, nativeButton } = await previewFixture(page, baseUrl, 'advanced');
        await withDashboardPeer(page, baseUrl, async publish => {
            const docker = fixture.widget('docker');
            const vm = fixture.widget('vm');
            await nativeButton.click();
            await page.locator('.fv-dashboard-advanced-preview').waitFor();
            await publish('docker', 2, { layout: 'legacy' });
            await docker.locator('[data-fv-folder-id]').waitFor({ state: 'detached' });
            assert.equal(await docker.locator('[data-fv-unassigned-group]').count(), 0);
            await page.locator('.fv-dashboard-advanced-preview').waitFor({ state: 'detached' });
            await nativeButton.click();
            assert.equal(await page.evaluate(() => window.fixtureNativeClicks), 1);
            assert.equal(await vm.locator('[data-fv-folder-id]').count(), 1);

            await page.route(dockerFull, route => route.fulfill({
                json: { ...initial, ...runtimeSnapshotPayload('docker', 'b', { folder: 1, prefs: 3 }), metadata: { prefsRevision: 3 } }
            }));
            await publish('docker', 3, { layout: 'fullwidth' });
            await docker.locator('[data-fv-folder-id]').waitFor();
            assert.equal(await docker.locator('[data-fv-unassigned-group]').count(), 1);
            assert.equal(await vm.locator('[data-fv-folder-id]').count(), 1);
            await nativeButton.click();
            await page.locator('.fv-dashboard-advanced-preview').waitFor();
            assert.equal(await page.evaluate(() => window.fixtureNativeClicks), 1);
            await nativeButton.evaluate(node => window.jQuery(node.parentElement).tooltipster('close'));
        });
    });

    test('Dashboard lifecycle reconciles a peer sort and hide-empty change in one rebuild', async ({ page }) => {
        const fixture = await installDashboardLoadingFixture(page, baseUrl, { nativeMarkup });
        const initial = membershipSnapshot('docker', rows.docker, { enabled: false, extraFolders: {
            empty: { name: 'Empty', containers: [] }, first: { name: 'Alpha', containers: ['leftover-docker'] }
        } });
        initial.prefs.hiddenFolderIds = [];
        await loadReadyDashboardWidgets(fixture, initial);
        const cards = fixture.widget('docker').locator('.folder-showcase-outer');
        const ids = () => cards.evaluateAll(nodes => nodes.map(node => node.dataset.fvFolderId));
        assert.deepEqual(await ids(), ['docker-group', 'empty', 'first']);
        const changes = { sortMode: 'alpha', hideEmptyFolders: true };
        const snapshot = { ...initial, ...runtimeSnapshotPayload('docker', 'b', { folder: 1, prefs: 2 }),
            metadata: { prefsRevision: 2 }, prefs: { ...initial.prefs, ...changes } };
        let reads = 0;
        await page.route(dockerFull, route => { reads++; return route.fulfill({ json: snapshot }); });
        await withDashboardPeer(page, baseUrl, publish => publish('docker', 2, {}, changes));
        await cards.first().and(page.locator('[data-fv-folder-id="first"]')).waitFor();
        assert.deepEqual(await ids(), ['first', 'docker-group']);
        assert.equal(reads, 1);
    });

    test('Dashboard lifecycle applies peer display settings and rebinds only changed previews', async ({ page }) => {
        const { fixture, nativeButton } = await previewFixture(page, baseUrl, 'native');
        await page.evaluate(() => {
            const original = window.jQuery.fn.tooltipster;
            window.fixtureTriggers = [];
            window.jQuery.fn.tooltipster = function (options) {
                if (options?.trigger) window.fixtureTriggers.push(options.trigger);
                return original.apply(this, arguments);
            };
            window.FolderViewPlusTouchMode = false;
        });
        await withDashboardPeer(page, baseUrl, async publish => {
            const preview = page.locator('.fv-dashboard-advanced-preview');
            await publish('docker', 2, { previewContext: 'advanced' });
            await nativeButton.click();
            await preview.locator('.fv-dashboard-advanced-preview-graphs.is-hidden').waitFor({ state: 'attached' });
            for (const type of ['docker', 'vm']) {
                assert.equal((await page.evaluate(coordinatorState, type)).prefs.liveRefreshEnabled, false);
                await publish(type, 3, { layout: 'compactmatrix' });
                await fixture.widget(type).locator('[data-fv-quick-action="layout-menu"][data-fv-layout="compactmatrix"]').waitFor({ state: 'attached' });
                await publish(type, 4, { greyscale: true, folderLabel: false, expandToggle: false });
                await page.locator('#' + type + '_view.fv-dashboard-greyscale-enabled.fv-dashboard-hide-folder-label:not(.fv-dashboard-show-expand-toggle)').waitFor();
            }
            assert.equal(await preview.count(), 1);
            await publish('docker', 5, { previewGraph: 1 });
            await preview.waitFor({ state: 'detached' });
            await publish('docker', 6, { previewGraphTime: 30 });
            await publish('docker', 7, { previewTrigger: 'hover' });
            assert.deepEqual(await page.evaluate(() => window.fixtureTriggers), ['click', 'click', 'click', 'hover']);
            assert.equal(await page.evaluate(() => window.jQuery.tooltipster.instances().length), 1);
            await publish('docker', 8, { previewContext: 'native' });
            assert.equal(await page.evaluate(() => window.jQuery.tooltipster.instances().length), 0);
            await nativeButton.click();
            assert.equal(await page.evaluate(() => window.fixtureNativeClicks), 1);
            assert.equal(await preview.count(), 0);
        });
    });

    for (const status of [503, 422]) {
        test('Dashboard lifecycle reconciles quick layout after HTTP ' + status, async ({ page }) => {
            const fixture = await installDashboardLoadingFixture(page, baseUrl, { nativeMarkup });
            await page.evaluate(() => {
                window.csrf_token = 'fixture-unraid-token';
                document.head.insertAdjacentHTML('beforeend', '<meta name="fv-request-token" content="fixture-plugin-token">');
            });
            await page.route('**/server/security.php', route => route.fulfill({ json: { nonce: 'a'.repeat(64) } }));
            const initial = membershipSnapshot('docker', rows.docker);
            await loadReadyDashboardWidgets(fixture, initial);
            const layout = status === 503 ? 'compactmatrix' : 'inset';
            const prefs = { ...initial.prefs, dashboard: { layout, folderLabel: status === 503 } };
            const revision = status === 503 ? 2 : 3;
            const writes = [];
            let release;
            const retry = new Promise(resolve => { release = resolve; });
            await page.route(url => url.pathname.endsWith('/server/prefs.php'), async route => {
                if (route.request().method() === 'POST') {
                    const body = new URLSearchParams(route.request().postData());
                    writes.push(body.get('clientMutationId'));
                    if (writes.length === 1) return route.fulfill({ status, json: { ok: false, error: 'Fixture preference failure' } });
                    await retry;
                }
                return route.fulfill({ json: { ok: true, prefs, metadata: { prefsRevision: revision, prefsRecoveryRevision: status === 422 ? revision : 0 } } });
            });
            const docker = fixture.widget('docker');
            const options = docker.locator('[data-fv-quick-action="view-options"]');
            const select = page.locator('[data-fv-layout-select]');
            await options.click();
            await select.selectOption('compactmatrix');
            if (status === 503) {
                try {
                    await page.waitForFunction(() => window.FolderViewPlusPrefsStore.getDefaultCoordinator().getSnapshot('docker').stats.failures === 1);
                    await options.click();
                    assert.equal(await select.isDisabled(), true);
                    await page.locator('[data-fv-view-action="density-toggle"]').click();
                    await page.keyboard.press('Escape');
                    await select.waitFor({ state: 'detached' });
                } finally { release(); }
            }
            await docker.locator('[data-fv-quick-action="layout-menu"][data-fv-layout="' + layout + '"]:enabled').waitFor({ state: 'attached' });
            await page.locator('#docker_view.fv-dashboard-layout-' + layout).waitFor();
            const state = await page.evaluate(coordinatorState, 'docker');
            assert.equal(state.revision, revision);
            assert.equal(state.pending, false);
            assert.equal(state.prefs.dashboard.layout, layout);
            assert.equal(writes.length, status === 503 ? 2 : 1);
            assert.ok(writes[0] && writes.every(id => id === writes[0]));
            assert.equal(await page.getByText('Dashboard view not saved', { exact: true }).count(), 0);
            if (status === 422) {
                assert.equal(await docker.evaluate(node => node.classList.contains('fv-dashboard-hide-folder-label')), true);
                assert.equal(await page.getByText('Fixture preference failure').count(), 1);
            }
        }, { allowedConsoleErrors: [new RegExp('^console: Failed to load resource:.*' + status + '\\b')] });
    }
};
