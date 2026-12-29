import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const require = createRequire(import.meta.url);
const surfaceTools = require(path.join(repoRoot, 'scripts/lib/i18n_surface_tools.cjs'));
const pluginRoot = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus');
const langsRoot = path.join(pluginRoot, 'langs');
const namespacesRoot = path.join(langsRoot, 'namespaces');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const messagesOnly = (catalog) => Object.fromEntries(Object.entries(catalog).filter(([key]) => key !== '@metadata'));
const parameters = (value) => (String(value || '').match(/\$\d+/g) || []).sort();

test('every detected legacy UI phrase is represented by one stable generated key', () => {
    const surface = surfaceTools.collectSurfaceCandidates(pluginRoot);
    const english = messagesOnly(readJson(path.join(namespacesRoot, 'en/legacy-surface.json')));
    const expected = Object.fromEntries([...surface.byPhrase.keys()].sort().map((phrase) => [surfaceTools.keyForPhrase(phrase), phrase]));

    // Client rollback was retired; committed imports use the existing refresh warning.
    const retiredImportNotices = ['Automatic rollback restored backup: $1', 'No rollback backup available.',
        'Rollback failed: $1', 'Theme Workspace changed. Reload the Appearance tab if needed.'];
    const retiredCheckpointNotices = ['Backup ready: $1', 'rollback point created'];
    const retiredEditorNotices = ['legacy.surface.6170d7f8c17bdf29', 'legacy.surface.9220b4922c4fbc06', 'legacy.surface.e31aec177cb21baa'];
    const promotedRuntimeKeys = ['confirm-action', 'confirm-details', 'no-eligible-detail', 'item-already-running',
        'item-already-stopped', 'item-already-paused', 'item-pause-requires-running', 'item-stopped', 'item-action-unsupported'];
    const retiredStartupNotices = ['Stale autostart entry will be removed: $1'];
    const retiredDiagnosticsAndIconNotices = [
        'Docker diagnostics captured', 'Docker diagnostics unavailable', 'The $1 page was not ready to capture.',
        'The Docker page was not ready to capture.', 'Duplicate cleanup helper', 'Find duplicates',
        'Generate duplicate cleanup commands', 'Review these commands before running:'
    ];
    const retiredRecoveryNotices = [
        'Copied to clipboard.', 'Force-refresh helper unavailable', 'Force-refresh install helper', 'Installed version: $1',
        'Reload the page to load helper scripts.', 'Run on Unraid CLI:', 'Restore the latest undo-capable $1 backup snapshot.',
        'This restores Docker + VM folders and settings from the previous rollback snapshot.'
    ];
    const retiredNotices = [...retiredImportNotices, ...retiredCheckpointNotices, ...retiredStartupNotices,
        ...retiredDiagnosticsAndIconNotices, ...retiredRecoveryNotices, 'Docker runtime detail snapshot'];
    assert.equal(surface.byPhrase.has('No $1 are available to preview right now.'), false);
    assert.equal(readJson(path.join(namespacesRoot, 'en/settings.json'))['settings.rules.empty-preview'], 'No items to show.');
    assert.ok(surface.byPhrase.size >= 2923, 'retain the remaining audited surfaces after moving the empty Rule Tester message to Settings');
    for (const phrase of retiredNotices) assert.equal(surface.byPhrase.has(phrase), false, phrase);
    for (const key of retiredEditorNotices) assert.equal(english[key], undefined, key);
    const settings = readJson(path.join(namespacesRoot, 'en/settings.json'));
    assert.ok(settings['settings.groups.name-length']);
    assert.ok(readJson(path.join(namespacesRoot, 'en/editor.json'))['editor.actions.limit']);
    for (const key of promotedRuntimeKeys) assert.ok(settings[`settings.operations.${key}`], key);
    assert.equal(settings['settings.groups.refresh-needed'], 'The folders were saved. Refresh the page to show the latest configuration.');
    for (const key of ['settings.navigation.themes', 'settings.theme.manager-help', 'settings.theme.host-default', 'settings.theme.managed-layer', 'settings.theme.host-status']) {
        assert.ok(settings[key], `replacement semantic message must exist: ${key}`);
    }
    const common = readJson(path.join(namespacesRoot, 'en/common.json'));
    for (const key of ['common.server.rules-preview-changed', 'common.server.rules-preview-invalid', 'common.repair.rules-preview-moves-manual']) assert.ok(common[key]);
    const diagnostics = readJson(path.join(namespacesRoot, 'en/diagnostics.json'));
    for (const key of ['diagnostics.capture.success-title', 'diagnostics.capture.unavailable-title', 'diagnostics.capture.save-failed']) {
        assert.ok(diagnostics[key], key);
    }
    assert.deepEqual(english, expected);
    assert.equal(new Set(Object.keys(english)).size, surface.byPhrase.size);
});

test('all shipped surface catalogs are complete and preserve runtime parameters', () => {
    const english = messagesOnly(readJson(path.join(namespacesRoot, 'en/legacy-surface.json')));
    const englishKeys = Object.keys(english).sort();
    const locales = fs.readdirSync(namespacesRoot).filter((entry) => fs.statSync(path.join(namespacesRoot, entry)).isDirectory());

    assert.equal(locales.length, 27);
    for (const locale of locales) {
        const settings = readJson(path.join(namespacesRoot, locale, 'settings.json'));
        assert.match(settings['settings.theme.host-default'], /Unraid/, `${locale} preserves the host product name`);
        const catalog = messagesOnly(readJson(path.join(namespacesRoot, locale, 'legacy-surface.json')));
        assert.deepEqual(Object.keys(catalog).sort(), englishKeys, `${locale} surface keys must match English`);
        for (const key of englishKeys) {
            assert.equal(typeof catalog[key], 'string', `${locale}/${key} must be text`);
            assert.notEqual(catalog[key].trim(), '', `${locale}/${key} must not be blank`);
            assert.deepEqual(parameters(catalog[key]), parameters(english[key]), `${locale}/${key} parameters`);
        }
    }
});

test('the extraction report and runtime enforce zero-debt initial and dynamic coverage', () => {
    const report = readJson(path.join(langsRoot, 'extraction-report.json'));
    const runtime = fs.readFileSync(path.join(pluginRoot, 'scripts/folderviewplus.i18n.js'), 'utf8');
    const builder = fs.readFileSync(path.join(repoRoot, 'scripts/build_i18n_surface_catalogs.mjs'), 'utf8');
    const loader = fs.readFileSync(path.join(langsRoot, 'script.php'), 'utf8');

    assert.equal(report['catalog-version'], '2026.08.10.1');
    assert.equal(report['candidate-count'], 0);
    assert.equal(report['auto-bound-message-count'], surfaceTools.collectSurfaceCandidates(pluginRoot).byPhrase.size);
    const catalogs = [readJson(path.join(langsRoot, 'en.json')), ...fs.readdirSync(path.join(namespacesRoot, 'en')).map(file => readJson(path.join(namespacesRoot, 'en', file)))];
    assert.equal(report['catalog-message-count'], new Set(catalogs.flatMap(catalog => Object.keys(messagesOnly(catalog)))).size);
    assert.match(runtime, /rebuildAutoPhraseIndex/);
    assert.match(runtime, /resolveAutoTranslation/);
    assert.match(runtime, /observeDynamicTranslations/);
    assert.match(runtime, /new root\.MutationObserver/);
    assert.match(runtime, /data-fvplus-user-content/);
    assert.match(builder, /protectPlaceholders/);
    assert.match(builder, /placeholderSignature/);
    assert.match(builder, /AbortSignal\.timeout/);
    assert.match(loader, /in_array\('legacy-surface', \$requestedNamespaces/);
});

test('every explicit Start Order key is shipped in every locale catalog', () => {
    const source = ['folderviewplus.start-order-view.js', 'folderviewplus.js']
        .map(file => fs.readFileSync(path.join(pluginRoot, 'scripts', file), 'utf8')).join('\n');
    const referencedKeys = new Set([...source.matchAll(/(?:startOrderT|surfaceT|translate)\(\s*['"](settings\.start-order\.[^'"]+)['"]/g)]
        .map(match => match[1]));
    const locales = fs.readdirSync(namespacesRoot).filter((entry) => fs.statSync(path.join(namespacesRoot, entry)).isDirectory());

    assert.ok(referencedKeys.size >= 36);
    assert.ok(referencedKeys.has('settings.start-order.warning-retained-autostart'));
    assert.ok(referencedKeys.has('settings.start-order.cleanup-confirm'));
    for (const locale of locales) {
        const catalog = readJson(path.join(namespacesRoot, locale, 'settings.json'));
        for (const key of referencedKeys) {
            assert.equal(typeof catalog[key], 'string', `${locale}/${key} must be present`);
            assert.notEqual(catalog[key].trim(), '', `${locale}/${key} must not be blank`);
        }
    }
});
