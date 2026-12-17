import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const modelModule = require(path.resolve(
    process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view-model.js'
));
const viewModule = require(path.resolve(
    process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.diagnostics-view.js'
));
const uiModule = require(path.resolve(
    process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.ui.js'
));

const healthyCoreCards = [
    { key: 'docker', label: 'Docker config', status: 'healthy', headline: 'No issues detected.' },
    { key: 'vm', label: 'VM config', status: 'healthy', headline: 'No issues detected.' },
    { key: 'backup_readiness', label: 'Backup readiness', status: 'healthy', headline: 'Backup snapshots are available.' },
    { key: 'runtime_connectivity', label: 'Live runtime connectivity', status: 'healthy', headline: 'Runtime connection succeeded.' },
    { key: 'storage', label: 'Storage and paths', status: 'healthy', headline: 'Paths look healthy.' },
    { key: 'custom_icons', label: 'Custom icons', status: 'healthy', headline: 'Custom icon storage looks healthy.' },
    { key: 'update', label: 'Update check', status: 'healthy', headline: 'Plugin is up to date.' },
    { key: 'theme', label: 'Theme', status: 'healthy', headline: 'Theme diagnostics look healthy.' }
];

test('unchecked diagnostics never report a partial live check as healthy', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: false,
        coreCards: [healthyCoreCards.at(-1)]
    });

    assert.equal(model.state, 'unchecked');
    assert.equal(model.overall.status, 'unchecked');
    assert.equal(model.metrics.coreTotal, 0);
    assert.equal(model.findings.length, 0);
});

test('empty, partial and pending diagnostics never announce a healthy result', () => {
    for (const input of [{ coreCards: [] }, { coreCards: [{ status: 'pending' }] }, { coreCards: healthyCoreCards, running: true }]) {
        const model = modelModule.buildDiagnosticsViewModel({ hasResults: true, ...input });
        assert.notEqual(model.overall.status, 'healthy');
        if (input.running) assert.equal(model.state, 'running');
    }
});

test('healthy results count eight core checks and the informational notice separately', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        checkedAt: '2026-07-23T12:00:00Z',
        checkedAtLabel: '7/23/2026, 8:00 AM',
        pluginVersion: '2026.07.23.07',
        now: Date.parse('2026-07-23T12:05:00Z'),
        coreCards: healthyCoreCards,
        advisoryCards: [{ key: 'performance_budget', status: 'healthy', headline: 'Within budget.' }],
        additionalCards: [
            { key: 'localization', status: 'info', headline: 'Catalog loaded.' }
        ]
    });

    assert.equal(model.state, 'results');
    assert.equal(model.overall.status, 'healthy');
    assert.equal(model.metrics.coreHealthy, 8);
    assert.equal(model.metrics.coreTotal, 8);
    assert.equal(model.metrics.optionalCount, 1);
    assert.equal(model.metrics.updateLabel, 'Up to date');
    assert.equal(model.findings.length, 0);
    assert.equal(model.stale, false);
});

test('disabled or unverified core checks remain neutral in the overall result', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        coreCards: healthyCoreCards.map((card) => card.key === 'runtime_connectivity' ? { ...card, status: 'info' } : card)
    });
    assert.equal(model.overall.status, 'info');
    assert.equal(model.metrics.coreHealthy, 7);
    assert.equal(model.metrics.coreTotal, 8);
});

test('priority findings include core failures and performance advisories but exclude optional notices', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        checkedAt: '2026-07-23T12:00:00Z',
        now: Date.parse('2026-07-23T12:20:00Z'),
        coreCards: [
            ...healthyCoreCards.slice(0, 2),
            { key: 'storage', label: 'Storage and paths', status: 'error', headline: 'Path issue detected.' }
        ],
        advisoryCards: [
            { key: 'performance_budget', label: 'Performance advisories', status: 'warning', headline: 'Repeated slowdown.' }
        ],
        additionalCards: [
            { key: 'localization', label: 'Localization', status: 'info', headline: 'Catalog loaded.' }
        ]
    });

    assert.equal(model.overall.status, 'error');
    assert.deepEqual(model.findings.map((finding) => finding.key), ['storage', 'performance_budget']);
    assert.equal(model.stale, true);
});

test('failed refresh preserves prior results while exposing the failure state', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        errorMessage: 'Request timed out',
        coreCards: healthyCoreCards
    });

    assert.equal(model.state, 'error');
    assert.equal(model.overall.status, 'error');
    assert.equal(model.errorMessage, 'Request timed out');
    assert.equal(model.metrics.coreTotal, 8);
});

test('diagnostics renderer provides SVG metric and card icons with a complete core progress bar', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        checkedAtLabel: 'just now',
        pluginVersion: '2026.07.23.08',
        coreCards: healthyCoreCards,
        additionalCards: []
    });
    const view = viewModule.createApi({
        escapeHtml: uiModule.escapeHtml,
        svgIcon: uiModule.svgIcon
    });
    const hero = view.buildHero(model);
    const card = view.buildCard(healthyCoreCards[0]);

    assert.equal((hero.match(/fv-diagnostics-metric-icon/g) || []).length, 3);
    assert.match(hero, /data-fv-icon="info-circle"/);
    assert.match(hero, /data-fv-icon="calendar"/);
    assert.match(hero, /data-fv-icon="package"/);
    assert.match(hero, /role="progressbar"/);
    assert.match(hero, /aria-valuenow="8"/);
    assert.match(hero, /data-fv-progress-percent="100"/);
    assert.match(card, /fv-diagnostics-health-card-icon is-docker/);
    assert.match(card, /data-fv-icon="boxes"/);
});

test('diagnostics renderer omits healthy advisory and optional cards from the workspace', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        checkedAtLabel: 'just now',
        pluginVersion: '2026.07.24.04',
        coreCards: healthyCoreCards,
        advisoryCards: [
            { key: 'performanceBudget', label: 'Performance Budgets', status: 'healthy', headline: 'Within budget.', technicalDetails: ['Timing detail'] }
        ],
        additionalCards: [
            { key: 'localization', label: 'Localization', status: 'info', headline: 'Catalog loaded.', technicalDetails: ['Catalog detail'] }
        ]
    });
    const view = viewModule.createApi({
        escapeHtml: uiModule.escapeHtml,
        svgIcon: uiModule.svgIcon
    });
    const host = {
        innerHTML: '',
        setAttribute() {},
        querySelector() { return null; }
    };

    view.render(host, model);

    assert.match(host.innerHTML, /System health/);
    assert.doesNotMatch(host.innerHTML, /Additional diagnostics/);
    assert.doesNotMatch(host.innerHTML, /Performance Budgets|Localization|Technical details/);
});

test('advisory findings remain visible without linking to a hidden card', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        coreCards: healthyCoreCards,
        advisoryCards: [
            { key: 'performanceBudget', label: 'Performance Budgets', status: 'warning', headline: 'Repeated slowdown.' }
        ]
    });
    const view = viewModule.createApi({
        escapeHtml: uiModule.escapeHtml,
        svgIcon: uiModule.svgIcon
    });
    const findings = view.buildFindings(model);

    assert.match(findings, /fv-diagnostics-finding is-warning is-summary-only/);
    assert.match(findings, /Performance Budgets/);
    assert.doesNotMatch(findings, /href="#fv-diagnostics-card-performanceBudget"/);
});

test('core findings focus an actionable card and render server-recommended repairs', () => {
    const model = modelModule.buildDiagnosticsViewModel({
        hasResults: true,
        coreCards: [{
            key: 'docker',
            label: 'Docker config',
            status: 'error',
            headline: '1 issue needs attention.',
            detail: 'One saved member no longer exists.',
            technicalDetails: ['One orphaned member reference was found.'],
            actions: [{
                action: 'repair_orphaned_members',
                label: 'Remove orphaned member refs',
                reason: 'Saved folder members reference items that no longer exist.'
            }]
        }]
    });
    const view = viewModule.createApi({
        escapeHtml: uiModule.escapeHtml,
        svgIcon: uiModule.svgIcon
    });
    const findings = view.buildFindings(model);
    const card = view.buildCard(model.coreCards[0]);

    assert.match(findings, /data-fv-ui-action="diagnostics-focus-card"/);
    assert.match(findings, /aria-controls="fv-diagnostics-card-docker"/);
    assert.doesNotMatch(findings, /href=/);
    assert.match(card, /data-fv-ui-action="diagnostics-repair"/);
    assert.match(card, /repair_orphaned_members/);
    assert.match(card, /Remove orphaned member refs/);
    assert.match(card, /One orphaned member reference was found\./);
});

test('diagnostics view maps server recommendations and confirms repairs without window globals', async () => {
    const handlers = new Map();
    const repairs = [];
    const view = viewModule.createApi({
        window: {
            FolderViewPlusUI: {
                registerAction(name, handler) { handlers.set(name, handler); },
                confirm: async () => true
            }
        },
        document: {},
        escapeHtml: uiModule.escapeHtml,
        svgIcon: uiModule.svgIcon,
        runRepair: async (action, type) => { repairs.push({ action, type }); return true; }
    });
    const cards = view.decorateCardsWithRecommendedActions(
        [{ key: 'docker', status: 'error', technicalDetails: [] }],
        { types: { docker: { integrityChecks: { issuesCount: 1, orphanedMembers: { count: 1 } } } } },
        { recommendedActions: [{ action: 'repair_orphaned_members', label: 'Remove orphaned member refs', reason: 'One saved member is missing.' }] }
    );

    assert.equal(cards[0].actions[0].action, 'repair_orphaned_members');
    assert.match(cards[0].technicalDetails.join(' '), /Docker folders only.*VM folders are unchanged/);
    assert.equal(view.bindActions(), true);
    assert.equal(view.bindActions(), false);
    assert.equal(await handlers.get('diagnostics-repair')({ data: cards[0].actions[0] }), true);
    assert.deepEqual(repairs, [{ action: 'repair_orphaned_members', type: 'docker' }]);
});
