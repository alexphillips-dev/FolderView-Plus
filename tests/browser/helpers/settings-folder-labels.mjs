import assert from 'node:assert/strict';
import { checkSettingsFilterRendering } from './settings-filter-rendering.mjs';
import { createHideEmptySettingsHost, waitForSettingsRuntimeHydration } from './settings-hide-empty-host.mjs';

export const checkSettingsFolderLabels = async (page) => {
    const host = await createHideEmptySettingsHost(page, 'docker', {
        locale: 'de', prefs: { hideEmptyFolders: false },
        folders: { parent: { name: 'Media' }, child: { name: 'Media & Photos', parentId: 'parent' } }
    });
    const parentName = page.locator('tbody#docker [data-folder-id="parent"] .name-cell-text');
    const child = page.locator('tbody#docker [data-folder-id="child"]');
    try {
        await page.goto(host.url, { waitUntil: 'domcontentloaded' });
        host.releaseRuntime();
        await waitForSettingsRuntimeHydration(page);
        await page.evaluate(async () => {
            await window.FolderViewPlusI18n.ready;
            const control = document.createElement('span');
            control.id = 'fixture-localized-media';
            control.textContent = 'Media';
            document.body.append(control);
            window.FolderViewPlusI18n.translate();
        });
        assert.equal(await page.locator('#fixture-localized-media').textContent(), 'Medien');
        assert.equal(await parentName.textContent(), 'Media');
        await checkSettingsFilterRendering(page, parentName, child);
    } finally { await host.close(); }
};
