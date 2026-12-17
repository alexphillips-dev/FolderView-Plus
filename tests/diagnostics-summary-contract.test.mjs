import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const libDiagnosticsPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.diagnostics.php'
);

const phpSingleQuote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const buildSummaryHarnessPhp = (fixture) => `<?php
const FVPLUS_DIAGNOSTICS_DEFAULT_PRIVACY = 'sanitized';
const FVPLUS_DIAGNOSTICS_HISTORY_MAX = 80;
const FVPLUS_DIAGNOSTICS_SCHEMA_VERSION = 7;
const FVPLUS_API_ERROR_LOG = '';

require_once ${phpSingleQuote(libDiagnosticsPath)};

$fixture = json_decode(<<<'JSON'
${JSON.stringify(fixture)}
JSON, true, flags: JSON_THROW_ON_ERROR);

echo json_encode(diagnosticsBuildOverviewSummary(
    $fixture['typesData'],
    $fixture['customIcons'] ?? [],
    $fixture['update'] ?? [],
    $fixture['runtimeIntegrity'] ?? [],
    $fixture['securityAudit'] ?? [],
    $fixture['runtimeConnectivity'] ?? []
), JSON_UNESCAPED_SLASHES);
`;

const runOverviewSummary = (fixture) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-diagnostics-summary-'));
    const harnessPath = path.join(tempDir, 'summary.php');
    fs.writeFileSync(harnessPath, buildSummaryHarnessPhp(fixture), 'utf8');
    try {
        return JSON.parse(execFileSync('php', [harnessPath], {
            cwd: repoRoot,
            encoding: 'utf8',
            timeout: 120000
        }));
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
};

const buildIntegrityChecks = (overrides = {}) => ({
    issuesCount: 0,
    duplicateFolderNames: { count: 0, examples: [] },
    orphanedMembers: { count: 0, folders: [] },
    invalidFolderRegex: { count: 0, folderIds: [] },
    invalidFolderIconPaths: { count: 0, folderIds: [] },
    invalidAutoRules: { count: 0, rules: [] },
    missingManualOrderIds: { count: 0, ids: [] },
    missingPinnedFolderIds: { count: 0, ids: [] },
    missingHiddenFolderIds: { count: 0, ids: [] },
    duplicateAssignments: {
        explicit: { count: 0, examples: [] },
        regex: { count: 0, examples: [] },
        effective: { count: 0, examples: [] }
    },
    pathHealth: { issues: [] },
    ...overrides
});

const buildTypesData = (dockerIntegrity, vmIntegrity = buildIntegrityChecks()) => ({
    docker: {
        folderCount: 2,
        ruleCount: 2,
        backupCount: 10,
        integrityChecks: dockerIntegrity
    },
    vm: {
        folderCount: 1,
        ruleCount: 0,
        backupCount: 5,
        integrityChecks: vmIntegrity
    }
});

test('diagnostics and support export stay usable when both saved Docker preference copies are damaged', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-diagnostics-recovery-'));
    const config = path.join(root, 'config');
    const source = path.join(root, 'source');
    fs.mkdirSync(config);
    fs.mkdirSync(source);
    const harnessPath = path.join(root, 'report.php');
    const lib = path.join(path.dirname(libDiagnosticsPath), 'lib.php');
    fs.writeFileSync(harnessPath, `<?php
error_reporting(E_ALL);
set_error_handler(static function ($severity, $message) {
    if ((error_reporting() & $severity) !== 0) throw new ErrorException($message);
});
require_once ${phpSingleQuote(lib)};
writeFolderMapAndManualOrder('docker', ['d1' => ['name' => 'Fixture-private-Docker-folder']]);
writeFolderMapAndManualOrder('vm', ['v1' => ['name' => 'Fixture-private-VM-folder']]);
createBackupSnapshot('docker', 'Fixture-private-backup-reason');
$path = getTypePrefsPath('docker');
file_put_contents($path, '{Fixture-private-damaged-primary');
file_put_contents(getLastGoodJsonPath($path), '{Fixture-private-damaged-mirror');
$report = getDiagnosticsSnapshot('sanitized');
$bundle = getSupportBundleV3Snapshot('sanitized');
echo json_encode([
    'report' => $report, 'bundle' => $bundle,
    'saved' => [file_get_contents($path), file_get_contents(getLastGoodJsonPath($path))]
], JSON_THROW_ON_ERROR);
`, 'utf8');
    try {
        const { report, bundle, saved } = JSON.parse(execFileSync('php', ['-d', 'allow_url_fopen=0', harnessPath], {
            encoding: 'utf8',
            maxBuffer: 4 * 1024 * 1024,
            timeout: 30000,
            env: {
                ...process.env,
                FVPLUS_TEST_CONFIG_DIR: config,
                FVPLUS_TEST_SOURCE_DIR: source,
                FVPLUS_TEST_STORAGE_DIR: root,
                FVPLUS_TEST_SECURITY_STATE_PATH: path.join(root, 'security/state.json'),
                FVPLUS_TEST_DOCKER_AUTOSTART_FILE: path.join(root, 'autostart')
            }
        }));
        assert.equal(report.types.docker.configurationAvailable, false);
        assert.equal(report.types.docker.backupCount, 1);
        assert.equal(report.types.docker.stateSnapshot, undefined);
        assert.equal(report.types.vm.folderCount, 1);
        assert.equal(report.summary.cards.find(card => card.key === 'backup_readiness').states.docker.state, 'unknown');
        assert.equal(report.customIcons.referencesAvailable, false);
        assert.equal(bundle.pluginState.docker.configurationAvailable, false);
        assert.deepEqual(bundle.pluginState.docker.counts, { backups: 1 });
        assert.equal(bundle.runtimeState.docker.runtimeSnapshotAvailable, false);
        assert.equal(report.types.vm.stateSnapshot.available, false);
        assert.equal(bundle.runtimeState.vm.configurationAvailable, true);
        assert.equal(bundle.runtimeState.vm.runtimeSnapshotAvailable, false);
        assert.equal(bundle.runtimeState.vm.entitySummary, undefined);
        assert.doesNotMatch(JSON.stringify([report, bundle]), /Fixture-private-/);
        assert.deepEqual(saved, ['{Fixture-private-damaged-primary', '{Fixture-private-damaged-mirror']);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test('backup and runtime cards distinguish missing, overdue, disabled, and unverified states', () => {
    const typesData = buildTypesData(buildIntegrityChecks());
    typesData.docker.backupSchedule = { enabled: true, intervalHours: 24 };
    typesData.docker.lastBackup = { createdAt: '2020-01-01T00:00:00Z', count: 2, size: 100 };
    typesData.vm.lastBackup = null;
    const summary = runOverviewSummary({ typesData, runtimeConnectivity: { docker: 'unavailable', vm: 'disabled' } });
    const backup = summary.cards.find((card) => card.key === 'backup_readiness');
    const runtime = summary.cards.find((card) => card.key === 'runtime_connectivity');
    assert.equal(backup.status, 'warning');
    assert.equal(backup.states.docker.state, 'overdue');
    assert.equal(backup.states.vm.state, 'missing');
    assert.equal(runtime.status, 'warning');
    assert.deepEqual(runtime.states, { docker: 'unavailable', vm: 'disabled' });
    assert.equal(summary.warningCount >= 2, true);
    assert.doesNotMatch(JSON.stringify([backup, runtime]), /\/boot|token|password|exception/i);

    typesData.docker.folderCount = 0;
    typesData.vm.folderCount = 0;
    const neutral = runOverviewSummary({ typesData, update: { ok: true, updateAvailable: false }, runtimeConnectivity: { docker: 'disabled', vm: 'unknown' } });
    assert.equal(neutral.cards.find((card) => card.key === 'backup_readiness').status, 'info');
    assert.equal(neutral.cards.find((card) => card.key === 'runtime_connectivity').status, 'info');
    assert.equal(neutral.status, 'info');

    typesData.docker.folderCount = 2;
    typesData.docker.lastBackup = { createdAt: new Date().toISOString(), count: 2, size: 100 };
    typesData.vm.folderCount = 1;
    typesData.vm.lastBackup = { createdAt: new Date().toISOString(), count: null, size: 100 };
    const mixed = runOverviewSummary({ typesData, runtimeConnectivity: { docker: 'ready', vm: 'ready' } });
    assert.equal(mixed.cards.find((card) => card.key === 'backup_readiness').states.docker.state, 'ready');
    assert.equal(mixed.cards.find((card) => card.key === 'backup_readiness').states.vm.state, 'invalid');
    typesData.vm.lastBackup.count = 0;
    const emptySnapshot = runOverviewSummary({ typesData, runtimeConnectivity: { docker: 'ready', vm: 'disabled' } });
    assert.equal(emptySnapshot.cards.find((card) => card.key === 'backup_readiness').states.vm.state, 'invalid');
    assert.equal(emptySnapshot.cards.find((card) => card.key === 'runtime_connectivity').status, 'info');
    assert.equal(emptySnapshot.cards.find((card) => card.key === 'runtime_connectivity').headline, 'Review Docker and VM runtime status.');
});

test('diagnostics summary names orphaned Docker members instead of generic counts', () => {
    const summary = runOverviewSummary({
        typesData: buildTypesData(
            buildIntegrityChecks({
                issuesCount: 1,
                orphanedMembers: {
                    count: 1,
                    folders: [{ folderId: 'docker-root', count: 1, items: ['GitLab Runner'] }]
                }
            })
        ),
        customIcons: { issues: [], orphanedIconCount: 0, fileCount: 0 },
        update: { ok: true, updateAvailable: false, currentVersion: '2026.04.06.00' }
    });

    const dockerCard = summary.cards.find((card) => card.key === 'docker');
    assert.ok(dockerCard, 'docker summary card is missing');
    assert.equal(dockerCard.headline, '1 issue(s) need attention.');
    assert.equal(dockerCard.detail, '1 orphaned member reference found in 1 folder.');
    assert.equal(dockerCard.count, 1);
});

test('diagnostics summary still surfaces concrete path issues first', () => {
    const summary = runOverviewSummary({
        typesData: buildTypesData(
            buildIntegrityChecks({
                issuesCount: 1,
                pathHealth: {
                    issues: ['Missing /boot/config/plugins/folderview.plus/docker.folder.json']
                }
            })
        ),
        customIcons: { issues: [], orphanedIconCount: 0, fileCount: 0 },
        update: { ok: true, updateAvailable: false, currentVersion: '2026.04.06.00' }
    });

    const dockerCard = summary.cards.find((card) => card.key === 'docker');
    assert.ok(dockerCard, 'docker summary card is missing');
    assert.equal(dockerCard.detail, 'Missing /boot/config/plugins/folderview.plus/docker.folder.json');
});

test('diagnostics summary identifies stale hidden-folder preferences', () => {
    const summary = runOverviewSummary({
        typesData: buildTypesData(buildIntegrityChecks({
            issuesCount: 1,
            missingHiddenFolderIds: { count: 1, ids: ['removed-folder'] }
        }))
    });
    const dockerCard = summary.cards.find((card) => card.key === 'docker');
    assert.equal(dockerCard?.detail, '1 hidden folder id no longer matches an existing folder.');
});

test('standalone runtime or audit failures count as issues in the exported headline', () => {
    const typesData = buildTypesData(buildIntegrityChecks());
    typesData.docker.folderCount = 0;
    typesData.vm.folderCount = 0;
    const base = { typesData, update: { ok: true }, runtimeConnectivity: { docker: 'ready', vm: 'ready' } };
    const runtimeIntegrity = { status: 'critical', reason: 'Installed runtime integrity verification failed.' };
    const securityAudit = { status: 'critical', chainValid: false };
    for (const [findings, count] of [[{ runtimeIntegrity }, 1], [{ securityAudit }, 1], [{ runtimeIntegrity, securityAudit }, 2]]) {
        const summary = runOverviewSummary({ ...base, ...findings });
        assert.equal(summary.status, 'error');
        assert.equal(summary.totalIssues, count);
        assert.equal(summary.headline, `Detected ${count} issue(s) that may affect FolderView Plus.`);
        assert.equal(summary.cards.find(card => card.key === 'storage')?.count, count);
    }
});

test('folder-only regex and icon errors do not recommend rewriting preferences', () => {
    const diagnostics = buildIntegrityChecks({
        issuesCount: 2,
        invalidFolderRegex: { count: 1, folderIds: ['fixture-root'] },
        invalidFolderIconPaths: { count: 1, folderIds: ['fixture-root'] }
    });
    const folderIssues = runOverviewSummary({ typesData: buildTypesData(diagnostics) });
    assert.equal(folderIssues.totalIssues, 2);
    assert.ok(folderIssues.recommendedActions.every(action => action.action !== 'normalize_prefs'));

    diagnostics.issuesCount += 1;
    diagnostics.missingHiddenFolderIds = { count: 1, ids: ['removed-folder'] };
    const mixedIssues = runOverviewSummary({ typesData: buildTypesData(diagnostics) });
    assert.ok(mixedIssues.recommendedActions.some(action => action.action === 'normalize_prefs'));
});
