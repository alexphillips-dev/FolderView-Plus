import assert from 'node:assert/strict';
import { createDockerHideEmptyHost } from './docker-hide-empty-host.mjs';
import { installTooltipsterFixture } from './tooltipster-fixture.mjs';

function prepareNativeDockerHost(editableName) {
    const actions = window.fixturePreviewEditActions = [];
    window.advanced = true;
    window.jQuery.cookie = (key) => key === 'docker_listview_mode' ? 'advanced' : '';
    window.editContainer = (name, template) => actions.push(['edit', name, template]);
    window.openTerminal = (type, name, shell) => actions.push(['terminal', type, name, shell]);
    document.addEventListener('click', (event) => {
        if (!event.target.matches('body > a[target="_blank"]')) return;
        event.preventDefault();
        actions.push(['webui', event.target.href]);
    });
    const name = document.querySelector(`#docker_list tr[data-name="${editableName}"] .appname > a`);
    name.className = 'exec';
    name.dataset.template = 'original.xml';
    name.setAttribute('onclick', 'editContainer(this.textContent, this.dataset.template)');
}

export async function exerciseDockerNestedAdvancedNameEdit({ page }) {
    const host = await createDockerHideEmptyHost(page, true, { members: 4 });
    const editableName = 'fixture-app-2';
    const plainName = 'fixture-app-3';
    const settings = host.folders.parent.settings;
    const webui = new URL('/fixture-webui', host.url).href;
    host.folders.parent.containers = [editableName, plainName];
    Object.assign(settings, {
        context: 2, context_trigger: 1, context_graph: 0, preview_rows: 1,
        preview_hide_nested_items: true, preview_child_folder_depth: 1,
        preview_webui: true, preview_console: true, preview_logs: true
    });
    const runtime = host.runtime[editableName];
    runtime.State.WebUi = runtime.info.State.WebUi = webui;
    await page.route('**/fixture-host.js*', async route => {
        const response = await route.fetch();
        const source = await response.text();
        await route.fulfill({ response, body: `${source}
(${prepareNativeDockerHost.toString()})(${JSON.stringify(editableName)});
(${installTooltipsterFixture.toString()})();` });
    });

    const parent = page.locator('tr.folder.folder-id-parent');
    const preview = parent.locator('.folder-preview');
    const cardFor = name => preview.locator(`.fv-nested-preview-item[data-fv-container-name="${name}"]`);
    const card = cardFor(editableName);
    const editLink = card.locator('.appname > a.exec');
    const popup = page.locator('.tooltipster-docker-folder');
    const takeActions = () => page.evaluate(() => window.fixturePreviewEditActions.splice(0));
    try {
        await page.goto(host.url, { waitUntil: 'load' });
        await preview.locator('.fv-folder-preview-child').waitFor();
        await editLink.click();
        assert.deepEqual(await takeActions(), [['edit', editableName, 'original.xml']], 'the nested name must invoke native Edit');
        assert.equal(await editLink.getAttribute('role'), 'link');
        assert.equal(await editLink.getAttribute('tabindex'), '0');
        assert.equal(await editLink.getAttribute('onclick'), null);
        await editLink.press('Enter');
        assert.deepEqual(await takeActions(), [['edit', editableName, 'original.xml']]);
        assert.equal(await popup.count(), 0, 'name activation leaves the Advanced popup closed');

        const plain = cardFor(plainName).locator('.appname');
        assert.equal(await plain.textContent(), plainName);
        assert.equal(await plain.locator('a').count(), 0, 'a container without native Edit has a plain name');

        await parent.locator('button.folder-dropdown').click();
        await parent.locator('button.folder-dropdown[aria-expanded="true"]').waitFor();
        await editLink.click();
        assert.deepEqual(await takeActions(), [['edit', editableName, 'original.xml']], 'the expanded parent rebuilds a working link');
        await parent.locator('button.folder-dropdown').click();
        await preview.locator('.fv-folder-preview-child').waitFor();
        await page.evaluate(id => {
            const oldRow = document.getElementById(id);
            const replacement = oldRow.cloneNode(true);
            replacement.querySelector('.appname > a.exec').dataset.template = 'replacement.xml';
            oldRow.replaceWith(replacement);
        }, `ct-${runtime.id.slice(0, 12)}`);
        await editLink.press('Enter');
        assert.deepEqual(await takeActions(), [['edit', editableName, 'replacement.xml']], 'Edit follows the current native row');

        for (const action of ['webui', 'console', 'logs']) {
            await card.locator(`[data-fv-preview-action="${action}"]`).click();
        }
        assert.deepEqual(await takeActions(), [
            ['webui', webui], ['terminal', 'docker', editableName, '/bin/sh'], ['terminal', 'docker', editableName, '.log']
        ]);
        assert.equal(await popup.count(), 0);
        await card.locator('.hand').click();
        await popup.waitFor();
        assert.deepEqual(await takeActions(), [], 'the icon opens Advanced without invoking Edit');

        for (const [previewMode, rows, trigger] of [[1, 2, '.hand'], [3, 1, '.appname']]) {
            Object.assign(settings, { preview: previewMode, preview_rows: rows });
            await page.reload({ waitUntil: 'load' });
            await card.locator(trigger).click();
            await popup.waitFor();
            assert.equal(await card.locator('[data-fv-preview-edit]').count(), 0);
            assert.deepEqual(await takeActions(), [], 'existing card and name popup triggers do not invoke Edit');
        }
    } finally {
        await page.goto('about:blank');
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await host.close();
    }
}
