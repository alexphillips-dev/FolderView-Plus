import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import utils from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js';
import importSelection from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.import-selection.js';
import smartDetect from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.wizard-smart-detect.js';
import wizardReview from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.wizard-review.js';

const source = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.wizard.js', 'utf8');
const setupSupport = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.setup-assistant.js', 'utf8');
const extract = name => {
    const start = source.indexOf(`const ${name} =`);
    assert.ok(start >= 0);
    return source.slice(start, source.indexOf('\nconst ', start + 1));
};
const load = (names, dependencies, prelude = '') => vm.runInNewContext(`${prelude}\n${names.map(extract).join('\n')}\n({${names.join(',')}})`, dependencies);
const window = { FolderViewPlusFoundationModules: { importSelection } };

test('opting out after switching environment presets restores staged settings and keeps explicit behavior edits', () => {
    const staged = { docker: { sortMode: 'manual', statusWarnStoppedPercent: 0 }, vm: { sortMode: 'alpha' } };
    const state = { behavior: structuredClone(staged), applyEnvironmentDefaults: true, environmentPreset: 'home_lab' };
    const bindings = {};
    const deps = {
        setupAssistantState: state, normalizeSetupAssistantBehaviorFromValue: (_type, value) => ({ ...value }),
        SETUP_ASSISTANT_ENV_PRESETS: { home_lab: { behavior: { docker: { sortMode: 'created' } } },
            production: { behavior: { docker: { statusWarnStoppedPercent: 75 }, vm: { sortMode: 'created' } } } },
        normalizeManagedType: value => value, $: input => input, rerender() {},
        root: { find(key) { return { off() { return this; }, on(_, fn) { bindings[key] = fn; } }; } }
    };
    const { applySetupAssistantEnvironmentPresetToState: apply } = load(
        ['normalizeSetupAssistantEnvironmentPreset', 'applySetupAssistantEnvironmentPresetToState'], deps);
    apply();
    state.environmentPreset = 'production';
    apply();
    assert.equal(state.behavior.docker.statusWarnStoppedPercent, 75);
    vm.runInNewContext(source.slice(source.indexOf('    const bindBehavior ='), source.indexOf("    $('#fv-setup-assistant-overlay').off('click.fvsetup')")), deps);
    bindings['[data-fv-setup-behavior-hide-empty]']({ currentTarget: { attr: () => 'vm', prop: () => true } });
    const start = source.indexOf("    root.find('#fv-setup-apply-environment')");
    vm.runInNewContext(source.slice(start, source.indexOf("    root.find('#fv-setup-dry-run')", start)),
        { ...deps, applySetupAssistantEnvironmentPresetToState: apply });
    bindings['#fv-setup-apply-environment']({ currentTarget: { prop: () => false } });
    assert.deepEqual(state.behavior, { docker: staged.docker, vm: { ...staged.vm, hideEmptyFolders: true } });
    assert.equal(state.behaviorBeforeEnvironment, null);
});

test('cleared and deselected templates stay empty across render and restored selection refreshes', () => {
    const bootstrap = { category: 'smart', selectedTemplateNames: [] };
    const { refreshSetupAssistantTemplateSelection: refresh } = load(['refreshSetupAssistantTemplateSelection'], {
        normalizeManagedType: value => value, getSetupAssistantTemplateBootstrap: () => bootstrap,
        getSetupAssistantTemplateCategoryState: () => ({ blueprints: [{ name: 'Media' }, { name: 'Cloud' }], defaultCategoryId: 'smart', categoryIndexBuckets: new Map([['smart', [0, 1]]]) }),
        normalizeSetupAssistantTemplateCategory: (_type, value) => value, serializeSetupAssistantTemplateSelections: value => value || []
    });
    assert.equal(refresh('docker').selectedNames.length, 0);
    assert.equal(refresh('docker').selectedNames.length, 0);
    assert.deepEqual(Array.from(refresh('docker', { forceAllSelected: true }).selectedNames), ['Media', 'Cloud']);
    bootstrap.selectedTemplateNames = ['Media'];
    assert.deepEqual(Array.from(refresh('docker').selectedNames), ['Media']);
    bootstrap.selectedTemplateNames = ['deleted-template'];
    assert.equal(refresh('docker').selectedNames.length, 0);
    assert.equal(refresh('docker', { resetSelection: true }).selectedNames.length, 2);
});

const assignmentFixture = (targetPresent, folderRevision = 8) => {
    const calls = [];
    const folders = { old: { name: 'Original', icon: 'authoritative', containers: ['media-app', 'untouched'] }, ...(targetPresent ? { target: { name: 'Media', containers: [] } } : {}) };
    const api = load(['requireSetupAssistantFolderRevision', 'applySetupAssistantTemplateAssignmentsForType'], {
        window, normalizeManagedType: value => value, fetchFolders: async () => ({ folders, folderRevision }),
        setupAssistantT: (_key, fallback) => fallback,
        resolveSetupAssistantFolderId: () => targetPresent ? 'target' : '',
        buildSetupAssistantTemplateAssignmentPreview: () => assert.fail('a reviewed plan cannot be rescored'),
        utils: { normalizeFolderMembers: values => [...values] },
        requestFolderBatchMutation: async (_type, payload, options) => calls.push({ payload, options }), refreshType: async () => ({ hasErrors: false })
    });
    const plan = { enabled: true, autoAssignEnabled: true, selectedBlueprints: [{ name: 'Media' }],
        assignment: { totalItems: 2, matched: 1, unmatched: 1, assignedByTemplate: { Media: ['media-app'] } } };
    return { calls, folders, plan, run: () => api.applySetupAssistantTemplateAssignmentsForType('docker', plan) };
};

test('missing assignment target cannot remove members from their existing folders', async () => {
    const f = assignmentFixture(false);
    await assert.rejects(f.run(), /target|folder/i);
    assert.equal(f.calls.length, 0);
    assert.deepEqual(f.folders.old.containers, ['media-app', 'untouched']);
});

test('verified assignment target moves selected members with one atomic batch', async () => {
    const f = assignmentFixture(true);
    const result = await f.run();
    assert.equal(result.updatedFolders, 2);
    assert.equal(f.calls.length, 1);
    const { payload, options } = JSON.parse(JSON.stringify(f.calls[0]));
    assert.deepEqual(payload.upserts.find(row => row.id === 'old').folder.containers, ['untouched']);
    assert.equal(payload.upserts.find(row => row.id === 'old').folder.icon, 'authoritative');
    assert.deepEqual(payload.upserts.find(row => row.id === 'target').folder.containers, ['media-app']);
    assert.deepEqual(options, { expectedRevision: 8 });
});

test('template assignment never writes without an authoritative folder revision', async () => {
    const f = assignmentFixture(true, null);
    await assert.rejects(f.run(), /configuration revision is unavailable/);
    assert.equal(f.calls.length, 0);
});

test('Smart Setup applies only confirmed high confidence assignments and verifies unique ownership after refresh', async () => {
    for (const type of ['docker', 'vm']) {
        const fallback = type === 'docker' ? 'Utilities' : 'Utility VMs';
        const blueprints = [{ name: 'Custom', detect: ['example'] }, { name: fallback, detect: ['utility'] }];
        const info = { example: {}, exam: {}, zzzzzz: {} };
        const state = { mode: 'basic', applySafetyMode: 'fast', behavior: {}, importPlans: {} };
        const folders = {
            original: { name: 'Original', containers: ['exam', 'example', 'zzzzzz'] },
            chosen: { name: 'Custom', containers: [] }, fallback: { name: fallback, containers: [] }
        };
        const bootstrap = { enabled: true, selectedTemplateNames: ['Custom'], autoAssignExisting: true, category: 'smart' };
        const detect = smartDetect.createApi({ getBulkAssignableNames: () => Object.keys(info), getInfoByType: () => info, utils });
        const api = load(['buildSetupAssistantTemplatePlanForType', 'buildSetupAssistantTemplateReviewLines',
            'applySetupAssistantTemplatesForType', 'applySetupAssistantTemplateAssignmentsForType', 'requireSetupAssistantFolderRevision',
            'resolveSetupAssistantFolderId', 'buildSetupAssistantVerificationReport'], {
            window, setupAssistantState: state, utils, normalizeManagedType: value => value, normalizeSetupAssistantSafetyMode: value => value,
            setupAssistantT: (_key, fallback) => fallback, prefsByType: {}, getFolderMap: () => folders,
            getSetupAssistantTemplateBootstrap: requested => requested === type ? bootstrap : { enabled: false, selectedTemplateNames: ['Custom'] },
            getSetupAssistantTemplateCategoryState: () => ({ blueprints }),
            serializeSetupAssistantTemplateSelections: value => value,
            buildSetupAssistantTemplateAssignmentPreview: detect.buildSetupAssistantTemplateAssignmentPreview,
            createSelectedStarterTemplates: async () => ({ createdNames: [], skipped: 2 }),
            fetchFolders: async () => ({ folders, folderRevision: 1 }), refreshType: async () => {},
            requestFolderBatchMutation: async (_type, batch) => {
                for (const { id, folder } of batch.upserts) folders[id] = folder;
            }
        });
        const withoutFallback = api.buildSetupAssistantTemplatePlanForType(type);
        assert.equal(withoutFallback.selectedCount, 1);
        assert.equal(withoutFallback.assignment.unmatched, 1);
        assert.equal(withoutFallback.assignment.reviewNeededCount, 1);
        bootstrap.selectedTemplateNames.push(fallback);
        const impact = wizardReview.createApi({
            getState: () => state, applyBehaviorToPrefs: prefs => prefs, buildTemplatePlan: api.buildSetupAssistantTemplatePlanForType,
            previewRuleOutcomes: () => ({ selected: 0, creatable: 0, duplicates: 0, unresolvedFolder: 0, invalidPattern: 0 })
        }).buildImpactSummary();
        assert.equal(impact.templates.totals.selected, 2);
        assert.equal(impact.templates.totals.autoAssignMatched, 1);
        assert.equal(impact.templates.totals.autoAssignReviewNeeded, 2);
        assert.equal(impact.templates.totals.autoAssignUnmatched, 0);
        const lines = api.buildSetupAssistantTemplateReviewLines(impact.templates.byType);
        assert.match(lines[0], /exam .*Unchanged/);
        assert.match(lines[1], /zzzzzz .*Unchanged.*fallback/);

        info['example-new'] = {};
        folders.original.containers.push('example-new');
        bootstrap.selectedTemplateNames = [];
        const { plans } = impact.templates;
        const outcome = await api.applySetupAssistantTemplatesForType(type, plans[type]);
        assert.deepEqual(Array.from(folders.original.containers), ['exam', 'zzzzzz', 'example-new']);
        assert.deepEqual(Array.from(folders.chosen.containers), ['example']);
        assert.deepEqual(Array.from(folders.fallback.containers), []);
        const check = () => api.buildSetupAssistantVerificationReport({}, {}, { [type]: outcome }, {}, [], plans)
            .checks.find(row => row.label.includes('smart auto-assign')).ok;
        assert.equal(check(), true);
        folders.original.containers.push('example');
        assert.equal(check(), false);
        folders.chosen.containers = [];
        assert.equal(check(), false);
    }
});

test('wizard import preflight requires new review if the revision changed', async () => {
    const parsed = { mode: 'full', folders: {} };
    const state = { importPlans: { docker: { include: true, parsed }, vm: null } };
    const folders = { old: { name: 'Original' } };
    let current = { folders, folderRevision: 4 };
    const translate = (_key, fallback) => fallback;
    const { summarizeSetupAssistantImportPlan: summarize } = load(['summarizeSetupAssistantImportPlan'], {
        window, utils, setupAssistantState: state, setupAssistantT: translate,
        getFolderMap: () => folders, readFolderConfigurationRevision: () => 4,
        normalizeManagedType: value => value, getSetupAssistantEffectiveImportMode: () => 'replace',
        countImportOperations: ({ deletes }) => deletes.length
    });
    const readReviewed = () => importSelection.readReviewedSetupImports({
        getPlans: () => state.importPlans, fetchFolders: async () => current, updatePlan: summarize, translate
    });
    summarize('docker');
    const reviewed = await readReviewed();
    assert.equal(reviewed.docker.expectedRevision, 4);
    assert.deepEqual(reviewed.docker.operations.deletes, ['old']);
    current = { folders: { ...folders, added: { name: 'Peer folder' } }, folderRevision: 5 };
    await assert.rejects(readReviewed(), /preview changed/i);
    assert.deepEqual(state.importPlans.docker.summary.deletes.map(row => row.name), ['Original', 'Peer folder']);
    summarize('docker');
    assert.equal(state.importPlans.docker.folderRevision, 5, 'a subsequent render against the old cached map keeps the fresher plan');
    const renewed = await readReviewed();
    assert.equal(renewed.docker.expectedRevision, 5);
    assert.deepEqual(renewed.docker.operations.deletes, ['old', 'added']);
});

test('wizard import retry sends only confirmed operations for the matching revision', async () => {
    const initial = { mode: 'replace', creates: [], upserts: [], deletes: ['old'] };
    const changed = { ...initial, deletes: ['new'] };
    const parsed = { mode: 'full', folders: {} };
    let revision = 4;
    let approval = null;
    const writes = [], dialogs = [];
    const api = load(['requireSetupAssistantFolderRevision', 'setupAssistantImportReviewChanged', 'retrySetupAssistantFailures'], {
        window, normalizeManagedType: value => value, setupAssistantT: (_key, fallback) => fallback,
        fetchFolders: async () => ({ folders: {}, folderRevision: revision }),
        showImportPreviewDialog: async (...args) => { dialogs.push(args); return approval; },
        setSetupAssistantProgress: () => {}, renderSetupAssistant: () => {}, swal: {},
        countImportOperations: plan => plan.deletes.length,
        applyImportOperations: async (_type, operations, _progress, options) => writes.push([operations, options.expectedRevision]),
        refreshType: async () => {}, refreshBackups: async () => {}, refreshAll: async () => {},
        refreshSettingsUx: () => {}, captureSettingsBaseline: () => {}
    });
    const failures = [{ type: 'docker', phase: 'import' }];
    const reviewed = { docker: { operations: initial, parsed, expectedRevision: 4 } };
    assert.equal((await api.retrySetupAssistantFailures(failures, reviewed)).resolved, 1);
    assert.deepEqual(writes, [[initial, 4]]);
    revision = 5;
    assert.equal((await api.retrySetupAssistantFailures(failures, reviewed)).remaining.length, 1);
    assert.equal(writes.length, 1);
    assert.equal(dialogs[0][3].initialMode, 'replace');
    approval = { operations: changed, dryRunOnly: false };
    assert.equal((await api.retrySetupAssistantFailures(failures, reviewed)).resolved, 1);
    assert.deepEqual(writes, [[initial, 4], [changed, 5]]);
    assert.equal((await api.retrySetupAssistantFailures([{ type: 'docker', phase: 'import-refresh' }], reviewed)).resolved, 1);
    assert.equal(writes.length, 2, 'a refresh retry never repeats the committed import');
});

const applyFixture = ({ safetyMode = 'strict', rejectRules = false, rejectImport = false, rejectRefresh = false, rejectFinalSave = false,
    needsDockerSync = false, undo = false, confirm = async () => true, checkpoint, preflight } = {}) => {
    const operations = { creates: [], deletes: ['original'], upserts: [] };
    const state = { applySafetyMode: safetyMode, mode: 'basic', behavior: {} };
    const initialFence = 'a'.repeat(64), savedFence = 'b'.repeat(64), syncedFence = 'c'.repeat(64);
    const plans = { docker: { selectedBlueprints: [] }, vm: { selectedBlueprints: [] } };
    const calls = [], issues = [];
    const noop = () => {};
    const api = load(['applySetupAssistantPlan', 'runSetupAssistantPlan', 'buildSetupAssistantVerificationReport'], {
        window: { FolderViewPlusFoundationModules: { importSelection: {
            readReviewedSetupImports: preflight ?? (async () => ({ docker: { operations, expectedRevision: 1 } }))
        } } },
        setupAssistantState: state, settingsUiState: {}, prefsByType: { docker: {}, vm: {} }, utils,
        setupAssistantT: (_key, fallback) => fallback, setupAssistantImportReviewChanged: () => new Error('preview changed'),
        getSetupAssistantStepValidation: () => ({ blockers: [], warnings: [] }),
        confirmSetupAssistantApply: confirm,
        fetchFolders: async () => ({}), summarizeSetupAssistantImportPlan: noop,
        buildSetupAssistantImpactSummary: () => ({ prefs: { totalChanges: 2 }, templates: { plans } }),
        normalizeSetupAssistantSafetyMode: value => value, normalizeSetupAssistantExperienceMode: () => 'basic',
        setSetupAssistantProgress: noop, renderSetupAssistant: noop, clearSetupAssistantProgress: noop, setSettingsMode: noop,
        applySetupAssistantBehaviorToPrefs: prefs => prefs,
        globalRollbackApi: async (action, fields) => {
            calls.push({ action, ...fields });
            if (action === 'rollback_checkpoint') await checkpoint?.();
            return { name: 'checkpoint', setupFence: initialFence };
        },
        postPrefs: async (_type, prefs, { setupApply }) => {
            if (setupApply) {
                calls.push({ action: 'prefs', ...setupApply.fields() });
                setupApply.acknowledge({ setupFence: savedFence, setupNeedsDockerSync: needsDockerSync });
            }
            return prefs;
        },
        countImportOperations: () => 1,
        applyImportOperations: async (_type, _operations, _onProgress, { onCommitted }) => {
            if (rejectImport) throw Object.assign(new Error('import rejected before write'), { status: 409 });
            onCommitted({ completed: 1 });
        },
        refreshType: async () => { if (rejectRefresh) throw new Error('refresh unavailable'); },
        refreshBackups: async () => {}, refreshAll: async () => {}, refreshSettingsUx: noop, captureSettingsBaseline: noop,
        applySetupAssistantTemplatesForType: async (type, plan) => {
            assert.equal(plan, plans[type]);
            return { assignment: {} };
        },
        refreshSetupAssistantRuleSuggestions: noop,
        applySetupAssistantRulesForType: async () => { if (rejectRules) throw new Error('Rule write rejected'); return { created: 0 }; },
        getSetupAssistantTemplateBootstrap: () => ({}), serializeSetupAssistantTemplateSelections: value => value,
        markSetupAssistantCompletedLocal: () => { state.localCompletion = true; },
        persistSetupPrefsToServer: async () => { if (rejectFinalSave) throw new Error('Preferences changed'); },
        apiPostJson: async (path, fields) => {
            calls.push({ action: 'native-sync', path, ...fields });
            return { ok: true, syncOutcome: 'synced', setupFence: syncedFence };
        },
        confirmSetupAssistantUndo: async () => undo,
        setTimeout: callback => callback(), closeSetupAssistant: noop, maybeShowUpdateNotesPanel: async () => {},
        formatSetupAssistantTemplateSummaryValue: () => 'none', buildSetupAssistantTemplateReviewLines: () => [],
        buildSetupAssistantTemplateDecisionLines: () => [], renderSetupAssistantSwalSummaryHtml: () => '',
        toSetupAssistantDisplayText: value => value, markSetupAssistantSwalModal: noop,
        swal: (_options, done) => done?.(false), showError: (_title, error) => issues.push(error.message)
    }, setupSupport);
    return { state, run: api.applySetupAssistantPlan, calls, issues, initialFence, savedFence, syncedFence };
};

test('a restored draft stays locked during preflight and checkpoint creation, then unlocks after cancellation or failure', async () => {
    for (const stage of ['preflight', 'checkpoint', 'cancel', 'failure']) {
        let discard, resets = 0;
        const pause = Promise.withResolvers();
        const started = Promise.withResolvers();
        const wait = () => { started.resolve(); return pause.promise; };
        const f = applyFixture({
            preflight: stage === 'preflight' || stage === 'failure' ? wait : undefined,
            checkpoint: stage === 'checkpoint' ? wait : undefined,
            confirm: stage === 'cancel' ? wait : undefined
        });
        f.state.draftRestored = true;
        const $ = selector => ({
            length: 1, find: $, off() { return this; },
            on(_event, handler) { if (selector === '#fv-setup-discard-draft') discard = handler; }
        });
        load(['bindSetupAssistantEvents'], {
            $, window: {}, setupAssistantState: f.state,
            clearSetupAssistantDraft: () => { resets++; }, resetSetupAssistantState: () => { resets++; },
            summarizeSetupAssistantImportPlan: () => {}, refreshSetupAssistantRuleSuggestions: () => {}, renderSetupAssistant: () => {}
        }).bindSetupAssistantEvents();
        const applying = f.run();
        await started.promise;
        assert.equal(f.state.busy, true);
        discard();
        await f.run();
        assert.equal(resets, 0);
        assert.equal(f.state.applying, true);
        if (stage === 'failure') pause.reject(new Error('preflight unavailable'));
        else pause.resolve(stage === 'cancel' ? false : {});
        await applying;
        assert.equal(f.state.busy, false);
        assert.equal(f.state.applying, false);
        assert.equal(f.calls.filter(call => call.action === 'rollback_checkpoint').length, ['cancel', 'failure'].includes(stage) ? 0 : 1);
        assert.deepEqual(f.issues, stage === 'failure' ? ['preflight unavailable'] : []);
        discard();
        assert.equal(resets, 2);
    }
});

test('wizard automatic rollback uses the last acknowledged fence', async () => {
    const f = applyFixture({ rejectRules: true });
    await f.run();
    assert.deepEqual(f.calls.map(call => call.action), ['rollback_checkpoint', 'prefs', 'prefs', 'rollback_restore_setup']);
    assert.equal(f.calls[1].setupFence, f.initialFence);
    assert.equal(f.calls[2].setupFence, f.savedFence);
    assert.deepEqual(f.calls.at(-1), { action: 'rollback_restore_setup', name: 'checkpoint', setupFence: f.savedFence });
    assert.match(f.issues[0], /Automatic rollback restored/);
});

test('wizard never marks local completion when the guarded final preference save fails', async () => {
    const f = applyFixture({ safetyMode: 'auto', rejectFinalSave: true, needsDockerSync: true });
    await f.run();
    assert.equal(f.state.localCompletion, undefined);
    assert.match(f.issues[0], /Preferences changed/);
    assert.equal(f.calls.at(-1).action, 'rollback_restore_setup');
    assert.equal(f.calls.some(row => row.action === 'native-sync'), false);
});

test('successful guarded setup syncs native order once and modal Undo uses its new fence', async () => {
    const f = applyFixture({ needsDockerSync: true, undo: true });
    await f.run();
    assert.deepEqual(f.issues, []);
    assert.equal(f.state.localCompletion, true);
    assert.deepEqual(f.calls.map(row => row.action), ['rollback_checkpoint', 'prefs', 'prefs', 'native-sync', 'rollback_restore_setup']);
    assert.deepEqual(f.calls.at(-2), { action: 'native-sync', path: '/plugins/folderview.plus/server/sync_order.php', type: 'docker',
        setupCheckpoint: 'checkpoint', setupFence: f.savedFence });
    assert.deepEqual(f.calls.at(-1), { action: 'rollback_restore_setup', name: 'checkpoint', setupFence: f.syncedFence });
});

test('wizard verification distinguishes rejected imports from committed imports with refresh failures', async () => {
    for (const rejected of [true, false]) {
        const f = applyFixture({ safetyMode: 'fast', rejectImport: rejected, rejectRefresh: !rejected });
        await f.run();
        assert.deepEqual(f.issues, []);
        const { verification, failures, summaryLines } = f.state.lastApplyReport;
        const check = verification.checks.find(row => row.label === 'DOCKER import applied');
        assert.equal(check.ok, !rejected);
        assert.equal(check.detail, rejected ? '0 operations' : '1 operations');
        assert.equal(failures[0].phase, rejected ? 'import' : 'import-refresh');
        assert.ok(summaryLines.includes('Docker import operations: ' + (rejected ? '0' : '1')));
        assert.ok(!verification.checks.some(row => row.label === 'Rollback checkpoint created'));
    }
});

test('zero warning threshold remains zero in the wizard input and review summary', () => {
    for (const value of [0, 60, 100]) {
        const api = load(['renderSetupAssistantBehaviorTypeCard', 'renderSetupAssistantBehaviorSummaryCard'], {
            setupAssistantState: { experienceMode: 'expert', behavior: { docker: { statusWarnStoppedPercent: value } } },
            normalizeManagedType: value => value, normalizeSetupAssistantExperienceMode: value => value,
            escapeHtml: String, getSetupAssistantBehaviorSortLabel: () => 'Created', getSetupAssistantBehaviorStatusLabel: () => 'Summary',
            renderSetupAssistantBehaviorSetting: () => ''
        });
        assert.equal(api.renderSetupAssistantBehaviorTypeCard('docker').match(/data-fv-setup-behavior-status-warn="docker" value="(\d+)"/)?.[1], String(value));
        assert.match(api.renderSetupAssistantBehaviorSummaryCard('docker'), new RegExp(`warning at ${value}%`));
    }
});
