import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';

const scripts = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const source = fs.readFileSync(new URL(scripts + 'runtime.menu-diagnostics.js', import.meta.url), 'utf8');
const require = createRequire(import.meta.url);
const { createCollectors } = require(scripts + 'folderviewplus.support-bundle-browser.js');

const load = (localStorage) => {
    const context = { localStorage };
    runInNewContext(source, context);
    return context.FolderViewPlusFoundationModules.runtimeMenuDiagnostics;
};

test('menu evidence keeps the latest result per source and crosses navigation without private fields', () => {
    const state = new Map();
    const storage = { getItem: key => state.get(key), setItem: (key, value) => state.set(key, value) };
    const docker = load(storage);
    const folder = { surface: 'docker', source: 'folder-row', triggerResolved: true, menuCreated: true };
    docker.recordMenuAction({ ...folder, menuVisible: true, outcome: 'visible' });
    docker.recordMenuAction({ ...folder, menuVisible: false, outcome: 'menu-hidden', folderId: 'private-folder' });
    docker.recordMenuAction({ surface: 'vm', source: 'folder-row', outcome: 'menu-missing' });
    const runtimeEntry = { info: { template: { path: '/private/docker/template.xml' } } };
    docker.recordDockerPreviewEdit({ querySelector: () => ({}) }, runtimeEntry);
    const record = JSON.parse(state.get(docker.STORAGE_KEY));
    record.push({
        ...record[0], surface: 'vm', source: 'native-row', containerName: 'private-container'
    }, {
        ...record[0], capturedAt: new Date(Date.now() - docker.TTL_MS - 1000).toISOString(), outcome: 'visible'
    });
    state.set(docker.STORAGE_KEY, JSON.stringify(record));

    const settings = load(storage);
    const collectors = createCollectors({ runtimeMenuDiagnostics: settings });
    const exported = collectors.collectRuntimePageDiagnostics({
        sanitizeValue: (_path, _key, value) => JSON.parse(JSON.stringify(value))
    });
    assert.equal(exported.available, true);
    assert.equal(exported.menuActions.length, 3);
    const [dockerFolder, vmFolder, preview] = exported.menuActions;
    assert.equal(dockerFolder.outcome, 'menu-hidden');
    assert.equal(vmFolder.outcome, 'menu-missing');
    assert.equal(preview.pluginTemplatePresent, true);
    assert.equal(preview.nativeTemplatePresent, null);
    assert.equal(preview.editOffered, true);
    assert.doesNotMatch(JSON.stringify(exported.menuActions), /private|template\.xml/i);
    assert.deepEqual(Array.from(settings.read({ now: () => Date.now() + docker.TTL_MS + 1000 })), []);
});

test('blocked menu storage keeps current-page evidence and source scoping survives interrupted dispatch', () => {
    const storage = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
    const diagnostics = load(storage);
    assert.equal(diagnostics.nativeDockerMenuSource(), 'native-row');
    assert.throws(() => diagnostics.withNativePreviewMenu(() => {
        assert.equal(diagnostics.nativeDockerMenuSource(), 'native-preview');
        throw new Error('fixture interruption');
    }), /fixture interruption/);
    assert.equal(diagnostics.nativeDockerMenuSource(), 'native-row');
    diagnostics.recordDockerPreviewEdit({ querySelector: () => null }, { info: { template: null } });
    const [preview] = diagnostics.read();
    assert.equal(preview.pluginTemplatePresent, false);
    assert.equal(preview.editOffered, false);
    assert.equal(diagnostics.dockerTemplatePresent(null), null);
});
