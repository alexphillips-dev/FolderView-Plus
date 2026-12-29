import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const rulesPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.rules.js');
const legacyModelPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.legacy-rule-model.js');
const libPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');
const endpointPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/migrate_legacy_regex.php');
const chromePath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.chrome.js');

const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const engineSource = fs.readFileSync(path.join(path.dirname(libPath), 'lib.rules-engine.php'), 'utf8');
const libSource = `${fs.readFileSync(libPath, 'utf8')}\n${fs.readFileSync(path.join(path.dirname(libPath), 'lib.folder-rules.php'), 'utf8')}\n${fs.readFileSync(path.join(path.dirname(libPath), 'lib.legacy-regex-conversion.php'), 'utf8')}`;
const endpointSource = fs.readFileSync(endpointPath, 'utf8');
const chromeSource = fs.readFileSync(chromePath, 'utf8');
const sandboxWindow = {};
vm.runInNewContext(fs.readFileSync(legacyModelPath, 'utf8'), { window: sandboxWindow });
vm.runInNewContext(rulesSource, { window: sandboxWindow });
const migrationPreview = sandboxWindow.FolderViewPlusFolderEditorRules.buildLegacyRegexMigrationPreview;

test('legacy regex migration preview reports matches, advanced conflicts, and legacy overlaps', () => {
    const preview = migrationPreview({
        pattern: '^media-',
        folderId: 'media',
        items: [
            { Name: 'media-sonarr', Type: 'docker' },
            { Name: 'other-app', Type: 'docker' }
        ],
        folders: {
            media: { name: 'Media', regex: '^media-' },
            overlap: { name: 'Overlap', regex: 'sonarr$' }
        },
        rules: [{ id: 'existing', folderId: 'other', effect: 'include', kind: 'name_regex', pattern: '^media-' }],
        utils: {
            getAutoRuleDecision: ({ name }) => name === 'media-sonarr'
                ? { assignedRule: { folderId: 'other' }, blockedBy: null }
                : { assignedRule: null, blockedBy: null }
        }
    });

    assert.equal(preview.valid, true);
    assert.deepEqual(Array.from(preview.matches), ['media-sonarr']);
    assert.deepEqual(Array.from(preview.advancedConflicts), ['media-sonarr']);
    assert.deepEqual(Array.from(preview.overlappingLegacyFolders), ['Overlap']);
});

test('legacy regex migration preview rejects an invalid expression', () => {
    const preview = migrationPreview({ pattern: '[', folderId: 'media', items: [], folders: {}, rules: [], utils: null });
    assert.equal(preview.valid, false);
    assert.match(preview.error, /regular expression|unterminated|invalid/i);
});

test('legacy regex migration preserves meaningful leading and trailing pattern whitespace', () => {
    const preview = migrationPreview({
        pattern: ' ^media$',
        folderId: 'media',
        items: [{ Name: 'media', Type: 'docker' }],
        folders: {},
        rules: [],
        utils: null
    });
    assert.deepEqual(Array.from(preview.matches), []);
});

test('Folder Editor cards validate converted rules with the runtime regex mode', async () => {
    const require = createRequire(import.meta.url);
    const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');
    class Element {
        appendChild(child) { child.parentElement = this; this.child = child; }
    }
    const host = new Element();
    const document = {
        querySelector: selector => selector.startsWith('.fv-section-shell') ? host : null,
        getElementById: () => host.child ?? null,
        createElement: () => new Element()
    };
    const pattern = String.raw`^\u{1F600}$`;
    const rule = { folderId: 'media', kind: 'name_regex', effect: 'include', pattern };
    const response = { prefs: { autoRules: [
        { ...rule, id: 'converted', regexMode: 'legacy' },
        { ...rule, id: 'invalid', pattern: '[' }
    ] } };
    const window = { document, HTMLElement: Element, FolderViewPlusRequest: { getJson: async () => response, postJson: async () => {} } };
    vm.runInNewContext(rulesSource, { window });
    await window.FolderViewPlusFolderEditorRules.createApi({ type: 'vm', utils, getActiveFolderId: () => 'media' }).refresh();
    assert.match(host.child.innerHTML, /<article class="fv-folder-auto-rule-card" data-fv-folder-rule-id="converted">/);
    assert.match(host.child.innerHTML, /<article class="fv-folder-auto-rule-card is-invalid" data-fv-folder-rule-id="invalid">/);
});

test('legacy compatibility UI is advanced-first and hides empty legacy data', () => {
    assert.match(chromeSource, /rules:\s*\[[\s\S]*key:\s*'auto-rules'[\s\S]*key:\s*'regex'/);
    assert.match(rulesSource, /panel\.hidden = pattern === '';/);
    assert.match(rulesSource, /hasUnsavedChanges\(\)/);
    assert.match(rulesSource, /Convert to Auto-Rule/);
    assert.match(rulesSource, /Edit invalid pattern/);
    assert.match(rulesSource, /onLegacyRegexConverted\(response\)/);
});

test('legacy conversion endpoint uses guarded transactional migration with rollback and backup', () => {
    assert.match(endpointSource, /requireMutationRequestGuard\(\);/);
    assert.match(endpointSource, /migrateLegacyRegexToAutoRule\(\$type, \$folderId, \$expectedPattern\)/);
    assert.match(libSource, /function migrateLegacyRegexToAutoRule\(/);
    assert.match(libSource, /hash_equals\(\$legacyPattern, \$expectedPattern\)/);
    assert.match(libSource, /\$legacyPattern = \(string\)\(\$folders\[\$folderId\]\['regex'\] \?\? ''\);/);
    assert.match(libSource, /normalizeBool\(\$rule\['enabled'\] \?\? true, true\) === true/);
    assert.match(libSource, /createBackupSnapshot\(\$type, 'before-legacy-regex-conversion', false\)/);
    assert.match(libSource, /writeTypePrefs\(\$type, \$nextPrefs\);[\s\S]*writeRawFolderMap\(\$type, \$nextFolders\);/);
    assert.match(libSource, /withConfigMutationLock\(static function \(\) use \(\$type, \$folderId, \$expectedPattern\)/);
    assert.match(libSource, /fvplusTransactionRestoreAfterFailure\(\$before, \$writeError, 'fvplusTransactionRestoreFiles'\)/);
    assert.match(libSource, /\$nextFolders\[\$folderId\]\['regex'\] = '';/);
    assert.match(libSource, /\/\/ Converted legacy matching is a fallback\. Existing advanced policy keeps priority\.[\s\S]*\$rules\[\] = \$existingRule;/);
});

test('PHP auto-rule engine keeps the first winner and only continues for explanations', () => {
    const decisionBody = engineSource.match(/function fvplusEvaluateRules\([\s\S]*?\n    \}/)?.[0] || '';
    assert.doesNotMatch(decisionBody, /firstIncludeRule/);
    assert.match(decisionBody, /\$winner \?\?= \$rule;\s+if \(\$onMatch === null\) break;\s+\$onMatch\(/);
    assert.match(decisionBody, /\$exclude = [\s\S]*'assignedRule' => \$exclude \? null : \$winner[\s\S]*'blockedBy' => \$exclude \? \$winner : null/);
});
