import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerSettingsAppearanceValidationCases } from './settings-appearance-validation.mjs';
import { registerSettingsAppearanceAlphaCase } from './settings-appearance-alpha.mjs';
import { registerSettingsAppearanceScrollCase } from './settings-appearance-scroll.mjs';
const settingsSource = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.js', 'utf8');
const functions = ['getSettingsSectionRegistrySignature', 'buildSettingsSections', 'getVisibleSections', 'renderAdvancedNav', 'readSettingsLaunchOverrides']
    .map(name => {
        const start = settingsSource.indexOf(`const ${name} = `);
        const end = settingsSource.indexOf('\nconst ', start + 1);
        assert.ok(start >= 0 && end > start, name);
        return settingsSource.slice(start, end);
    }).join('\n');

const mount = async (page, baseUrl) => {
    await page.goto(`${baseUrl}/settings?fvMode=advanced&fvAdvancedTab=themes`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const script of ['folderviewplus.settings-sections', 'folderviewplus.settings-search', 'folderviewplus.theme-integration', 'folderviewplus.theme-host', 'folderviewplus.theme-resolver', 'folderviewplus.theme-profiles', 'folderviewplus.theme-workspace']) {
        await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${script}.js` });
    }
    await page.addScriptTag({ url: `${baseUrl}/vendor/jquery.js` });
    await page.addStyleTag({ url: `${baseUrl}/plugin/styles/theme-profiles.css` });
    await page.evaluate(async () => {
        const source = await fetch('/plugin/FolderViewPlus.page').then(response => response.text());
        const parsed = new DOMParser().parseFromString(source, 'text/html');
        const parts = ['[data-fv-section="themes"]', '#fv-theme-workspace-panel', '[data-fv-section="theme-workspace"]', '#fv-theme-appearance-panel'];
        document.getElementById('fv-settings-root').innerHTML = '<nav id="fv-advanced-nav" aria-label="Advanced sections"></nav><div id="fv-advanced-content">'
            + parts.map(selector => parsed.querySelector(selector).outerHTML).join('') + '</div>';
        document.documentElement.setAttribute('data-fvplus-host-theme', 'black');
        window.FolderViewPlusThemeResolver.applyResolvedThemeTokens('fixture', { root: '#fv-settings-root', sampleRoot: 'body' });
        window.themeCalls = [];
        window.themeErrors = [];
        window.themeState = { themes: [], activeThemeId: '' };
        window.themePost = async payload => {
            if (payload.action === 'preview_profile') return { plan: { changed: true, changedScopes: [payload.scope] } };
            return { workspace: window.themeState };
        };
        const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
        window.themeApi = window.FolderViewPlusThemeWorkspace.createApi({ window, document, $: window.jQuery, escapeHtml,
            apiGetJson: async () => ({ workspace: window.themeState }),
            apiPostJson: async (_url, payload) => { window.themeCalls.push(payload); return window.themePost(payload); },
            showError: (message, error) => window.themeErrors.push({ message, error: error.message })
        });
        const actions = { scanThemeWorkspaceGithub: () => themeApi.scanGithub(document.getElementById('fv-theme-github-source').value),
            importThemeWorkspaceGithub: () => themeApi.importGithub(document.getElementById('fv-theme-github-source').value),
            activateThemeWorkspaceTheme: id => themeApi.activateTheme(id), deactivateThemeWorkspaceTheme: () => themeApi.deactivateTheme(),
            deleteThemeWorkspaceTheme: id => themeApi.deleteTheme(id), updateThemeWorkspaceTheme: id => themeApi.updateTheme(id),
            checkThemeWorkspaceUpdates: () => themeApi.checkUpdates(), saveThemeWorkspaceCustomize: () => themeApi.saveCustomize(),
            resetThemeWorkspaceTokens: () => themeApi.resetTokens() };
        window.FolderViewPlusCspEvents.registerActions(actions, { owner: 'settings-theme-fixture' });
        themeApi.bindEvents();
        themeApi.bindEvents();
        themeApi.setWorkspace(window.themeState);
    });
    await page.addScriptTag({ content: `(() => {
        const $ = window.jQuery;
        const { ADVANCED_GROUPS, ADVANCED_GROUP_LABELS, ADVANCED_GROUP_BY_SECTION, ADVANCED_SECTION_KEYS, SETTINGS_SEARCH_ALIASES_BY_SECTION } = window.FolderViewPlusSettingsSections;
        const normalizeAdvancedGroup = value => ADVANCED_GROUPS.includes(value) ? value : 'operations';
        const settingsUiState = { mode: 'advanced', advancedTab: 'themes', query: '', sections: [], searchAllAdvanced: false };
        let settingsSectionRegistrySignature = '';
        const invalidateTrackedSettingsInputs = () => {};
        const invalidateSettingsSearchIndex = () => window.themeSearch?.invalidateIndex();
        const slugifySectionKey = value => value;
        const isBasicWorkspaceSection = section => ['docker', 'vms'].includes(section.key);
        const surfaceT = (_key, fallback) => fallback;
        const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
        const getSettingsSearchEvaluation = () => window.themeSearch.evaluate();
        ${functions}
        buildSettingsSections();
        settingsUiState.advancedTab = readSettingsLaunchOverrides().advancedTab;
        window.themeSearch = window.FolderViewPlusFoundationModules.settingsSearch.createApi({ window, document, getUiState: () => settingsUiState,
            isBasicWorkspaceSection, getSectionAliases: section => (SETTINGS_SEARCH_ALIASES_BY_SECTION[section.key] || []).join(' ') });
        const render = () => {
            const visible = new Set(getVisibleSections().map(section => section.key));
            for (const section of settingsUiState.sections) for (const node of section.nodes) node.classList.toggle('fv-section-hidden', !visible.has(section.key));
            renderAdvancedNav();
        };
        const activate = tab => { settingsUiState.advancedTab = normalizeAdvancedGroup(tab); render(); };
        $(document).on('click.themeFixture', '[data-fv-advanced-tab]', event => activate(event.currentTarget.dataset.fvAdvancedTab));
        $(document).on('change.themeFixture', '#fv-advanced-section-picker', event => activate(event.target.value));
        window.themeNavigation = { state: settingsUiState, render };
        render();
    })();` });
};

const chooseTab = async (page, tab) => {
    const button = page.locator(`[data-fv-advanced-tab="${tab}"]`);
    if (await button.isVisible()) await button.click();
    else await page.locator('#fv-advanced-section-picker').selectOption(tab);
};

export const registerSettingsThemeCases = ({ test, baseUrl }) => {
    test('Themes separates generic identity palette adaptation native sizing and recovery', async ({ page }) => {
        await mount(page,baseUrl);
        await page.evaluate(()=>{
            const style=document.createElement('style');style.id='fixture-generic-theme';
            style.textContent=':root {--background-color:#101827;--table-background-color:#172136;--text-color:#f1f5f9;--alt-text-color:#cbd5e1;--link-text-color:#80bfff;--button-background:#172136} body {background:#101827;color:#f1f5f9}';
            document.head.append(style);
            document.documentElement.removeAttribute('data-fvplus-host-theme');
            document.body.removeAttribute('data-fvplus-host-theme');
            window.FolderViewPlusThemeResolver.applyResolvedThemeTokens('generic-fixture',{root:'#fv-settings-root',sampleRoot:'body'});
            themeApi.renderSummary();
        });
        assert.equal(await page.locator('.fv-theme-summary-card strong').first().innerText(),'Unidentified host theme');
        assert.match(await page.locator('#fv-theme-workspace-summary').innerText(),/Host CSS variables/);
        await page.evaluate(()=>{document.documentElement.setAttribute('data-fvplus-theme-name','Example <img src=x onerror=alert(1)>');themeApi.renderSummary();});
        assert.equal(await page.locator('.fv-theme-summary-card strong').first().innerText(),'Example <img src=x onerror=alert(1)>');
        assert.equal(await page.locator('#fv-theme-workspace-summary img').count(),0);
        assert.match(await page.locator('#fv-theme-workspace-summary').innerText(),/Declared by theme/);
        await page.evaluate(()=>{
            const resolver=window.FolderViewPlusThemeResolver;
            window.fixtureRecoverySnapshot=resolver.applyResolvedThemeTokens('generic-recovery',{modeInput:'safe',root:'#fv-settings-root',sampleRoot:'body'});
            window.fixtureRecoveryApi=window.FolderViewPlusThemeWorkspace.createApi({window,document,getThemeSnapshot:()=>window.fixtureRecoverySnapshot,
                escapeHtml:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')});
            window.fixtureRecoveryApi.renderSummary();
        });
        assert.match(await page.locator('#fv-theme-workspace-summary').innerText(),/Recovery palette: selected mode/);
        assert.match(await page.locator('#fv-theme-workspace-summary').innerText(),/Plugin defaults/);
        await page.evaluate(()=>{document.getElementById('fixture-generic-theme').remove();document.documentElement.removeAttribute('data-fvplus-theme-name');
            document.documentElement.setAttribute('data-fvplus-host-theme','black');window.FolderViewPlusThemeResolver.applyResolvedThemeTokens('restore',{root:'#fv-settings-root',sampleRoot:'body'});themeApi.renderSummary();});
        await page.waitForFunction(()=>[...document.getAnimations()].every(animation=>animation.playState!=='running'));
    });
    test('Themes and Appearance route production sections, search and preserve customization drafts', async ({ page }) => {
        await mount(page, baseUrl);
        assert.equal(await page.locator('#fv-theme-workspace-panel').isVisible(), true);
        assert.equal(await page.locator('#fv-theme-profile-toolbar').isVisible(), false);
        assert.deepEqual(await page.locator('.fv-advanced-tab').evaluateAll(nodes => nodes.map(node => node.dataset.fvAdvancedTab)), ['themes', 'appearance']);
        await chooseTab(page, 'appearance');
        assert.equal(await page.locator('#fv-theme-github-source').isVisible(), false);
        await page.locator('#fv-theme-custom-css').fill('.draft { opacity: .92; }');
        await page.locator('[data-fv-theme-preset="blue"]').click();
        await chooseTab(page, 'themes');
        await chooseTab(page, 'appearance');
        assert.equal(await page.locator('#fv-theme-custom-css').inputValue(), '.draft { opacity: .92; }');
        assert.equal(await page.locator('[data-fv-theme-preset="blue"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => themeCalls.length), 0);
        const search = await page.evaluate(() => {
            themeNavigation.state.query = 'import theme';
            const current = themeSearch.evaluate().total;
            themeNavigation.state.searchAllAdvanced = true;
            return { current, across: [...themeSearch.evaluate().sectionKeys] };
        });
        assert.deepEqual(search, { current: 0, across: ['themes'] });
        await page.evaluate(() => { themeNavigation.state.query = ''; themeNavigation.state.searchAllAdvanced = false; themeNavigation.render(); });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    });

    test('Themes detects active Aurora independently from managed layers and disabled enhancements', async ({ page }) => {
        await mount(page, baseUrl);
        await page.route('**/plugins/Aurora-Theme/styles/*.css*', route => route.fulfill({ contentType: 'text/css', body: '/* isolated host stylesheet marker */' }));
        const activeLabel = () => page.locator('.fv-theme-summary-card strong').first().innerText();
        assert.equal(await activeLabel(), 'Unraid Black');
        await page.addStyleTag({ url: `${baseUrl}/plugins/Aurora-Theme/styles/enhance.css` });
        await page.evaluate(() => themeApi.renderSummary());
        assert.equal(await activeLabel(), 'Unraid Black', 'enhancements alone are not the active color theme');
        await page.addStyleTag({ url: `${baseUrl}/plugins/Aurora-Theme/styles/theme.css?v=123` });
        await page.evaluate(() => themeApi.renderWorkspace());
        assert.equal(await activeLabel(), 'Aurora Theme');
        assert.equal(await page.locator('.fv-theme-summary-card strong').nth(1).innerText(), 'None');
        assert.equal(await page.locator('#fv-theme-disable-managed').isDisabled(), true);
        assert.match(await page.locator('#fv-theme-workspace-status').innerText(), /Host theme: Aurora Theme/);
        await page.evaluate(() => { document.querySelector('link[href*="/Aurora-Theme/styles/theme.css"]').disabled = true; themeApi.renderSummary(); });
        assert.equal(await activeLabel(), 'Unraid Black');
        await page.evaluate(() => {
            document.querySelector('link[href*="/Aurora-Theme/styles/theme.css"]').remove();
            document.documentElement.setAttribute('data-fvplus-host-theme', 'white');
            document.body.setAttribute('data-fvplus-host-theme', 'white');
            window.FolderViewPlusThemeResolver.applyResolvedThemeTokens('fixture', { root: '#fv-settings-root', sampleRoot: 'body' });
            themeApi.renderSummary();
        });
        assert.equal(await activeLabel(), 'Unraid White');
        await page.waitForFunction(() => {
            const title = document.querySelector('.fv-theme-module-head .settings-mini-title');
            const probe = document.createElement('span');
            probe.style.color = 'var(--fvplus-settings-accent-strong)';
            title.parentNode.append(probe);
            const settled = getComputedStyle(title).color === getComputedStyle(probe).color;
            probe.remove();
            return settled;
        });
        await page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await Promise.all(document.getAnimations().filter(animation => animation.effect?.getTiming().iterations !== Infinity)
                .map(animation => animation.finished.catch(() => {})));
        });
        assert.equal(await page.evaluate(() => themeApi.getWorkspace().themes.length), 0);
    });

    test('Themes managed controls scan, import, activate, update and delete through existing actions', async ({ page }) => {
        await mount(page, baseUrl);
        await page.evaluate(() => {
            const theme = { id: 'fixture', name: 'Fixture theme', files: [{ path: 'docker.css', tabs: ['docker'] }],
                source: { input: 'fixture/theme', commitSha: 'a'.repeat(40) } };
            window.themePost = async payload => {
                if (payload.action === 'scan_github') return { theme };
                if (payload.action === 'import_github') themeState = { ...themeApi.getWorkspace(), themes: [theme], activeThemeId: theme.id };
                if (payload.action === 'deactivate') themeState.activeThemeId = '';
                if (payload.action === 'activate') themeState.activeThemeId = payload.themeId;
                if (payload.action === 'check_updates') {
                    themeState.themes[0].updateAvailable = true;
                    return { workspace: structuredClone(themeState), failedCount: 1 };
                }
                if (payload.action === 'update_theme' || payload.action === 'update_themes') themeState.themes[0].updateAvailable = false;
                if (payload.action === 'preview_theme_updates') return { plan: { updateCount: 1 } };
                if (payload.action === 'delete') themeState = { ...themeState, themes: [], activeThemeId: '' };
                return { workspace: structuredClone(themeState) };
            };
        });
        await page.locator('#fv-theme-github-source').fill('fixture/theme');
        await page.locator('[data-fv-onclick="scanThemeWorkspaceGithub()"]').click();
        await page.locator('#fv-theme-scan-result').waitFor({ state: 'visible' });
        assert.equal(await page.locator('.fv-theme-workspace-entry').count(), 0);
        await page.locator('[data-fv-onclick="importThemeWorkspaceGithub()"]').click();
        await page.locator('.fv-theme-workspace-entry.is-active').waitFor();
        await page.locator('#fv-theme-disable-managed').click();
        await page.waitForFunction(() => themeApi.getWorkspace().activeThemeId === '');
        await page.locator('[data-fv-onclick^="activateThemeWorkspaceTheme"]').click();
        await page.locator('.fv-theme-workspace-entry.is-active').waitFor();
        await page.evaluate(() => {
            themeApi.previewPreset('blue');
            const field = document.getElementById('fv-theme-custom-css');
            field.value = '.synthetic-draft { color: #123456; }';
            field.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await page.locator('[data-fv-onclick="checkThemeWorkspaceUpdates()"]').click();
        await page.waitForFunction(() => !document.getElementById('fv-theme-update-available').disabled);
        await page.waitForFunction(() => document.getElementById('fv-theme-workspace-status').textContent.includes('1 failed'));
        assert.deepEqual(await page.evaluate(() => {
            const { variables, customCss } = themeApi.getWorkspace();
            return [variables['--fvplus-theme-accent'], customCss];
        }), ['#3b82f6', '.synthetic-draft { color: #123456; }']);
        await page.locator('#fv-theme-update-available').click();
        await page.waitForFunction(() => document.getElementById('fv-theme-update-available').disabled);
        assert.equal(await page.locator('#fv-theme-custom-css').inputValue(), '.synthetic-draft { color: #123456; }');
        await page.locator('[data-fv-onclick^="updateThemeWorkspaceTheme"]').click();
        await page.locator('[data-fv-onclick^="deleteThemeWorkspaceTheme"]').click();
        await page.waitForFunction(() => themeApi.getWorkspace().themes.length === 0);
        assert.deepEqual(await page.evaluate(() => themeCalls.map(call => call.action)), ['scan_github', 'import_github', 'deactivate', 'activate', 'check_updates', 'preview_theme_updates', 'update_themes', 'update_theme', 'delete']);
        assert.equal(await page.evaluate(() => themeErrors.length), 0);
    });

    test('Themes chooses and reviews one pinned GitHub CSS directory before import', async ({ page }) => {
        await mount(page, baseUrl);
        await page.evaluate(() => {
            window.themePost = async payload => {
                if (payload.action === 'scan_github' && payload.discover === '1') {
                    return { directories: ['', 'classic', 'compact'], commitSha: 'a'.repeat(40) };
                }
                const theme = { id: 'fixture', name: 'Fixture theme', files: [{ path: 'compact/docker.css', tabs: ['docker'] }],
                    source: { input: 'https://github.com/fixture/theme/tree/main/compact', commitSha: 'a'.repeat(40) } };
                if (payload.action === 'scan_github') return { theme };
                if (payload.action === 'import_github') return { workspace: { themes: [theme], activeThemeId: theme.id } };
                return {};
            };
        });
        await page.locator('#fv-theme-github-source').fill('fixture/theme');
        const apply = page.locator('#fv-theme-github-import');
        assert.equal(await apply.isDisabled(), true);
        await page.locator('[data-fv-onclick="scanThemeWorkspaceGithub()"]').click();
        const picker = page.getByRole('combobox', { name: 'Choose a CSS directory' });
        await picker.waitFor({ state: 'visible' });
        assert.equal(await apply.isDisabled(), true);
        await picker.selectOption({ label: 'compact' });
        await page.locator('#fv-theme-scan-result').getByText('compact/docker.css').waitFor();
        assert.equal(await page.locator('.fv-theme-workspace-entry').count(), 0);
        await apply.click();
        await page.locator('.fv-theme-workspace-entry.is-active').waitFor();
        assert.deepEqual(await page.evaluate(() => themeCalls), [
            { action: 'scan_github', source: 'fixture/theme', discover: '1' },
            { action: 'scan_github', source: 'fixture/theme', directory: 'compact', commitSha: 'a'.repeat(40) },
            { action: 'import_github', source: 'https://github.com/fixture/theme/tree/main/compact', commitSha: 'a'.repeat(40) }
        ]);
        await page.locator('#fv-theme-github-source').fill('fixture/another-theme');
        assert.equal(await apply.isDisabled(), true);
    });

    registerSettingsAppearanceValidationCases({ test, baseUrl, mount, chooseTab });
    registerSettingsAppearanceAlphaCase({ test, baseUrl, mount, chooseTab });
    registerSettingsAppearanceScrollCase({ test, baseUrl, mount, chooseTab });
    test('Appearance keeps scoped preview, profile saves and errors visible after the tab split', async ({ page }) => {
        await mount(page, baseUrl);
        await chooseTab(page, 'appearance');
        await page.locator('#fv-theme-profile-scope').selectOption('docker');
        const color = await page.locator('[data-fv-theme-token="--fvplus-theme-accent"]').evaluate(input => {
            input.focus();
            for (const value of ['#224466', '#335577']) {
                input.value = value;
                input.dispatchEvent(new Event('input', { bubbles: true }));
            }
            const row = input.closest('.fv-theme-variable-row');
            return {
                retainsFocus: document.activeElement === input && input.isConnected,
                customized: row.classList.contains('has-override') && row.querySelector('code').textContent.includes('customized'),
                preview: document.getElementById('fv-theme-preview-sample').style.getPropertyValue('--fvplus-theme-accent')
            };
        });
        assert.deepEqual(color, { retainsFocus: true, customized: true, preview: '#335577' });
        await page.locator('[data-fv-theme-token-reset="--fvplus-theme-accent"]').focus();
        await page.evaluate(() => { window.fixtureResetButton = document.activeElement; });
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement === window.fixtureResetButton), true);
        assert.equal(await page.locator('[data-fv-theme-token="--fvplus-theme-accent"]').evaluate(input => {
            const reference = input.cloneNode(); reference.value = input.dataset.fvThemeFallback; return input.value === reference.value;
        }), true);
        assert.equal(await page.evaluate(() => themeApi.getWorkspace().variables['--fvplus-theme-accent']), undefined);
        await page.locator('#fv-theme-custom-css').fill('.draft { opacity: .9; }');
        await page.locator('[data-fv-theme-preset="green"]').click();
        await page.locator('[data-fv-onclick="saveThemeWorkspaceCustomize()"]').click();
        await page.waitForFunction(() => themeCalls.length === 2);
        const saves = await page.evaluate(() => themeCalls);
        assert.deepEqual(saves.map(call => call.action), ['preview_profile', 'save_profile']);
        assert.equal(saves[1].scope, 'docker');
        assert.equal(saves[1].customCss, '.draft { opacity: .9; }');
        assert.equal(JSON.parse(saves[1].variables)['--fvplus-theme-accent'], '#22c55e');
        assert.match(await page.locator('#fv-theme-profile-plan').innerText(), /Customization layer saved/);
        await page.evaluate(async () => {
            window.themePost = async () => { throw new Error('Synthetic validation failure'); };
            try { await themeApi.saveCustomize(); } catch { /* expected error is displayed in Appearance */ }
        });
        assert.match(await page.locator('#fv-theme-profile-plan').innerText(), /failed/);
        assert.equal(await page.locator('#fv-theme-profile-plan').isVisible(), true);
        assert.equal(await page.evaluate(() => themeErrors.length), 1);
    });

    test('Appearance acknowledges only the submitted scope and retains newer edits', async ({ page }) => {
        await mount(page, baseUrl);
        await chooseTab(page, 'appearance');
        await page.evaluate(() => {
            const layers = {};
            window.themePost = payload => {
                if (payload.action === 'preview_profile') return { plan: { changed: true, changedScopes: [payload.scope] } };
                layers[payload.scope] = { customCss: payload.customCss.trim(), variables: JSON.parse(payload.variables) };
                const workspace = { activeProfileId: 'default', profiles: [{ id: 'default', name: 'Default profile', layers: structuredClone(layers) }] };
                if (themeCalls.length > 2) return { workspace };
                return new Promise(resolve => { window.completeThemeSave = () => resolve({ workspace }); });
            };
        });
        const scope = page.locator('#fv-theme-profile-scope');
        const css = page.locator('#fv-theme-custom-css');
        const save = page.locator('[data-fv-onclick="saveThemeWorkspaceCustomize()"]');
        await scope.selectOption('docker');
        await css.fill('.docker-draft { opacity: .9; }');
        await scope.selectOption('vm');
        await css.fill('.vm-submitted { opacity: .8; }');
        await save.click();
        await page.waitForFunction(() => typeof window.completeThemeSave === 'function');
        await css.fill('  .vm-newer { opacity: .7; }  ');
        await scope.selectOption('docker');
        await page.evaluate(() => window.completeThemeSave());
        await page.waitForFunction(() => document.getElementById('fv-theme-profile-plan').textContent.includes('Customization layer saved'));
        assert.equal(await css.inputValue(), '.docker-draft { opacity: .9; }');
        await scope.selectOption('vm');
        assert.equal(await css.inputValue(), '  .vm-newer { opacity: .7; }  ');
        await save.click();
        await page.waitForFunction(() => themeCalls.length === 4 && document.getElementById('fv-theme-custom-css').value === '.vm-newer { opacity: .7; }');
        await scope.selectOption('docker');
        assert.equal(await css.inputValue(), '.docker-draft { opacity: .9; }');
        assert.deepEqual(await page.evaluate(() => themeCalls.filter(call => call.action === 'save_profile').map(call => call.scope)), ['vm', 'vm']);
    });
};
