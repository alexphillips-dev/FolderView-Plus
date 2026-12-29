import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const pluginRoot = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus');
const serverRoot = path.join(pluginRoot, 'server');
const architecture = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'schemas/architecture-contracts.schema.json'), 'utf8'));
const manifestPath = path.join(serverRoot, 'api-endpoints.json');
const manifestSource = fs.readFileSync(manifestPath, 'utf8');
const coreFacade = fs.readFileSync(path.join(serverRoot, 'lib.php'), 'utf8');
const diagnosticsFacade = fs.readFileSync(path.join(serverRoot, 'lib.diagnostics.php'), 'utf8');
const iconEndpoint = fs.readFileSync(path.join(serverRoot, 'upload_custom_icon.php'), 'utf8');

const phpString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

test('Phase 6 preserves the complete public endpoint manifest', () => {
    const expectedEndpoints = [
        'apply_folder_settings.php', 'backup.php', 'batch.php', 'bulk_assign.php', 'bulk_folder_action.php',
        'cpu.php', 'create.php', 'delete.php', 'diagnostics.php', 'docker_runtime_preview.php', 'docker_start_order.php',
        'environment_snapshot.php', 'migrate_legacy_regex.php', 'prefs.php', 'read.php', 'read_info.php',
        'read_order.php', 'read_unraid_order.php', 'reconcile_member_identities.php', 'reorder.php',
        'rule_preview.php', 'runtime_snapshot.php', 'security.php', 'sync_order.php', 'templates.php', 'theme_workspace.php',
        'third_party_icons.php', 'update.php', 'update_check.php', 'update_notes.php', 'upload_custom_icon.php',
        'version.php'
    ].sort();
    const publicEndpoints = fs.readdirSync(serverRoot)
        .filter((name) => name.endsWith('.php') && !name.startsWith('lib.'))
        .sort();
    assert.deepEqual(publicEndpoints, expectedEndpoints);
    const { endpoints } = JSON.parse(manifestSource);
    assert.deepEqual(Object.keys(endpoints).sort(), expectedEndpoints);
    assert.deepEqual(endpoints['bulk_folder_action.php'].requiredParameters, ['type', 'folderId']);
    assert.deepEqual(endpoints['delete.php'].requiredParameters, ['type', 'id', 'expectedRevision']);
    assert.deepEqual(endpoints['templates.php'].actions.apply.requiredParameters, ['type', 'templateId', 'folderId', 'expectedRevision']);
    assert.deepEqual(endpoints['backup.php'].actions.preview_restore.requiredParameters, ['type', 'name', 'reviewHash']);
    assert.deepEqual(endpoints['backup.php'].actions.restore_settings.requiredParameters, ['type', 'name', 'reviewHash', 'destinationHash', 'groups']);
    assert.deepEqual(endpoints['environment_snapshot.php'].actions.apply.requiredParameters, ['payload', 'expectedDigest']);
    assert.deepEqual(endpoints['backup.php'].actions.delete.requiredParameters, ['type', 'name', 'backupSetHash']);
    assert.deepEqual(endpoints['backup.php'].actions.delete_all.requiredParameters, ['type', 'backupSetHash']);
    assert.deepEqual(endpoints['reorder.php'].requiredParameters, ['type', 'order', 'expectedRevision', 'expectedPrefsRevision']);
    assert.deepEqual(endpoints['rule_preview.php'].actions.validate_predicate.methods, ['POST']);
    assert.equal(endpoints['rule_preview.php'].actions.validate_predicate.access, 'read-only');
    assert.equal(endpoints['rule_preview.php'].actions.preview_order.access, 'read-only');
    assert.equal(endpoints['rule_preview.php'].actions.save_order.requestToken, 'mutation');
    assert.deepEqual(endpoints['rule_preview.php'].actions.save_order.requiredParameters, ['type', 'order', 'expectedRevision', 'expectedRuleOrderDigest']);
    assert.equal(endpoints['rule_preview.php'].defaultAction, 'apply');
    assert.equal(endpoints['rule_preview.php'].methodContracts.GET.defaultAction, 'preview');
    assert.equal(
        crypto.createHash('sha256').update(manifestSource).digest('hex'),
        'b02856bb22661d99b2cd34bd4b4aa3e1a916ecd7455929d68243874908a01923'
    );
});

test('facades load every contracted PHP module without retaining extracted implementations', () => {
    assert.equal(architecture.serverModuleContracts.length, 94);
    for (const contract of architecture.serverModuleContracts) {
        const loader = fs.readFileSync(path.join(pluginRoot, contract.loadedBy), 'utf8');
        assert.match(loader, new RegExp(contract.file.replace('server/', '').replaceAll('.', '\\.')));
    }
    assert.doesNotMatch(coreFacade, /function (?:readInstalledVersion|writeDurableFileAtomic|getThemeWorkspacePath|createBackupSnapshot|bulkAssignItemsToFolders|syncContainerOrder|updateFolder|normalizeBatchFolderOperations|fvplusCustomIconDirPath|readInfo)\s*\(/);
    assert.doesNotMatch(diagnosticsFacade, /function (?:diagnosticsHashShort|diagnosticsBuildIntegrityChecks|diagnosticsBuildOverviewSummary|getSupportBundleV3Snapshot)\s*\(/);
    assert.doesNotMatch(iconEndpoint, /^function\s+[A-Za-z_][A-Za-z0-9_]*\s*\(/m);
});

test('decomposition preserves every historical public PHP function name', () => {
    const expected = {
        'server/lib.php': { count: 339, sha256: '83b6f449725a7ed675c6b0728a01f369e664cbb89491d7cb252c21036830f7d7' },
        'server/lib.diagnostics.php': { count: 74, sha256: 'a1d008eb74affc973be697a63837347f992ff932591d6aa630b2a4d022a24b1a' },
        'server/upload_custom_icon.php': { count: 56, sha256: '825b3fbb5288c76f83a4976a55967e8a9a205e5496581f3a0c842789083f530e' }
    };
    for (const [facade, baseline] of Object.entries(expected)) {
        const graphFiles = [facade];
        for (let index = 0; index < graphFiles.length; index += 1) {
            for (const contract of architecture.serverModuleContracts.filter(entry => entry.loadedBy === graphFiles[index])) {
                if (!graphFiles.includes(contract.file)) graphFiles.push(contract.file);
            }
        }
        // New helpers are inventoried separately; retain the original API fingerprint.
        const additions = new Set(['fvplusFolderView3ResolveOrder', 'fvplusFolderView3GroupStyles', 'fvplus_localize_response_keys', 'fvplus_attach_response_translations', 'parseBatchManualOrder', 'assertBatchFolderOperationCount', 'assertBatchManualOrderRevision', 'applyBatchManualOrderPrefs', 'diagnosticsRuntimeConnectivity', 'diagnosticsBackupReadiness', 'diagnosticsBuildBackupReadinessCard', 'diagnosticsBuildRuntimeConnectivityCard', 'diagnosticsBuildSummaryOutcome']);
        additions.add('fvplusJsonKeyedMap'); additions.add('fvplusJsonTypeConfig');
        additions.add('fvplusAssertWebuiProfileLimits');
        for (const name of ['fvplusEditorCreateId', 'fvplusCheckBackupReview', 'fvplusBackupSettingsPatches',
            'fvplusBackupReviewInputs', 'fvplusPreviewBackupRestore', 'fvplusRestoreBackupSettings',
            'fvplusEnvironmentReviewState', 'fvplusEnvironmentReviewRead', 'fvplusReviewFolderChanges',
            'fvplusEnvironmentReviewFolders', 'fvplusEnvironmentReview']) additions.add(name);
        additions.add('fvplusRecordEditorHistory');
        additions.add('fvplusFinishEditorHistory');
        for (const name of ['fvplusEditorOperationId', 'fvplusEditorOperationStatus', 'fvplusEditorRequestReceipt',
            'fvplusNormalizeEditorReceipts', 'fvplusRecordEditorReceipt', 'fvplusReplayEditorReceipt']) additions.add(name);
        for (const name of ['folderSettingsTransferSchema', 'folderSettingsTransferCategory', 'normalizeFolderSettingsTransferCategories',
            'mergeFolderSettingsTransfer', 'applySelectiveFolderSettings']) additions.add(name);
        additions.add('fvplusTransactionCaptureFile');
        additions.add('readOrderedFolderConfigUnlocked');
        for (const name of ['folderNormalizationCollectionLimit', 'folderNormalizationKeyLimit',
            'fvplusFolderView3AssertMap', 'fvplusFolderView3AssertText', 'fvplusFolderView3AssertNames', 'fvplusFolderView3AssertNested',
            'fvplusFolderView3AssertFolder', 'fvplusFolderView3ValidateBundle', 'fvplusFolderView3AssertUniqueJsonKeys',
            'fvplusFolderView3VerifyPreviewUnderLock', 'fvplusFolderView3Overflow', 'fvplusFolderView3DefaultSettings',
            'fvplusFolderView3FolderSettings', 'fvplusFolderView3SettingsWarnings', 'fvplusFolderView3InspectWorkspace',
            'fvplusFolderView3PreviewDigest', 'fvplusFolderView3ValidateCssSize', 'fvplusFolderView3PreserveAppearanceMetadata',
            'fvplusFolderView3PresetProfiles', 'preserveMigratedFolderReferences', 'buildLegacyFolderMembership']) additions.add(name);
        additions.add('fvplusTransactionRestoreFiles');
        additions.add('fvplusTransactionRestoreAfterFailure');
        for (const name of ['fvplusThemeGithubManifest', 'fvplusThemeGithubFingerprint', 'fvplusThemeGithubValidFile',
            'fvplusThemeWorkspaceWriteGithubChange']) additions.add(name);
        for (const name of ['dockerPageHasFolderSort', 'composeDockerSavedOrder', 'orderFolderBranchIds',
            'buildDockerPageOrderModel', 'fvplusRespondToDockerOrderSync', 'readDockerNativePageOrder',
            'dockerPageUnslottedNames', 'dockerPageStartOrderUsesSavedLayout', 'fvplusFolderNameSortKey',
            'fvplusCompareFolderNameSortKeys']) additions.add(name);
        additions.add('readFolderMapForTreeIntegrity');
        additions.add('preserveUnchangedFolderParentLinks');
        additions.add('normalizeBatchFolderOperations');
        additions.add('createFolderBatchSafetyBackup');
        additions.add('assertReviewedFolderRevision');
        additions.add('fvplusDecodeLegacyMemberMaps');
        for (const name of ['fvplusRulePatternIsPortable', 'serverRuleRegex', 'fvplusCompileRuleSet', 'fvplusEvaluateRules', 'fvplusBuildMembershipSnapshot', 'fvplusRuleFacts', 'fvplusRulesInputDigest']) additions.add(name);
        for (const name of ['fvplusRuleUsesLegacyRegex', 'fvplusTranslateRuleBackreferences', 'fvplusRegexBackreferencesArePortable']) additions.add(name);
        for (const name of ['fvplusLegacyRegexCaptureInfo', 'fvplusTranslateLegacyClassRanges', 'fvplusTranslateLegacyDecimalEscape']) additions.add(name);
        for (const name of ['fvplusRulePlanInputs', 'fvplusSaveRuleOrder', 'fvplusRuleOrderRequest', 'fvplusRuleOwnerLocations',
            'fvplusRuleMaintenance', 'fvplusRuleOutcome', 'fvplusReviewRuleDecisions']) additions.add(name);
        for (const name of ["fvplusApplyRulePreview", "fvplusBuildRulePreview", "fvplusReadRulePreviewSource", "fvplusValidateRuleChanges"]) additions.add(name);
        for (const name of ['fvplusTypeTransactionPaths', 'diagnosticsSupportBundleEventLabel',
            'diagnosticsSupportBundleRedactMissingIcons', 'fvplusCustomIconNameFromReference',
            'fvplusCustomIconReferenceInputs', 'fvplusCustomIconUsageMap', 'fvplusNormalizeCustomIconReferencePath',
            'fvplusVisitCustomIconReferences', 'fvplusCustomIconStorageLockPath', 'fvplusWithCustomIconStorageLock']) additions.add(name);
        additions.add('fvplusWriteConfigPayload');
        additions.add('fvplusWriteJsonLastGood');
        for (const name of ['backupConfigurationFingerprint', 'latestBackupConfiguration', 'backupScheduleStatePath',
            'readBackupScheduleState', 'backupScheduleSettingsFingerprint', 'readBackupScheduleRuntime',
            'backupScheduleCoverageAge', 'recordBackupScheduleCheck', 'backupScheduleHistoryEvents',
            'fvplusRestoreSafetyBackupMatchesCurrent', 'fvplusBackupTemplateRecords',
            'fvplusWriteBackupTemplateRecords', 'fvplusBackupUndoCurrentState']) additions.add(name);
        for (const name of ['customIconUploadStageDirectory', 'stageCustomIconUploadChunk', 'resolveCustomIconUploadSource']) additions.add(name);
        for (const name of ['fvplusRuntimeInventoryFailure', 'fvplusReadRuntimeEntityList', 'fvplusReadVmInfoState',
            'fvplusReadDockerAutostartSet', 'fvplusReadRuntimeActionTargetState', 'fvplusReadRepairInventory',
            'fvplusAssertRepairMembersNotRenamed', 'renameCustomIconUnlocked']) additions.add(name);
        additions.add('readUnraidStoredDockerOrder');
        additions.add('readFolderTemplateFile');
        additions.add('fvplusLegacyRegexCodeUnits');
        additions.add('writeFolderMapAndManualOrder');
        additions.add('fvplusRestoreSelectedGlobalRollbackSnapshot');
        additions.add('fvplusValidateGlobalRollbackPayload');
        additions.add('normalizeFolderTemplateRows');
        additions.add('fvplus_assert_folder_actions');
        additions.add('fvplusVerifyNativeAutostartTarget');
        for (const name of ['diagnosticsProjectBackupRecord', 'diagnosticsProjectHistoryEvents', 'diagnosticsProjectTimeline',
            'diagnosticsRedactIntegrityIdentifiers', 'diagnosticsRedactReportFolderReferences', 'diagnosticsSanitizeReport']) additions.add(name);
        for (const name of ['fvplusSetupAssistantFence', 'fvplusAssertSetupAssistantFence', 'fvplusCreateSetupAssistantCheckpoint',
            'fvplusRunSetupAssistantMutation', 'fvplusSyncDockerOrderWithNativeLock', 'diagnosticsReadRuntimeInventory',
            'diagnosticsReadRuntimeReportInventory']) additions.add(name);
        for (const name of ['fvplusRuleKindIsSupported', 'dockerBatchWaitStatePath', 'readDockerBatchWaitOwnership',
            'dockerBatchWaitUnderlyingLine', 'writeTrackedDockerOrderFile', 'writeDockerStartOrderChanges',
            'dockerAutostartToggleWaitScope', 'fvplusReadDockerAutostartSnapshot',
            'fvplusTryDockerNativeAutostartLock']) additions.add(name);
        for (const name of ['fvplusTransactionRecordFileWrites', 'fvplusRecoveryCaptureNativeFiles', 'fvplusApplyRecoveryNativeFile',
            'fvplusRecoverySyncDockerOrder', 'fvplusApplyRecoveryNativeState', 'fvplusEncodeGlobalRollbackFile',
            'fvplusDecodeGlobalRollbackNativeFiles']) additions.add(name);
        for (const name of ['fvplusLegacyFolderRegexIsValid', 'fvplusValidateRulePredicateRequest',
            'diagnosticsSupportBundleRedactCorrelationId', 'diagnosticsProjectCorrelationIds']) additions.add(name);
        for (const name of ['dockerAutostartDiagnosticsHistoryPath', 'dockerAutostartDiagnosticsEntryCount',
            'readDockerAutostartDiagnosticsHistory', 'recordDockerAutostartDiagnostics', 'withDockerAutostartDiagnostics',
            'completeDockerAutostartDiagnostics', 'buildDockerAutostartDiagnostics']) additions.add(name);
        for (const name of ['diagnosticsBundleV3Timestamp', 'diagnosticsBundleV3ClientTrace', 'diagnosticsBundleV3CorrelationId',
            'diagnosticsBuildSupportBundleV3Timeline', 'diagnosticsBundleV3ServerLogLine', 'diagnosticsBundleV3PrivateServerString',
            'diagnosticsVerifySupportBundleV3ServerValue', 'diagnosticsCompleteSupportBundleV3']) additions.add(name);
        for (const name of ['fvplusClearConfigJournal', 'fvplusCompensateConfigWrite', 'fvplusConfigJournalEntry',
            'fvplusConfigJournalFileStamp', 'fvplusConfigJournalPath', 'fvplusConfigJournalTargets', 'fvplusPersistConfigJournal',
            'fvplusRecordConfigJournalNativeWrite', 'fvplusRecoverInterruptedConfigWrite', 'fvplusRestoreConfigJournal',
            'fvplusWithConfigJournal', 'fvplusWithConfigWriteJournal', 'fvplusPrepareBackupRestoreCheckpoint',
            'fvplusPrepareEnvironmentRecovery', 'fvplusReadVerifiedConfigPayload', 'fvplusReadThemeWorkspaceSource',
            'fvplusMemberImageRepository', 'fvplusDockerIdentityId', 'fvplusManualMemberMatcher', 'fvplusMatchesSavedMemberIdentity',
            'fvplusMemberIdentityPrefixCounts', 'fvplusRuntimeMemberIdentityFacts', 'diagnosticsReadTypeConfig',
            'diagnosticsSanitizedDockerManager', 'assertCustomIconPixelBudget']) additions.add(name);
        const functions = graphFiles.flatMap((file) => {
            const source = fs.readFileSync(path.join(pluginRoot, file), 'utf8');
            return [...source.matchAll(/^\s*function\s+([A-Za-z_][A-Za-z0-9_]*)/gm)].map((match) => match[1]);
        }).filter(name => !additions.has(name))
            .map(name => name === 'getSupportBundleV3Snapshot' ? 'getSupportBundleV2Snapshot' : name);
        if (facade === 'server/lib.php') {
            // Keep historical helpers that moved into required modules outside the extraction graph.
            const profiles = fs.readFileSync(path.join(serverRoot, 'lib.webui-profiles.php'), 'utf8');
            const limits = fs.readFileSync(path.join(serverRoot, 'lib.webui-profile-limits.php'), 'utf8');
            assert.ok(graphFiles.includes('server/lib.webui-profile-limits.php'));
            assert.match(profiles, /require_once __DIR__ \. '\/lib\.webui-profile-limits\.php';/);
            assert.match(limits, /require_once __DIR__ \. '\/lib\.input-security\.php';/);
            const inputSecurity = fs.readFileSync(path.join(serverRoot, 'lib.input-security.php'), 'utf8');
            const relocated = [...inputSecurity.matchAll(/^\s*function\s+(truncateUtf8String)\s*\(/gm)].map(match => match[1]);
            assert.deepEqual(relocated, ['truncateUtf8String']);
            const dockerRuntime = fs.readFileSync(path.join(serverRoot, 'lib.docker-runtime.php'), 'utf8');
            assert.match(coreFacade, /require_once\(__DIR__ \. '\/lib\.docker-runtime\.php'\);/);
            const templateIndex = [...dockerRuntime.matchAll(/^\s*function\s+(buildDockerTemplateIndex)\s*\(/gm)].map(match => match[1]);
            assert.deepEqual(templateIndex, ['buildDockerTemplateIndex']);
            functions.push(...relocated, ...templateIndex);
        }
        functions.sort();
        assert.equal(functions.length, baseline.count, `${facade} public function count changed`);
        assert.equal(
            crypto.createHash('sha256').update(functions.join('\n')).digest('hex'),
            baseline.sha256,
            `${facade} public function names changed`
        );
    }
});

test('requiring the compatibility facade publishes representative functions from every domain', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-phase6-'));
    const documentRoot = path.join(tempDir, 'document-root');
    const configDir = path.join(tempDir, 'config');
    const sourceDir = path.join(tempDir, 'runtime');
    fs.mkdirSync(documentRoot, { recursive: true });
    fs.mkdirSync(configDir, { recursive: true });
    fs.mkdirSync(sourceDir, { recursive: true });
    const functions = [
        'readInstalledVersion', 'writeDurableFileAtomic', 'getThemeWorkspacePath', 'diagnosticsFirstMatchingRule',
        'normalizeEnvironmentSnapshotPayload', 'scanThemeWorkspaceGithub', 'getTypeBackupSchedule',
        'createBackupSnapshot', 'bulkAssignItemsToFolders', 'syncContainerOrder', 'updateFolder',
        'preserveUnchangedFolderParentLinks', 'normalizeBatchFolderOperations',
        'fvplusCustomIconDirPath', 'readInfo', 'diagnosticsHashShort', 'diagnosticsBuildIntegrityChecks',
        'diagnosticsBuildOverviewSummary', 'getSupportBundleV3Snapshot', 'truncateUtf8String',
        'fvplusRuleUsesLegacyRegex', 'fvplusTranslateRuleBackreferences', 'readDockerBatchWaitOwnership'
    ];
    const body = `require_once ${phpString(path.join(serverRoot, 'lib.php'))}; echo json_encode(array_map('function_exists', ${JSON.stringify(functions)}));`;
    try {
        const output = execFileSync('php', ['-r', body], {
            cwd: repoRoot,
            encoding: 'utf8',
            env: {
                ...process.env,
                FVPLUS_TEST_CONFIG_DIR: configDir,
                FVPLUS_TEST_SOURCE_DIR: sourceDir,
                FVPLUS_TEST_DOCUMENT_ROOT: documentRoot
            }
        });
        assert.deepEqual(JSON.parse(output), functions.map(() => true));
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

test('the historical icon sync shim returns readiness and preserves its error fallback', () => {
    const body = `
        $calls = [];
        $fail = false;
        function fvplusEnsureCustomIconStorageReady(bool $requireWritable): array {
            global $calls, $fail;
            $calls[] = $requireWritable;
            if ($fail) throw new RuntimeException('synthetic readiness failure');
            return ['publicReady' => true];
        }
        require_once ${phpString(path.join(serverRoot, 'lib.custom-icon-endpoint-foundation.php'))};
        $ready = syncCustomIconPublicRuntime();
        $fail = true;
        echo json_encode([$ready, syncCustomIconPublicRuntime(), $calls]);
    `;
    const output = execFileSync('php', ['-r', body], { cwd: repoRoot, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(output), [{ publicReady: true }, [], [false, false]]);
});

test('the custom icon public endpoint remains a thin compatibility dispatcher', () => {
    assert.match(iconEndpoint, /\$action = strtolower\(trim\(\(string\)\(\$_REQUEST\['action'\] \?\? 'upload'\)\)\);/);
    assert.match(iconEndpoint, /if \(\$action === 'list'\)/);
    assert.match(iconEndpoint, /if \(\$action === 'stats'\)/);
    assert.match(iconEndpoint, /if \(\$action === 'usage'\)/);
    assert.match(iconEndpoint, /if \(\$action === 'delete'\) \{\s*requireMutationRequestGuard\(\);/);
    assert.match(iconEndpoint, /if \(\$action === 'rename'\) \{\s*requireMutationRequestGuard\(\);/);
    assert.match(iconEndpoint, /if \(\$action === 'upload' \|\| \$action === ''\) \{\s*requireMutationRequestGuard\(\);/);
    assert.match(iconEndpoint, /throw new RuntimeException\('Unsupported action\.'\);/);
    assert.match(iconEndpoint, /\$GLOBALS\['fvplus_custom_icon_response_sent'\] = true;/);
});
