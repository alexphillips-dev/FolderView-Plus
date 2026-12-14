// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./folderviewplus.membership.js').runtimeMemberModel);
        return;
    }
    root.FolderViewPlusDockerRuntimeInfo = factory(root.FolderViewPlusFoundationModules?.runtimeMemberModel);
    root.FolderViewPlusDockerRuntimeInfoModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(memberModel) {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);
    const projectSnapshotOrder = ({ snapshotToken, revisions, order, unraidOrder, nativeSavedOrder }) => ({
        snapshotToken, revisions, order, unraidOrder, nativeSavedOrder
    });

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || win?.document || (typeof document !== 'undefined' ? document : null);
        const jq = deps.$ || win?.jQuery || win?.$;
        const getDockerRuntimeInfoMap = typeof deps.getDockerRuntimeInfoMap === 'function' ? deps.getDockerRuntimeInfoMap : (() => ({}));
        const setDockerRuntimeInfoMap = typeof deps.setDockerRuntimeInfoMap === 'function' ? deps.setDockerRuntimeInfoMap : (() => {});
        const syncDockerVisibleFoldersFromRuntimeCache = typeof deps.syncDockerVisibleFoldersFromRuntimeCache === 'function'
            ? deps.syncDockerVisibleFoldersFromRuntimeCache
            : (() => {});
        const isHostUpdateSyncSuspended = typeof deps.isHostUpdateSyncSuspended === 'function'
            ? deps.isHostUpdateSyncSuspended
            : (() => false);
        const resolvePreferredWebuiValue = typeof deps.resolvePreferredWebuiValue === 'function'
            ? deps.resolvePreferredWebuiValue
            : ((...candidates) => {
                for (const candidate of candidates) {
                    const raw = String(candidate || '').trim();
                    if (raw) {
                        return raw;
                    }
                }
                return '';
            });
        const getFolderLabelValue = typeof deps.getFolderLabelValue === 'function' ? deps.getFolderLabelValue : (() => '');
        const folderLabelKeys = Array.isArray(deps.folderLabelKeys) ? deps.folderLabelKeys : [];
        const getGlobalFolders = typeof deps.getGlobalFolders === 'function' ? deps.getGlobalFolders : (() => ({}));
        const getFolderDescendants = typeof deps.getFolderDescendants === 'function' ? deps.getFolderDescendants : (() => []);
        const folderHasChildren = typeof deps.folderHasChildren === 'function' ? deps.folderHasChildren : (() => false);
        const readSnapshotOrderKeys = (snapshot) => ({
            native: Array.isArray(snapshot?.nativeSavedOrder) ? JSON.stringify(snapshot.nativeSavedOrder.map(String)) : null,
            // Config snapshots omit live inventory and can interpret a container
            // named like a folder slot differently from rendered snapshots.
            rendered: snapshot?.mode === 'config' ? null : (deps.buildRuntimeOrderKey?.(snapshot) ?? null)
        });
        let renderedOrderKeys = readSnapshotOrderKeys(null);
        const rememberRenderedSnapshotOrder = (snapshot) => { renderedOrderKeys = readSnapshotOrderKeys(snapshot); };
        const snapshotOrdersMatch = (snapshot) => {
            const next = readSnapshotOrderKeys(snapshot);
            return ['native', 'rendered'].every((key) => renderedOrderKeys[key] === null
                || next[key] === null || renderedOrderKeys[key] === next[key]);
        };
        let hostIdentityMap = null, hostIdentityIndex = null;
        const getHostIdentityIndex = (map = getDockerRuntimeInfoMap()) => {
            if (map !== hostIdentityMap) {
                hostIdentityMap = map; hostIdentityIndex = deps.grouping?.buildIdentityIndex(map) || null;
            }
            return hostIdentityIndex;
        };
        const resolveHostIdentity = (token) =>
            getHostIdentityIndex()?.resolve(token) || (Object.hasOwn(getDockerRuntimeInfoMap(), token) ? token : '');
        const resolveDockerHostRowName = (row, inventory = getDockerRuntimeInfoMap()) => {
            const index = getHostIdentityIndex(inventory);
            if (index && deps.grouping?.resolveRowName) return deps.grouping.resolveRowName(row, index);
            const name = String(row.dataset?.name || '').trim();
            return Object.hasOwn(inventory, name) ? name : '';
        };
        let nativeRowsMap = null, nativeRowsIndex = null;
        const getDockerNativeRowIndex = () => {
            const map = getDockerRuntimeInfoMap();
            if (map !== nativeRowsMap || !nativeRowsIndex) {
                nativeRowsMap = map;
                nativeRowsIndex = deps.grouping?.createNativeRowIndex?.({ document: doc, containersInfo: map }) || null;
            }
            return nativeRowsIndex;
        };
        let membershipSnapshot = null;
        const setMembershipSnapshot = (snapshot) => { membershipSnapshot = snapshot || null; };
        const membershipInputsChanged = (infoByName) => Boolean(membershipSnapshot && deps.utils
            && deps.utils.getMembershipSignature({ ...membershipSnapshot.configuration, names: membershipSnapshot.names, infoByName }) !== membershipSnapshot.signature);
        let lastScopedRuntime = null, scopedFacts = new Map(), scopedPrefixes = new Map();
        const readEffectiveFolderNames = (folder) => {
            const runtime = getDockerRuntimeInfoMap();
            let names;
            if (Array.isArray(folder.containers)) {
                const id = Object.keys(getGlobalFolders()).find(key => getGlobalFolders()[key] === folder);
                names = membershipSnapshot?.byFolder[id]?.liveMembers ?? (deps.readEffectiveFolderNames
                    ? deps.readEffectiveFolderNames(folder) : memberModel.getLiveManualNames('docker', folder, runtime));
            } else names = readFolderContainerNames(folder.containers);
            if (!membershipSnapshot?.factsByName) return names;
            if (runtime !== lastScopedRuntime) {
                lastScopedRuntime = runtime;
                scopedFacts = new Map(Object.entries(runtime).map(([name, entry]) => [name, memberModel.runtimeMemberIdentityFacts('docker', entry)]));
                scopedPrefixes = memberModel.memberIdentityPrefixCounts(scopedFacts.values());
            }
            // A state refresh can arrive before its native rows and folder render.
            return names.filter((name) => {
                if (!scopedFacts.has(name)) return false;
                const before = membershipSnapshot.factsByName[name]?.identity?.containerId;
                const now = scopedFacts.get(name).containerId;
                return (!before && !now) || memberModel.matchesDockerIdentityId(before, now, scopedPrefixes);
            });
        };
        const defer = typeof win?.setTimeout === 'function'
            ? win.setTimeout.bind(win)
            : ((handler, delay) => setTimeout(handler, delay));

        let dockerHostUpdateCellObserver = null;
        let dockerHostUpdateRowObserver = null;
        let dockerHostUpdateRowObserverRoot = null;
        let dockerHostUpdateSyncTimer = null;
        const dockerHostUpdateObservedCells = typeof WeakSet === 'function' ? new WeakSet() : null;
        const dockerHostUpdatePendingNames = new Set();

        const isDockerRuntimeInfoEntryFull = (entry) => !!(
            entry
            && typeof entry === 'object'
            && entry.info
            && typeof entry.info === 'object'
            && entry.info.State
            && typeof entry.info.State === 'object'
        );

        const buildDockerRuntimeInfoFallbackLabels = (entry = {}, previousEntry = null) => {
            const source = entry && typeof entry === 'object' ? entry : {};
            const previous = previousEntry && typeof previousEntry === 'object' ? previousEntry : null;
            const labels = source.Labels && typeof source.Labels === 'object'
                ? { ...source.Labels }
                : { ...((previous?.Labels && typeof previous.Labels === 'object') ? previous.Labels : {}) };
            const folderLabel = String(source.folderLabel || '').trim();
            if (folderLabel && !getFolderLabelValue(labels) && folderLabelKeys.length > 0) {
                labels[folderLabelKeys[0]] = folderLabel;
            }
            return labels;
        };

        const readDockerHostRowUpdateEvidence = (name, inventory = getDockerRuntimeInfoMap()) => {
            const safeName = String(name || '').trim();
            if (!safeName || !doc) {
                return null;
            }
            const entry = inventory[safeName] || {};
            const id = String(entry.shortId || entry.id || entry.info?.Id || '').split(':').pop().slice(0, 12);
            const directIds = id ? [id, safeName] : [safeName];
            const row = directIds.map(value => doc.getElementById(`ct-${value}`))
                .find(candidate => candidate && resolveDockerHostRowName(candidate, inventory) === safeName)
                || Array.from(doc.querySelectorAll?.('#docker_list tr[id^="ct-"], #docker_view tr[id^="ct-"]') || [])
                    .find(candidate => resolveDockerHostRowName(candidate, inventory) === safeName);
            if (!(row instanceof HTMLElement)) {
                return null;
            }
            const updateCell = row.querySelector('td.updatecolumn');
            if (!(updateCell instanceof HTMLElement)) {
                return null;
            }
            const normalizedText = String(updateCell.textContent || '').trim().toLowerCase();
            const i18nText = (key, fallback = '') => {
                if (typeof jq?.i18n === 'function') {
                    return String(jq.i18n(key) || '').trim().toLowerCase();
                }
                return String(fallback || '').trim().toLowerCase();
            };
            const hasToken = (...tokens) => tokens.some((token) => token && normalizedText.includes(String(token).trim().toLowerCase()));
            if (updateCell.querySelector('.fa-recycle')) return 'rebuild';
            if (updateCell.querySelector('.fa-flash')) {
                return false;
            }
            if (updateCell.querySelector('.fa-check')) {
                return true;
            }
            if (hasToken(i18nText('update-ready', 'update ready'), i18nText('apply-update', 'apply update'), 'update ready', 'apply update')) {
                return false;
            }
            if (hasToken(i18nText('up-to-date', 'up-to-date'), i18nText('force-update', 'force update'), 'up-to-date', 'force update')) {
                return true;
            }
            return null;
        };

        const readDockerHostRowUpdatedState = (name) => {
            const evidence = readDockerHostRowUpdateEvidence(name);
            return typeof evidence === 'boolean' ? evidence : null;
        };

        const getDockerHostRowContainerName = (value) => {
            if (!value) {
                return '';
            }
            if (typeof value === 'string') {
                const raw = value.trim();
                const token = raw.startsWith('ct-') ? raw.slice(3).trim() : raw;
                if (raw.startsWith('ct-')) {
                    const resolvedId = getHostIdentityIndex()?.resolveId?.(token);
                    if (resolvedId !== undefined) return resolvedId || '';
                }
                return resolveHostIdentity(token) || token;
            }
            const node = value instanceof Node ? value : null;
            if (!node) {
                return '';
            }
            const parentElement = node instanceof Element ? node : node.parentElement;
            const row = parentElement && typeof parentElement.closest === 'function'
                ? parentElement.closest('tr[id^="ct-"]')
                : null;
            if (!(row instanceof HTMLElement)) {
                return '';
            }
            return resolveDockerHostRowName(row);
        };

        const getDockerWindowRuntimeEntry = (name) => {
            const safeName = String(name || '').trim();
            if (!safeName || !Array.isArray(win?.docker)) {
                return null;
            }
            return win.docker.find((entry) => String(entry?.info?.Name || '').trim() === safeName) || null;
        };

        const applyDockerRuntimeEntryUpdatedState = (name, updated) => {
            const safeName = resolveHostIdentity(String(name || '').trim()) || String(name || '').trim();
            const rebuild = updated === 'rebuild';
            if (!safeName || (!rebuild && typeof updated !== 'boolean')) {
                return false;
            }
            const runtimeInfoMap = getDockerRuntimeInfoMap();
            const previousEntry = (
                runtimeInfoMap[safeName]
                && typeof runtimeInfoMap[safeName] === 'object'
                ? runtimeInfoMap[safeName]
                : null
            ) || getDockerWindowRuntimeEntry(safeName);
            if (!previousEntry) return false;
            const previousState = previousEntry?.info?.State && typeof previousEntry.info.State === 'object'
                ? previousEntry.info.State
                : {};
            const previousManager = String(previousState.manager || '').trim();
            if (previousManager && previousManager !== 'dockerman') {
                return false;
            }
            const nextManager = previousManager || 'dockerman';
            if (previousEntry.isRebuildReady === true && !rebuild && previousEntry.isRebuildReadyFromHost !== true) return false;
            const updateStatus = rebuild ? null : updated;
            const nextRebuild = rebuild || (previousEntry.isRebuildReadyFromHost === true ? false : previousEntry.isRebuildReady);
            const rebuildFromHost = rebuild;
            if (previousState.Updated === updateStatus && previousManager === nextManager
                && nextRebuild === previousEntry.isRebuildReady && rebuildFromHost === previousEntry.isRebuildReadyFromHost) {
                return false;
            }
            const nextRuntimeInfoMap = {
                ...runtimeInfoMap,
                [safeName]: {
                    ...(previousEntry && typeof previousEntry === 'object' ? previousEntry : {}),
                    isRebuildReady: nextRebuild,
                    isRebuildReadyFromHost: rebuildFromHost,
                    info: {
                        ...((previousEntry?.info && typeof previousEntry.info === 'object') ? previousEntry.info : {}),
                        Name: safeName,
                        Config: {
                            ...((previousEntry?.info?.Config && typeof previousEntry.info.Config === 'object') ? previousEntry.info.Config : {})
                        },
                        State: {
                            ...previousState,
                            manager: nextManager,
                            Updated: updateStatus
                        }
                    },
                    Labels: (previousEntry?.Labels && typeof previousEntry.Labels === 'object') ? previousEntry.Labels : {},
                    Mounts: Array.isArray(previousEntry?.Mounts) ? previousEntry.Mounts : []
                }
            };
            setDockerRuntimeInfoMap(nextRuntimeInfoMap);
            if (hostIdentityMap === runtimeInfoMap && Object.prototype.hasOwnProperty.call(runtimeInfoMap, safeName)) hostIdentityMap = nextRuntimeInfoMap;
            if (nativeRowsMap === runtimeInfoMap) nativeRowsMap = nextRuntimeInfoMap;
            const windowEntry = getDockerWindowRuntimeEntry(safeName);
            if (windowEntry?.info?.State && typeof windowEntry.info.State === 'object') {
                windowEntry.info.State.manager = String(windowEntry.info.State.manager || nextManager).trim() || nextManager;
                windowEntry.info.State.Updated = updateStatus;
                windowEntry.isRebuildReady = nextRebuild;
                windowEntry.isRebuildReadyFromHost = rebuildFromHost;
            }
            return true;
        };

        const syncDockerHostRowUpdateStatesFromDom = (names = []) => {
            if (!doc) {
                return false;
            }
            if (isHostUpdateSyncSuspended()) {
                return false;
            }
            const requestedNames = Array.isArray(names)
                ? names.map((entry) => String(entry || '').trim()).filter((entry) => entry !== '')
                : [];
            const targetNames = requestedNames.length > 0
                ? Array.from(new Set(requestedNames))
                : Array.from(doc.querySelectorAll('#docker_list tr[id^="ct-"], #docker_view tr[id^="ct-"]'))
                    .map((row) => getDockerHostRowContainerName(row))
                    .filter((entry) => entry !== '');
            let changed = false;
            targetNames.forEach((entry) => {
                const updated = readDockerHostRowUpdateEvidence(entry);
                if (updated === null) {
                    return;
                }
                changed = applyDockerRuntimeEntryUpdatedState(entry, updated) || changed;
            });
            return changed;
        };

        const queueDockerHostRowUpdateStateSync = (names = []) => {
            if (Array.isArray(names)) {
                names.forEach((entry) => {
                    const safeName = String(entry || '').trim();
                    if (safeName) {
                        dockerHostUpdatePendingNames.add(safeName);
                    }
                });
            }
            if (dockerHostUpdateSyncTimer !== null) {
                return;
            }
            dockerHostUpdateSyncTimer = defer(() => {
                dockerHostUpdateSyncTimer = null;
                const pendingNames = Array.from(dockerHostUpdatePendingNames);
                dockerHostUpdatePendingNames.clear();
                if (syncDockerHostRowUpdateStatesFromDom(pendingNames)) {
                    syncDockerVisibleFoldersFromRuntimeCache(pendingNames);
                }
            }, 36);
        };

        const bindDockerHostUpdateCellObserver = (cell) => {
            if (!(cell instanceof HTMLElement) || !(dockerHostUpdateCellObserver instanceof MutationObserver)) {
                return;
            }
            if (dockerHostUpdateObservedCells && dockerHostUpdateObservedCells.has(cell)) {
                return;
            }
            dockerHostUpdateCellObserver.observe(cell, {
                childList: true,
                subtree: true,
                characterData: true
            });
            if (dockerHostUpdateObservedCells) {
                dockerHostUpdateObservedCells.add(cell);
            }
        };

        const ensureDockerHostRowUpdateObserver = () => {
            if (typeof MutationObserver !== 'function' || !doc) {
                return;
            }
            if (!(dockerHostUpdateCellObserver instanceof MutationObserver)) {
                dockerHostUpdateCellObserver = new MutationObserver((mutations) => {
                    const changedNames = new Set();
                    (mutations || []).forEach((mutation) => {
                        const name = getDockerHostRowContainerName(mutation?.target || null);
                        if (name) {
                            changedNames.add(name);
                        }
                    });
                    queueDockerHostRowUpdateStateSync(Array.from(changedNames));
                });
            }
            doc.querySelectorAll('#docker_list tr[id^="ct-"] td.updatecolumn, #docker_view tr[id^="ct-"] td.updatecolumn').forEach((cell) => {
                bindDockerHostUpdateCellObserver(cell);
            });
            const nextRoot = doc.querySelector('tbody#docker_list') || doc.querySelector('tbody#docker_view');
            if (dockerHostUpdateRowObserverRoot !== nextRoot && dockerHostUpdateRowObserver instanceof MutationObserver) {
                dockerHostUpdateRowObserver.disconnect();
                dockerHostUpdateRowObserverRoot = null;
            }
            if (!(dockerHostUpdateRowObserver instanceof MutationObserver)) {
                dockerHostUpdateRowObserver = new MutationObserver((mutations) => {
                    const changedNames = new Set();
                    (mutations || []).forEach((mutation) => {
                        if (mutation?.type !== 'childList') {
                            return;
                        }
                        if (mutation.target instanceof Element && mutation.target.matches('td.updatecolumn')) {
                            const directName = getDockerHostRowContainerName(mutation.target);
                            if (directName) {
                                changedNames.add(directName);
                            }
                        }
                        Array.from(mutation.addedNodes || []).forEach((node) => {
                            const name = getDockerHostRowContainerName(node);
                            if (name) {
                                changedNames.add(name);
                            }
                            if (node instanceof Element) {
                                if (node.matches?.('td.updatecolumn') && getDockerHostRowContainerName(node)) {
                                    bindDockerHostUpdateCellObserver(node);
                                }
                                node.querySelectorAll?.('tr[id^="ct-"] td.updatecolumn').forEach((cell) => {
                                    bindDockerHostUpdateCellObserver(cell);
                                });
                            }
                        });
                    });
                    doc.querySelectorAll('#docker_list tr[id^="ct-"] td.updatecolumn, #docker_view tr[id^="ct-"] td.updatecolumn').forEach((cell) => {
                        bindDockerHostUpdateCellObserver(cell);
                    });
                    queueDockerHostRowUpdateStateSync(Array.from(changedNames));
                });
            }
            if (nextRoot && dockerHostUpdateRowObserverRoot !== nextRoot) {
                dockerHostUpdateRowObserver.observe(nextRoot, {
                    childList: true,
                    subtree: true
                });
                dockerHostUpdateRowObserverRoot = nextRoot;
            }
        };

        const buildDockerRuntimeInfoRenderEntry = (name, entry = {}, previousEntry = null, inventory, prefixCounts) => {
            const safeName = String(name || '').trim();
            const source = entry && typeof entry === 'object' ? entry : {};
            const sourceId = memberModel.runtimeMemberIdentityFacts('docker', source).containerId;
            const priorId = memberModel.runtimeMemberIdentityFacts('docker', previousEntry || {}).containerId;
            const previous = memberModel.matchesDockerIdentityId(sourceId, priorId, prefixCounts) ? previousEntry : null;
            if (isDockerRuntimeInfoEntryFull(source)) {
                const previousState = previous?.info?.State || {}, state = source.info.State || {};
                const carry = {};
                for (const key of ['Updated', 'manager']) if (!Object.prototype.hasOwnProperty.call(state, key) && Object.prototype.hasOwnProperty.call(previousState, key)) carry[key] = previousState[key];
                const rebuild = typeof source.isRebuildReady === 'boolean' ? source.isRebuildReady
                    : (source.isRebuildReady === null ? null : previous?.isRebuildReady);
                return { ...source, isRebuildReady: rebuild,
                    info: { ...source.info, Name: safeName || source.info.Name, State: { ...carry, ...state, ...(rebuild === true ? { Updated: null } : {}) } } };
            }
            const labels = buildDockerRuntimeInfoFallbackLabels(source, previous);
            const previousInfo = previous?.info && typeof previous.info === 'object' ? previous.info : {};
            const previousState = previousInfo.State && typeof previousInfo.State === 'object' ? previousInfo.State : {};
            const previousConfig = previousInfo.Config && typeof previousInfo.Config === 'object' ? previousInfo.Config : {};
            const sourceInfo = source?.info && typeof source.info === 'object' ? source.info : {};
            const sourceState = sourceInfo.State && typeof sourceInfo.State === 'object' ? sourceInfo.State : {};
            const stateKind = String(source.state || '').trim().toLowerCase();
            const paused = source.paused === true || stateKind === 'paused';
            const running = paused || source.running === true || stateKind === 'running';
            const manager = String(source.manager || previousState.manager || '').trim();
            const labelWebUi = String(labels['net.unraid.docker.webui'] || '').trim();
            const labelTsWebUi = String(labels['net.unraid.docker.tailscale.webui'] || '').trim();
            const resolvedWebUi = resolvePreferredWebuiValue(sourceState.WebUi, source.WebUi, source.webui, previousState.WebUi, labelWebUi);
            const resolvedTsWebUi = resolvePreferredWebuiValue(sourceState.TSWebUi, source.TSWebUi, previousState.TSWebUi, labelTsWebUi);
            const hostUpdated = manager === 'dockerman' && !isHostUpdateSyncSuspended()
                ? readDockerHostRowUpdateEvidence(safeName, inventory)
                : null;
            const rebuild = source.isRebuildReady === true || hostUpdated === 'rebuild' ? true
                : (typeof source.isRebuildReady === 'boolean' ? source.isRebuildReady : null);
            const sourceUpdated = typeof sourceState.Updated === 'boolean'
                ? sourceState.Updated
                : (typeof source.Updated === 'boolean' ? source.Updated : null);
            const sourceWebuiCapability = typeof sourceState.WebUiCapability === 'boolean'
                ? sourceState.WebUiCapability
                : (typeof source.webuiCapability === 'boolean' ? source.webuiCapability : null);
            const previousWebuiCapability = typeof previousState.WebUiCapability === 'boolean'
                ? previousState.WebUiCapability
                : null;
            const resolvedWebuiCapability = typeof sourceWebuiCapability === 'boolean'
                ? sourceWebuiCapability
                : (resolvedWebUi || resolvedTsWebUi
                    ? true
                    : previousWebuiCapability);
            const sourceWebuiHydrationPending = sourceState.WebUiHydrationPending === true
                || source.webuiHydrationPending === true;
            const preservePreviousUpdated = typeof previousState.Updated === 'boolean'
                && !(manager === 'dockerman' && isHostUpdateSyncSuspended());
            const resolvedUpdated = rebuild === true ? null : typeof sourceUpdated === 'boolean'
                ? sourceUpdated
                : (typeof hostUpdated === 'boolean'
                    ? hostUpdated
                    : (preservePreviousUpdated ? previousState.Updated : null));
            const nextEntry = previous ? { ...previous } : {};
            nextEntry.isRebuildReady = rebuild;
            nextEntry.isRebuildReadyFromHost = hostUpdated === 'rebuild';
            nextEntry.shortId = sourceId.slice(0, 12) || String(source.id || source.shortId || '').trim();
            nextEntry.fullContainerId = sourceId.length === 64 ? sourceId : (priorId.length === 64 && previous ? priorId : undefined);
            nextEntry.templateFingerprint = source.templateFingerprint ?? previous?.templateFingerprint;
            nextEntry.shortImageId = String(source.shortImageId || previous?.shortImageId || '').trim();
            nextEntry.Labels = labels;
            nextEntry.image = nextEntry.Image = String(source.Image ?? previous?.image ?? previous?.Image ?? previousConfig.Image ?? '').trim();
            nextEntry.Mounts = Array.isArray(source.Mounts) ? source.Mounts : (Array.isArray(previous?.Mounts) ? previous.Mounts : []);
            nextEntry.info = {
                ...previousInfo,
                Name: safeName || String(previousInfo.Name || '').trim(),
                Shell: String(source.Shell || labels['net.unraid.docker.shell'] || previousInfo.Shell || 'sh').trim() || 'sh',
                Config: {
                    ...previousConfig,
                    Image: nextEntry.Image,
                    Labels: labels
                },
                State: {
                    ...previousState,
                    Running: running,
                    Paused: paused,
                    Status: String(source.status || previousState.Status || '').trim(),
                    Autostart: source.autostart === true,
                    Updated: resolvedUpdated,
                    manager,
                    WebUi: resolvedWebUi,
                    TSWebUi: resolvedTsWebUi,
                    WebUiCapability: resolvedWebuiCapability,
                    WebUiHydrationPending: sourceWebuiHydrationPending
                },
                Ports: Array.isArray(previousInfo.Ports) ? previousInfo.Ports : [],
                template: previousInfo.template || null
            };
            return nextEntry;
        };

        const normalizeDockerRuntimeInfoMap = (source, previousMap = null) => {
            const rawMap = source && typeof source === 'object' ? source : {};
            const fallbackMap = previousMap && typeof previousMap === 'object' ? previousMap : getDockerRuntimeInfoMap();
            const normalized = {};
            const prefixCounts = memberModel.memberIdentityPrefixCounts(Object.values(rawMap)
                .filter(entry => entry && typeof entry === 'object').map(entry => memberModel.runtimeMemberIdentityFacts('docker', entry)));
            Object.entries(rawMap).forEach(([name, entry]) => {
                const safeName = String(name || '').trim();
                if (!safeName || !entry || typeof entry !== 'object') {
                    return;
                }
                normalized[safeName] = buildDockerRuntimeInfoRenderEntry(safeName, entry, fallbackMap?.[safeName] || null, rawMap, prefixCounts);
            });
            return normalized;
        };

        // Details enrich an accepted inventory; only state/provider reads may replace it.
        const mergeDockerRuntimeDetailInfoMap = (source, previousMap = null, requestedMap = null) => {
            const accepted = previousMap || getDockerRuntimeInfoMap();
            const details = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
            const runtimeMap = { ...accepted };
            const diagnostics = { acceptedCount: Object.keys(accepted).length, receivedCount: Object.keys(details).length,
                enrichedCount: 0, missingCount: 0, unexpectedCount: 0, identityMismatchCount: 0,
                invalidDetailCount: 0, imageConflictCount: 0, labelConflictCount: 0, preservedStateCount: 0 };
            const identity = (entry) => memberModel.runtimeMemberIdentityFacts('docker', entry || {}).containerId;
            const prefixCounts = memberModel.memberIdentityPrefixCounts(Object.values(accepted)
                .map(entry => memberModel.runtimeMemberIdentityFacts('docker', entry)));
            const labels = entry => entry?.Labels || entry?.info?.Config?.Labels || {};
            const image = entry => String(entry?.image ?? entry?.Image ?? entry?.info?.Config?.Image ?? '');
            const labelSignature = entry => JSON.stringify(Object.entries(labels(entry)).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
            for (const name of Object.keys(accepted)) {
                if (!Object.prototype.hasOwnProperty.call(details, name)) diagnostics.missingCount++;
            }
            for (const [name, raw] of Object.entries(details)) {
                if (!Object.prototype.hasOwnProperty.call(accepted, name)) { diagnostics.unexpectedCount++; continue; }
                const current = accepted[name];
                // Do not let normalization inherit an ID for an unidentifiable response.
                const currentId = identity(current), detailId = identity(raw);
                if (!memberModel.matchesDockerIdentityId(currentId, detailId, prefixCounts)) {
                    diagnostics.identityMismatchCount++; continue;
                }
                if (!isDockerRuntimeInfoEntryFull(raw) || Array.isArray(raw.info.State)) { diagnostics.invalidDetailCount++; continue; }
                const detail = buildDockerRuntimeInfoRenderEntry(name, raw, current, accepted, prefixCounts);
                if (image(current) !== image(detail)) diagnostics.imageConflictCount++;
                if (labelSignature(current) !== labelSignature(detail)) diagnostics.labelConflictCount++;
                const currentState = current.info?.State || {}, state = { ...detail.info.State };
                const requestedState = requestedMap?.[name]?.info?.State;
                let preservedState = false;
                for (const [field, value] of Object.entries(currentState)) {
                    if (!Object.prototype.hasOwnProperty.call(state, field)
                        || ['Running', 'Paused', 'Status', 'Autostart', 'manager', 'Updated'].includes(field)
                        || (requestedState && value !== requestedState[field])) {
                        preservedState ||= state[field] !== value;
                        state[field] = value;
                    }
                }
                if (preservedState) diagnostics.preservedStateCount++;
                runtimeMap[name] = { ...detail, ...current, Id: current.Id, fullContainerId: current.fullContainerId,
                    Labels: labels(current), image: image(current), Image: image(current),
                    info: { ...current.info, ...detail.info, Id: current.info?.Id || currentId, Name: current.info?.Name || name,
                        Config: { ...current.info?.Config, ...detail.info.Config, Labels: labels(current), Image: image(current) },
                        State: state } };
                diagnostics.enrichedCount++;
            }
            return { runtimeMap, diagnostics };
        };

        const readFolderContainerNames = (containers) => {
            if (Array.isArray(containers)) {
                return Array.from(new Set(containers.map((item) => String(item || '').trim()).filter((item) => item !== '')));
            }
            if (containers && typeof containers === 'object') {
                return Array.from(new Set(Object.keys(containers).map((item) => String(item || '').trim()).filter((item) => item !== '')));
            }
            return [];
        };

        const getDockerRuntimeContainerInfo = (name) => {
            const key = String(name || '').trim();
            if (!key) {
                return null;
            }
            const runtimeInfoMap = getDockerRuntimeInfoMap();
            const cached = runtimeInfoMap[key];
            if (cached && typeof cached === 'object') {
                return cached;
            }
            if (Array.isArray(win?.docker)) {
                const match = win.docker.find((entry) => String(entry?.info?.Name || '').trim() === key);
                if (match && typeof match === 'object') {
                    const nextEntry = buildDockerRuntimeInfoRenderEntry(key, match, runtimeInfoMap[key] || null);
                    setDockerRuntimeInfoMap({
                        ...runtimeInfoMap,
                        [key]: nextEntry
                    });
                    return nextEntry;
                }
            }
            return null;
        };

        const buildRuntimeContainerEntry = (name, sourceMeta = null) => {
            const key = String(name || '').trim();
            const source = (sourceMeta && typeof sourceMeta === 'object' && !Array.isArray(sourceMeta)) ? sourceMeta : {};
            const runtime = getDockerRuntimeContainerInfo(key);
            const runtimeState = runtime?.info?.State || {};
            const rebuild = typeof runtime?.isRebuildReady === 'boolean' ? runtime.isRebuildReady : source.isRebuildReady === true;
            const runtimeManager = String(runtimeState.manager || '').trim();
            const hasRuntimeState = typeof runtimeState.Running === 'boolean';
            const hasRuntimePause = typeof runtimeState.Paused === 'boolean';
            const hostUpdated = runtimeManager === 'dockerman' && !isHostUpdateSyncSuspended()
                ? readDockerHostRowUpdatedState(key)
                : null;
            const updateAvailable = !rebuild && (typeof runtimeState.Updated === 'boolean'
                ? (runtimeState.Updated === false && runtimeManager === 'dockerman')
                : (runtimeManager === 'dockerman'
                    ? (hostUpdated === false)
                    : (source.update === true)));
            const webui = resolvePreferredWebuiValue(runtimeState.WebUi, runtimeState.TSWebUi, source.webui);
            const webuiCapability = typeof runtimeState.WebUiCapability === 'boolean'
                ? runtimeState.WebUiCapability
                : (typeof source.webuiCapability === 'boolean'
                    ? source.webuiCapability
                    : (webui ? true : null));
            return {
                ...source,
                id: source.id || String(runtime?.shortId || runtime?.id || runtime?.Id || runtime?.info?.Id || '').split(':').pop().slice(0, 12),
                name: String(runtime?.info?.Name || source.name || key).trim() || key,
                icon: source.icon || runtime?.Labels?.['net.unraid.docker.icon'] || '/plugins/dynamix.docker.manager/images/question.png',
                webui,
                webuiCapability,
                webuiHydrating: runtimeState.WebUiHydrationPending === true || source.webuiHydrating === true,
                shell: source.shell || runtime?.info?.Shell || '/bin/sh',
                pause: hasRuntimePause ? (runtimeState.Paused === true) : (source.pause === true),
                state: hasRuntimeState ? (runtimeState.Running === true) : (source.state === true),
                autostart: typeof runtimeState.Autostart === 'boolean' ? runtimeState.Autostart === true : (source.autostart === true),
                update: updateAvailable,
                isRebuildReady: rebuild,
                updated: rebuild ? null : (typeof runtimeState.Updated === 'boolean' ? runtimeState.Updated : hostUpdated),
                managed: runtimeManager ? runtimeManager === 'dockerman' : (source.managed === true),
                manager: runtimeManager || String(source.manager || '').trim()
            };
        };

        const getFolderRuntimeContainers = (folder) => {
            if (!folder || typeof folder !== 'object') {
                return {};
            }
            const runtime = folder.runtimeContainers;
            const containers = folder.containers;
            const names = readEffectiveFolderNames(folder);
            if (!names.length && !membershipSnapshot && typeof deps.readEffectiveFolderNames !== 'function') {
                return (runtime && typeof runtime === 'object' && !Array.isArray(runtime)) ? runtime : {};
            }
            const sourceMap = (containers && typeof containers === 'object' && !Array.isArray(containers)) ? containers : {};
            const collected = {};
            for (const name of names) {
                if (Object.prototype.hasOwnProperty.call(collected, name)) {
                    continue;
                }
                collected[name] = buildRuntimeContainerEntry(name, sourceMap[name]);
            }
            folder.runtimeContainers = collected;
            return collected;
        };

        const buildRuntimeContainerMapForFolder = (folderId, includeDescendants = false) => {
            const collected = {};
            const targetIds = includeDescendants ? [folderId, ...getFolderDescendants(folderId)] : [folderId];
            const globalFolders = getGlobalFolders();
            for (const targetId of targetIds) {
                const folder = globalFolders[targetId];
                if (!folder || !folder.containers || typeof folder.containers !== 'object') {
                    continue;
                }
                const names = readEffectiveFolderNames(folder);
                const sourceMap = !Array.isArray(folder.containers) ? folder.containers : {};
                for (const name of names) {
                    const key = String(name || '').trim();
                    if (!key || Object.prototype.hasOwnProperty.call(collected, key)) {
                        continue;
                    }
                    collected[key] = buildRuntimeContainerEntry(key, sourceMap?.[key]);
                }
            }
            return collected;
        };

        const getScopedRuntimeContainersForFolder = (folderId, includeDescendants = true) => {
            const id = String(folderId || '').trim();
            const globalFolders = getGlobalFolders();
            if (!id || !globalFolders[id]) {
                return {};
            }
            if (folderHasChildren(id)) {
                return buildRuntimeContainerMapForFolder(id, includeDescendants === true);
            }
            return getFolderRuntimeContainers(globalFolders[id]);
        };

        const getProfileRuntimeEntries = (id) => {
            const folder = getGlobalFolders()[id];
            if (!folder) return {};
            const matchesSaved = memberModel.buildManualMatcher('docker', getDockerRuntimeInfoMap());
            return Object.fromEntries(Object.entries(getScopedRuntimeContainersForFolder(id, false))
                .filter(([name]) => matchesSaved(folder, name)));
        };

        return Object.freeze({
            setMembershipSnapshot, membershipInputsChanged,
            rememberRenderedSnapshotOrder, snapshotOrdersMatch,
            readDockerHostRowUpdatedState,
            getDockerHostRowContainerName,
            getDockerNativeRowIndex,
            getDockerWindowRuntimeEntry,
            applyDockerRuntimeEntryUpdatedState,
            syncDockerHostRowUpdateStatesFromDom,
            queueDockerHostRowUpdateStateSync,
            ensureDockerHostRowUpdateObserver,
            buildDockerRuntimeInfoRenderEntry,
            normalizeDockerRuntimeInfoMap,
            mergeDockerRuntimeDetailInfoMap,
            readFolderContainerNames,
            buildRuntimeContainerEntry,
            getFolderRuntimeContainers,
            getScopedRuntimeContainersForFolder, getProfileRuntimeEntries,
            buildRuntimeContainerMapForFolder
        });
    };

    return Object.freeze({
        createApi, projectSnapshotOrder
    });
}));
