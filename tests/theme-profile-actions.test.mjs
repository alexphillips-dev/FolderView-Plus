import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { runCaptureFixture } from './helpers/transaction-capture.mjs';

const require = createRequire(import.meta.url);
const themeWorkspaceModule = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.theme-workspace.js');
const updatePlanPhp = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.theme-update-plan.php', 'utf8');
const actionsPhp = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.theme-profile-actions.php', 'utf8');
const bulkUpdatePhp = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.theme-bulk-update.php', 'utf8');
const endpointPhp = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/theme_workspace.php', 'utf8');
const endpointManifest = JSON.parse(fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/api-endpoints.json', 'utf8'));

test('profile customization previews the update plan before its atomic save', async () => {
    const calls = [];
    const workspace = {
        schemaVersion: 2,
        activeProfileId: 'default',
        profiles: [{ id: 'default', name: 'Default', layers: { global: { variables: { '--fvplus-theme-accent': '#123456' }, customCss: '' } } }]
    };
    const api = themeWorkspaceModule.createApi({
        apiPostJson: async (_url, payload) => {
            calls.push(payload);
            return payload.action === 'preview_profile' ? { plan: { changed: true, changedScopes: ['docker', 'vm', 'dashboard'] } } : { workspace };
        }
    });
    api.setWorkspace(workspace);
    await api.saveCustomize();
    assert.deepEqual(calls.map((call) => call.action), ['preview_profile', 'save_profile']);
    assert.equal(calls[1].profileId, 'default');
    assert.equal(calls[1].scope, 'global');
});

test('theme update transaction snapshots workspace and all generated assets and restores on failure', () => {
    assert.match(updatePlanPhp, /fvplusThemeUpdateSnapshotPaths\(\$persistWorkspace\)/);
    assert.match(updatePlanPhp, /\$changed = array_filter\(\$snapshots,/);
    assert.match(updatePlanPhp, /fvplusTransactionRestoreAfterFailure\(\$changed, \$error,/);
    assert.match(updatePlanPhp, /withConfigMutationLock/);
    assert.match(updatePlanPhp, /writeThemeWorkspaceManagedAssetsUnprotected/);
});

test('theme capture rejects failed reads and non-files before workspace or CSS mutation', () => {
    for (const operation of ['failed-read', 'short-read', 'stat-failure']) {
        const failed = runCaptureFixture(operation, 'theme');
        assert.equal(failed.rejected, true, operation);
        assert.equal(failed.unchanged, true, operation);
        assert.equal(failed.translation.errorKey, 'common.server.transaction-capture-read-failed');
    }
    assert.equal(runCaptureFixture('unsupported', 'theme').rejected, true);
    const entry = runCaptureFixture('entry-abort', 'theme');
    assert.equal(entry.rejected, true);
    assert.equal(entry.unchanged, true);
    const assets = runCaptureFixture('entry-abort', 'theme-assets');
    assert.equal(assets.rejected, true);
    assert.equal(assets.unchanged, true);
});

test('theme rollback reports all failed removals and writes and retains the original exception', () => {
    const result = runCaptureFixture('rollback-errors', 'theme');
    assert.match(result.error, /rollback was incomplete.*new-a.*new-b.*present.*mode-file/i);
    assert.equal(result.continued, true);
    assert.equal(result.remaining, true);
    assert.equal(result.translation.errorKey, 'common.server.transaction-rollback-incomplete');
    assert.match(result.translation.errorParams[0], /new-a.*new-b.*mode-file/);
    const entry = runCaptureFixture('entry-rollback', 'theme');
    assert.match(entry.error, /Synthetic original theme failure.*rollback was incomplete/i);
    assert.equal(entry.previous, 'Synthetic original theme failure.');
});

test('profile endpoint exposes preview separately from guarded mutations', () => {
    assert.match(actionsPhp, /lib\.theme-profile-create\.php/);
    assert.match(actionsPhp, /function prepareThemeWorkspaceProfileLayer/);
    assert.match(endpointPhp, /preview_profile/);
    assert.match(endpointPhp, /save_profile/);
    const actions = endpointManifest.endpoints['theme_workspace.php'].actions;
    assert.equal(actions.preview_profile.access, 'read-only');
    assert.equal(actions.save_profile.requestToken, 'mutation');
    assert.equal(actions.delete_profile.requestToken, 'mutation');
});

test('managed theme batch updates fetch every replacement before one atomic workspace write', () => {
    assert.match(bulkUpdatePhp, /function prepareThemeWorkspaceThemeUpdates/);
    assert.match(bulkUpdatePhp, /function updateThemeWorkspaceThemes/);
    assert.match(bulkUpdatePhp, /fvplusImportGithubThemeFiles/);
    assert.match(bulkUpdatePhp, /return \['workspace' => fvplusThemeWorkspaceWriteGithubChange\(\$before, \$workspace\), 'plan' => \$plan\];/);
    const actions = endpointManifest.endpoints['theme_workspace.php'].actions;
    assert.equal(actions.preview_theme_updates.access, 'read-only');
    assert.equal(actions.update_themes.requestToken, 'mutation');
});

test('preset preview and undo remain local and save-as-profile sends the draft through the guarded create action', async () => {
    const calls = [];
    const workspace = { activeProfileId: 'default', profiles: [{ id: 'default', name: 'Original', layers: {
        global: { variables: { '--fvplus-theme-accent': '#123456' }, customCss: '.keep {}' },
        docker: { variables: { '--fvplus-graph-cpu': '#333333' }, customCss: '.docker {}' }
    } }] };
    const api = themeWorkspaceModule.createApi({ apiPostJson: async (_url, payload) => { calls.push(payload); return { workspace }; } });
    api.setWorkspace(workspace);
    api.previewPreset('blue');
    assert.equal(api.getWorkspace().variables['--fvplus-theme-accent'], '#3b82f6');
    assert.equal(calls.length, 0);
    api.undoPreset();
    assert.equal(api.getWorkspace().variables['--fvplus-theme-accent'], '#123456');
    api.previewPreset('green');
    await api.saveAsProfile('Green copy');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, 'create_profile');
    assert.equal(calls[0].sourceProfileId, 'default');
    assert.equal(calls[0].scope, 'global');
    assert.equal(calls[0].customCss, '.keep {}');
    assert.equal(JSON.parse(calls[0].variables)['--fvplus-theme-accent'], '#22c55e');
});
