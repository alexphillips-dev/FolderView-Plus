import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDockerHideEmptyHost } from './docker-hide-empty-host.mjs';
import { nativeSwitchCss, nativeSwitchHost } from './docker-native-switch.mjs';
import { installTooltipsterFixture } from './tooltipster-fixture.mjs';

export async function exerciseDockerRuntimeAutostart({ page }) {
    const host = await createDockerHideEmptyHost(page, true, { members: 4 });
    const descendant = host.folders.leaf.regex.slice(1, -1);
    const previewMember = host.folders.direct.containers[0];
    const directMember = 'fixture-app-2';
    const unassigned = 'fixture-app-3';
    host.folders.parent.containers = [directMember];
    Object.assign(host.folders.direct.settings, { context: 2, context_trigger: 0 });
    for (const entry of Object.values(host.runtime)) {
        entry.fullContainerId = entry.id;
        entry.id = entry.id.slice(0, 12);
        entry.manager = 'dockerman';
        entry.autostart = true;
        delete entry.info;
    }
    const hostScript = nativeSwitchHost(fs.readFileSync('tests/browser/fixtures/production-performance-host.js', 'utf8'))
        .replace("jQuery('.autostart').switchButton({ labels_placement: 'right' });", `
    jQuery('input.autostart').each(function () {
        const name = this.closest('[data-name]').dataset.name;
        this.checked = window.fixtureAutostart[name];
        this.setAttribute('container', name);
    }).switchButton({ labels_placement: 'right' }).on('change', function () {
        jQuery.post('/plugins/dynamix.docker.manager/include/UpdateConfig.php', {
            action: 'autostart', container: this.getAttribute('container'), auto: this.checked
        });
    });
    for (const image of document.querySelectorAll('#docker_list > tr > td.ct-name > span.outer > img')) {
        const hand = document.createElement('span');
        hand.className = 'hand';
        image.before(hand);
        hand.append(image);
    }`);
    await page.route('**/fixture-host.js*', route => route.fulfill({ body: hostScript, contentType: 'text/javascript' }));
    await page.addInitScript({ content: `
        window.fixtureAutostart = ${JSON.stringify(Object.fromEntries(Object.keys(host.runtime).map(name => [name, true])))};
        document.addEventListener('DOMContentLoaded', () => {
            if (!window.jQuery) return;
            (${installTooltipsterFixture.toString()})();
            const swal = window.swal;
            window.swal = Object.assign(options => {
                if (options?.type === 'error') window.fixtureAutostartError = options.text;
                return swal(options);
            }, swal);
        });
    ` });
    const nativeWrites = [];
    const writes = [];
    await page.route('**/UpdateConfig.php', route => {
        nativeWrites.push(route.request().postData());
        return route.fulfill({ body: '' });
    });
    let finishFolderWrite;
    const folderWriteGate = new Promise(resolve => { finishFolderWrite = resolve; });
    await page.route('**/server/docker_start_order.php', async route => {
        const payload = new URLSearchParams(route.request().postData());
        const review = JSON.parse(payload.get('targets'));
        const enabled = payload.get('enabled') === '1';
        writes.push({ action: payload.get('action'), scope: payload.get('scope'), folderId: payload.get('folderId'), review, enabled });
        if (writes.length === 1) await folderWriteGate;
        if (writes.length === 3) {
            await route.fulfill({ status: 409, json: { ok: false, error: 'Synthetic review conflict' } });
            return;
        }
        for (const { name } of review) host.runtime[name].autostart = enabled;
        await page.evaluate(({ review, enabled }) => {
            for (const { name } of review) window.fixtureAutostart[name] = enabled;
        }, { review, enabled });
        await route.fulfill({ json: { ok: true, enabled, changedCount: review.length } });
    });
    try {
        await page.goto(host.url, { waitUntil: 'load' });
        await page.addStyleTag({ content: nativeSwitchCss });
        const parent = page.locator('.folder-id-parent');
        const parentSwitch = parent.locator('.folder-autostart .switch-button-background');
        const expansionSaved = page.waitForResponse(response => response.url().includes('/server/prefs.php')
            && response.request().method() === 'POST' && response.ok()
            && response.request().postData()?.includes('expandedFolderState'));
        await parent.locator('.folder-dropdown').click();
        // Reopen at the saved revision so the delayed expansion save cannot invalidate the autostart snapshot.
        await expansionSaved;
        await page.reload({ waitUntil: 'load' });
        await page.addStyleTag({ content: nativeSwitchCss });
        await page.waitForFunction(() => document.querySelector('.folder-id-parent .folder-dropdown')?.getAttribute('aria-expanded') === 'true');
        assert.deepEqual(writes, []);
        assert.deepEqual(nativeWrites, []);

        const folderRequest = page.waitForRequest(request => request.url().endsWith('/docker_start_order.php'));
        await parentSwitch.click();
        await folderRequest;
        await parentSwitch.click();
        finishFolderWrite();
        await page.waitForFunction(() => window.fixtureNativeRefreshCount >= 2
            && document.querySelector('.folder-id-parent #folder-parent-auto')?.checked === false);
        assert.deepEqual(writes, [{
            action: 'runtime_autostart', scope: 'folder', folderId: 'parent',
            review: [{ name: directMember, id: host.runtime[directMember].fullContainerId, autostart: true }], enabled: false
        }]);
        assert.equal(await page.locator(`input.autostart[container="${directMember}"]`).isChecked(), false);
        assert.equal(await page.locator(`input.autostart[container="${descendant}"]`).isChecked(), true);
        assert.equal(await page.locator(`input.autostart[container="${unassigned}"]`).isChecked(), true);

        const previewId = host.runtime[previewMember].id;
        const beforePreviewReload = await page.evaluate(() => window.fixtureNativeRefreshCount);
        await page.locator(`#folder-preview-${previewId}`).first().click();
        await page.locator('.status-autostart .switch-button-background').click();
        await page.waitForFunction(count => window.fixtureNativeRefreshCount > count
            && document.querySelector('.folder-id-direct #folder-direct-auto')?.checked === false, beforePreviewReload);
        assert.deepEqual(writes[1], {
            action: 'runtime_autostart', scope: 'container', folderId: 'direct',
            review: [{ name: previewMember, id: host.runtime[previewMember].fullContainerId, autostart: true }], enabled: false
        });
        const recentVerification = await page.evaluate(() => JSON.parse(localStorage.getItem('fv.support.bundle.docker.bulkUpdateTrace.v1') || '{}')
            .entries?.filter(entry => entry.eventType === 'autostartUiVerification').slice(-2).map(entry => entry.details.outcome));
        assert.deepEqual(recentVerification, ['confirmed', 'confirmed']);
        await parentSwitch.click();
        await page.waitForFunction(() => window.fixtureAutostartError?.includes('Synthetic review conflict'));
        assert.deepEqual(writes[2], {
            action: 'runtime_autostart', scope: 'folder', folderId: 'parent',
            review: [{ name: directMember, id: host.runtime[directMember].fullContainerId, autostart: false }], enabled: true
        });
        assert.equal(await parent.locator('#folder-parent-auto').isChecked(), false);
        assert.deepEqual(nativeWrites, []);
    } finally {
        finishFolderWrite();
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await page.goto('about:blank');
        await host.close();
    }
}
