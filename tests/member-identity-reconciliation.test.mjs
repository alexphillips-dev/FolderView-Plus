import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
const identity = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.member-identity.js');
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');

const persistPatches = (request) => {
    const temporary = fs.realpathSync(os.tmpdir());
    const root = fs.mkdtempSync(path.join(temporary, 'fvplus-identity-'));
    try {
        fs.mkdirSync(path.join(root, 'config'));
        fs.mkdirSync(path.join(root, 'host'));
        fs.writeFileSync(path.join(root, 'request.json'), JSON.stringify(request));
        const server = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
        return JSON.parse(execFileSync('php', ['tests/fixtures/member-identity-reconciliation.php', root, server], {
            encoding: 'utf8', timeout: 30000
        }));
    } finally {
        assert.equal(path.dirname(fs.realpathSync(root)), temporary);
        fs.rmSync(root, { recursive: true, force: true });
    }
};

test('a uniquely identified renamed Docker member keeps folder state and action targets', () => {
    const folders = {
        media: {
            name: 'Media',
            containers: ['old-name'],
            hiddenPreviewMembers: ['old-name'],
            memberIdentities: {
                'old-name': {
                    kind: 'docker',
                    containerId: '1234567890ab',
                    image: 'lscr.io/linuxserver/sonarr:latest',
                    composeProject: 'media',
                    mountDestinations: ['/config', '/tv']
                }
            },
            actions: [{ type: 0, containers: ['old-name'], conatiners: ['old-name'] }],
            settings: {
                webui_profiles: [{ id: 'media', name: 'Media tools', containers: ['old-name'] }]
            }
        }
    };
    const runtime = {
        'new-name': {
            name: 'new-name',
            id: '1234567890ab',
            Image: 'lscr.io/linuxserver/sonarr:latest',
            composeProject: 'media',
            Mounts: [{ Destination: '/config' }, { Destination: '/tv' }]
        }
    };

    const result = identity.reconcileFolders('docker', folders, runtime);
    assert.deepEqual(result.folders.media.containers, ['new-name']);
    assert.deepEqual(result.folders.media.hiddenPreviewMembers, ['new-name']);
    assert.deepEqual(result.folders.media.actions[0].containers, ['new-name']);
    assert.deepEqual(result.folders.media.actions[0].conatiners, ['new-name']);
    assert.deepEqual(result.folders.media.settings.webui_profiles[0].containers, ['new-name']);
    assert.equal(result.diagnostics.renamed, 1);
    assert.equal(result.patches.media.renames['old-name'], 'new-name');
});

test('duplicate Docker images cannot authorize a rename', () => {
    const folders = {
        tools: {
            containers: ['old-tool'],
            memberIdentities: {
                'old-tool': { kind: 'docker', image: 'example/tool:latest' }
            }
        }
    };
    const runtime = {
        alpha: { name: 'alpha', Image: 'example/tool:latest' },
        beta: { name: 'beta', Image: 'example/tool:latest' }
    };
    const result = identity.reconcileFolders('docker', folders, runtime);
    assert.deepEqual(result.folders.tools.containers, ['old-tool']);
    assert.equal(result.diagnostics.unresolved.length, 1);
    assert.equal(Object.keys(result.patches).length, 0);
});

test('a duplicate image stays unresolved even when one matching runtime name is already claimed', () => {
    const result = identity.reconcileFolders('docker', {
        tools: {
            containers: ['alpha', 'old-tool'],
            memberIdentities: {
                alpha: { kind: 'docker', image: 'example/tool:latest' },
                'old-tool': { kind: 'docker', image: 'example/tool:latest' }
            }
        }
    }, {
        alpha: { name: 'alpha', Image: 'example/tool:latest' },
        beta: { name: 'beta', Image: 'example/tool:latest' }
    });

    assert.deepEqual(result.folders.tools.containers, ['alpha', 'old-tool']);
    assert.equal(result.diagnostics.unresolved.length, 2);
    assert.equal(result.patches.tools?.renames?.['old-tool'], undefined);
});

test('VM members reconcile by UUID and live members backfill their identities', () => {
    const renamed = identity.reconcileFolders('vm', {
        lab: {
            containers: ['Old VM'],
            memberIdentities: { 'Old VM': { kind: 'vm', uuid: 'vm-uuid-1' } }
        }
    }, {
        'New VM': { name: 'New VM', uuid: 'vm-uuid-1' }
    });
    assert.deepEqual(renamed.folders.lab.containers, ['New VM']);

    const backfilled = identity.reconcileFolders('vm', {
        lab: { containers: ['Current VM'] }
    }, {
        'Current VM': { name: 'Current VM', uuid: 'vm-uuid-2' }
    });
    assert.equal(backfilled.folders.lab.memberIdentities['Current VM'].uuid, 'vm-uuid-2');
    assert.equal(backfilled.diagnostics.backfilled, 1);
});

test('identity writes preserve a newer manual claim in a different folder', () => {
    const uuid = '00000000-0000-0000-0000-000000000001';
    const folders = { source: { containers: ['Old'], memberIdentities: { Old: { kind: 'vm', uuid } } },
        destination: { containers: [] } };
    const inventory = { Renamed: { name: 'Renamed', uuid } };
    const { patches } = identity.reconcileFolders('vm', folders, inventory);
    const saved = persistPatches({ folders, patches, inventory, assignTo: 'destination' });
    assert.equal(saved.result.renameCount, 0);
    assert.equal(saved.result.metadata.folderRevision, saved.before.folderRevision);
    assert.deepEqual(saved.folders.source.containers, ['Old']);
    assert.deepEqual(saved.folders.destination.containers, ['Renamed']);
});

test('a renamed VM keeps its UUID even after another VM takes its old name', () => {
    const uuid = '00000000-0000-0000-0000-000000000001';
    const replacementUuid = '00000000-0000-0000-0000-000000000002';
    const prefix = 'x'.repeat(64);
    const folderId = prefix + 'target';
    const folders = { [prefix]: { containers: ['Old'] },
        [folderId]: { containers: ['Old'], memberIdentities: { Old: { kind: 'vm', uuid } } } };
    const inventory = { Old: { name: 'Old', uuid: replacementUuid }, Renamed: { name: 'Renamed', uuid } };
    const { folders: optimistic, patches } = identity.reconcileFolders('vm', folders, inventory);
    assert.deepEqual(optimistic[folderId].containers, ['Renamed']);
    const saved = persistPatches({ folders, patches, inventory });
    assert.equal(saved.result.renameCount, 1);
    assert.deepEqual(saved.folders[prefix].containers, ['Old']);
    assert.deepEqual(saved.folders[folderId].containers, ['Renamed']);
    assert.equal(saved.folders[folderId].memberIdentities.Renamed.uuid, uuid);
    const unavailable = identity.reconcileFolders('vm', { [folderId]: folders[folderId] }, { Old: inventory.Old });
    assert.equal(Object.hasOwn(unavailable.patches, folderId), false);
});

test('a same-name replacement cannot inherit saved Docker or VM membership, identity, or folder actions', () => {
    for (const type of ['docker', 'vm']) {
        const savedId = type === 'docker' ? 'a'.repeat(64) : '00000000-0000-0000-0000-000000000001';
        const newId = type === 'docker' ? 'b'.repeat(64) : '00000000-0000-0000-0000-000000000002';
        const previous = type === 'docker' ? { kind: type, containerId: savedId, image: 'fixture/image:1' } : { kind: type, uuid: savedId };
        const runtime = { same: type === 'docker'
            ? { name: 'same', Id: newId, Image: 'fixture/image:1', state: 'running' } : { name: 'same', uuid: newId, state: 'running' } };
        const folders = { selected: { name: 'Selected', containers: ['same'], memberIdentities: { same: previous } } };
        const rejected = identity.reconcileFolders(type, folders, runtime);
        assert.deepEqual(rejected.patches, {});
        const plan = utils.planFolderRuntimeAction({ type, folderId: 'selected', folder: folders.selected, folders, names: ['same'], infoByName: runtime, rules: [], action: 'stop' });
        assert.equal(plan.eligible.length, 0);
        assert.equal(plan.skipped[0].name, 'same');
        const unsafePatch = { selected: { previousIdentities: { same: previous }, memberIdentities: { same: identity.buildRuntimeIdentity(type, runtime.same) } } };
        const stored = persistPatches({ type, folders, inventory: runtime, patches: unsafePatch });
        assert.equal(stored.result.identityCount, 0);
        assert.deepEqual(stored.membership.selected.liveMembers, []);
        assert.deepEqual(stored.membership.selected.members, ['same']);
    }
});

test('same-name Docker recreation requires the same trusted owner and provider aliases stay unambiguous', () => {
    const oldId = 'a'.repeat(64), currentId = 'b'.repeat(64);
    const templateFingerprint = 'c'.repeat(64);
    for (const [saved, current] of [
        [{ templateFingerprint }, { templateFingerprint }],
        [{ composeProject: 'project', composeService: 'service' }, { Labels: { 'com.docker.compose.project': 'project', 'com.docker.compose.service': 'service' } }]
    ]) {
        const folders = { owner: { containers: ['same'], memberIdentities: { same: { kind: 'docker', containerId: oldId, ...saved } } } };
        const inventory = { same: { name: 'same', Id: currentId, ...current } };
        const { patches } = identity.reconcileFolders('docker', folders, inventory);
        assert.equal(patches.owner.memberIdentities.same.containerId, currentId);
        const stored = persistPatches({ type: 'docker', folders, inventory, patches });
        assert.equal(stored.result.identityCount, 1);
        assert.deepEqual(stored.membership.owner.liveMembers, ['same']);
        const differentName = identity.reconcileFolders('docker', folders, { new: { ...inventory.same, name: 'new' } });
        assert.deepEqual(differentName.patches, {});
    }
    const prefix = '012345abcdef';
    const folders = { owner: { containers: ['one'], memberIdentities: { one: { kind: 'docker', containerId: prefix } } } };
    const inventory = { one: { Id: prefix + '1'.repeat(52) }, two: { Id: prefix + '2'.repeat(52) } };
    assert.deepEqual(identity.reconcileFolders('docker', folders, inventory).patches, {});
    assert.deepEqual(utils.buildMembershipSnapshot({ type: 'docker', folders, infoByName: inventory }).byFolder.owner.liveMembers, []);
});

const legacyPrefix = 'a'.repeat(12);
const templateFingerprint = 'd'.repeat(64);
const projectLabels = { 'com.docker.compose.project': 'stack' };
const serviceLabels = { ...projectLabels, 'com.docker.compose.service': 'web' };
const projectOnly = { containerId: 'a'.repeat(64), composeProject: 'stack' };
const legacyFolders = (saved = {}) => ({
    owner: {
        containers: ['app'], actions: [{ type: 0, containers: ['app'] }],
        memberIdentities: { app: { kind: 'docker', containerId: legacyPrefix, image: 'registry.example:5000/team/app:1', ...saved } }
    }
});
const runningApp = (fields) => ({
    name: 'app', Id: 'b'.repeat(64), Image: 'registry.example:5000/team/app:2', state: 'running', ...fields
});

const assertDockerTargets = (folders, inventory, expected) => {
    const options = { type: 'docker', folders, names: Object.keys(inventory), infoByName: inventory, rules: [] };
    assert.deepEqual(utils.buildMembershipSnapshot(options).byFolder.owner.liveMembers, expected);
    const plan = utils.planFolderRuntimeAction({ ...options, folderId: 'owner', folder: folders.owner, action: 'stop' });
    assert.deepEqual(plan.eligible.map(({ name }) => name), expected);
};

for (const [scenario, saved, current, expectedOwner] of [
    ['legacy dockerMan', {}, { templateFingerprint }, { templateFingerprint }],
    ['project-only Compose', projectOnly, { Labels: projectLabels }, { composeProject: 'stack' }],
    ['Compose with a new service label', projectOnly, { Labels: serviceLabels }, { composeProject: 'stack', composeService: 'web' }]
]) {
    test(`${scenario} membership survives repeated same-name Docker updates`, () => {
        let folders = legacyFolders(saved);
        for (const Id of ['b'.repeat(64), 'c'.repeat(64)]) {
            const inventory = { app: runningApp({ Id, ...current }) };
            assertDockerTargets(folders, inventory, ['app']);
            const before = persistPatches({ type: 'docker', folders, inventory, patches: {} });
            assert.deepEqual(before.membership.owner.liveMembers, ['app']);
            const { patches } = identity.reconcileFolders('docker', folders, inventory);
            const stored = persistPatches({ type: 'docker', folders, inventory, patches });
            assert.equal(stored.result.identityCount, 1);
            assert.deepEqual(stored.membership.owner.liveMembers, ['app']);
            folders = stored.folders;
            for (const [key, value] of Object.entries({ containerId: Id, image: inventory.app.Image, ...expectedOwner })) {
                assert.equal(folders.owner.memberIdentities.app[key], value);
            }
            assert.deepEqual(identity.reconcileFolders('docker', folders, inventory).patches, {});
        }
    });
}

const persistLiveIdentity = (folders, inventory, overrides = {}) => {
    const patches = { owner: {
        previousIdentities: folders.owner.memberIdentities,
        memberIdentities: { app: { ...identity.buildRuntimeIdentity('docker', inventory.app), ...overrides } }
    } };
    return persistPatches({ type: 'docker', folders, inventory, patches });
};

test('partial Docker inventories keep owner evidence and only restore full IDs for matching prefixes', () => {
    const fullId = 'a'.repeat(64);
    const newPrefix = 'b'.repeat(12);
    for (const [owner, current, expectedId] of [
        [{ templateFingerprint }, { Id: fullId }, fullId],
        [{ composeProject: 'stack', composeService: 'web' }, { Id: legacyPrefix }, fullId],
        [{ templateFingerprint }, { Id: newPrefix, templateFingerprint }, newPrefix]
    ]) {
        const inventory = { app: runningApp(current) };
        const folders = legacyFolders({ containerId: fullId, ...owner });
        const available = [{ Name: 'app', Identity: identity.buildRuntimeIdentity('docker', inventory.app) }];
        const [editor] = identity.selectEditorMembers('docker', folders.owner, available);
        assert.ok(!editor.Unavailable);
        const next = identity.reconcileFolders('docker', folders, inventory);
        const stored = persistLiveIdentity(folders, inventory, { image: 'other/client-value:1' });
        assert.equal(stored.result.identityCount, 1);
        for (const [key, value] of Object.entries({ containerId: expectedId, image: inventory.app.Image, ...owner })) {
            assert.equal(editor.Identity[key], value, `editor lost ${key}`);
            assert.equal(next.folders.owner.memberIdentities.app[key], value, `reconciliation lost ${key}`);
            assert.equal(stored.folders.owner.memberIdentities.app[key], value, `storage lost ${key}`);
        }
    }
});

const assertReplacementRejected = (folders, inventory) => {
    assertDockerTargets(folders, inventory, []);
    const stored = persistLiveIdentity(folders, inventory, { image: folders.owner.memberIdentities.app.image });
    assert.equal(stored.result.identityCount, 0);
    assert.equal(stored.result.metadata.folderRevision, stored.before.folderRevision);
    assert.deepEqual(stored.membership.owner.liveMembers, []);
};

const imageDigest = 'sha256:' + 'f'.repeat(64);
for (const [scenario, saved, current, extra] of [
    ['a different image repository', {}, { templateFingerprint, Image: 'registry.example:5000/other/app:2' }],
    ['only a raw image ID', { image: imageDigest }, { templateFingerprint, Image: imageDigest }],
    ['no saved image', { image: '' }, { templateFingerprint }],
    ['no live image', {}, { templateFingerprint, Image: '' }],
    ['no live template', {}, {}],
    ['an invalid fingerprint', {}, { templateFingerprint: 'invalid' }],
    ['a short live ID', {}, { templateFingerprint, Id: 'b'.repeat(12) }],
    ['a short Compose ID', projectOnly, { Labels: projectLabels, Id: 'b'.repeat(12) }],
    ['a different Compose image', projectOnly, { Labels: projectLabels, Image: 'registry.example:5001/team/app:2' }],
    ['mixed dockerMan ownership', {}, { templateFingerprint, Labels: serviceLabels }],
    ['mixed Compose ownership', projectOnly, { templateFingerprint, Labels: serviceLabels }],
    ['an unowned full ID', { containerId: 'a'.repeat(64) }, { templateFingerprint }],
    ['an ambiguous ID prefix', {}, { templateFingerprint, Id: legacyPrefix + 'b'.repeat(52) },
        { other: runningApp({ name: 'other', Id: legacyPrefix + 'c'.repeat(52) }) }],
    ['an ambiguous replacement prefix', {}, { templateFingerprint },
        { other: runningApp({ name: 'other', Id: 'b'.repeat(12) + 'c'.repeat(52) }) }],
    ['a different template', { templateFingerprint: 'e'.repeat(64) }, { templateFingerprint }],
    ['a conflicting project despite a matching template', { templateFingerprint, composeProject: 'other' },
        { templateFingerprint, Labels: serviceLabels }],
    ['a conflicting template despite matching Compose labels', { templateFingerprint, composeProject: 'stack', composeService: 'web' },
        { templateFingerprint: 'e'.repeat(64), Labels: serviceLabels }],
    ['a conflicting manager without a fingerprint', projectOnly, { Labels: { ...projectLabels, 'net.unraid.docker.managed': 'dockerman' } }],
    ['an inferred project without the explicit label', projectOnly, { composeProject: 'stack', Labels: { 'com.docker.compose.project.working_dir': '/fixture/stack' } }],
    ['an incomplete inventory', {}, { templateFingerprint, incompleteInventory: true }],
    ['an unidentified inventory row', {}, { templateFingerprint }, { other: runningApp({ name: 'other', info: { Id: 'a'.repeat(64) } }) }],
    ['a different project', { composeProject: 'other' }, { Labels: serviceLabels }],
    ['a different service', { ...projectOnly, composeService: 'worker' }, { Labels: serviceLabels }],
    ['a missing service', { ...projectOnly, composeService: 'web' }, { Labels: projectLabels }]
]) {
    test(`Docker recovery rejects a same-name replacement with ${scenario}`, () => {
        const folders = legacyFolders(saved);
        const inventory = { app: runningApp(current), ...extra };
        assert.deepEqual(identity.reconcileFolders('docker', folders, inventory).patches, {});
        assertReplacementRejected(folders, inventory);
    });
}

test('a transient image ID cannot erase the repository needed to recover a project-only member', () => {
    const folders = legacyFolders(projectOnly);
    const inventory = { app: runningApp({ Id: projectOnly.containerId, Labels: projectLabels, Image: imageDigest }) };
    const next = identity.reconcileFolders('docker', folders, inventory);
    const stored = persistLiveIdentity(folders, inventory);
    const recreated = { app: runningApp({ Labels: projectLabels }) };
    for (const result of [next, stored]) {
        assert.equal(result.folders.owner.memberIdentities.app.image, folders.owner.memberIdentities.app.image);
        assertDockerTargets(result.folders, recreated, ['app']);
    }
    const { patches } = identity.reconcileFolders('docker', stored.folders, recreated);
    const saved = persistPatches({ type: 'docker', folders: stored.folders, inventory: recreated, patches });
    assert.equal(saved.result.identityCount, 1);
});

test('Docker actions follow the renamed original when a templated replacement takes its name', () => {
    const folders = legacyFolders();
    const inventory = { app: runningApp({ templateFingerprint }), renamed: runningApp({ name: 'renamed', Id: 'a'.repeat(64) }) };
    assertReplacementRejected(folders, inventory);
    const result = identity.reconcileFolders('docker', folders, inventory);
    const stored = persistPatches({ type: 'docker', folders, inventory, patches: result.patches });
    assert.equal(stored.result.renameCount, 1);
    assert.deepEqual(stored.membership.owner.liveMembers, ['renamed']);
    for (const updated of [result.folders, stored.folders]) {
        assert.deepEqual(updated.owner.actions[0].containers, ['renamed']);
        assertDockerTargets(updated, inventory, ['renamed']);
    }
});

test('automatic rule and label membership remain independent of an unresolved manual reference', () => {
    const folders = {
        owner: { name: 'Owner', containers: ['same'], memberIdentities: { same: { kind: 'docker', containerId: 'a'.repeat(64) } } },
        other: { name: 'Other', containers: [] }
    };
    const inventory = { same: { Id: 'b'.repeat(64), Labels: { 'folderview.plus': 'Owner' } },
        separate: { Id: 'c'.repeat(64) } };
    const rules = [{ id: 'rule', enabled: true, effect: 'include', kind: 'name_regex', pattern: '^separate$', folderId: 'other' }];
    const js = utils.buildMembershipSnapshot({ type: 'docker', folders, infoByName: inventory, rules });
    const php = persistPatches({ type: 'docker', folders, inventory, rules, patches: {} });
    for (const [id, expected] of [['owner', ['same']], ['other', ['separate']]]) {
        assert.deepEqual(js.byFolder[id].liveMembers, expected);
        assert.deepEqual(php.membership[id].liveMembers, expected);
    }
});

test('editor, server, and runtime wire identity and per-member preview persistence', () => {
    const folderPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/Folder.page');
    const folderJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.js');
    const serverLib = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.member-identity.php');
    const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
    const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');

    assert.match(folderPage, /folder\.member-identity\.js/);
    assert.match(folderPage, /Show in preview/);
    assert.match(folderJs, /hiddenPreviewMembers:\s*preservedHiddenPreviewMembers/);
    assert.match(folderJs, /memberIdentities,/);
    assert.match(serverLib, /function applyFolderMemberIdentityPatches/);
    assert.match(serverLib, /member_identity_reconcile/);
    assert.match(dockerJs, /reconcileDockerMemberIdentities\(folders, containersInfo\)/);
    assert.match(vmJs, /reconcileVmMemberIdentities\(folders, vmInfo\)/);
    assert.match(dockerJs, /hiddenPreviewSet\.has\(container_name_in_folder\)/);
    assert.match(vmJs, /hiddenPreviewSet\.has\(container\)/);
});
