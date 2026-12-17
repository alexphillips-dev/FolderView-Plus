import assert from 'node:assert/strict';
import { createDockerHideEmptyHost } from '../helpers/docker-hide-empty-host.mjs';

export const registerDockerDeferredPreviewCases = ({ test }) => {
    test('Docker defers offscreen previews without losing member state, native rows or actions', async ({ page }) => {
        const host = await createDockerHideEmptyHost(page, false, { members: 30 });
        try {
            Object.assign(host.prefs(), { runtimePrefsSchema: 5, lazyPreviewEnabled: true, lazyPreviewThreshold: 10 });
            Object.assign(host.folders.childA, { parentId: '', hiddenPreviewMembers: ['fixture-app-1'] });
            Object.assign(host.folders.childA.settings, { preview_rows: 2, preview_status: 'symbol', preview_webui: true });
            host.folders.childC.parentId = '';
            host.folders.childC.settings.preview = 4;
            await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
                document.body.style.paddingTop = '300vh';
            }));
            // Simulate a completed detail request against the real page cache.
            await page.route('**/scripts/docker.js?*', async route => {
                const response = await route.fetch();
                const original = await response.text();
                const hook = 'const readDockerListViewMode = () =>';
                const body = original.replace(hook, `window.applyFixtureState = name => {
                    Object.assign(dockerRuntimeInfoByName[name].info.State, {
                        Running: false, Paused: false, WebUi: 'https://fixture.invalid/', WebUiCapability: true, WebUiHydrationPending: false
                    });
                    syncDockerVisibleFoldersFromRuntimeCache([name]);
                    // Moving a leaf changes its folder object without replacing its row.
                    for (const parentId of ['parent', '']) {
                        globalFolders.childA = { ...globalFolders.childA, parentId };
                        applyNestedFolderHierarchy([]);
                    }
                }; ` + hook);
                await route.fulfill({ response, body });
            });
            await page.goto(host.url, { waitUntil: 'networkidle' });
            const row = page.locator('.folder-id-childA');
            const preview = row.locator('.folder-preview');
            const pending = page.locator('.folder-id-childC .folder-preview');
            assert.equal(await row.locator('.folder-storage > tr').count(), 17);
            assert.equal(await preview.locator('.fv-preview-deferred-placeholder').count(), 1);
            await page.evaluate(() => window.applyFixtureState('fixture-app-0'));
            assert.equal(await preview.locator('.folder-preview-wrapper').count(), 0);
            assert.equal(await pending.locator('.fv-preview-deferred-placeholder').count(), 1);
            await page.locator('.folder-id-childC').dispatchEvent('pointerenter');
            assert.deepEqual(await pending.locator('.appname a').allTextContents(), host.folders.childC.containers);
            await preview.scrollIntoViewIfNeeded();
            const first = preview.locator('[data-fv-container-name="fixture-app-0"]');
            await first.waitFor();
            assert.equal(await first.getAttribute('data-fv-runtime-state'), 'stopped');
            assert.equal(await first.locator('.folder-element-webui > a').getAttribute('href'), 'https://fixture.invalid/');
            assert.equal(await preview.locator('[data-fv-container-name="fixture-app-1"]').count(), 0);
            assert.equal(await preview.locator('.folder-preview-wrapper').count(), 16);
            await page.evaluate(() => { window.scrollTo(0, 0); window.loadlist(); });
            await pending.locator('.fv-preview-deferred-placeholder').waitFor({ state: 'attached' });
            await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
            await page.locator('.folder-id-childC').dispatchEvent('pointerenter');
            assert.equal(await pending.locator('.folder-preview-wrapper').count(), 0);
            assert.equal(await page.locator('#docker_containers tr[id^="ct-"]').count(), host.memberCount);
        } finally {
            await page.goto('about:blank'); await page.unrouteAll({ behavior: 'wait' }); await host.close();
        }
    }, { skipAccessibility: true });
};
