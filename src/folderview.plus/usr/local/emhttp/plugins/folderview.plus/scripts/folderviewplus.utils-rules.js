(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        const membership = require('./folderviewplus.membership.js');
        module.exports = factory(require('./folderviewplus.utils-foundation.js'), require('./folderviewplus.utils-normalization.js'), require('./folderviewplus.utils-prefs.js'), require('./folderviewplus.utils-transfer.js'), membership.legacyMembership, require('./folderviewplus.rules-engine.js'), membership.runtimeMemberModel);
        return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.utilityRules = factory(modules.utilityFoundation, modules.utilityNormalization, modules.utilityPrefs, modules.utilityTransfer, modules.legacyMembership, modules.rulesEngine, modules.runtimeMemberModel);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function(utilityFoundation, utilityNormalization, utilityPrefs, utilityTransfer, membership, engine, memberModel) {
    'use strict';
    const utilityDependencies = Object.assign({}, utilityFoundation, utilityNormalization, utilityPrefs, utilityTransfer);
    const {
        isPlainObject,
        RUNTIME_ACTIONS_BY_TYPE,
        normalizeFolderMap,
        normalizePrefs
    } = utilityDependencies;
    const { regexMatches, getDockerLabels, getDockerImage, basenameFromPathish, getComposeProjectFromLabels, isComposeManagedFromLabels, getComposeProject, getFolderLabelValue,
        ruleMatchesItem, getAutoRuleDecision, getAutoRuleFirstMatch, getAutoRuleMatches, buildLegacyMembership, reconcileLegacyMatchCache, getEffectiveFolderMembers, buildMembershipSnapshot, getMembershipSignature, getMembershipBranchMembers, compileRuleSet } = engine;

    const getMembershipSnapshotFromCache = (cache) => cache?.[Symbol.for('folderview.plus.membership')] || null;
    const buildFolderMatchCache = (options) => {
        const snapshot = buildMembershipSnapshot(options);
        const cache = Object.fromEntries(Object.entries(snapshot.matchCache).map(([id, buckets]) => [id, Object.fromEntries(Object.entries(buckets).map(([key, names]) => [key, [...names]]))]));
        Object.defineProperty(cache, Symbol.for('folderview.plus.membership'), { value: snapshot });
        return cache;
    };

    const dockerRuntimeStateKind = (item) => {
        const source = isPlainObject(item) ? item : {};
        const nestedState = isPlainObject(source.info?.State) ? source.info.State : {};
        const paused = nestedState.Paused ?? source.pause ?? source.paused;
        const explicitRunning = nestedState.Running ?? (typeof source.state === 'boolean' ? source.state : null);
        if (explicitRunning != null) {
            return Boolean(explicitRunning)
                ? (Boolean(paused) ? 'paused' : 'started')
                : 'stopped';
        }
        const state = typeof source.state === 'string' ? source.state.trim().toLowerCase() : '';
        if (paused === true || state === 'paused') {
            return 'paused';
        }
        const running = typeof source.running === 'boolean' ? source.running : ['running', 'started'].includes(state);
        if (running) {
            return 'started';
        }
        return 'stopped';
    };

    const vmRuntimeStateKind = (item) => memberModel.vmRuntimeStateKind(item?.state || item?.State);

    const isRuntimeActionAllowed = (type, action, state) => {
        const normalizedType = type === 'vm' ? 'vm' : 'docker';
        if (!['started', 'paused', 'stopped'].includes(state)) return false;
        const normalizedState = state;
        const normalizedAction = String(action || '').toLowerCase();

        if (!RUNTIME_ACTIONS_BY_TYPE[normalizedType].includes(normalizedAction)) {
            return false;
        }

        if (normalizedAction === 'start') {
            return normalizedState === 'stopped';
        }
        if (normalizedAction === 'stop') {
            return normalizedState === 'started' || (normalizedType === 'docker' && normalizedState === 'paused');
        }
        if (normalizedAction === 'pause') {
            return normalizedState === 'started';
        }
        if (normalizedAction === 'resume') {
            return normalizedState === 'paused';
        }
        return false;
    };

    const repairT40ba899d = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
    const skipReasonForAction = (action, state) => {
        if (state === 'unknown') return repairT40ba899d("settings.operations.item-action-unsupported", "Action is not supported for this item.");
        const normalizedAction = String(action || '').toLowerCase();
        if (normalizedAction === 'start') {
            return state === 'paused' ? repairT40ba899d("common.repair.item-is-paused-resume-instead-09b805", "Item is paused, resume instead.") : repairT40ba899d("settings.operations.item-already-running", "Item already started.");
        }
        if (normalizedAction === 'stop') {
            return state === 'paused'
                ? repairT40ba899d("settings.operations.item-action-unsupported", "Action is not supported for this item.")
                : repairT40ba899d("settings.operations.item-already-stopped", "Item already stopped.");
        }
        if (normalizedAction === 'pause') {
            return state === 'paused'
                ? repairT40ba899d("settings.operations.item-already-paused", "Item already paused.")
                : repairT40ba899d("settings.operations.item-pause-requires-running", "Item must be started before pause.");
        }
        if (normalizedAction === 'resume') {
            return state === 'started'
                ? repairT40ba899d("settings.operations.item-already-running", "Item already started.")
                : repairT40ba899d("settings.operations.item-stopped", "Item is stopped.");
        }
        return repairT40ba899d("settings.operations.item-action-unsupported", "Action is not supported for this item.");
    };

    const planFolderRuntimeAction = ({ type, folderId, folder, folders, names, infoByName, rules, action, snapshot }) => {
        const normalizedType = type === 'vm' ? 'vm' : 'docker';
        const normalizedAction = String(action || '').toLowerCase();
        const validActions = RUNTIME_ACTIONS_BY_TYPE[normalizedType] || [];
        if (!validActions.includes(normalizedAction)) {
            return {
                type: normalizedType,
                action: normalizedAction,
                folderId: String(folderId || ''),
                requestedCount: 0,
                eligible: [],
                skipped: [],
                countsByState: { started: 0, paused: 0, stopped: 0 },
                error: 'Unsupported action.'
            };
        }

        const effectiveMembers = getEffectiveFolderMembers({
            type: normalizedType,
            folderId,
            folder,
            folders,
            names,
            infoByName,
            rules, snapshot
        });
        const infos = isPlainObject(infoByName) ? infoByName : {};
        const live = new Set(effectiveMembers.liveMembers);
        const countsByState = {
            started: 0,
            paused: 0,
            stopped: 0
        };
        const eligible = [];
        const skipped = [];

        for (const name of effectiveMembers.members) {
            const item = infos[name] || {};
            const known = Object.hasOwn(infos, name) && live.has(name);
            const state = !known ? 'unknown' : normalizedType === 'docker'
                ? dockerRuntimeStateKind(item)
                : vmRuntimeStateKind(item);
            countsByState[state] = (countsByState[state] || 0) + 1;
            const canRun = known && isRuntimeActionAllowed(normalizedType, normalizedAction, state);
            if (canRun) {
                eligible.push({
                    name,
                    state,
                    reasons: effectiveMembers.reasonsByName[name] || []
                });
            } else {
                skipped.push({
                    name,
                    state,
                    reason: known ? skipReasonForAction(normalizedAction, state) : repairT40ba899d("settings.operations.item-unavailable", "Item is missing from the runtime inventory.")
                });
            }
        }

        return {
            type: normalizedType,
            action: normalizedAction,
            folderId: String(folderId || ''),
            requestedCount: effectiveMembers.members.length,
            eligible,
            skipped,
            countsByState
        };
    };

    // All report inputs come from the same snapshot. Conflict reasons include
    // every match, independent of the first owner chosen for display.
    const getConflictReport = ({ type, folders, prefs, infoByName, membership }) => {
        const infos = isPlainObject(infoByName) ? infoByName : {};
        const snapshot = membership || buildMembershipSnapshot({
            type: type === 'vm' ? 'vm' : 'docker',
            folders: normalizeFolderMap(folders),
            rules: normalizePrefs(prefs).autoRules,
            infoByName: infos
        });
        const normalizedType = snapshot.type;
        const folderMap = snapshot.configuration.folders;
        const names = membership ? [...snapshot.names] : Object.keys(infos);
        names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }));

        const rows = [];
        let conflictCount = 0;

        for (const name of names) {
            const matchedFolders = [];
            const ruleDecision = snapshot.decisionsByName[name];
            for (const [folderId, folder] of Object.entries(folderMap)) {
                const reasons = snapshot.byFolder[folderId]?.reasonsByName[name] || [];
                if (reasons.length) matchedFolders.push({ folderId, folderName: String(folder.name || folderId), reasons: [...reasons] });
            }

            const hasConflict = matchedFolders.length > 1;
            if (hasConflict) {
                conflictCount += 1;
            }

            rows.push({
                item: name,
                type: normalizedType,
                hasConflict,
                matchedFolderCount: matchedFolders.length,
                matchedFolders,
                blockedByRule: ruleDecision.blockedBy ? {
                    id: String(ruleDecision.blockedBy.id || ''),
                    folderId: String(ruleDecision.blockedBy.folderId || ''),
                    kind: String(ruleDecision.blockedBy.kind || 'name_regex')
                } : null
            });
        }

        return {
            totalItems: names.length,
            conflictingItems: conflictCount,
            rows
        };
    };

    return Object.freeze({
        buildFolderMatchCache, getMembershipSnapshotFromCache, buildMembershipSnapshot, getMembershipSignature, getMembershipBranchMembers, compileRuleSet, regexMatches,
        getDockerLabels,
        getDockerImage,
        basenameFromPathish,
        getComposeProjectFromLabels,
        isComposeManagedFromLabels,
        getComposeProject,
        getFolderLabelValue,
        ruleMatchesItem,
        getAutoRuleDecision,
        getAutoRuleFirstMatch,
        getAutoRuleMatches,
        buildLegacyMembership, reconcileLegacyMatchCache,
        getEffectiveFolderMembers,
        dockerRuntimeStateKind,
        vmRuntimeStateKind,
        isRuntimeActionAllowed,
        skipReasonForAction,
        planFolderRuntimeAction,
        getConflictReport
    });
}));
