import assert from 'node:assert/strict';
import { installDashboardLoadingFixture } from '../cases/dashboard-tile-loading.mjs';
import { dashboardFixtureRows as rows, loadReadyDashboardWidgets, membershipSnapshot, nativeMarkupFor, runtimeSnapshotPayload } from './dashboard-membership-host.mjs';

const nativeMarkup = type => nativeMarkupFor(type, rows[type]).replaceAll('</span></span>',
    '</span><i class="fa fa-play started"></i><span class="state"> started</span><i class="fa fa-terminal"></i></span>');
const initial = type => {
    const snapshot = membershipSnapshot(type, rows[type]);
    Object.assign(snapshot.prefs, { runtimePrefsSchema: 10, liveRefreshEnabled: type === 'docker', liveRefreshSeconds: 10 });
    return { ...snapshot, ...runtimeSnapshotPayload(type, 'a') };
};
const poll = async page => {
    // Let the previous tick's overlap guard expire before advancing the next interval.
    await page.clock.runFor(600);
    const checked = page.waitForResponse(response => response.url().includes('mode=check'));
    await page.clock.fastForward(11000);
    await checked;
};
const routeChecks = (page, read) => page.route(url => url.pathname.endsWith('/runtime_snapshot.php')
    && url.searchParams.get('type') === 'docker' && url.searchParams.get('mode') === 'check', route => {
    const since = new URL(route.request().url()).searchParams.get('since');
    return route.fulfill({ json: { mode: 'state', runtimeIncluded: true, ...read(since) } });
});

export const registerDashboardStateRecovery = ({ test, baseUrl }) => {
    test('Dashboard grouping reconciles stale native labels and icons while retaining controls', async ({ page }) => {
        const fixture = await installDashboardLoadingFixture(page, baseUrl, { nativeMarkup });
        const docker = initial('docker'), vm = initial('vm');
        Object.assign(docker.runtime['fixture-docker'], { running: false, state: 'stopped' });
        vm.runtime['fixture-vm'].state = 'unknown';
        await loadReadyDashboardWidgets(fixture, docker, vm);
        for (const [type, state, icon] of [['docker', 'stopped', 'square'], ['vm', 'unknown', 'question-circle']]) {
            const row = fixture.widget(type).locator(`[data-fv-runtime-name="fixture-${type}"]`);
            assert.equal(await row.getAttribute('data-fv-runtime-state'), state);
            assert.equal((await row.locator('.state').textContent()).trim().toLowerCase(), state);
            assert.equal(await row.locator(`i.fa-${icon}.${state}`).count(), 1);
            assert.equal(await row.locator('i.fa-terminal').count(), 1);
            assert.equal(await row.getByRole('button', { name: `Native fixture-${type} control` }).count(), 1);
        }
    });

    test('Dashboard parent updates preserve nested markers and use the same Docker summary as grouping', async ({ page }) => {
        await page.clock.install();
        const fixture = await installDashboardLoadingFixture(page, baseUrl, { nativeMarkup });
        const docker = initial('docker');
        docker.folders['docker-group'].settings.preview_update = true;
        docker.folders.child = { id: 'child', name: 'Child', parentId: 'docker-group', containers: ['leftover-docker'],
            settings: { expand_dashboard: true, preview_update: true }, actions: [] };
        docker.order.push('folder-child');
        const parent = docker.runtime['fixture-docker'], child = docker.runtime['leftover-docker'];
        Object.assign(parent, { manager: 'compose', paused: true, state: 'paused' });
        child.Updated = false;
        await routeChecks(page, () => ({ ...docker, ...runtimeSnapshotPayload('docker', child.Updated ? 'c' : 'b') }));
        await loadReadyDashboardWidgets(fixture, docker, initial('vm'));
        const header = fixture.widget('docker').locator('[data-fv-folder-id="docker-group"] > [data-fv-dashboard-folder-toggle]');
        const status = header.locator(':scope > .inner .state');
        const marker = fixture.widget('docker').locator('[data-fv-runtime-name="leftover-docker"] > .inner > .blue-text.orange-text');
        const childHeader = fixture.widget('docker').locator('[data-fv-folder-id="child"] .folder-appname-docker.orange-text');
        assert.match(await header.getAttribute('class'), /no-autostart/);
        assert.equal(await status.textContent(), '1/1 paused');
        assert.equal(await marker.count(), 1);
        await header.click();
        Object.assign(parent, { running: false, paused: false, state: 'stopped' });
        await poll(page);
        await status.getByText('1/1 stopped').waitFor();
        assert.match(await header.getAttribute('class'), /no-autostart/);
        await header.click();
        assert.equal(await childHeader.count(), 1);
        assert.equal(await marker.count(), 1);
        child.Updated = true;
        await poll(page);
        await childHeader.waitFor({ state: 'detached' });
        assert.equal(await fixture.widget('docker').locator('[data-fv-runtime-name="leftover-docker"] > .inner > :is(.blue-text,.orange-text)').count(), 0);
        assert.equal(await page.evaluate(() => window.getFolderViewPlusDashboardHostSnapshot().nativeRequestCount), 1);
    });

    for (const [metadata, renamed] of [[true, true], [false, true], [false, false]]) {
        test(`Dashboard fallback validates ${renamed ? 'renamed' : 'unchanged'} folders before accepting a token (metadata ${metadata})`, async ({ page }) => {
            await page.clock.install();
            const fixture = await installDashboardLoadingFixture(page, baseUrl, { nativeMarkup });
            const docker = initial('docker');
            const responses = {
                'read.php': metadata ? { ok: true, folders: docker.folders, metadata: { folderRevision: 1 } } : docker.folders,
                'read_order.php': docker.order, 'read_info.php': docker.runtime, 'read_unraid_order.php': docker.unraidOrder,
                'prefs.php': { ok: true, prefs: docker.prefs, metadata: { prefsRevision: 1, folderRevision: 2 } }
            };
            await page.route(url => url.searchParams.get('type') === 'docker' && Object.hasOwn(responses, url.pathname.split('/').pop()), route =>
                route.fulfill({ json: responses[new URL(route.request().url()).pathname.split('/').pop()] }));
            const checks = [];
            const changed = { ...structuredClone(docker), ...runtimeSnapshotPayload('docker', 'b', { folder: 2, prefs: 1 }) };
            if (renamed) changed.folders['docker-group'].name = 'Renamed folder';
            await routeChecks(page, since => {
                checks.push(since);
                return { ...changed, notModified: since === changed.snapshotToken };
            });
            await fixture.load();
            fixture.settle('docker', 0, 1, true);
            fixture.settle('vm', 0, 1, false, initial('vm'));
            await fixture.waitForState('docker', 'ready');
            await poll(page);
            if (renamed) {
                await fixture.waitForState('docker', 'pending');
                fixture.settle('docker', 1, 2, false, changed);
                fixture.settle('vm', 1, 1, false, initial('vm'));
                await fixture.waitForState('docker', 'ready');
                await fixture.widget('docker').getByText('Renamed folder', { exact: true }).waitFor();
            }
            await poll(page);
            assert.deepEqual(checks, [null, changed.snapshotToken]);
            assert.equal(await page.evaluate(() => window.getFolderViewPlusDashboardHostSnapshot().nativeRequestCount), renamed ? 2 : 1);
        });
    }
};
