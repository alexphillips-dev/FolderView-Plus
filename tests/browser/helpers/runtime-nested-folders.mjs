import assert from 'node:assert/strict';
import { closeFilterViewHost as closeHost, createFilterViewSettingsHost, mountFilterViewVmHost } from './filter-view-settings-host.mjs';

export const checkCollapsedDockerParent = async (page) => {
    // A real collapse parks the child card in the header, outside the showcase.
    await page.evaluate(() => {
        const storage = document.createElement('div');
        storage.className = 'folder-storage';
        document.querySelector('#fixture-nested-parent > .folder-docker').append(storage);
        storage.append(document.querySelector('#fixture-nested-running-folder'));
        window.fixtureDashboardLayout.applyStartedOnly();
    });
    const parent = page.locator('#fixture-nested-parent');
    assert.equal(await parent.isVisible(), true);
    assert.equal(await page.locator('#fixture-nested-running-folder').isVisible(), false);
    await page.evaluate(() => window.fixtureDashboardLayout.setRuntimeState('#fixture-nested-running-folder .folder-element-docker', 'stopped'));
    assert.equal(await parent.isVisible(), false);
    await page.evaluate(() => window.fixtureDashboardLayout.setRuntimeState('#fixture-nested-running-folder .folder-element-docker', 'running'));
    assert.equal(await parent.isVisible(), true);
};

export const checkCollapsedVmParent = async (page) => {
    assert.deepEqual(await page.evaluate(() => {
        const child = document.querySelector('#fixture-vm-folder');
        const parent = document.createElement('div');
        parent.className = 'folder-showcase-outer';
        parent.innerHTML = '<span class="outer vms folder-vm"><div class="folder-storage"></div></span><div class="folder-showcase"></div>';
        child.before(parent);
        parent.querySelector('.folder-storage').append(child);
        document.querySelector('#fixture-vm-running').dataset.fvRuntimeState = 'shutoff';
        return ['paused', 'shutoff', 'running'].map(state => {
            document.querySelector('#fixture-vm-paused').dataset.fvRuntimeState = state;
            window.fixtureDashboardLayout.controller.applyDashboardStartedOnlyFilterForType('vm');
            return parent.classList.contains('fv-dashboard-started-only-hidden');
        });
    }), [false, true, false]);
};

export const checkDeferredVmExpansion = async ({ page }) => {
    const host = await createFilterViewSettingsHost(page);
    const child = 'fixture-folder-0';
    host.folders[child].parentId = 'empty';
    host.prefs('vm').expandedFolderState = { empty: false, [child]: true };
    try {
        await mountFilterViewVmHost(page, host);
        const member = page.locator('#fixture-vm-0');
        const control = page.locator('.dropDown-fixture-folder-0');
        assert.equal(await control.getAttribute('aria-expanded'), 'false');
        assert.equal(await page.evaluate(id => globalFolders[id].status.expanded, child), true);
        for (const expanded of [false, true, true, false, false]) {
            const state = await page.evaluate(({ child, expanded }) => {
                setVmFolderBranchExpanded('empty', expanded);
                return ['empty', child].map(id => [globalFolders[id].status.expanded, readVmServerExpandedStateMap()[id]]);
            }, { child, expanded });
            assert.deepEqual(state, [[expanded, expanded], [expanded, expanded]]);
            assert.equal(await member.isVisible(), expanded);
            assert.equal(await control.getAttribute('aria-expanded'), String(expanded));
        }
    } finally { await closeHost(page, host); }
};
