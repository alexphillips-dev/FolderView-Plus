import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createBackupScheduleFixture } from './helpers/backup-schedule-fixture.mjs';

const fixtureProgram = String.raw`
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
$server = str_replace(chr(92), '/', $argv[1]);
$type = $argv[2];
require_once "$server/lib.php";
$folders = [
    '0' => ['name' => 'Root'],
    'old' => ['name' => 'Old', 'parentId' => '0', 'containers' => ['move', 'blocked', 'overlap']],
    'target' => ['name' => 'Target', 'parentId' => 'old', 'containers' => ['same', 'overlap'], 'regex' => '^regex$'],
    'migrated' => ['name' => 'Legacy', 'membershipPolicy' => 'folderview3', 'containers' => ['legacy']]
];
$rules = [
    ['id' => 'exclude', 'pattern' => '^blocked$', 'effect' => 'exclude', 'folderId' => 'missing'],
    ['id' => 'gone', 'pattern' => '.*', 'folderId' => 'missing'],
    ['id' => '0', 'pattern' => '^(move|same|new|blocked|overlap|legacy)$', 'folderId' => 'target'],
    ['id' => 'other', 'pattern' => '^move$', 'folderId' => 'old'],
    ['id' => 'copy', 'pattern' => '^move$', 'folderId' => 'old'],
    ['id' => 'zero', 'pattern' => '^absent$', 'folderId' => 'target'],
    ['id' => 'off', 'pattern' => '.*', 'folderId' => 'old', 'enabled' => false],
    ['id' => 'same-target', 'pattern' => '^same$', 'folderId' => 'target'],
    ['id' => 'disabled-orphan', 'pattern' => '.*', 'folderId' => 'missing', 'enabled' => false],
    ['id' => 'disabled-invalid', 'pattern' => '[', 'folderId' => 'old', 'enabled' => false]
];
$info = array_fill_keys(['new','move','same','blocked','overlap','legacy','unmatched','regex'], []);
if ($type === 'docker') {
    $info['regex']['Labels'] = ['folderview.plus' => 'Old', 'unused' => 'private-value'];
    $rules[] = ['id' => 'label', 'kind' => 'label', 'labelKey' => 'fixture', 'folderId' => 'old'];
}
writeRawFolderMap($type, $folders);
$prefs = writeTypePrefs($type, ['autoRules' => $rules, 'hideEmptyFolders' => true, 'dockerStartOrder' => ['mode' => 'unmanaged']]);
$capture = static fn() => [fvplusEnvironmentCaptureFiles(fvplusTypeTransactionPaths($type, false)), listBackupSnapshots($type)];
$initial = $capture();
$result['base'] = fvplusBuildRulePreview($type, $info);
$order = array_reverse(array_column($rules, 'id'));
$draft = $result['draft'] = fvplusBuildRulePreview($type, $info, $order);
$digest = $draft['orderDigest'];
$revision = $draft['prefsRevision'];
$changed = $info;
$changed['new']['id'] = 'replacement';
$changedFacts = $info;
$changedFacts['regex']['Labels']['fixture'] = 'private-value';
$failures = [
    'duplicates' => fn() => fvplusBuildRulePreview($type, $info, array_fill(0, count($rules), '0')),
    'unknown' => fn() => fvplusBuildRulePreview($type, $info, ['unknown', ...array_slice($order, 1)]),
    'missing' => fn() => fvplusBuildRulePreview($type, $info, array_slice($order, 1)),
    'numeric' => fn() => fvplusBuildRulePreview($type, $info, array_map(static fn($id) => $id === '0' ? 0 : $id, $order)),
    'inventory' => fn() => fvplusSaveRuleOrder($type, $order, $revision, $digest, $changed),
    'revision' => fn() => fvplusSaveRuleOrder($type, $order, $revision + 1, $digest, $info),
    'otherOrder' => fn() => fvplusSaveRuleOrder($type, array_reverse($order), $revision, $digest, $info),
    'crossApply' => fn() => fvplusApplyRulePreview($type, $digest, $info),
    'crossSave' => fn() => fvplusSaveRuleOrder($type, $order, $revision, $result['base']['digest'], $info)
];
if ($type === 'docker') $failures['label'] = fn() => fvplusSaveRuleOrder($type, $order, $revision, $digest, $changedFacts);
foreach ($failures as $key => $operation) {
    try { $operation(); throw new LogicException("Stale input accepted: $key"); }
    catch (FVPlusConfigConflictException $error) {}
}
$result['readOnly'] = $initial === $capture();
writeRawFolderMap($type, $folders);
$before = $capture();
$storedFolders = fvplusTransactionCaptureFile(getFolderFilePath($type));
try { fvplusSaveRuleOrder($type, $order, $revision, $digest, $info); }
catch (FVPlusConfigConflictException $failure) { $result['staleFolder'] = $before === $capture(); }
$digest = fvplusBuildRulePreview($type, $info, $order)['orderDigest'];
putenv('FVPLUS_STORAGE_FAILURE_INJECTION=1');
putenv('FVPLUS_STORAGE_FAILURE_STAGE=rename');
try { fvplusSaveRuleOrder($type, $order, $revision, $digest, $info); }
catch (FVPlusStorageException $error) { $result['rollback'] = $before === $capture(); }
finally { putenv('FVPLUS_STORAGE_FAILURE_INJECTION'); putenv('FVPLUS_STORAGE_FAILURE_STAGE'); }
$saved = fvplusSaveRuleOrder($type, $order, $revision, $digest, $info);
$result['audit'] = array_values(array_filter(readDiagnosticsHistoryEvents(), static fn($event) => $event['action'] === 'prefs_update'));
$prefs['autoRules'] = array_reverse($prefs['autoRules']);
$result['saved'] = $saved['configChanged'] && $saved['prefs'] === $prefs && readTypePrefs($type) === $prefs
    && $saved['metadata']['prefsRevision'] === $revision + 1 && listBackupSnapshots($type) === []
    && $storedFolders === fvplusTransactionCaptureFile(getFolderFilePath($type))
    && ($type !== 'docker' || $saved['dockerOrderSync'] === 'unmanaged');
$before = $capture();
try { fvplusSaveRuleOrder($type, $order, $revision, $digest, $info); }
catch (FVPlusConfigConflictException $error) { $result['replay'] = $before === $capture(); }
$noop = fvplusBuildRulePreview($type, $info, $order);
$saved = fvplusSaveRuleOrder($type, $order, $noop['prefsRevision'], $noop['orderDigest'], $info);
$result['noop'] = !$saved['configChanged'] && $before === $capture();

// Stored insertion order intentionally disagrees with the saved priority.
$stale = $type === 'docker' ? ['kind' => 'docker', 'containerId' => str_repeat('a', 64)] : ['kind' => 'vm', 'uuid' => 'old-vm'];
$tie = ['name' => 'Twin', 'membershipPolicy' => 'folderview3', 'containers' => ['manual']];
$tieFolders = ['first' => $tie, 'preferred' => array_replace($tie, [
    'containers' => ['manual', 'stale'], 'memberIdentities' => ['stale' => $stale]
])];
$tieItems = ['manual' => [], 'label' => [], 'rule' => [], 'stale' => ['uuid' => 'new-vm', 'id' => str_repeat('b', 64)]];
if ($type === 'docker') {
    foreach (['manual', 'label', 'stale'] as $name) $tieItems[$name]['Labels'] = ['folderview.plus' => 'Twin'];
}
writeRawFolderMap($type, $tieFolders);
writeTypePrefs($type, ['sortMode' => 'manual', 'manualOrder' => ['preferred', 'first'],
    'dockerStartOrder' => ['mode' => 'unmanaged'], 'autoRules' => [
        ['id' => 'tie', 'pattern' => '^(rule|label|stale)$', 'folderId' => 'preferred']
    ]]);
$before = $capture();
$preview = fvplusBuildRulePreview($type, $tieItems);
$draft = fvplusBuildRulePreview($type, $tieItems, ['tie']);
$result['tieReadOnly'] = $before === $capture() && $draft['rows'][0]['previous']['effectiveOwners'] === $preview['rows'][0]['effectiveOwners'];
$result['owners'] = array_column($preview['rows'], 'effectiveOwners', 'item');
fvplusApplyRulePreview($type, $preview['digest'], $tieItems);
$result['storedOrder'] = array_keys(readJsonObjectFile(getFolderFilePath($type)));
$result['persisted'] = in_array('rule', readRawFolderMap($type)['preferred']['containers'], true);
echo json_encode($result, JSON_THROW_ON_ERROR);
`;

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');
const endpointProgram = String.raw`
class DockerClient {
    public function getDockerJSON($path, $method, &$status, $consume) {
        $status = true;
        $consume('[]');
        return [];
    }
}
$_SERVER['DOCUMENT_ROOT'] = getenv('FVPLUS_TEST_DOCUMENT_ROOT');
$server = str_replace(chr(92), '/', $argv[1]);
$_POST = $_REQUEST = json_decode($argv[2], true, 512, JSON_THROW_ON_ERROR);
$_SERVER['SCRIPT_NAME'] = $_SERVER['REQUEST_URI'] = '/plugins/folderview.plus/server/rule_preview.php';
$_SERVER['SCRIPT_FILENAME'] = "$server/rule_preview.php";
$_SERVER['REQUEST_METHOD'] = 'POST';
require_once "$server/lib.php";
if ($argv[3] === 'seed') {
    writeRawFolderMap('docker', ['target' => ['name' => 'Target']]);
    writeTypePrefs('docker', ['dockerStartOrder' => ['mode' => 'unmanaged'], 'autoRules' => [
        ['id' => 'one', 'pattern' => '^fixture$', 'folderId' => 'target'],
        ['id' => 'two', 'pattern' => '.*', 'effect' => 'exclude']
    ]]);
    echo 'true';
    exit;
}
$_SERVER['HTTP_X_FV_TOKEN'] = getConfiguredRequestToken();
if ($argv[3] !== 'no-marker') $_SERVER['HTTP_X_FV_REQUEST'] = '1';
if ($argv[3] === 'wrong-token') $_SERVER['HTTP_X_FV_TOKEN'] = 'invalid';
if ($argv[3] === 'wrong-action') $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce('rule_preview.php', 'apply')['nonce'];
if ($argv[3] === 'authorize') $_SERVER['HTTP_X_FV_NONCE'] = fvplus_issue_mutation_nonce('rule_preview.php', 'save_order')['nonce'];
$body = str_replace('/usr/local/emhttp/plugins/folderview.plus/server/', "$server/", substr(file_get_contents($_SERVER['SCRIPT_FILENAME']), 5));
$files = static fn() => fvplusEnvironmentCaptureFiles(fvplusTypeTransactionPaths('docker', false));
$before = $files();
http_response_code(200);
ob_start();
eval($body);
echo json_encode(['status' => http_response_code(), 'body' => json_decode(ob_get_clean(), true, 512, JSON_THROW_ON_ERROR),
    'unchanged' => $before === $files(), 'readOnly' => defined('FVPLUS_READ_ONLY_REQUEST') && FVPLUS_READ_ONLY_REQUEST], JSON_THROW_ON_ERROR);
`;

test('rule order endpoint requires trusted preview and guarded save while accepting only stored rule IDs', () => {
    const fixture = createBackupScheduleFixture();
    try {
        const request = (data, mode = 'normal') => JSON.parse(execFileSync('php', ['-r', endpointProgram, server, JSON.stringify(data), mode], {
            env: { ...fixture.env, FVPLUS_TEST_SECURITY_STATE_PATH: fixture.root + '/config/request-state.json' },
            encoding: 'utf8', timeout: 30000
        }));
        request({}, 'seed');
        const fields = { type: 'docker', action: 'preview_order', order: '["two","one"]' };
        assert.equal(request(fields, 'no-marker').status, 403);
        assert.equal(request(fields, 'wrong-token').status, 403);
        assert.ok(request({ ...fields, order: '{"0":"two","1":"one"}' }).status >= 400);
        const preview = request(fields);
        assert.equal(preview.status, 200);
        assert.equal(preview.readOnly, true);
        assert.equal(preview.unchanged, true);
        const { prefsRevision, orderDigest, maintenance } = preview.body.preview;
        assert.deepEqual(maintenance.map(entry => entry.flags), [['zero-matches'], ['zero-matches']]);
        const save = { ...fields, action: 'save_order', expectedRevision: prefsRevision, expectedRuleOrderDigest: orderDigest,
            rules: '[{"id":"two","effect":"include"}]' };
        for (const mode of ['normal', 'wrong-action', 'wrong-token', 'no-marker']) {
            const denied = request(save, mode);
            assert.equal(denied.status, ['normal', 'wrong-action'].includes(mode) ? 409 : 403);
            assert.equal(denied.unchanged, true);
        }
        for (const key of ['order', 'expectedRevision', 'expectedRuleOrderDigest']) {
            assert.equal(request({ ...save, [key]: undefined }, 'authorize').status, 400);
        }
        const saved = request(save, 'authorize');
        assert.equal(saved.status, 200);
        assert.equal(saved.readOnly, false);
        assert.equal(saved.body.configChanged, true);
        assert.equal(saved.body.metadata.prefsRevision, prefsRevision + 1);
        assert.deepEqual(saved.body.prefs.autoRules.map(rule => [rule.id, rule.effect]), [['two', 'exclude'], ['one', 'include']]);
        assert.equal(request(save, 'authorize').status, 409);
    } finally {
        fixture.close();
    }
});

for (const type of ['docker', 'vm']) {
    test(`${type} Rule Tester explains priorities and ownership, then saves only a reviewed order`, () => {
        const fixture = createBackupScheduleFixture();
        try {
            const result = JSON.parse(execFileSync('php', ['-r', fixtureProgram, server, type], {
                env: fixture.env, encoding: 'utf8', timeout: 30000
            }));
            const { base, draft } = result;
            assert.deepEqual(base.rows.map(row => row.change), ['new', 'move', 'unchanged', 'blocked', 'move', 'move', 'unmatched', 'unmatched']);
            const [added, move, same, blocked, overlap, legacy, , regex] = base.rows;
            assert.deepEqual(added.currentOwners, []);
            assert.deepEqual(move.currentOwners.map(owner => owner.folderId), ['old']);
            assert.deepEqual(move.proposedOwners.map(owner => owner.folderId), ['target']);
            assert.deepEqual(move.matches.map(match => match.index), [2, 3, 4]);
            assert.deepEqual(move.matches.map(match => match.reason), ['winner', 'lower-priority', 'lower-priority']);
            assert.deepEqual(move.effectiveOwners[1].ancestors.map(owner => owner.folderId), ['0', 'old']);
            assert.deepEqual(same.effectiveOwners[0].sources, ['manual', 'rule']);
            assert.deepEqual(blocked.proposedOwners, blocked.currentOwners);
            assert.deepEqual(blocked.matches.map(match => match.reason), ['excluded', 'lower-priority']);
            assert.deepEqual([added, move, same, blocked, overlap].map(row => row.conflict), [false, true, false, true, true]);
            assert.deepEqual(legacy.effectiveOwners.find(owner => owner.folderId === 'migrated').sources, ['legacy', 'manual']);
            for (const [name, owner] of Object.entries(result.owners)) {
                assert.deepEqual(owner.map(location => location.folderId), ['preferred'], name);
                const source = name === 'manual' ? 'manual' : (type === 'docker' && name !== 'rule' ? 'label' : 'rule');
                assert.deepEqual(owner[0].sources, ['legacy', source], name);
            }
            assert.equal(result.tieReadOnly, true);
            assert.deepEqual(result.storedOrder, ['first', 'preferred']);
            assert.equal(result.persisted, true);
            assert.deepEqual(regex.effectiveOwners.map(owner => owner.sources), type === 'docker' ? [['label'], ['regex']] : [['regex']]);
            assert.doesNotMatch(JSON.stringify(base), /private-value/);
            assert.deepEqual(base.maintenance.slice(0, 7).map(rule => rule.flags),
                [[], ['missing-target'], [], ['redundant'], ['redundant'], ['zero-matches'], ['disabled']]);
            assert.deepEqual(base.maintenance[4].shadowedBy, [2]);
            assert.equal(base.maintenance[4].duplicateOf, 3);
            assert.equal(base.maintenance[2].matchCount, 6);
            assert.equal(base.maintenance[2].winCount, 5);
            assert.deepEqual(base.maintenance[8].flags, ['disabled', 'missing-target']);
            assert.deepEqual(base.maintenance[9].flags, ['disabled', 'invalid-predicate']);
            assert.equal(base.ready, true);
            assert.deepEqual(draft.order, [...base.order].reverse());
            assert.deepEqual(draft.currentOrder, base.order);
            assert.equal(draft.rows[2].orderChanged, true);
            assert.equal(draft.rows[2].previous.ruleId, '0');
            assert.equal(draft.rows[2].matchedRule.id, 'same-target');
            assert.equal(draft.rows[3].previous.result, 'blocked');
            assert.deepEqual(draft.rows[3].previous.effectiveOwners, blocked.effectiveOwners);
            assert.equal(draft.rows[3].result, 'assigned');
            assert.equal(draft.rows[0].orderChanged, false);
            assert.equal(draft.ready, false);
            assert.deepEqual(draft.assignments, []);
            assert.equal(draft.digest, undefined);
            assert.equal(result.audit.length, 1);
            assert.deepEqual(Object.keys(result.audit[0].details).sort(),
                ['backupCreated', 'backupRequired', 'configChanged', 'patchFieldCount', 'ruleCount']);
            for (const key of ['readOnly', 'staleFolder', 'rollback', 'saved', 'replay', 'noop']) assert.equal(result[key], true, key);
        } finally {
            fixture.close();
        }
    });
}
