import assert from 'node:assert/strict';
import { installDashboardLoadingFixture } from './dashboard-tile-loading.mjs';
import { loadReadyDashboardWidgets, membershipSnapshot, nativeMarkupFor, runtimeSnapshotPayload } from '../helpers/dashboard-membership-host.mjs';

const types = ['docker', 'vm'];
const rows = {
    docker: { A: 'abcdabcd0001', B: 'abcdabcd0002', C: 'abcdabcd0003', D: 'abcdabcd0004' },
    vm: { A: 'uuid-a', B: 'uuid-b', C: 'uuid-c', D: 'uuid-d' }
};
const install = (page, baseUrl) => installDashboardLoadingFixture(page, baseUrl, {
    nativeMarkup: type => nativeMarkupFor(type, rows[type])
});
const folder = (name, containers = [], parentId = '') => ({ name, containers, parentId, settings: { expand_dashboard: true } });
const snapshot = (type, folders, order) => ({
    ...membershipSnapshot(type, rows[type], { enabled: false }), folders, order,
    prefs: { dashboard: { layout: 'fullwidth' }, hideEmptyFolders: true }
});
const slots = widget => widget.locator('tr.updated > td > :is(span.outer, .folder-showcase-outer)').evaluateAll(nodes =>
    nodes.map(node => node.dataset.fvFolderId || node.querySelector('.inner').textContent));
const memberships = widget => widget.locator('[data-fv-runtime-name]').evaluateAll(nodes =>
    nodes.map(node => [node.dataset.fvRuntimeName, node.closest('[data-fv-folder-id]')?.dataset.fvFolderId]));

export const registerDashboardFolderPlacementCases = ({ test, baseUrl }) => {
    test('Dashboard retains saved slots past hidden roots and prunes only truly empty branches', async ({ page }) => {
        const fixture = await install(page, baseUrl);
        await page.evaluate(() => {
            window.placementEvents = {};
            for (const type of ['docker', 'vm']) {
                const record = window.placementEvents[type] = {};
                for (const phase of ['pre', 'post']) {
                    folderEvents.addEventListener(type + '-' + phase + '-folders-creation', event => {
                        record[phase] = event.detail;
                    });
                }
            }
        });
        const initial = type => snapshot(type, { empty: folder('Empty'), b: folder('B folder', ['C']) },
            ['A', 'B', 'C', 'D', 'folder-empty', 'folder-b']);
        await loadReadyDashboardWidgets(fixture, initial('docker'), initial('vm'));
        for (const type of types) {
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['A', 'B', 'D', 'b']);
            assert.deepEqual(await memberships(widget), [['C', 'b']]);
            assert.deepEqual(await page.evaluate(type => {
                const { pre, post } = window.placementEvents[type];
                return [Object.keys(pre.folders), Object.keys(post.folders), post.order];
            }, type), [['empty', 'b'], ['b'], ['A', 'B', 'D', 'folder-b']]);
        }
        await fixture.load();
        for (const type of types) {
            const next = snapshot(type, {
                parent: folder('Parent'), child: folder('Child', [], 'parent'),
                leaf: { ...folder('Leaf', ['A'], 'child'), regex: '^(A|B)$' },
                empty: folder('Empty'), emptyChild: folder('Empty child', [], 'empty'),
                final: folder('Final', ['D']), tail: folder('Tail')
            }, ['folder-parent', 'A', 'B', 'folder-empty', 'folder-final', 'C', 'D', 'folder-tail']);
            next.prefs.autoRules = [{ id: 'extra', enabled: true, folderId: 'leaf', kind: 'name_regex', pattern: '^C$' }];
            fixture.settle(type, 1, 2, false, next);
            await fixture.waitForState(type, 'ready');
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['parent', 'final']);
            assert.deepEqual(await memberships(widget), [['A', 'leaf'], ['B', 'leaf'], ['C', 'leaf'], ['D', 'final']]);
            assert.equal(await widget.locator('[data-fv-folder-id="parent"] [data-fv-folder-id="child"] [data-fv-folder-id="leaf"]').count(), 1);
        }
    });

    test('Dashboard keeps unslotted ownership when cards are prepended in reverse order', async ({ page }) => {
        const fixture = await install(page, baseUrl);
        const initial = type => snapshot(type, {
            first: folder('First', ['A']), second: { ...folder('Second', ['B']), regex: '^A$' }
        }, ['A', 'B', 'C', 'D']);
        await loadReadyDashboardWidgets(fixture, initial('docker'), initial('vm'));
        for (const type of types) {
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['first', 'second', 'C', 'D']);
            assert.deepEqual(await memberships(widget), [['A', 'first'], ['B', 'second']]);
        }
    });

    test('Dashboard Legacy round trip preserves native and folder positions alongside quick controls', async ({ page }) => {
        const fixture = await install(page, baseUrl);
        const initial = type => snapshot(type, { b: folder('B folder', ['C']) }, ['A', 'B', 'folder-b', 'C', 'D']);
        await loadReadyDashboardWidgets(fixture, initial('docker'), initial('vm'));
        const publish = (type, layout, revision) => page.evaluate(({ type, layout, revision }) => {
            const store = window.FolderViewPlusPrefsStore.getDefaultCoordinator();
            store.reconcile(type, { ...store.getOptimisticPrefs(type), dashboard: { layout }, _metadata: { prefsRevision: revision } });
        }, { type, layout, revision });
        for (const type of types) {
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['A', 'B', 'b', 'D']);
            await publish(type, 'legacy', 2);
            await widget.locator('[data-fv-folder-id]').waitFor({ state: 'detached' });
            assert.deepEqual(await slots(widget), ['A', 'B', 'C', 'D']);
            await page.route(url => url.pathname.endsWith('/runtime_snapshot.php')
                && url.searchParams.get('type') === type && url.searchParams.get('mode') === 'full',
            route => route.fulfill({ json: { ...initial(type), ...runtimeSnapshotPayload(type, 'b', { folder: 1, prefs: 3 }), metadata: { prefsRevision: 3 } } }));
            await publish(type, 'fullwidth', 3);
            await widget.locator('[data-fv-folder-id]').waitFor();
            assert.deepEqual(await slots(widget), ['A', 'B', 'b', 'D']);
        }
        assert.equal(await page.evaluate(() => window.getFolderViewPlusDashboardHostSnapshot().nativeRequestCount), 1);
    });

    test('Dashboard excludes conflicting handles from counts and bounds the shared native retry', async ({ page }) => {
        await page.clock.install();
        const fixture = await install(page, baseUrl);
        const stale = type => {
            const data = snapshot(type, { group: folder('Mixed', ['A', 'B']) }, ['A', 'folder-group', 'B', 'C', 'D']);
            if (type === 'docker') data.runtime.A.id = 'abcdabcd9999';
            else data.runtime.A.uuid = 'uuid-replaced';
            return data;
        };
        await loadReadyDashboardWidgets(fixture, stale('docker'), stale('vm'));
        await page.clock.fastForward(1000);
        await Promise.all(types.map(type => fixture.waitForState(type, 'pending')));
        for (const type of types) {
            fixture.settle(type, 1, 2, false, stale(type));
            await fixture.waitForState(type, 'ready');
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['A', 'group', 'C', 'D']);
            assert.deepEqual(await memberships(widget), [['B', 'group']]);
            assert.match(await widget.locator('[data-fv-folder-id] .state').first().textContent(), /^1\/1 /);
            assert.equal(await widget.getByRole('button', { name: 'Native A control' }).isVisible(), true);
        }
        await page.clock.runFor(1000);
        assert.equal(await page.evaluate(() => window.getFolderViewPlusDashboardHostSnapshot().nativeRequestCount), 2);

        // The next native refresh can safely reclaim the previously mismatched row.
        await fixture.load();
        for (const type of types) {
            const current = snapshot(type, { group: folder('Mixed', ['A', 'B']) }, ['A', 'folder-group', 'B', 'C', 'D']);
            fixture.settle(type, 2, 3, false, current);
            await fixture.waitForState(type, 'ready');
            const widget = fixture.widget(type);
            assert.deepEqual(await slots(widget), ['group', 'C', 'D']);
            assert.deepEqual(await memberships(widget), [['A', 'group'], ['B', 'group']]);
        }
    });
};
