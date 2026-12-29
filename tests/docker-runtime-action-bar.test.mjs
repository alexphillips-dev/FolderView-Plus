import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
const actionBarJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.action-bar.js');
const hiddenFoldersJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.hidden-folders.js');
const require = createRequire(import.meta.url);
const actionBarModule = require(path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.action-bar.js'
));
const dockerCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/docker.css');
const dockerPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.Docker.page');
const pageBootstrapJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.page-bootstrap.js');

test('Docker page mounts one responsive FolderView action bar instead of a standalone add button', () => {
    assert.match(pageBootstrapJs, /actionBar\.id = 'fvplus-docker-action-bar'/);
    assert.doesNotMatch(dockerPage, /id=\"fvplus-docker-add-folder-btn\"/);
    assert.match(dockerPage, /scripts\/docker\.runtime\.action-bar\.js/);
    assert.match(actionBarJs, /const ensureHost = \(\) => \{/);
    assert.match(dockerJs, /FolderViewPlusDockerRuntimeActionBar/);
    assert.match(dockerCss, /\.fvplus-docker-action-bar \{[\s\S]*flex-wrap: wrap/);
    assert.match(dockerCss, /@media \(max-width: 700px\)/);
});

test('FolderView action bar exposes the complete folder and troubleshooting control set', () => {
    for (const label of [
        'Add Folder',
        'Expand All',
        'Collapse All',
        'Unassigned',
        'Updates',
        'Empty',
        'Health Issues',
        'Manage Folders',
        'View',
        'Tools',
        'Hidden folders',
        'Restore all hidden folders'
    ]) {
        assert.ok(
            actionBarJs.includes(`'${label}'`) || actionBarJs.includes(`>${label}</span>`),
            `missing action-bar fallback label: ${label}`
        );
    }
    for (const tool of [
        'Show empty folders',
        'Hide empty folders',
        'Clear folder focus',
        'Refresh folder state',
        'Bulk assignment',
        'Rules workspace',
        'Reset view'
    ]) {
        assert.match(actionBarJs, new RegExp(tool));
    }
});

test('runtime filters use live hierarchy and container state without replacing saved folder order', () => {
    assert.match(actionBarJs, /const summarize = \(changedIds = null, previous = null\) => \{/);
    assert.match(dockerJs, /getScopedContainers: \(id\) => getScopedRuntimeContainersForFolder\(id, true\)/);
    assert.match(actionBarJs, /status\.upToDate === false/);
    assert.match(actionBarJs, /getFolderAncestors\(id\)\.forEach/);
    assert.match(actionBarJs, /getFolderDescendants\(id\)\.forEach/);
    assert.match(actionBarJs, /getFolderAncestors\(ownerId\)\.some/);
    assert.match(actionBarJs, /row\.classList\?\.toggle\('fv-toolbar-filter-hidden', !visible\)/);
    assert.match(actionBarJs, /folderFilterMode !== 'all' && getFocusedFolderId\(\)/);
    assert.match(dockerCss, /#docker_list > tr\.fv-toolbar-filter-hidden \{[\s\S]*display: none !important/);
    assert.doesNotMatch(actionBarJs, /folderFilterMode[\s\S]{0,100}(localStorage|sessionStorage)/);
});

test('view and empty-folder preference changes use the immediate conflict-safe save path', () => {
    assert.match(dockerJs, /const saveDockerRuntimeToolbarPrefs = async \(patch, currentPrefs\) => \{/);
    assert.match(dockerJs, /dockerPrefsCoordinator\.save\('docker', patch, \{[\s\S]*currentPrefs,[\s\S]*immediate: true/);
    assert.match(actionBarJs, /savePrefs\(\{ pageViewMode: normalizedMode \}, nextPrefs\)/);
    assert.match(actionBarJs, /savePrefs\(\{ hideEmptyFolders \}, nextPrefs\)/);
    assert.match(dockerJs, /refreshRuntimeView: \(\) => \{[\s\S]*queueLoadlistRefresh\(\{ suppressLoadingUi: true, reloadSource: 'manual-host-refresh' \}\)/);
    assert.match(actionBarJs, /await refreshRuntimeView\(\)/);
    assert.doesNotMatch(actionBarJs, /queueRuntimeRender/);
    assert.match(dockerJs, /const requestBundle = ensureDockerFolderReqForHostRender\(\{[\s\S]*forceRefresh: options\?\.forceRefresh === true/);
    assert.match(dockerJs, /resolveDockerBootstrapPrefsFromRequestBundle\(requestBundle\)/);
    assert.doesNotMatch(dockerJs, /ensureDockerBootstrapPrefs\(\{ forceRefresh: true \}\)/);
});

test('view menu covers every supported mode and workspace routes remain targeted', () => {
    assert.deepEqual(actionBarModule.VIEW_OPTIONS.map(option => option.value), ['folderview', 'host']);
    assert.doesNotMatch(actionBarJs, /tree-explorer|Tree Explorer|docker\.views\.tree/);
    assert.doesNotMatch(actionBarJs, /value: 'orbit'|docker\.views\.orbit/);
    assert.match(actionBarJs, /fvMode=basic&fvSection=docker/);
    assert.match(actionBarJs, /fvAdvancedTab=automation&fvSection=bulk-assignment/);
    assert.match(actionBarJs, /fvAdvancedTab=rules&fvSection=auto-assignment&fvRulesType=docker/);
});

test('switching Docker page views rebuilds native rows before FolderView renders again', async () => {
    let prefs = { pageViewMode: 'folderview' };
    let refreshes = 0;
    const api = actionBarModule.createApi({
        window: { addEventListener() {}, Element: null, HTMLElement: null },
        document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, querySelector: () => null },
        utils: { normalizePrefs: (value) => value || {} },
        getPrefs: () => prefs,
        setPrefs: (value) => { prefs = value; },
        applyPrefs() {},
        savePrefs: async (_patch, value) => value,
        refreshRuntimeView: async () => { refreshes += 1; }
    });

    await api.setPageViewMode('host');
    assert.equal(prefs.pageViewMode, 'host');
    await api.setPageViewMode('unsupported');
    assert.equal(prefs.pageViewMode, 'folderview', 'an unknown view should restore the default');
    await api.setPageViewMode('folderview');

    assert.equal(refreshes, 2, 'each view transition must request one native list rebuild');
    assert.equal(prefs.pageViewMode, 'folderview');
});

test('Host list restores native container rows from FolderView storage', () => {
    assert.match(dockerJs, /const restoreDockerNativeHostList = async \(requestBundle = null\) => \{/);
    assert.match(dockerJs, /const allRows = Array\.from\(tbody\.querySelectorAll\('tr'\)\)/);
    assert.match(dockerJs, /const folderRows = allRows\.filter[\s\S]*row\.classList\.contains\('folder'\)/);
    assert.match(dockerJs, /const currentIsNativeDirectRow = row\.parentElement === tbody;[\s\S]*rowsByName\.set\(name, row\)/);
    assert.match(dockerJs, /normalizeDockerNativeHostOrder\(orderPayload\)/);
    assert.match(dockerJs, /row\.classList\.remove\([\s\S]*'folder-element',[\s\S]*'fv-nested-hidden',[\s\S]*'fv-folder-focus-hidden',[\s\S]*'fv-toolbar-filter-hidden'/);
    assert.match(dockerJs, /row\.classList\.add\('sortable'\);[\s\S]*row\.style\.removeProperty\('display'\)/);
    assert.match(dockerJs, /orderedRows\.forEach\(\(row\) => fragment\.appendChild\(row\)\);[\s\S]*folderRows\.forEach\(\(row\) => row\.remove\(\)\);[\s\S]*tbody\.appendChild\(fragment\)/);
    assert.match(dockerJs, /if \(mode === 'host'\) \{[\s\S]*Promise\.resolve\(restoreDockerNativeHostList\(requestBundle\)\)/);
    assert.match(dockerJs, /host-list-restore-failed[\s\S]*dockerHostLoadOwnsLoadingUi = false;[\s\S]*hideDockerRuntimeLoadingOverlay\(\);[\s\S]*hideDockerRuntimeLoadingRow\(\)/);
    assert.match(dockerJs, /appendDockerRequestBundleTrace\('host-list-restored'/);
    assert.match(dockerJs, /const buildDockerDiagnosticsCorrelationContext = \(\) => \(\{[\s\S]*pageViewMode: resolveDockerPageViewMode\(\)/);
});

test('action menus use viewport-aware fixed positioning and support dismissal plus keyboard navigation', () => {
    assert.match(dockerCss, /\.fvplus-docker-action-menu \{[\s\S]*position: fixed/);
    assert.match(dockerCss, /\.fvplus-docker-action-menu\.is-open\.is-positioned \{[\s\S]*visibility: visible/);
    assert.match(actionBarJs, /const positionOpenMenu = \(\) => \{/);
    assert.match(actionBarJs, /const opensUp = menuHeight > spaceBelow && spaceAbove > spaceBelow/);
    assert.match(actionBarJs, /win\?\.addEventListener\?\.\('scroll', queueOpenMenuPosition, true\)/);
    assert.match(actionBarJs, /event\.key === 'Escape' && actionMenuOpen/);
    assert.match(actionBarJs, /\['ArrowDown', 'ArrowUp', 'Home', 'End'\]/);
    assert.match(actionBarJs, /aria-haspopup=\"menu\"/);
    assert.match(actionBarJs, /role=\"menuitemradio\" aria-checked=/);
});

test('extracted action bar computes live counters and hierarchy-aware row visibility', () => {
    const makeClassList = () => {
        const values = new Set();
        return {
            contains: (value) => values.has(value),
            add: (value) => values.add(value),
            remove: (value) => values.delete(value),
            toggle: (value, enabled) => enabled ? values.add(value) : values.delete(value),
            has: (value) => values.has(value)
        };
    };
    const makeRow = (kind, id = '') => ({
        kind,
        id,
        classList: makeClassList(),
        querySelector: (selector) => kind === 'unassigned' && selector.includes('.ct-name') ? {} : null
    });
    const rows = [
        makeRow('folder', 'root'),
        makeRow('folder', 'updates'),
        makeRow('member', 'root'),
        makeRow('member', 'updates'),
        makeRow('unassigned', 'loose')
    ];
    const document = {
        addEventListener() {},
        querySelectorAll: (selector) => selector === '#docker_list > tr' ? rows : [],
        getElementById: () => null,
        querySelector: () => null
    };
    const folders = {
        root: { status: { started: 1, paused: 0, stopped: 0, upToDate: true } },
        updates: { status: { started: 1, paused: 0, stopped: 0, upToDate: false } },
        empty: { status: { started: 0, paused: 0, stopped: 0, upToDate: true } }
    };
    const api = actionBarModule.createApi({
        window: { Element: null, HTMLElement: null, location: {} },
        document,
        utils: { normalizePrefs: (value) => value || {} },
        getPrefs: () => ({ health: { warnStoppedPercent: 60 } }),
        getFolders: () => folders,
        getScopedContainers: (id) => id === 'empty' ? {} : { [`${id}-member`]: {} },
        readFolderIdFromRow: (row) => row.kind === 'folder' ? row.id : '',
        readFolderOwnerFromRow: (row) => row.kind === 'member' ? row.id : '',
        getFolderAncestors: (id) => id === 'updates' ? ['root'] : [],
        getFolderDescendants: (id) => id === 'root' ? ['updates'] : []
    });
    assert.deepEqual(
        Object.fromEntries(Object.entries(api.summarize()).filter(([key]) => key !== 'summaries')),
        { folders: 3, unassigned: 1, updates: 1, empty: 1, health: 0 }
    );
    folders.root.status = { stopped: 1, unknown: 1, upToDate: true };
    assert.equal(api.summarize().summaries.root.hasHealthIssue, false, 'an unknown member prevents all-stopped classification');
    api.setFilterMode('updates');
    assert.equal(rows[0].classList.has('fv-toolbar-filter-hidden'), false, 'ancestor folder remains visible as context');
    assert.equal(rows[1].classList.has('fv-toolbar-filter-hidden'), false, 'matching folder remains visible');
    assert.equal(rows[2].classList.has('fv-toolbar-filter-hidden'), true, 'unrelated ancestor members stay hidden');
    assert.equal(rows[3].classList.has('fv-toolbar-filter-hidden'), false, 'matching folder members remain visible');
    assert.equal(rows[4].classList.has('fv-toolbar-filter-hidden'), true, 'unassigned rows stay out of folder filters');
    api.resetView();
    assert.equal(api.getFilterMode(), 'all', 'reset returns to the unfiltered view');
    assert.equal(rows.every((row) => !row.classList.has('fv-toolbar-filter-hidden')), true, 'reset restores every runtime row');
});

test('status patches reuse scoped counts and only reflow when active filter visibility changes', () => {
    const classes = new Set();
    const row = { classList: {
        contains: key => classes.has(key), remove: key => classes.delete(key),
        toggle: (key, on) => on ? classes.add(key) : classes.delete(key)
    } };
    const bar = { dataset: {}, classList: { toggle() {} }, setAttribute() {}, querySelectorAll: () => [] };
    const reads = [];
    let reflows = 0;
    let folders = { a: { status: { started: 1 } }, b: { status: { stopped: 1 } } };
    const api = actionBarModule.createApi({
        window: { addEventListener() {} },
        document: { addEventListener() {}, getElementById: () => bar, querySelectorAll: () => [row] },
        utils: { normalizePrefs: value => value || {} },
        getFolders: () => folders, readFolderIdFromRow: () => 'a',
        getScopedContainers: id => { reads.push(id); return { member: {} }; },
        scheduleWidthReflow: () => { reflows += 1; }
    });
    api.sync('folderview');
    const changed = new Set(['a']);
    folders.a.runtimeContainers = { member: {} };
    folders.a.status.upToDate = false;
    reads.length = 0;
    api.sync('folderview', changed);
    assert.deepEqual(reads, []);
    assert.equal(reflows, 0);
    assert.match(bar.innerHTML, /data-fvplus-docker-action="filter-updates"[^]*?fv-ui-badge">1<\/span>/);
    api.setFilterMode('updates');
    assert.equal(classes.has('fv-toolbar-filter-hidden'), false);
    const before = reflows;
    reads.length = 0;
    folders.a.status.upToDate = true;
    api.sync('folderview', changed);
    assert.equal(classes.has('fv-toolbar-filter-hidden'), true);
    api.sync('folderview', changed);
    assert.equal(reflows, before + 1);
    assert.deepEqual(reads, []);
    folders = { ...folders, c: { status: {} } };
    api.sync('folderview', changed);
    assert.deepEqual(reads, ['a', 'b', 'c']);
});

test('hiding empty folders reconciles an active empty-only filter before rendering', () => {
    assert.match(actionBarJs, /const reconcileFilterWithPrefs = \(\) => \{/);
    assert.match(actionBarJs, /if \(!hideEmptyFolders \|\| folderFilterMode !== 'empty'\) return false/);
    assert.match(actionBarJs, /if \(reconcileFilterWithPrefs\(\)\) applyFilterState\(\)/);
    assert.match(actionBarJs, /actionMenuOpen = '';[\s\S]{0,1200}if \(tool === 'reset'\) resetView\(\)/);
});

test('hidden folder recovery remains available outside the hidden runtime rows', () => {
    assert.match(actionBarJs, /data-fvplus-docker-hidden="toggle-reveal"/);
    assert.match(actionBarJs, /data-fvplus-docker-hidden="restore-all"/);
    assert.match(actionBarJs, /All folder rows are hidden\./);
    assert.match(actionBarJs, /data-fvplus-docker-hidden="undo"/);
    assert.match(actionBarJs, /fvplus-docker-visibility-button/);
    assert.match(actionBarJs, /const clearHiddenFolderUndo = \(folderId = ''\) =>/);
    assert.match(actionBarJs, /setRevealHiddenFolders\(false\)/);
    assert.doesNotMatch(actionBarJs, /resetView[\s\S]{0,500}restoreAllHiddenFolders/);
    assert.match(dockerCss, /#docker_list > tr\.fv-folder-user-hidden\s*\{[\s\S]*display:\s*none !important/);
    assert.match(dockerCss, /body\.fvplus-docker-reveal-hidden #docker_list > tr\.fv-folder-user-hidden/);
    assert.match(dockerCss, /\.fvplus-docker-visibility-notice > \.fvplus-docker-visibility-button\s*\{[\s\S]*--fvplus-ui-border-subtle[\s\S]*--fvplus-ui-control[\s\S]*--fvplus-ui-text-primary/);
    assert.match(hiddenFoldersJs, /const restoreAll = async \(\) =>/);
    assert.match(hiddenFoldersJs, /hiddenFolderIds/);
});

test('hidden-folder Undo dismissal is scoped to the matching folder', () => {
    const api = actionBarModule.createApi({
        window: { addEventListener() {}, setTimeout: () => 1, clearTimeout() {}, Element: null, HTMLElement: null },
        document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, querySelector: () => null }
    });
    api.offerHiddenFolderUndo({ folderId: 'media', folderName: 'Media' });
    assert.equal(api.clearHiddenFolderUndo('updates'), false);
    assert.equal(api.clearHiddenFolderUndo('media'), true);
});

test('toolbar refresh restores matching enabled controls without taking external focus', () => {
    const body = {};
    const doc = { activeElement: body, body, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
    let buttons = [];
    const makeButton = (disabled = false) => ({
        disabled, attributes: [{ name: 'data-fvplus-docker-menu', value: 'tools' }],
        getAttribute: name => name === 'data-fvplus-docker-menu' ? 'tools' : null,
        focus: function() { doc.activeElement = this; }
    });
    const bar = { dataset: {}, classList: { toggle() {} }, setAttribute() {}, contains: node => buttons.includes(node), querySelectorAll: () => buttons };
    Object.defineProperty(bar, 'innerHTML', { set() {
        if (buttons.includes(doc.activeElement)) doc.activeElement = body;
        buttons = buttons.map(button => makeButton(button.disabled));
    } });
    doc.getElementById = id => id === 'fvplus-docker-action-bar' ? bar : null;
    const api = actionBarModule.createApi({ window: { addEventListener() {} }, document: doc });
    buttons = [makeButton()];
    buttons[0].focus();
    const old = buttons[0];
    api.sync();
    assert.notEqual(buttons[0], old);
    assert.equal(doc.activeElement, buttons[0], 'focus follows the logical control across replacement');
    const settled = buttons[0]; api.sync();
    assert.equal(buttons[0], settled, 'unchanged refreshes retain the actual button for pointer and keyboard interaction');
    const outside = {}; doc.activeElement = outside;
    api.sync(); assert.equal(doc.activeElement, outside);
    buttons[0].disabled = true; doc.activeElement = buttons[0];
    api.sync('host'); assert.equal(doc.activeElement, body, 'disabled controls do not receive restored focus');
});
