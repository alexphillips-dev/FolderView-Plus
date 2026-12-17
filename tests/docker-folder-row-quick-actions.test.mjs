import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const dockerScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js'),
    'utf8'
);
const dockerHiddenFoldersScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.hidden-folders.js'),
    'utf8'
);
const dockerPreviewActionsScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.preview-actions.js'),
    'utf8'
);
const dockerReconcileScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.reconcile.js'),
    'utf8'
);
const dockerRuntimeHierarchyScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.hierarchy.js'),
    'utf8'
);
const dockerCommandViewScript = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.command-view.js'),
    'utf8'
);
const dockerCss = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/docker.css'),
    'utf8'
);
const extractConstFunctionBlock = (source, functionName, nextFunctionName) => {
    const start = source.indexOf(`const ${functionName} =`);
    assert.notEqual(start, -1, `${functionName} should be defined`);
    const end = source.indexOf(`const ${nextFunctionName} =`, start + 1);
    assert.notEqual(end, -1, `${nextFunctionName} should follow ${functionName}`);
    return source.slice(start, end);
};
const dockerFolderHierarchyMoveBlock = extractConstFunctionBlock(
    dockerScript,
    'applyDockerFolderHierarchyMoveFromMenu',
    'moveDockerFolderUnderFromMenu'
);
const dockerFolderSameLevelMoveBlock = extractConstFunctionBlock(
    dockerScript,
    'moveDockerFolderFromMenu',
    'ensureDockerFolderUnlocked'
);

test('docker context menu keeps focus/pin/lock/hide quick actions at the top', () => {
    assert.match(dockerScript, /text:\s*focused[\s\S]*getDockerMenuLabel\('clear-focus-folder',\s*'Clear focus'\)/);
    assert.match(dockerScript, /text:\s*pinned[\s\S]*getDockerMenuLabel\('unpin-folder',\s*'Unpin folder'\)/);
    assert.match(dockerScript, /text:\s*locked[\s\S]*getDockerMenuLabel\('unlock-folder',\s*'Unlock folder'\)/);
    assert.match(dockerScript, /toggleDockerFolderFocus\(id\)/);
    assert.match(dockerScript, /toggleDockerFolderPin\(id\)/);
    assert.match(dockerScript, /toggleDockerFolderLock\(id\)/);
    assert.match(dockerHiddenFoldersScript, /translate\('docker\.folder\.hide',\s*'Hide folder'\)/);
    assert.match(dockerHiddenFoldersScript, /hiddenOwnerId \? restoreFolder\(hiddenOwnerId\) : hideFolder\(id\)/);
    assert.match(dockerScript, /minimumItems:\s*4/);
    assert.match(dockerScript, /maximumItems:\s*4/);
    assert.match(dockerHiddenFoldersScript, /svgIcon\(\$icon\.hasClass\('fa-eye-slash'\)/);
    assert.match(dockerScript, /queueDockerFolderContextQuickIcons\(/);
    assert.match(dockerScript, /createDockerContextMenuQuickStripAdapter/);
    assert.match(dockerScript, /dockerContextQuickStripAdapter/);
    assert.match(dockerScript, /iconClassCandidates:\s*\[[\s\S]*'fa-thumb-tack'[\s\S]*\]/);
    assert.match(dockerScript, /icon:\s*pinned \? 'fa-thumb-tack fvplus-docker-quick-active-icon' : 'fa-thumb-tack'/);
    assert.doesNotMatch(dockerScript, /icon:\s*pinned \? 'fa-star' : 'fa-star-o'/);
    assert.doesNotMatch(dockerScript, /fv-folder-row-actions/);
});

test('docker pin quick action updates visible folder order immediately', () => {
    assert.match(dockerScript, /const reorderVisibleDockerRootFolderBlocks = \(\) =>/);
    assert.match(dockerScript, /const syncDockerPinnedFolderUi = \(\) =>/);
    assert.match(dockerScript, /const toggleDockerFolderPin = async \(folderId,\s*requestedPinned = !isDockerFolderPinned\(folderId\)\) =>/);
    assert.match(dockerScript, /const optimisticPinned = requestedPinned === true[\s\S]*return dockerSafeUiActionRunner\.run\(`docker-pin:\$\{id\}`,\s*async \(intent\) =>/);
    assert.match(dockerScript, /toggleDockerFolderPin\(id,\s*!pinned\);/);
    assert.match(dockerScript, /queueIfBusy:\s*true,\s*onIntent:\s*\(\) => \{[\s\S]*applyDockerPinnedFolderIds\(optimisticPinned\);\s*syncDockerPinnedFolderUi\(\);/);
    assert.match(dockerScript, /if \(!intent\.isLatest\(\)\) \{\s*return;\s*\}/);
    assert.match(dockerScript, /const confirmedPinned = normalizeDockerPinnedFolderIdList\(response\?\.prefs\?\.pinnedFolderIds \|\| nextPinned\);[\s\S]*applyDockerPinnedFolderIds\(confirmedPinned\);\s*syncDockerPinnedFolderUi\(\);/s);
    assert.doesNotMatch(dockerScript, /applyDockerPinnedFolderIds\(confirmedPinned\);\s*syncDockerPinnedFolderUi\(\);\s*queueLoadlistRefresh\(/s);
    assert.match(dockerScript, /applyDockerPinnedFolderIds\(confirmed\?\.pinnedFolderIds \|\| previousPinned\);\s*syncDockerPinnedFolderUi\(\);/s);
});

test('docker pin quick action verifies server persistence before keeping optimistic state', () => {
    assert.match(dockerScript, /const assertDockerPrefsSaveResponse = \(response, fallbackMessage = 'Failed to save Docker preferences\.'\) => \{/);
    assert.match(dockerScript, /if \(!response \|\| response\.ok === false\) \{/);
    assert.match(dockerScript, /const fetchDockerPinnedFolderPrefs = async \(\) => \{/);
    assert.match(dockerScript, /\/plugins\/folderview\.plus\/server\/prefs\.php\?type=docker&_=\$\{Date\.now\(\)\}/);
    assert.match(dockerScript, /const queueDockerPinnedFolderServerReconcile = \(reason = 'post-render', delayMs = 120\) => \{/);
    assert.match(dockerScript, /const reconciledPrefs = applyDockerPinnedFolderPrefsOverride\(prefs \|\| \{\}\);[\s\S]*applyDockerPinnedFolderIds\(reconciledPrefs\.pinnedFolderIds\);[\s\S]*syncDockerPinnedFolderUi\(\);/);
    assert.match(dockerScript, /queueDockerPinnedFolderServerReconcile\('post-render', 160\);/);
    assert.match(dockerScript, /const confirmedPrefs = await fetchDockerPinnedFolderPrefs\(\);/);
    assert.match(dockerScript, /if \(!dockerPinnedFolderIdListsMatch\(confirmedPrefs\.pinnedFolderIds, nextPinnedIds\)\) \{/);
    assert.match(dockerScript, /throw new Error\('Docker pinned folders did not persist\.'\);/);
    assert.match(dockerScript, /rememberDockerPinnedFolderIdsOverride\(optimisticPinned\);/);
    assert.match(dockerScript, /const currentPrefs = await fetchDockerPinnedFolderPrefs\(\);/);
    assert.match(dockerScript, /broadcastDockerPinnedFolderChange\(\{[\s\S]*pinnedFolderIds:\s*confirmedPinned,[\s\S]*changedFolderId:\s*id,[\s\S]*pinned:\s*confirmedPinned\.includes\(id\)[\s\S]*\}\);/);
    assert.match(dockerScript, /folderTypePrefs = applyDockerPinnedFolderPrefsOverride\(normalizeDockerPrefsResponse\(prefsResponse\)\);/);
});

test('docker page listens for settings pin changes without a full reload', () => {
    assert.match(dockerScript, /const PINNED_FOLDER_CHANGE_STORAGE_KEY = 'fv\.folderviewplus\.pinnedFolders\.changed\.v1';/);
    assert.match(dockerScript, /const PINNED_FOLDER_CHANGE_EVENT = 'fvplus:pinned-folders-changed';/);
    assert.match(dockerScript, /const broadcastDockerPinnedFolderChange = \(payload = \{\}\) => \{/);
    assert.match(dockerScript, /localStorage\.setItem\(PINNED_FOLDER_CHANGE_STORAGE_KEY, JSON\.stringify\(eventPayload\)\);/);
    assert.match(dockerScript, /window\.dispatchEvent\(new CustomEvent\(PINNED_FOLDER_CHANGE_EVENT, \{ detail: eventPayload \}\)\);/);
    assert.match(dockerScript, /const applyDockerSettingsPinSyncPayload = \(payload\) => \{/);
    assert.match(dockerScript, /const bindDockerSettingsPinSyncListener = \(\) => \{/);
    assert.match(dockerScript, /window\.addEventListener\('storage', \(event\) => \{/);
    assert.match(dockerScript, /window\.addEventListener\(PINNED_FOLDER_CHANGE_EVENT, \(event\) => \{/);
    assert.match(dockerScript, /payload\.type !== 'docker'/);
    assert.match(dockerScript, /clearDockerPinnedFolderIdsOverride\(\);\s*applyDockerPinnedFolderIds\(payload\.pinnedFolderIds\);/s);
    assert.match(dockerScript, /applyDockerPinnedFolderIds\(payload\.pinnedFolderIds\);\s*syncDockerPinnedFolderUi\(\);/s);
});

test('docker pin state resolves from normalized prefs and runtime store', () => {
    assert.match(dockerScript, /const normalizeDockerPinnedFolderIdList = utils\.normalizeStringIdList;/);
    assert.match(dockerScript, /const isDockerFolderPinned = \(folderId\) => \{[\s\S]*const prefsPinned = normalizeDockerPinnedFolderIdList\(folderTypePrefs\?\.pinnedFolderIds\);[\s\S]*const runtimePinned = normalizeDockerPinnedFolderIdList\(dockerRuntimeStateStore\.get\('pinnedFolderIds', \[\]\)\);[\s\S]*return runtimePinned\.includes\(id\);[\s\S]*\};/);
    assert.match(dockerScript, /const normalizedPinnedIds = normalizeDockerPinnedFolderIdList\(nextPinnedIds\);[\s\S]*pinnedFolderIds:\s*normalizedPinnedIds[\s\S]*dockerRuntimeStateStore\.set\(\{\s*pinnedFolderIds:\s*normalizedPinnedIds\s*\}\);/);
});

test('docker pinned folder affordances use a pin icon instead of a star', () => {
    assert.match(dockerScript, /iconClassCandidates:\s*\[[\s\S]*'fa-thumb-tack'[\s\S]*\]/);
    assert.match(dockerScript, /text:\s*pinned[\s\S]*icon:\s*pinned \? 'fa-thumb-tack fvplus-docker-quick-active-icon' : 'fa-thumb-tack'/);
    assert.doesNotMatch(dockerScript, /fa-star-o/);
    assert.match(dockerScript, /const buildDockerFolderPinnedIndicatorHtml = \(\) => \{/);
    assert.match(dockerScript, /class="fv-folder-pin-indicator"[\s\S]*fa fa-thumb-tack/);
    assert.match(dockerScript, /const syncDockerFolderPinnedIndicator = \(\$row,\s*pinned\) => \{/);
    assert.match(dockerScript, /\$row\.toggleClass\('fv-folder-pinned', pinned\);\s*syncDockerFolderPinnedIndicator\(\$row,\s*pinned\);/);
    assert.match(dockerScript, /const pinnedIndicator = pinned \? buildDockerFolderPinnedIndicatorHtml\(\) : '';/);
    assert.match(dockerScript, /class="fv-folder-title-line"[\s\S]*\$\{pinnedIndicator\}/);
    assert.match(dockerCss, /\.fv-folder-title-line\s*\{/);
    assert.match(dockerCss, /\.fv-folder-pin-indicator\s*\{[\s\S]*rgba\(255,\s*202,\s*99,\s*0\.16\)/);
    assert.match(dockerCommandViewScript, /<i class="fa fa-thumb-tack"><\/i> pinned/);
});

test('docker folder menu can move folders within the current level', () => {
    assert.match(dockerScript, /const buildDockerFolderRuntimeOrderState = \(\) =>/);
    assert.match(dockerScript, /const persistDockerFolderManualOrder = async \(nextOrder\) =>/);
    assert.match(dockerScript, /const normalizeDockerManualFolderOrder = \(nextOrder,\s*folders = globalFolders,\s*prefs = folderTypePrefs\) =>/);
    assert.match(dockerScript, /const applyDockerFolderMenuOrderToDom = \(orderedIds\) =>/);
    assert.match(dockerScript, /const previousOrder = \$\('#docker_list > tr\.folder, #docker_view > tr\.folder'\)\.get\(\)\.map\(readFolderIdFromRow\);/);
    assert.match(dockerScript, /tbody\.append\(\.\.\.nextRows\);/);
    assert.match(dockerScript, /\$dockerList\.sortable\('refresh'\);/);
    assert.match(dockerScript, /const normalizedOrder = normalizeDockerManualFolderOrder\(nextOrder\);[\s\S]*manualOrder:\s*normalizedOrder/);
    assert.match(dockerScript, /const moveDockerFolderFromMenu = async \(folderId,\s*direction\) =>/);
    assert.match(dockerScript, /ensureDockerFolderUnlocked\(id,\s*moveDirection < 0 \? 'Move folder up' : 'Move folder down'\)/);
    assert.match(dockerScript, /const siblingIds = parentId[\s\S]*childrenById\[parentId\][\s\S]*fullOrder\.filter/);
    assert.match(dockerScript, /const sourceSubtreeIds = \[id,\s*\.\.\.collectDescendants\(id\)\];/);
    assert.match(dockerScript, /const nextOrder = normalizeDockerManualFolderOrder\(requestedOrder,\s*folders,\s*folderTypePrefs\);/);
    assert.match(dockerScript, /folderTypePrefs = utils\.normalizePrefs\(\{[\s\S]*sortMode:\s*'manual',[\s\S]*manualOrder:\s*nextOrder/);
    assert.match(dockerScript, /const previousPrefs = utils\.normalizePrefs\(folderTypePrefs \|\| \{\}\);/);
    assert.match(dockerScript, /const previousOrder = fullOrder\.slice\(\);/);
    assert.match(dockerScript, /applyDockerFolderMenuOrderToDom\(nextOrder\);[\s\S]*const response = await persistDockerFolderManualOrder\(nextOrder\);/);
    assert.match(dockerScript, /catch \(error\) \{[\s\S]*folderTypePrefs = previousPrefs;[\s\S]*applyDockerFolderMenuOrderToDom\(previousOrder\);[\s\S]*throw error;/);
    assert.doesNotMatch(dockerFolderSameLevelMoveBlock, /queueCreateFoldersRender\(\);/);
    assert.doesNotMatch(dockerFolderSameLevelMoveBlock, /folderReq = buildDockerFolderReq/);
    assert.match(dockerScript, /text:\s*'Move up'[\s\S]*moveDockerFolderFromMenu\(id,\s*-1\)/);
    assert.match(dockerScript, /text:\s*'Move down'[\s\S]*moveDockerFolderFromMenu\(id,\s*1\)/);
});

test('docker folder menu can move folders under another folder or back to root', () => {
    assert.match(dockerScript, /const persistDockerFolderHierarchyMove = async \(folderId,\s*parentId,\s*manualOrder\) =>/);
    assert.match(dockerScript, /\/plugins\/folderview\.plus\/server\/batch\.php/);
    assert.match(dockerScript, /const buildDockerFolderMoveTargetOptions = \(sourceId,\s*state\) =>/);
    assert.match(dockerScript, /const blocked = new Set\(\[safeSourceId,\s*\.\.\.descendants\]\);/);
    assert.match(dockerScript, /const applyDockerFolderHierarchyMoveFromMenu = async \(folderId,\s*nextParentId\) =>/);
    assert.match(dockerScript, /descendants\.includes\(parentId\)/);
    assert.match(dockerScript, /const nextFolder = \{[\s\S]*\.\.\.sourceFolder,[\s\S]*parentId[\s\S]*\};/);
    assert.match(dockerScript, /const nextOrder = normalizeDockerManualFolderOrder\(requestedOrder,\s*nextFolders,\s*folderTypePrefs\);/);
    assert.match(dockerFolderHierarchyMoveBlock, /await dockerPrefsCoordinator\?\.flush\('docker'\);/);
    assert.match(dockerFolderHierarchyMoveBlock, /await persistDockerFolderHierarchyMove\(id,\s*parentId,\s*nextOrder\)/);
    assert.doesNotMatch(dockerFolderHierarchyMoveBlock, /persistDockerFolderRecord|persistDockerFolderManualOrder/);
    assert.match(dockerFolderHierarchyMoveBlock, /dockerPrefsCoordinator\?\.getOptimisticPrefs\('docker'\) \|\| previousPrefs/);
    assert.doesNotMatch(dockerFolderHierarchyMoveBlock, /queueCreateFoldersRender\(\);/);
    assert.doesNotMatch(dockerFolderHierarchyMoveBlock, /folderReq = buildDockerFolderReq/);
    assert.match(dockerScript, /globalFolders = previousFolders;[\s\S]*applyDockerFolderMenuOrderToDom\(previousOrder\);/);
    assert.match(dockerScript, /const moveDockerFolderUnderFromMenu = \(folderId\) =>/);
    assert.match(dockerScript, /id="fv-docker-menu-move-target"/);
    assert.match(dockerScript, /text:\s*'Move under\.\.\.'[\s\S]*moveDockerFolderUnderFromMenu\(id\)/);
    assert.match(dockerScript, /text:\s*'Move to root'[\s\S]*applyDockerFolderHierarchyMoveFromMenu\(id,\s*''\)/);
});

test('docker hydration refreshes existing preview actions in place instead of reloading the list', () => {
    assert.match(dockerPreviewActionsScript, /const utils = deps\.utils && typeof deps\.utils === 'object' \? deps\.utils : \{\};/);
    assert.match(dockerScript, /dockerPreviewActionsModule\.createApi\(\{[\s\S]*utils,[\s\S]*escapeHtml:/);
    assert.match(dockerPreviewActionsScript, /const getDockerPreviewStatusMeta = \(entry = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /const clearDockerRuntimeStateClasses = \(\$elements\) =>/);
    assert.match(dockerPreviewActionsScript, /const syncDockerPreviewStateSurface = \(\$target,\s*statusMeta,\s*localizedLabel\) =>/);
    assert.match(dockerPreviewActionsScript, /const normalizePreviewStatusMode = \(value\) =>/);
    assert.match(dockerPreviewActionsScript, /\$outer\.attr\('data-fv-runtime-state', statusMeta\.key\);/);
    assert.match(dockerPreviewActionsScript, /\$appLink\.hasClass\('fv-preview-status-name'\)/);
    assert.match(dockerPreviewActionsScript, /const findDockerFolderMemberRow = \(id,\s*containerName\) =>/);
    assert.match(dockerPreviewActionsScript, /const syncDockerStorageRowStatus = \(\$row,\s*entry = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /\$row\.attr\('data-fv-runtime-state', statusMeta\.key\);/);
    assert.match(dockerPreviewActionsScript, /const resolveDockerPreviewStateTargets = \(\$target\) =>/);
    assert.match(dockerPreviewActionsScript, /const syncDockerPreviewStatus = \(\$target,\s*entry = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /syncDockerPreviewStateSurface\(\$target,\s*statusMeta,\s*localizedLabel\);/);
    assert.match(dockerPreviewActionsScript, /\$compactStatus\.attr\('title', localizedLabel\);/);
    assert.match(dockerPreviewActionsScript, /const dockerRuntimeIconClassList = 'fa-play fa-pause fa-square fa-refresh fa-spin';/);
    assert.match(dockerPreviewActionsScript, /removeClass\(`\$\{dockerRuntimeIconClassList\} \$\{dockerRuntimeStateClassList\}`\)/);
    assert.match(dockerPreviewActionsScript, /\$stateLabel\.text\(` \$\{localizedLabel\}`\);/);
    assert.match(dockerPreviewActionsScript, /if \(previewStatusMode === 'symbol'\) \{[\s\S]*\$outer\.find\('\.fv-preview-icon-status'\)\.removeClass\('fv-preview-status-hidden'\);[\s\S]*\} else \{[\s\S]*\$outer\.find\('\.fv-preview-icon-status'\)\.remove\(\);/);
    assert.match(dockerPreviewActionsScript, /const resolveDockerMemberUpdateState = \(entry = \{\},\s*options = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /const buildDockerMemberUpdateColumnHtml = \(entry = \{\},\s*options = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /const syncDockerStorageRowUpdateColumn = \(\$row,\s*entry = \{\}\) =>/);
    assert.match(dockerPreviewActionsScript, /const syncDockerFolderMemberRows = \(id,\s*runtimeContainers,\s*changedNames = null\) => \{[\s\S]*syncDockerStorageRowStatus\(\$row,\s*entry\);[\s\S]*syncDockerStorageRowUpdateColumn\(\$row,\s*entry\);/s);
    assert.match(dockerPreviewActionsScript, /const syncDockerLeafFolderPreviewActions = \(id,\s*folder,\s*runtimeContainers,\s*changedNames = null, syncMembers = true\) =>/);
    assert.match(dockerPreviewActionsScript, /syncDockerFolderMemberRows\(id,\s*runtimeContainers,\s*changedSet\);/);
    assert.match(dockerPreviewActionsScript, /syncDockerPreviewStatus\(\$target,\s*entry\);/);
    assert.match(dockerPreviewActionsScript, /\$preview\.find\('\[id\^="folder-preview-"\]'\)\.each\(\(_,\s*node\) => \{\s*jq\(node\)\.data\('fvTooltipLazyBuilt', false\);/s);
    assert.match(dockerScript, /const syncDockerFolderMemberRows = \(id,\s*runtimeContainers,\s*changedNames = null\) => \{[\s\S]*previewActionsApi\.syncDockerFolderMemberRows\(id,\s*runtimeContainers,\s*changedNames\);/s);
    assert.match(dockerScript, /const syncDockerLeafFolderPreviewActions = \(id,\s*folder,\s*runtimeContainers,\s*changedNames = null\) => \{[\s\S]*previewActionsApi\.syncDockerLeafFolderPreviewActions\(id,\s*folder,\s*runtimeContainers,\s*changedNames, false\);/s);
    assert.match(dockerScript, /syncDockerLeafFolderPreviewActions\(id,\s*folder,\s*runtimeContainers,\s*changedSet\);/);
    assert.match(dockerScript, /const normalizePreviewStatusMode = \(value\) =>/);
    assert.match(dockerScript, /const shouldShowOnlyIconStatus = previewMode === 2 && previewStatusMode === 'symbol';/);
    assert.match(dockerScript, /fv-preview-icon-status/);
    assert.match(dockerScript, /const \$existingIconStatus = \$previewElementTarget\.children\('\.fv-preview-icon-status'\);/);
    assert.match(dockerScript, /previewStatusMode !== 'symbol' && \$existingIconStatus\.length/);
    assert.match(dockerCss, /\.folder-preview \.fv-preview-icon-status\s*\{/);
    assert.match(dockerScript, /const queueDockerDeferredRuntimeInfoHydration = \(generation,\s*fullInfoSource = null\) => \{[\s\S]*?syncDockerVisibleFoldersFromRuntimeCache\(\);[\s\S]*?\.catch\(\(\) => \{[\s\S]*?markDockerRuntimeLayoutPhase\('full-info-failed'/);
    assert.doesNotMatch(dockerScript, /const queueDockerDeferredRuntimeInfoHydration = \(generation,\s*fullInfoSource = null\) => \{[\s\S]*?const previousWebuiSignature/);
});

test('docker incremental lifecycle sync removes pending spinner classes from every settled status icon', () => {
    const iconNormalizationCalls = dockerPreviewActionsScript.match(/\.removeClass\(dockerRuntimeIconClassList\)/g) || [];
    assert.equal(iconNormalizationCalls.length, 3);
    assert.match(
        dockerPreviewActionsScript,
        /const dockerRuntimeIconClassList = 'fa-play fa-pause fa-square fa-refresh fa-spin';/
    );
    assert.match(
        dockerPreviewActionsScript,
        /const syncDockerStorageRowStatus = \(\$row,\s*entry = \{\}\) => \{[\s\S]*?\.removeClass\(dockerRuntimeIconClassList\)[\s\S]*?\.addClass\(`fa \$\{statusMeta\.icon\}/
    );
    assert.match(
        dockerPreviewActionsScript,
        /const syncDockerPreviewStatus = \(\$target,\s*entry = \{\}\) => \{[\s\S]*?\.removeClass\(`\$\{dockerRuntimeIconClassList\} \$\{dockerRuntimeStateClassList\}`\)[\s\S]*?\.addClass\(`fa \$\{statusMeta\.icon\}/
    );
});

test('docker lifecycle reconciliation restores expanded preview action icons from canonical state', () => {
    assert.match(
        dockerPreviewActionsScript,
        /const dockerPreviewActionIconClassList = 'fa-globe fa-terminal fa-bars fa-refresh fa-spin fa-spinner fa-circle-o-notch';/
    );
    assert.match(
        dockerPreviewActionsScript,
        /const normalizeDockerPreviewActionIcon = \(\$slot, expectedIconClass\) => \{[\s\S]*?\.removeClass\(dockerPreviewActionIconClassList\)[\s\S]*?\.addClass\(`fa \$\{expectedIconClass\}`\)/
    );
    assert.match(dockerPreviewActionsScript, /normalizeDockerPreviewActionIcon\(\$slot, 'fa-globe'\);/);
    assert.match(dockerPreviewActionsScript, /normalizeDockerPreviewActionIcon\(\$slot, 'fa-terminal'\);/);
    assert.match(dockerPreviewActionsScript, /normalizeDockerPreviewActionIcon\(\$slot, 'fa-bars'\);/);
    assert.match(dockerReconcileScript, /const defaultLifecycleStateSnapshot = \(request = \{\}\) => \{/);
    assert.match(dockerReconcileScript, /const defaultLifecycleStateSettled = \(request = \{\}\) => \{/);
    assert.match(dockerReconcileScript, /const defaultFinalizeLifecycleSurface = \(request = \{\}, outcome = \{\}\) => \{[\s\S]*?syncDockerVisibleFoldersFromRuntimeCache\(name \? new Set\(\[name\]\) : null\);/);
    assert.match(dockerScript, /getDockerRuntimeInfoEntries: \(\) => Object\.values\(dockerRuntimeInfoByName \|\| \{\}\),/);
    assert.match(dockerScript, /syncDockerVisibleFoldersFromRuntimeCache: \(changedNames = null\) => syncDockerVisibleFoldersFromRuntimeCache\(changedNames\),/);
    assert.match(dockerReconcileScript, /remainingBusyPreviewActionIconCount:/);
    assert.match(dockerScript, /\.attr\('data-fv-container-id', String\(ctid \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerScript, /\.attr\('data-fv-container-name', String\(previewEntry\?\.name \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerReconcileScript, /const markDockerLifecycleSurfacePending = \(request = \{\}\) =>/);
    assert.match(dockerReconcileScript, /const clearDockerLifecycleSurfacePending = \(request = \{\}\) =>/);
    assert.match(dockerReconcileScript, /const restartWarmupPending = action === 'restart'/);
    assert.match(dockerPreviewActionsScript, /\.attr\('data-fv-container-id', String\(options\.ctid \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerPreviewActionsScript, /\.attr\('data-fv-container-name', String\(options\.containerName \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerScript, /context: folder\.settings\.context, ctid, containerName: previewEntry\?\.name, autostart/);
    assert.match(dockerScript, /\$sourceRow\.find\('td\.ct-name > span\.outer > span\.hand'\)\.last\(\)\s*\.clone\(\)[\s\S]*?\.attr\('data-fv-container-id', String\(ctid \|\| ''\)\.trim\(\)\)[\s\S]*?\.attr\('data-fv-container-name', String\(previewEntry\?\.name \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerScript, /lstSpan\.children\('span\.inner:last'\)[\s\S]*?\.attr\('data-fv-container-id', String\(ctid \|\| ''\)\.trim\(\)\)[\s\S]*?\.attr\('data-fv-container-name', String\(previewEntry\?\.name \|\| ''\)\.trim\(\)\)/);
    assert.match(dockerCss, /\.folder-preview i\.fv-preview-lifecycle-pending\s*\{[^}]*var\(--fvplus-folder-status-started,\s*var\(--fvplus-status-started\)\)/);
    assert.match(dockerCss, /data-fv-lifecycle-action="restart"[^}]*fv-preview-lifecycle-pending[\s\S]*?var\(--fvplus-folder-status-started,\s*var\(--fvplus-status-started\)\)/);
    assert.match(dockerCss, /data-fv-lifecycle-action="pause"[^}]*fv-preview-lifecycle-pending\s*\{[^}]*var\(--fvplus-folder-status-paused,\s*var\(--fvplus-status-paused\)\)/);
    assert.match(dockerCss, /data-fv-lifecycle-action="stop"[^}]*fv-preview-lifecycle-pending\s*\{[^}]*var\(--fvplus-folder-status-stopped,\s*var\(--fvplus-status-stopped\)\)/);
});

test('docker incremental lifecycle sync refreshes initialized preview menus from canonical runtime state', () => {
    assert.match(dockerScript, /const refreshDockerPreviewTooltipContent = \(changedNames = null\) =>/);
    assert.match(dockerScript, /const runtimeEntry = getDockerRuntimeContainerInfo\(name\);/);
    assert.match(dockerScript, /const instance = \$trigger\.tooltipster\('instance'\);/);
    assert.match(dockerScript, /const \$next = buildDockerTooltipContent\(runtimeEntry\);/);
    assert.match(dockerScript, /if \(\$open\.length\) \{[\s\S]*?syncNativeSwitch[\s\S]*?\} else \{\s*instance\.content\(\$next\);/);
    assert.match(dockerScript, /refreshDockerPreviewTooltipContent\(changedSet\);/);
});

test('docker hydration refresh updates collapsed folder update columns from runtime cache', () => {
    assert.match(dockerScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{/);
    assert.match(dockerScript, /renderFolderUpdateColumn\(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild\);/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{/);
    assert.match(dockerRuntimeHierarchyScript, /const resolveFolderUpdateColumnState = \(managerTypes,\s*upToDate,\s*managed,\s*options = \{\}\) => \{/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*const state = resolveFolderUpdateColumnState\(managerTypes,\s*upToDate,\s*managed,\s*\{ needsRebuild \}\);/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*updateFolder\('\$\{id\}'\);/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*forceUpdateFolder\('\$\{id\}'\);/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*jq\.i18n\('update-ready'\)/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*jq\.i18n\('up-to-date'\)/);
    assert.match(dockerRuntimeHierarchyScript, /const renderFolderUpdateColumn = \(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild = false\) => \{[\s\S]*state\.showAdvanced \? ' fv-advanced-visible' : ''/);
    assert.match(dockerScript, /const renderDockerFolder = \(folder,\s*id,\s*positionInMainOrder,\s*liveOrderArray,\s*containersInfo,\s*foldersDone,\s*matchCacheEntry = null,\s*depthLevel = 0\) => \{[\s\S]*renderFolderUpdateColumn\(id,\s*\$\(`tr\[class~="folder-id-\$\{id\}"\] > td\.updatecolumn`\),\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild\);/);
    assert.match(dockerScript, /const updateFolderRowStatusFromContainers = \(id,\s*folder,\s*runtimeContainers\) => \{[\s\S]*hierarchyApi\.updateFolderRowStatusFromContainers\(id,\s*folder,\s*runtimeContainers\);/);
    assert.match(dockerRuntimeHierarchyScript, /const updateFolderRowStatusFromContainers = \(id,\s*folder,\s*runtimeContainers\) => \{[\s\S]*const \$updateColumn = \$folderRow\.children\('td\.updatecolumn'\);/);
    assert.match(dockerRuntimeHierarchyScript, /const updateFolderRowStatusFromContainers = \(id,\s*folder,\s*runtimeContainers\) => \{[\s\S]*if \(\$updateColumn\.length && folder\?\.settings\?\.update_column !== true\) \{/);
    assert.match(dockerRuntimeHierarchyScript, /const updateFolderRowStatusFromContainers = \(id,\s*folder,\s*runtimeContainers\) => \{[\s\S]*renderFolderUpdateColumn\(id,\s*\$updateColumn,\s*managerTypes,\s*upToDate,\s*managed,\s*needsRebuild\);/);
});

test('docker runtime exposes and applies focus\/lock state guards', () => {
    assert.match(dockerScript, /DOCKER_LOCKED_STATE_KEY/);
    assert.match(dockerScript, /applyDockerFocusedFolderState/);
    assert.match(dockerScript, /ensureDockerFolderUnlocked/);
    assert.match(dockerScript, /Folder locked/);
});

test('docker context menu quick-action strip styles remain defined', () => {
    assert.match(dockerCss, /\.fvplus-docker-context-menu > li\.fvplus-docker-quick-item/);
    assert.match(dockerCss, /\.fvplus-docker-quick-item :is\(a, \.context-menu-item\)/);
});

test('docker context menus clamp main and nested menus inside the viewport', () => {
    assert.match(dockerScript, /const DOCKER_CONTEXT_MENU_SELECTORS = \[/);
    assert.match(dockerScript, /const DOCKER_CONTEXT_VIEWPORT_MARGIN = 10;/);
    assert.match(dockerScript, /const positionDockerContextElementInsideViewport = \(element\) =>/);
    assert.match(dockerScript, /rect\.bottom > viewportHeight - margin/);
    assert.match(dockerScript, /rect\.right > viewportWidth - margin/);
    assert.match(dockerScript, /Number\.parseFloat\(style\.top\)/);
    assert.match(dockerScript, /Number\.parseFloat\(style\.left\)/);
    assert.match(dockerScript, /const adjustDockerContextSubmenuViewportPlacement = \(listItem\) =>/);
    assert.match(dockerScript, /listItem\.classList\.add\('fvplus-context-submenu-open-up'\);/);
    assert.match(dockerScript, /listItem\.classList\.add\('fvplus-context-submenu-open-left'\);/);
    assert.match(dockerScript, /document\.addEventListener\('mouseover',\s*handlePotentialSubmenu,\s*true\);/);
    assert.match(dockerScript, /queueDockerContextViewportGuard\(\);/);
    assert.match(dockerCss, /\.fvplus-docker-context-menu li\.fvplus-context-submenu-open-up > ul/);
    assert.match(dockerCss, /\.fvplus-docker-context-menu li\.fvplus-context-submenu-open-left > ul/);
});
