import assert from 'node:assert/strict';
import { closeFilterViewHost as closeHost, createFilterViewSettingsHost } from '../helpers/filter-view-settings-host.mjs';

export const registerDockerAutostartCleanupCase = ({ test, openSettings }) => {
    test('Docker autostart cleanup preserves unused entries until an operator confirms the review', async ({ page }) => {
        const host = await createFilterViewSettingsHost(page);
        const name = host.names[0], unused = 'fixture-unused-autostart', reviewToken = 'f'.repeat(64);
        const requests = [];
        let removed = false;
        const preview = () => ({ mode: 'docker-page', managed: true, nativeAutostartState: 'present',
            staleAutostart: removed ? [] : [unused], sequence: [{ name, wait: 19 }],
            autostartCount: 1, containerCount: host.names.length });
        host.runtime.docker[name].autostart = true;
        await page.route('**/plugins/dynamix.docker.manager/images/question.png', route => route.fulfill({ status: 204 }));
        await page.route('**/server/templates.php**', route => route.fulfill({ json: { ok: true, templates: [] } }));
        await page.route('**/server/docker_start_order.php**', route => {
            if (route.request().method() === 'GET') return route.fulfill({ json: { ok: true, preview: preview() } });
            const post = new URLSearchParams(route.request().postData());
            const action = post.get('action');
            requests.push({ action, reviewToken: post.get('reviewToken') });
            if (action === 'review_autostart_cleanup') return route.fulfill({ json: { ok: true, names: [unused], reviewToken } });
            assert.equal(action, 'cleanup_autostart');
            removed = true;
            return route.fulfill({ json: { ok: true, removedCount: 1 } });
        });
        try {
            await openSettings(page, host);
            await page.locator('[data-mode="advanced"]').click();
            const sectionPicker = page.locator('#fv-advanced-section-picker');
            if (await sectionPicker.isVisible()) await sectionPicker.selectOption('startup');
            else await page.locator('[data-fv-advanced-tab="startup"]').click();
            const review = page.getByRole('button', { name: 'Review unused autostart entries' });
            const dialog = page.getByRole('dialog', { name: 'Review unused autostart entries' });
            const openReview = async () => {
                await review.click();
                await dialog.getByText(`“${unused}”`, { exact: true }).waitFor();
            };
            await openReview();
            assert.deepEqual(requests, [{ action: 'review_autostart_cleanup', reviewToken: null }]);
            await dialog.getByRole('button', { name: 'Cancel' }).click();
            assert.equal(await review.isVisible(), true);
            await openReview();
            await dialog.getByRole('button', { name: 'Remove entries' }).click();
            await review.waitFor({ state: 'hidden' });
            assert.deepEqual(requests, [
                { action: 'review_autostart_cleanup', reviewToken: null },
                { action: 'review_autostart_cleanup', reviewToken: null },
                { action: 'cleanup_autostart', reviewToken }
            ]);
            assert.equal(await page.locator('.fv-docker-start-order-sequence input[type="number"]').inputValue(), '19');
        } finally { await closeHost(page, host); }
    }, { skipAccessibility: true });
};
