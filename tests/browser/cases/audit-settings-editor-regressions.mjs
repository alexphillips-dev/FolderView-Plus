import assert from 'node:assert/strict';
import { createHideEmptySettingsHost, waitForSettingsRuntimeHydration } from '../helpers/settings-hide-empty-host.mjs';

const deferred = () => {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
};
const bodyParams = route => Object.fromEntries(new URLSearchParams(route.request().postData()));
const corruptConfig = { ok: false, error: 'Request failed.',
    requestFailure: { source: 'folderview-plus', reasonCode: 'config-unavailable' } };

export const registerAuditSettingsEditorRegressionCases = ({ test, baseUrl }) => {
    for (const editor of [false, true]) {
        test(`Audit ${editor ? 'Editor' : 'Settings'} late script timeout needs clean reload`, async ({ page }) => {
            await page.goto(`${baseUrl}/localization`);
            await page.clock.install();
            const held = deferred();
            const requested = deferred();
            const lateModule = editor ? 'icon-picker.runtime' : 'audit-late-settings';
            const requests = [];
            await page.route(`${baseUrl}/plugins/folderview.plus/scripts/**`, async route => {
                const url = new URL(route.request().url());
                if (url.pathname.endsWith(`/${lateModule}.js`)) {
                    requests.push(url.search);
                    requested.resolve();
                    await held.promise;
                    await route.fulfill({ contentType: 'application/javascript', body: 'window.auditLateExecution += 1;' });
                } else {
                    await route.fulfill({ contentType: 'application/javascript', body: 'window.auditNextExecution += 1;' });
                }
            });
            await page.evaluate(() => {
                window.auditLateExecution = 0;
                window.auditNextExecution = 0;
                window.auditReports = [];
                window.FolderViewPlusFatalBanner = {
                    registerRecoveryHandler(_name, handler) { window.auditRetry = window.auditInitialRetry = handler; },
                    unregisterRecoveryHandler() { window.auditRetry = null; },
                    reportFatalError(error) { window.auditReports.push(error.message); }
                };
                window.FolderViewPlusReportFolderEditorBootstrap = report => window.auditReports.push(report.details);
                window.FolderViewPlusSettingsLoaderManifest = {
                    moduleTimeoutMs: 1000,
                    foundation: ['/plugins/folderview.plus/scripts/audit-late-settings.js?v=1',
                        '/plugins/folderview.plus/scripts/audit-next-settings.js?v=1'],
                    workspace: []
                };
            });
            try {
                await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${editor
                    ? 'folder.editor.runtime-bootstrap' : 'folderviewplus.settings-loader'}.js` });
                await requested.promise;
                await page.clock.fastForward(editor ? 8001 : 1001);
                const state = await page.evaluate(async () => {
                    let retryFailure = '';
                    try { await window.auditInitialRetry(); } catch (error) { retryFailure = error.message; }
                    return { retryFailure, retryHandlerRemoved: window.auditRetry === null, reports: window.auditReports };
                });
                assert.match(state.retryFailure, /Reload the page/);
                assert.equal(state.retryHandlerRemoved, true);
                assert.equal(state.reports.length, 1);
                assert.match(state.reports[0], /timed out/i);
            } finally {
                held.resolve();
            }
            await page.waitForLoadState('networkidle');
            assert.equal(requests.some(query => /fv_retry|attempt=/.test(query)), false);
            const executions = await page.evaluate(() => [window.auditLateExecution, window.auditNextExecution]);
            assert.ok(executions[0] <= 1);
            assert.equal(executions[1], 0);
        }, { skipAccessibility: true });
    }

    test('Audit shared modal wraps keyboard focus around currently visible controls', async ({ page }) => {
        await page.goto(`${baseUrl}/localization`);
        await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/folderviewplus.ui.js` });
        await page.addStyleTag({ url: `${baseUrl}/plugin/styles/ui.primitives.css` });
        await page.evaluate(() => {
            const opener = document.createElement('button');
            opener.id = 'audit-dialog-opener';
            opener.textContent = 'Open dialog';
            (document.querySelector('main') || document.body).append(opener);
            opener.focus();
            window.auditModal = window.FolderViewPlusUI.openModal({ title: 'Focus fixture', initialFocus: '#audit-hidden',
                content: '<button id="audit-last">Visible</button><div hidden><button id="audit-hidden">Hidden</button></div>' +
                    '<div style="display:none"><input aria-label="CSS hidden"></div><div inert><button>Inert</button></div>' +
                    '<input type="hidden"><button tabindex="-1">Skip</button>' });
        });
        await page.waitForFunction(() => document.activeElement.matches('.fv-ui-modal-close'));
        const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await active(), 'audit-last');
        await page.keyboard.press('Tab');
        assert.match(await active(), /fv-ui-modal-close/);
        await page.locator('#audit-dialog-opener').focus();
        await page.keyboard.press('Shift+Tab');
        assert.equal(await active(), 'audit-last');
        await page.keyboard.press('Escape');
        assert.equal(await active(), 'audit-dialog-opener');
    }, { skipAccessibility: true });

    test('Audit editor Rules defaults and revert reconcile automatic membership', async ({ page }) => {
        await page.goto(`${baseUrl}/localization`);
        for (const module of ['folder.editor.schema', 'folder.editor.state', 'folder.editor.regex-selection']) {
            await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${module}.js` });
        }
        const result = await page.evaluate(() => {
            const form = document.createElement('form');
            form.innerHTML = '<input name="regex" value="^automatic$">';
            document.body.append(form);
            const membership = {
                selected: [{ Name: 'manual' }],
                selectedRegex: [{ Name: 'automatic' }, { Name: 'label', Label: 'Fixture' }],
                choose: [{ Name: 'available' }]
            };
            const selection = window.FolderViewPlusFoundationModules.folderEditorRegexSelection.createApi({
                window, getFolderName: () => 'Fixture', getMemberCollections: () => membership,
                setMemberCollections: fresh => Object.assign(membership, fresh)
            });
            const schema = window.FolderViewPlusFolderEditorSchema.createModernSchema();
            const state = window.FolderViewPlusFolderEditorState.createApi({
                getForm: () => form,
                sectionFieldNames: schema.SECTION_FIELD_NAMES,
                sectionDefaultValues: schema.SECTION_DEFAULT_VALUES,
                setFormControlValue: (field, value) => { if (form.elements[field]) form.elements[field].value = value; },
                parseSnapshotState: () => ({ fields: { regex: '^available$' } }),
                reconcileAutomaticMembership: () => selection.updateRegex(form.regex, { immediate: true })
            });
            const readSelection = () => [
                membership.selected.map(member => member.Name),
                membership.selectedRegex.map(member => member.Name)
            ];
            state.applySectionDefaults('rules');
            const afterDefaults = readSelection();
            state.restoreSectionSavedValues('rules');
            const afterRevert = readSelection();
            state.applyEditorPluginDefaults();
            return { afterDefaults, afterRevert, afterAllDefaults: readSelection() };
        });
        assert.deepEqual(result.afterDefaults, [['manual'], ['label']]);
        assert.deepEqual(result.afterRevert, [['manual'], ['label', 'available']]);
        assert.deepEqual(result.afterAllDefaults, [['manual'], ['label']]);
    }, { skipAccessibility: true });

    test('Audit Command View has coarse-pointer targets without enlarging native and desktop links', async ({ context }) => {
        const render = async touch => {
            const browserContext = await context.browser().newContext({ hasTouch: touch, viewport: { width: 390, height: 844 } });
            try {
                const page = await browserContext.newPage();
                await page.goto(`${baseUrl}/localization`);
                await page.addStyleTag({ url: `${baseUrl}/plugin/styles/docker.command-view.css` });
                return await page.evaluate(() => {
                    document.body.innerHTML = `
                        <span class="folder-element-custom-btn"><a id="native" href="#" style="display:inline-flex;width:13px;height:13px">N</a></span>
                        <div class="fv-docker-command-view">
                            <button id="toolbar" class="fv-docker-command-button">Action</button>
                            <button id="surface" class="fv-docker-command-member-surface">Member</button>
                            <span class="fv-docker-command-member-actions">
                                <span class="folder-element-custom-btn"><a id="command" href="#">C</a></span>
                            </span>
                        </div>`;
                    const size = id => {
                        const { width, height } = document.getElementById(id).getBoundingClientRect();
                        return [width, height];
                    };
                    return { coarse: matchMedia('(any-pointer: coarse)').matches,
                        native: size('native'), command: size('command'), toolbar: size('toolbar'), surface: size('surface') };
                });
            } finally {
                await browserContext.close();
            }
        };
        const desktop = await render(false);
        const touch = await render(true);
        assert.equal(desktop.coarse, false);
        assert.equal(touch.coarse, true);
        assert.deepEqual(desktop.command, [13, 13]);
        assert.deepEqual(touch.native, desktop.native);
        for (const target of [touch.command, touch.toolbar, touch.surface]) assert.ok(target.every(dimension => dimension >= 44));
    }, { skipAccessibility: true });

    test('Audit Settings order commits from alpha, follows acknowledgment revisions and rejects a stale order', async ({ page }) => {
        const folders = Object.fromEntries(['alpha', 'bravo', 'charlie'].map(id => [id, { name: id, containers: [], settings: {}, actions: [] }]));
        const host = await createHideEmptySettingsHost(page, 'docker', { folders, prefs: { hideEmptyFolders: false } });
        let order = Object.keys(folders);
        let metadata = { folderRevision: 4, prefsRevision: 7 };
        let prefs = { sortMode: 'alpha', setupWizardCompleted: true, hideEmptyFolders: false };
        const firstReorder = deferred();
        const release = deferred();
        const requests = [];
        await page.route('**/server/runtime_snapshot.php?**', route => {
            const query = new URL(route.request().url()).searchParams;
            const snapshot = type => ({ ok: true, kind: 'runtime_snapshot', schemaVersion: 1, type,
                folders: type === 'docker' ? folders : {}, runtime: {}, runtimeIncluded: query.get('mode') === 'state',
                order: [], prefs, metadata, revision: 'a'.repeat(64) });
            return route.fulfill({ json: query.get('type') === 'all'
                ? { ok: true, kind: 'runtime_config_bootstrap', schemaVersion: 1, snapshots: { docker: snapshot('docker'), vm: snapshot('vm') } }
                : snapshot(query.get('type')) });
        });
        await page.route('**/server/reorder.php', async route => {
            const payload = bodyParams(route);
            requests.push(payload);
            if (requests.length === 1) {
                firstReorder.resolve();
                await release.promise;
            }
            if (Number(payload.expectedRevision) !== metadata.folderRevision || Number(payload.expectedPrefsRevision) !== metadata.prefsRevision) {
                await route.fulfill({ status: 409, json: { ok: false, error: 'Configuration revision conflict.' } });
                return;
            }
            order = JSON.parse(payload.order);
            prefs = { ...prefs, manualOrder: order, sortMode: payload.forceManual === '1' ? 'manual' : prefs.sortMode };
            metadata = { folderRevision: metadata.folderRevision + 1, prefsRevision: metadata.prefsRevision + 1 };
            await route.fulfill({ json: { ok: true, order, prefs, metadata, dockerOrderSync: 'queued' } });
        });
        const rows = () => page.locator('tbody#docker > tr[data-folder-id]').evaluateAll(items => items.map(item => item.dataset.folderId));
        try {
            host.releaseRuntime();
            await page.goto(host.url);
            await waitForSettingsRuntimeHydration(page);
            assert.deepEqual(await rows(), ['alpha', 'bravo', 'charlie']);
            const saveManual = page.evaluate(() => saveCurrentFolderOrderAsManual('docker'));
            await firstReorder.promise;
            release.resolve();
            await saveManual;
            assert.equal(await page.locator('#docker-sort-mode').inputValue(), 'manual');
            assert.equal(prefs.sortMode, 'manual');
            await page.evaluate(() => moveFolderRow('docker', 'alpha', 1));
            await page.evaluate(() => flushQueuedFolderReorderPersist('docker'));
            await page.evaluate(() => moveFolderRow('docker', 'alpha', 1));
            await page.evaluate(() => flushQueuedFolderReorderPersist('docker'));
            assert.deepEqual(requests.map(p => [p.expectedRevision, p.expectedPrefsRevision]), [['4', '7'], ['5', '8'], ['6', '9']]);
            assert.deepEqual(order, ['bravo', 'charlie', 'alpha']);
            assert.deepEqual(await rows(), order);
            assert.equal(await page.evaluate(() => dockerStartOrderSyncOutcome), 'queued');
            assert.ok(await page.evaluate(() => activityFeedEntries.some(entry => entry.level === 'warning' && /sync is queued/.test(entry.message))));
            metadata = { ...metadata, prefsRevision: metadata.prefsRevision + 1 };
            prefs = { ...prefs, lazyPreviewEnabled: false };
            await page.evaluate(() => moveFolderRow('docker', 'alpha', -1));
            await page.evaluate(() => flushQueuedFolderReorderPersist('docker'));
            assert.deepEqual(await rows(), order, 'rejected stale edit returns to confirmed ordering');
            assert.equal(await page.evaluate(() => prefsByType.docker.lazyPreviewEnabled), false);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await waitForSettingsRuntimeHydration(page);
            assert.deepEqual(await rows(), order);
            assert.equal(await page.locator('#docker-sort-mode').inputValue(), 'manual');
        } finally {
            release.resolve();
            await host.close();
        }
    }, { skipAccessibility: true, allowedConsoleErrors: [/409/] });

    test('Audit corrupt Settings data keeps Recovery open and blocks setup and fallback edits', async ({ page }) => {
        const host = await createHideEmptySettingsHost(page, 'vm', { folders: {}, prefs: { setupWizardCompleted: false } });
        const posts = [];
        const restores = [];
        let restored = false;
        await page.route('**/server/runtime_snapshot.php?**', route => {
            const query = new URL(route.request().url()).searchParams;
            if (query.get('type') === 'docker' && restored) {
                return route.fulfill({ json: { ok: true, kind: 'runtime_snapshot', schemaVersion: 1, type: 'docker',
                    folders: {}, runtime: {}, runtimeIncluded: query.get('mode') === 'state', order: [],
                    prefs: { setupWizardCompleted: true }, metadata: { folderRevision: 2, prefsRevision: 2 }, revision: 'b'.repeat(64) } });
            }
            if (query.get('type') !== 'vm') return route.fulfill({ status: 503, json: corruptConfig });
            return route.fallback();
        });
        await page.route(/\/(read|prefs)\.php\?/, route => {
            const query = new URL(route.request().url()).searchParams;
            if (query.get('type') === 'docker') return route.fulfill({ status: 503, json: corruptConfig });
            return route.fallback();
        });
        await page.route('**/server/prefs.php', route => {
            if (route.request().method() === 'POST') posts.push(bodyParams(route));
            return route.fallback();
        });
        await page.route('**/server/templates.php?**', route => {
            const query = new URL(route.request().url()).searchParams;
            if (route.request().method() !== 'GET' || query.get('action') !== 'list') return route.fallback();
            return route.fulfill({ json: { ok: true, templates: [] } });
        });
        await page.route('**/server/diagnostics.php?**', route => {
            if (route.request().method() !== 'GET') return route.fallback();
            const query = new URL(route.request().url()).searchParams;
            const privacyMode = query.get('privacy');
            if (query.get('action') === 'report') {
                return route.fulfill({ json: { ok: true, diagnostics: { privacyMode, summary: { cards: [], recommendedActions: [] } } } });
            }
            if (query.get('action') === 'support_bundle_preview') {
                return route.fulfill({ json: { ok: true, bundle: { bundleMeta: { privacyMode, previewOnly: true } } } });
            }
            return route.fallback();
        });
        await page.route('**/server/backup.php?**', route => {
            const query = new URL(route.request().url()).searchParams;
            if (query.get('action') !== 'list') return route.fallback();
            return route.fulfill({ json: { ok: true, schedule: null, backups: query.get('type') === 'docker' ? [{
                name: 'fixture-recovery.json', count: 2, reason: 'manual', createdAt: '2026-12-01T12:00:00Z', reviewHash: 'a'.repeat(64)
            }] : [] } });
        });
        await page.route('**/server/backup.php', route => {
            const payload = bodyParams(route);
            if (route.request().method() !== 'POST' || payload.action !== 'restore_latest') return route.fallback();
            restores.push(payload);
            restored = true;
            return route.fulfill({ json: { ok: true, restore: { name: payload.expectedName, backup: null, dockerOrderSync: 'unmanaged' } } });
        });
        const openAdvancedSection = async section => {
            const picker = page.locator('#fv-advanced-section-picker');
            if (await picker.isVisible()) await picker.selectOption(section);
            else await page.locator(`[data-fv-advanced-tab="${section}"]`).click();
        };
        try {
            host.releaseRuntime();
            await page.goto(host.url);
            await waitForSettingsRuntimeHydration(page);
            await page.locator('[data-fv-config-unavailable]').waitFor();
            assert.equal(await page.locator('#fv-setup-assistant-dialog').isVisible(), false);
            assert.equal(await page.locator('#docker-sort-mode').evaluate(node => Boolean(node.closest('[inert]'))), true);
            assert.equal(await page.locator('#vm-sort-mode').evaluate(node => Boolean(node.closest('[inert]'))), false);
            assert.deepEqual(posts, []);
            await page.evaluate(() => setSettingsMode('advanced'));
            await openAdvancedSection('recovery');
            await page.locator('#fv-recovery-restore-latest').waitFor();
            await page.waitForFunction(() => !document.getElementById('fv-recovery-restore-latest')?.disabled);
            const diagnosticsReads = ['report', 'support_bundle_preview'].map(action => page.waitForResponse(response => {
                const url = new URL(response.url());
                return url.pathname.endsWith('/server/diagnostics.php') && url.searchParams.get('action') === action && response.ok();
            }));
            await Promise.all([...diagnosticsReads, openAdvancedSection('diagnostics')]);
            await page.locator('#fv-diagnostics-title').waitFor();
            await openAdvancedSection('recovery');
            await page.evaluate(() => {
                window.swal = (_options, confirm) => { if (confirm) void confirm(true); };
                window.swal.close = () => {};
            });
            await page.locator('#fv-recovery-restore-latest').click();
            await page.waitForFunction(() => !isSettingsConfigurationUnavailable('docker'));
            assert.deepEqual(restores.map(({ expectedName, reviewHash }) => [expectedName, reviewHash]), [['fixture-recovery.json', 'a'.repeat(64)]]);
            assert.deepEqual(posts, []);
            await page.evaluate(() => setSettingsMode('basic'));
            assert.equal(await page.locator('#docker-sort-mode').evaluate(node => Boolean(node.closest('[inert]'))), false);
        } finally {
            await host.close();
        }
    }, { skipAccessibility: true, allowedConsoleErrors: [/503|Service Unavailable/] });
};
