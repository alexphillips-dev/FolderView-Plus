import assert from 'node:assert/strict';
import { createHideEmptySettingsHost, waitForSettingsRuntimeHydration } from './settings-hide-empty-host.mjs';

export const checkSettingsOptionalModules = async page => {
    const host = await createHideEmptySettingsHost(page, 'docker', { locale: 'de' });
    const loaded = () => page.evaluate(() => ({
        wizard: window.FolderViewPlusWizardModuleLoaded === true,
        migration: Boolean(window.FolderViewPlusFoundationModules?.folderView3Apply),
        bulk: window.FolderViewPlusBulkAssignmentModuleLoaded === true
    }));
    try {
        await page.goto(host.url);
        host.releaseRuntime();
        await waitForSettingsRuntimeHydration(page);
        assert.deepEqual(await loaded(), { wizard: false, migration: false, bulk: false });

        await page.route('**/folderviewplus.bulk-assignment.view.js*', route =>
            route.request().url().includes('fv_retry=1') ? route.continue() : route.fulfill({ status: 503, body: '' }));
        await page.goto(host.url + '?fvMode=advanced&fvAdvancedTab=automation&fvSection=bulk-assignment');
        await waitForSettingsRuntimeHydration(page);
        const retry = page.locator('.fv-bulk-hero [role=status] button');
        await retry.waitFor();
        assert.equal(await page.locator('.fv-bulk-workspace').evaluate(host => host.inert), true);
        assert.equal(await page.locator('#fvplus-fatal-banner').count(), 0);
        // Audit the retry UI while visible. The fixture navigates away on close.
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
        const violations = await page.locator('.fv-bulk-hero [role=status]').evaluate(async status => {
            const result = await window.axe.run(status, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
            return result.violations.filter(item => ['serious', 'critical'].includes(item.impact));
        });
        assert.deepEqual(violations, []);
        await retry.press('Enter');
        await page.locator('#docker-bulk-items-list .bulk-item-checkbox').first().waitFor({ state: 'attached' });
        assert.deepEqual(await loaded(), { wizard: false, migration: false, bulk: true });
        assert.equal(await page.locator('.fv-bulk-workspace').evaluate(host => host.inert), false);
        await page.unroute('**/folderviewplus.bulk-assignment.view.js*');

        const wizard = page.locator('#fv-run-wizard');
        await wizard.focus();
        await wizard.press('Enter');
        await page.locator('#fv-setup-assistant-dialog').waitFor();
        assert.deepEqual(await loaded(), { wizard: true, migration: false, bulk: true });
        await page.keyboard.press('Escape');
        await page.locator('#fv-setup-assistant-dialog').waitFor({ state: 'hidden' });
        assert.equal(await wizard.evaluate(button => document.activeElement === button), true);

        await page.route('**/server/backup.php?**', route => route.fulfill({ json: { ok: true, backups: [] } }));
        await page.route('**/server/environment_snapshot.php?**', route => {
            assert.equal(route.request().method(), 'GET');
            return route.fulfill({ json: { ok: true, detection: { available: false } } });
        });
        await page.goto(host.url + '?fvMode=advanced&fvAdvancedTab=recovery&fvSection=recovery');
        await waitForSettingsRuntimeHydration(page);
        assert.deepEqual(await loaded(), { wizard: false, migration: false, bulk: false });
        await Promise.all([
            page.waitForResponse(response => response.url().includes('environment_snapshot.php?action=detect_folderview3')),
            page.locator('[data-fv-folderview3-action="detect"]').press('Enter')
        ]);
        await page.locator('#fv-recovery-folderview3-summary .fv-recovery-empty-state').waitFor({ state: 'attached' });
        assert.deepEqual(await loaded(), { wizard: false, migration: true, bulk: false });
    } finally { await host.close(); }
};
