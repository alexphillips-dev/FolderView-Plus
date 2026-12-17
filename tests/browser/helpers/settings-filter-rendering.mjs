import assert from 'node:assert/strict';

export const checkSettingsFilterRendering = async (page, parentName, child) => {
    const search = page.locator('#docker-folder-filter');
    const originalParent = await parentName.elementHandle();
    const originalChip = await child.locator('button.status-chip').elementHandle();
    for (const query of ['&', '& Photos']) {
        await search.fill(query);
        const hit = child.locator('.name-cell-text mark');
        await hit.and(page.getByText(query, { exact: true })).waitFor();
        assert.equal(await hit.textContent(), query);
        assert.equal(await child.locator('.name-cell-text').textContent(), 'Media & Photos');
        assert.equal(await child.locator('.name-cell-breadcrumb mark').textContent(), query);
        assert.equal(await search.inputValue(), query);
        assert.equal(await search.evaluate(input => document.activeElement === input), true);
        assert.equal(await originalParent.evaluate(node => node.isConnected), true);
        assert.equal(await originalChip.evaluate(node => node.isConnected), true);
    }
    // Compact layouts hide the status column. Keep focus on the visible row control.
    const focusTarget = await child.locator('button.status-chip:visible, button.folder-overflow-btn:visible').first().elementHandle();
    await focusTarget.focus();
    assert.equal(await focusTarget.evaluate(button => document.activeElement === button), true);
    await originalChip.evaluate(button => button.click());
    await child.locator('button.status-chip.is-filter-active').waitFor({ state: 'attached' });
    assert.equal(await focusTarget.evaluate(button => document.activeElement === button), true);
    await page.evaluate(() => clearFolderTableFilters('docker'));
    await child.locator('button.status-chip.is-filter-active').waitFor({ state: 'detached' });
    await page.evaluate(() => toggleFolderTreeCollapse('docker', 'parent'));
    await child.waitFor({ state: 'detached' });
    await search.fill('Photos');
    await child.waitFor({ state: 'attached' });
    assert.equal(await parentName.textContent(), 'Media');
    await search.fill('');
    await child.waitFor({ state: 'detached' });
    await page.evaluate(() => setQuickFolderFilter('docker', 'pinned'));
    await page.locator('tbody#docker .folder-empty-clear-filter').waitFor({ state: 'attached' });
    await page.evaluate(() => clearFolderTableFilters('docker'));
    await parentName.waitFor({ state: 'attached' });
    assert.equal(await child.count(), 0);
};
