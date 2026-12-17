import assert from 'node:assert/strict';
import { closeFilterViewHost, createFilterViewSettingsHost, mountFilterViewVmHost } from '../helpers/filter-view-settings-host.mjs';

// Unraid 7.4.1 default-base.css and the independently sized fixed-height VM list.
const hostStyles = `
    body { font: 13px Arial, sans-serif }
    button[type="button"] { min-width: 86px; padding: 8px; margin: 10px 12px 10px 0 }
    span.inner { display: inline-block }
    span.state { font-size: 11px; margin-left: 7px }
    .mover { display: none }
    .folder-dropdown i { width: 12px }
    table { width: 100%; min-width: 1000px; border-collapse: collapse }
    thead { display: table; width: 100% }
    tbody { display: block; overflow: auto }
    td { padding: 4px 20px 4px 6px; height: 32px }
    td.vm-name:not(.folder-name) { width: 220px }
    body.large-icons .folder-hand img.img { width: 78px }
`;

const checkStable = async page => {
    // Allow a pending preference, viewport or theme change to finish before sampling.
    await page.waitForTimeout(200);
    const sample = await page.evaluate(async () => {
        const row = document.querySelector('#kvm_list > tr.folder');
        const values = new Set();
        const capture = () => values.add([row.cells[0].offsetWidth, row.cells[1].offsetLeft, row.cells[2].offsetLeft].join('/'));
        const changes = new MutationObserver(capture);
        for (const target of [document.body, row.closest('table'), row.parentNode]) {
            changes.observe(target, { attributes: true, attributeFilter: ['style'] });
        }
        capture();
        // Cover several cycles of the theme observer and the debounced width adjustment.
        await new Promise(resolve => setTimeout(resolve, 300));
        changes.disconnect();
        capture();
        return { values: [...values], mounted: row.isConnected, width: row.cells[0].offsetWidth };
    });
    assert.equal(sample.mounted, true);
    assert.equal(sample.values.length, 1, 'VM name, preview and autostart columns moved: ' + sample.values);
    return sample.width;
};

export const registerVmColumnStabilityCases = ({ test }) => {
    test('Filters and view settings keep VM columns stable when the last guests enter a folder', async ({ page }) => {
        const host = await createFilterViewSettingsHost(page);
        for (let index = host.names.length; index < 5; index++) {
            const name = 'guest-' + index;
            host.names.push(name);
            host.runtime.vm[name] = { name, uuid: 'fixture-vm-' + index, state: 'shutoff' };
        }
        const folder = (name, containers) => ({ name, containers, settings: { preview: 1, expand_tab: false }, actions: [] });
        host.folders['fixture-folder-0'] = folder('Main', host.names.slice(0, 1));
        host.folders.empty = folder('Lab', host.names.slice(1, 3));
        const saveWidth = appColumnWidth => page.evaluate(appColumnWidth => vmPrefsCoordinator.save('vm',
            { appColumnWidth }, { currentPrefs: folderTypePrefs, immediate: true }), appColumnWidth);
        try {
            await page.setViewportSize({ width: 1615, height: 900 });
            await mountFilterViewVmHost(page, host);
            await page.addStyleTag({ content: hostStyles });
            const native = page.locator('#kvm_list > tr.sortable:not(.folder)');
            assert.equal(await native.count(), 2);
            await checkStable(page);
            host.folders.final = folder('Tests', host.names.slice(3));
            await page.evaluate(() => window.loadlist());
            await page.locator('tr.folder-id-final').waitFor();
            assert.equal(await native.count(), 0);
            assert.equal(await page.locator('.folder-storage tr[id^="fixture-vm-"]').count(), 5);
            const standard = await checkStable(page);
            const refreshes = await page.evaluate(() => window.fixtureNativeRefreshCount);
            const toggle = page.locator('.dropDown-final');
            const geometry = await toggle.evaluate(button => {
                const control = document.createElement('button');
                control.type = 'button';
                document.body.append(control);
                const native = getComputedStyle(control).minWidth;
                control.remove();
                const style = getComputedStyle(button);
                return { native, minimum: style.minWidth, padding: style.paddingTop, width: button.offsetWidth };
            });
            assert.equal(geometry.native, '86px');
            assert.equal(geometry.minimum, '12px');
            assert.equal(geometry.padding, '0px');
            assert.ok(geometry.width < 40);
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await checkStable(page);
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            assert.equal(await checkStable(page), standard);

            await page.evaluate(() => document.body.classList.add('large-icons'));
            const corrected = await checkStable(page);
            assert.ok(corrected > standard, 'real theme changes must remeasure clipped status labels');
            const labelsFit = () => page.locator('.folder-state, .folder-appname').evaluateAll(nodes =>
                nodes.length === 6 && nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1));
            assert.ok(await labelsFit());
            await page.evaluate(() => window.dispatchEvent(new Event('folderviewplus:theme-change')));
            assert.equal(await checkStable(page), corrected, 'a second measurement retains the overflow correction');
            assert.equal(await page.evaluate(() => vmRuntimeLastWidthReflowReason), 'theme-change:theme-event',
                'applying a correction should not schedule another theme reflow');
            assert.equal(await page.evaluate(() => [...document.body.style].some(key => key.startsWith('--fvplus-vm-app-column-width'))), false);
            await page.evaluate(() => document.body.classList.remove('large-icons'));
            assert.equal(await checkStable(page), standard, 'a narrower theme releases the correction');
            await saveWidth('wide');
            assert.ok(await checkStable(page) > standard);
            await saveWidth('compact');
            assert.ok(await checkStable(page) < standard);
            await saveWidth('standard');
            assert.equal(await checkStable(page), standard);
            await page.setViewportSize({ width: 390, height: 844 });
            assert.ok(await checkStable(page) < standard);
            assert.ok(await labelsFit(), 'mobile folder names and statuses remain visible');
            await page.locator('.folder-appname').first().evaluate(name => { name.textContent = 'Long title '.repeat(5); });
            await page.setViewportSize({ width: 1180, height: 720 });
            assert.ok(await checkStable(page) > standard);
            assert.equal(await page.evaluate(() => window.fixtureNativeRefreshCount), refreshes);
        } finally { await closeFilterViewHost(page, host); }
    }, { skipAccessibility: true });
};
