import assert from 'node:assert/strict';
import { installDashboardLoadingFixture } from './dashboard-tile-loading.mjs';
import { membershipSnapshot, nativeMarkupFor, loadReadyDashboardWidgets } from '../helpers/dashboard-membership-host.mjs';

export const registerDashboardRailCases = ({ test, baseUrl }) => {
    test('Dashboard short touch rows keep View options visible beside a collapsed folder', async ({ page }) => {
        await page.setViewportSize({ width: 620, height: 760 });
        const rows = { A: 'abcdabcd0001' };
        const fixture = await installDashboardLoadingFixture(page, baseUrl, {
            nativeMarkup: type => nativeMarkupFor(type, rows)
        });
        await page.addStyleTag({ content: 'tbody > tr.updated > td { padding-bottom: 12px }' });
        const snapshot = type => ({
            ...membershipSnapshot(type, rows),
            folders: { a: { id: 'a', name: 'Group A', containers: ['A'], settings: {}, actions: [] } },
            order: ['folder-a', 'A'], prefs: { dashboard: { layout: 'fullwidth' } }
        });
        await loadReadyDashboardWidgets(fixture, snapshot('docker'), snapshot('vm'));
        for (const width of [620, 390]) {
            await page.setViewportSize({ width, height: 760 });
            for (const type of ['docker', 'vm']) {
                const widget = fixture.widget(type);
                const rail = widget.locator('.fv-dashboard-layout-quick-rail.is-compact-grid');
                await rail.waitFor();
                const header = await widget.locator('[data-fv-dashboard-folder-toggle]').boundingBox();
                assert.ok(header.x + header.width <= (await rail.boundingBox()).x);
                await rail.locator('[data-fv-quick-action="view-options"]').click();
                await page.locator('[data-fv-view-action="density-toggle"]').waitFor();
                await page.keyboard.press('Escape');
            }
        }
    });

    test('Dashboard collapsed folder controls keep separate hit targets and accessible names', async ({ page }) => {
        const rows = { A: 'abcdabcd0001', B: 'abcdabcd0002', C: 'abcdabcd0003' };
        const fixture = await installDashboardLoadingFixture(page, baseUrl, {
            nativeMarkup: type => nativeMarkupFor(type, rows)
        });
        const snapshot = type => ({
            ...membershipSnapshot(type, rows),
            folders: Object.fromEntries(Object.keys(rows).map(id => [id, {
                id, name: 'Group ' + id, containers: [id], settings: { expand_dashboard: false }, actions: []
            }])),
            order: ['folder-A', 'folder-B', 'folder-C', ...Object.keys(rows)],
            prefs: { runtimePrefsSchema: 5, dashboard: { layout: 'fullwidth', privacyMode: type === 'vm', privacyMaskNames: true } }
        });
        await page.setViewportSize({ width: 1180, height: 800 });
        await page.addStyleTag({ content: 'main{width:602px;max-width:100%}' });
        await loadReadyDashboardWidgets(fixture, snapshot('docker'), snapshot('vm'));
        for (const type of ['docker', 'vm']) {
            const widget = fixture.widget(type);
            const headers = widget.locator('[data-fv-dashboard-folder-toggle]');
            const labels = await headers.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
            assert.equal(new Set(labels).size, 3);
            assert.equal(labels.every(label => label.includes('Group')), type === 'docker');
            await widget.locator('.fv-dashboard-layout-quick-rail.is-compact-grid').waitFor();
            const verifyRail = async () => {
                const rail = await widget.locator('.fv-dashboard-layout-quick-rail').boundingBox();
                const header = await headers.last().boundingBox();
                assert.ok(header.x + header.width <= rail.x, 'folder button ends before the rail');
                assert.equal(await headers.last().evaluate(node => {
                    const box = node.getBoundingClientRect();
                    return node.contains(document.elementFromPoint(box.right - 4, box.top + 12));
                }), true);
            };
            await verifyRail();
            const trigger = widget.locator('[data-fv-quick-action="view-options"]');
            await trigger.click();
            const density = page.locator('[data-fv-view-action="density-toggle"]');
            await density.click();
            await widget.and(page.locator('.fv-dashboard-density-compact')).waitFor();
            assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
            assert.equal(await density.isVisible(), true);
            await page.keyboard.press('Escape');
            assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
            await headers.last().focus();
            await page.keyboard.press('Enter');
            assert.equal(await headers.last().getAttribute('aria-expanded'), 'true');
        }
    });
};
