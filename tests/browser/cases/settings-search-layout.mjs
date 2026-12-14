import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createPageTitleHost } from '../helpers/page-title-host.mjs';

const settingsPageSource = fs.readFileSync(path.join(process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/FolderViewPlus.page'), 'utf8');
const basicToolbarMarkup = (type) => {
    const sectionName = type === 'docker' ? 'docker' : 'vms';
    const section = settingsPageSource.indexOf(`<h2 data-i18n="${sectionName}" data-fv-section="${sectionName}">`);
    const start = settingsPageSource.indexOf('<div class="folder-toolbar"', section);
    const end = settingsPageSource.indexOf(`<div id="${type}-basic-summary"`, start);
    assert.ok(section >= 0 && start > section && end > start, `${type} Basic toolbar markup must exist`);
    return settingsPageSource.slice(start, end);
};

export const verifyMultilingualSettingsSearch = async (page) => {
    for (const name of ['settings-search', 'settings-workspaces']) {
        await page.addScriptTag({ path: path.join(process.cwd(), `src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.${name}.js`) });
    }
    const result = await page.evaluate(async () => {
        const host = document.createElement('section');
        host.innerHTML = '<h2>Search fixture</h2><label>Настройки 设置 الإعدادات 設定 설정 Réglages<input value="private-input-value"></label>'
            + '<div data-fv-search-private><label>секрет机密<input aria-label="секрет机密"></label></div>'
            + '<details class="fv-rule-stage"><summary>Test a rule</summary>'
            + '<div class="fv-rule-troubleshoot-panel" data-fv-rules-type="docker"><button type="button">Container sample</button></div>'
            + '<div class="fv-rule-troubleshoot-panel" data-fv-rules-type="vm" hidden><button type="button">Production sample</button></div>'
            + '</details>';
        document.body.append(host);
        const state = { mode: 'advanced', advancedTab: 'appearance', query: '', sections: [{
            key: 'fixture', title: 'Search fixture', heading: host.querySelector('h2'), nodes: [host], advancedGroup: 'appearance'
        }] };
        const api = window.FolderViewPlusFoundationModules.settingsSearch.createApi({ window, document, getUiState: () => state });
        let rulesType = 'docker';
        const workspaces = window.FolderViewPlusSettingsWorkspaces.createApi({
            window, document,
            getActiveRulesWorkspaceTypeValue: () => rulesType,
            setActiveRulesWorkspaceTypeValue: type => { rulesType = type; },
            onWorkspaceSourceChange: api.invalidateIndex
        });
        const evaluate = query => { state.query = query; return api.evaluate().total; };
        try {
            const counts = ['Настройки', '设置', 'الإعدادات', '設定', '설정', 'reglages'].map(evaluate);
            const privateCounts = ['секрет', '机密', 'private-input-value', 'unrelated'].map(evaluate);
            state.query = '设置';
            api.syncPresentation();
            const highlighted = host.querySelector('label').classList.contains('fv-setting-search-match');
            const clearVisible = !document.getElementById('fv-settings-clear-search').hidden;
            state.query = '';
            api.syncPresentation();
            const cleared = !host.querySelector('.fv-setting-search-match');
            const inactiveVmCount = evaluate('production sample');

            workspaces.setRulesWorkspaceType('vm', false);
            const vmPanel = host.querySelector('[data-fv-rules-type="vm"]');
            const inactiveDockerCount = evaluate('container sample');
            const activeVmCount = evaluate('production sample');
            api.syncPresentation();
            const opened = host.querySelector('details').open;
            const jump = api.focusFirstMatch();
            await new Promise(resolve => setTimeout(resolve, 240));
            return { counts, privateCounts, highlighted, clearVisible, cleared, inactiveVmCount, inactiveDockerCount, activeVmCount,
                opened, jump, focused: document.activeElement === vmPanel.querySelector('button') };
        } finally { api.dispose(); host.remove(); }
    });
    assert.deepEqual(result.counts, [1, 1, 1, 1, 1, 1], 'localized labels must match with accent folding');
    assert.deepEqual(result.privateCounts, [0, 0, 0, 0], 'private content and input values must stay outside the index');
    assert.equal(result.highlighted, true);
    assert.equal(result.clearVisible, true);
    assert.equal(result.cleared, true);
    assert.deepEqual([result.inactiveVmCount, result.inactiveDockerCount, result.activeVmCount], [0, 0, 1]);
    assert.ok(result.opened && result.jump && result.focused, 'an active matching control can be focused within a closed section');
};

export const verifyReachableSettingsSearch = async (page) => {
    const host = await createPageTitleHost(page);
    const titleFields = page.locator('#docker-page-title-fields');
    const search = page.locator('#fv-settings-search');
    const waitForSearchStatus = text => page.waitForFunction(
        text => document.getElementById('fv-settings-search-status').textContent === text, text
    );
    try {
        await page.clock.install();
        await page.goto(`${host.baseUrl}/settings`);
        await page.waitForFunction(() => window.FolderViewPlusSettingsBootstrapState?.ready === true);
        await page.evaluate(async () => {
            document.title = 'FolderView Plus Settings search fixture';
            await window.FolderViewPlusI18n.ready;
            await window.FolderViewPlusSettingsRuntimeHydrationPromise;
        });

        await page.locator('#docker-view-settings > summary').click();
        await page.locator('#docker-page-title-enabled').check();
        await titleFields.waitFor({ state: 'visible' });
        await search.fill('Title text');
        await waitForSearchStatus('1 setting found');
        await page.locator('#docker-page-title-enabled').uncheck();
        await titleFields.waitFor({ state: 'hidden' });
        await waitForSearchStatus('No settings found');
        assert.equal(await titleFields.locator('.fv-setting-search-match').count(), 0);
        await page.clock.fastForward(5100);
        assert.equal(await search.inputValue(), 'Title text', 'startup recovery must preserve a no-result query');
        assert.equal(await page.locator('#fv-settings-search-empty').isVisible(), true);

        await search.fill('');
        await waitForSearchStatus('');
        await page.locator('#docker-page-title-enabled').check();
        await titleFields.waitFor({ state: 'visible' });
        await page.locator('#docker-view-settings > summary').click();
        await search.fill('no matching settings');
        await waitForSearchStatus('No settings found');
        await search.evaluate(input => {
            input.value = 'Font';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        });
        await page.waitForFunction(() => document.activeElement?.id === 'docker-page-title-font-picker');
        assert.equal(await page.locator('#docker-view-settings').getAttribute('open'), '');
        assert.equal(await page.locator('#docker-page-title-font').isVisible(), false);
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
        const violations = await page.evaluate(async () => {
            const result = await window.axe.run({ include: [['.fv-settings-search-wrap'], ['#docker-page-title-font-picker'], ['#fv-settings-search-status']] }, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] }
            });
            return result.violations.filter(entry => ['serious', 'critical'].includes(entry.impact));
        });
        assert.deepEqual(violations, [], 'Settings search and its focus destination must be accessible');
    } finally {
        try { await page.goto('about:blank'); }
        finally { try { await page.unrouteAll({ behavior: 'wait' }); } finally { await host.close(); } }
    }
};

export const verifySettingsSearchAlignment = async (page) => {
    const desktop = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
        const search = rect('.fv-settings-search-wrap');
        const icon = rect('.fv-settings-search-icon');
        const input = rect('#fv-settings-search');
        const buttons = ['[data-mode="basic"]', '[data-mode="advanced"]', '#fv-run-wizard'].map(rect);
        return {
            searchCenter: (search.top + search.bottom) / 2,
            buttonCenters: buttons.map((box) => (box.top + box.bottom) / 2),
            iconInputGap: input.left - icon.right
        };
    });
    assert.ok(Math.max(...desktop.buttonCenters.map((center) => Math.abs(desktop.searchCenter - center))) <= 1.5,
        `search must be vertically centered with the buttons: ${JSON.stringify(desktop)}`);
    assert.ok(desktop.iconInputGap >= 6, 'search icon needs breathing room before the text');

    await page.locator('#fv-settings-search').click();
    await page.waitForFunction(() => {
        const input = document.querySelector('#fv-settings-search');
        const wrapper = input.closest('.fv-settings-search-wrap');
        const accent = document.createElement('span');
        accent.style.color = 'var(--fvplus-settings-accent)';
        wrapper.append(accent);
        const borderHasAccent = getComputedStyle(wrapper).borderTopColor === getComputedStyle(accent).color;
        accent.remove();
        return wrapper.matches(':focus-within') && borderHasAccent;
    });
    const focus = await page.evaluate(() => {
        const input = document.querySelector('#fv-settings-search');
        const wrapper = input.closest('.fv-settings-search-wrap');
        const accent = document.createElement('span');
        accent.style.color = 'var(--fvplus-settings-accent)';
        wrapper.append(accent);
        const colors = {
            outlineStyle: getComputedStyle(input).outlineStyle,
            wrapperBorder: getComputedStyle(wrapper).borderTopColor,
            accent: getComputedStyle(accent).color
        };
        accent.remove();
        return colors;
    });
    assert.equal(focus.outlineStyle, 'none', 'search input must not draw a second focus outline');
    assert.equal(focus.wrapperBorder, focus.accent, 'focused search box must retain its accent border');

    await page.setViewportSize({ width: 390, height: 720 });
    const mobile = await page.evaluate(() => {
        const icon = document.querySelector('.fv-settings-search-icon').getBoundingClientRect();
        const input = document.querySelector('#fv-settings-search').getBoundingClientRect();
        const search = document.querySelector('.fv-settings-search-wrap').getBoundingClientRect();
        return {
            iconInputGap: input.left - icon.right,
            searchWidth: search.width,
            searchLeft: search.left,
            searchRight: search.right,
            viewportWidth: window.innerWidth
        };
    });
    assert.ok(mobile.iconInputGap >= 6, 'mobile search icon needs breathing room before the text');
    assert.ok(mobile.searchWidth > 0 && mobile.searchLeft >= -1 && mobile.searchRight <= mobile.viewportWidth + 1,
        `mobile search field must fit within the viewport: ${JSON.stringify(mobile)}`);
};

export const verifyBasicToolbarLayout = async (page) => {
    await page.evaluate(({ docker, vm }) => {
        const host = document.createElement('div');
        host.innerHTML = `<section class="folder-table" data-toolbar-type="docker">${docker}</section>`
            + `<section class="folder-table" data-toolbar-type="vm">${vm}</section>`;
        const settingsRoot = document.querySelector('#fv-settings-root');
        if (matchMedia('(prefers-color-scheme: light)').matches) settingsRoot.dataset.fvThemeClass = 'light';
        settingsRoot.append(host);
    }, { docker: basicToolbarMarkup('docker'), vm: basicToolbarMarkup('vm') });
    for (const width of [1700, 1180, 390]) {
        await page.setViewportSize({ width, height: 720 });
        for (const type of ['docker', 'vm']) {
            await page.locator(`[data-toolbar-type="${type}"] .folder-toolbar`).scrollIntoViewIfNeeded();
            const layout = await page.evaluate((type) => {
                const toolbar = document.querySelector(`[data-toolbar-type="${type}"] .folder-toolbar`);
                const bounds = toolbar.getBoundingClientRect();
                const headerSearch = document.querySelector('.fv-settings-search-wrap').getBoundingClientRect();
                const controls = [...toolbar.querySelectorAll(
                    '.fv-basic-search, .fv-basic-sort, .fv-basic-add-btn, .toolbar-actions > button'
                )].map((element) => {
                    const rect = element.getBoundingClientRect();
                    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, height: rect.height };
                });
                const exportButton = toolbar.querySelector('.fv-basic-export-btn');
                const importButton = toolbar.querySelector('.fv-basic-import-btn');
                const sort = toolbar.querySelector('.fv-basic-sort');
                const select = sort.querySelector('select');
                const sortBox = sort.getBoundingClientRect();
                const prefix = sort.querySelector('span').getBoundingClientRect();
                const hitPoints = [[3, 3], [sortBox.width - 3, 3], [3, sortBox.height - 3],
                    [sortBox.width - 3, sortBox.height - 3], [sortBox.width / 2, sortBox.height / 2]];
                const defaults = toolbar.querySelector('.fv-defaults-editor-link');
                return {
                    type, bounds: { left: bounds.left, right: bounds.right }, controls,
                    sortHitsSelect: hitPoints.every(([x, y]) => document.elementFromPoint(sortBox.left + x, sortBox.top + y) === select),
                    sortCenterError: Math.abs((prefix.top + prefix.bottom - sortBox.top - sortBox.bottom) / 2),
                    sortTextClearance: select.getBoundingClientRect().left + parseFloat(getComputedStyle(select).paddingLeft) - prefix.right,
                    defaultsAfterAdd: defaults.previousElementSibling?.matches('[data-fv-onclick^="openFolderCreation"]'),
                    defaultsHref: defaults.getAttribute('href'),
                    headerHeight: headerSearch.height,
                    toolbarGap: parseFloat(getComputedStyle(toolbar).columnGap),
                    addBackground: getComputedStyle(toolbar.querySelector('.fv-basic-add-btn')).backgroundColor,
                    exportColor: getComputedStyle(exportButton).color,
                    importColor: getComputedStyle(importButton).color,
                    exportBackground: getComputedStyle(exportButton).backgroundColor,
                    importBackground: getComputedStyle(importButton).backgroundColor,
                    restoreBackground: getComputedStyle(toolbar.querySelector('[data-fv-onclick^="restoreLatestBackup"]')).backgroundColor,
                    filtersButton: [...toolbar.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Filters')
                };
            }, type);
            assert.equal(layout.controls.length, 8, `${layout.type} toolbar must contain search, sort, add, defaults, and four actions`);
            assert.equal(layout.sortHitsSelect, true, `${layout.type} native dropdown must receive clicks across the whole Sort control at ${width}px`);
            assert.ok(layout.sortCenterError <= 1 && layout.sortTextClearance >= 0, `${layout.type} Sort label and selection must share one row without overlapping`);
            assert.equal(layout.defaultsAfterAdd, true, `${layout.type} defaults editor must follow Add folder/group`);
            assert.equal(layout.defaultsHref, `/${layout.type === 'docker' ? 'Docker' : 'VMs'}/Folder?type=${layout.type}&defaults=1`);
            assert.equal(layout.filtersButton, false, `${layout.type} toolbar must not include a Filters button`);
            assert.ok(layout.toolbarGap > 0, `${layout.type} toolbar controls need visible separation`);
            assert.equal(layout.addBackground, layout.restoreBackground, `${layout.type} Add folder/group must retain the neutral button treatment`);
            assert.notEqual(layout.exportColor, layout.importColor, `${layout.type} Export and Import must have distinct colors`);
            assert.notEqual(layout.exportBackground, layout.restoreBackground, `${layout.type} Export must have a colored background`);
            assert.notEqual(layout.importBackground, layout.restoreBackground, `${layout.type} Import must have a colored background`);
            if (width >= 1700) {
                const tops = layout.controls.map((box) => box.top);
                assert.ok(Math.max(...tops) - Math.min(...tops) <= 2,
                    `${layout.type} controls must share one desktop row: ${JSON.stringify(layout)}`);
            }
            for (const [index, box] of layout.controls.entries()) {
                assert.ok(Math.abs(box.height - layout.headerHeight) <= 2,
                    `${layout.type} toolbar controls must match the Settings header height at ${width}px: ${JSON.stringify(layout)}`);
                assert.ok(Math.abs(box.height - layout.controls[0].height) <= 2,
                    `${layout.type} toolbar controls must have matching heights at ${width}px: ${JSON.stringify(layout)}`);
                assert.ok(box.left >= layout.bounds.left - 1 && box.right <= layout.bounds.right + 1,
                    `${layout.type} toolbar control must fit at ${width}px: ${JSON.stringify(layout)}`);
                for (const other of layout.controls.slice(index + 1)) {
                    const overlapX = Math.min(box.right, other.right) - Math.max(box.left, other.left);
                    const overlapY = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top);
                    assert.ok(overlapX <= 1 || overlapY <= 1,
                        `${layout.type} toolbar controls must not overlap at ${width}px: ${JSON.stringify(layout)}`);
                }
            }
        }
    }
};
