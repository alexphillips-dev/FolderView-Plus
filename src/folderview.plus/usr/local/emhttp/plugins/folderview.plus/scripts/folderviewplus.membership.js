// @ts-check
(function(root, createRuntimeMemberModel, createLegacyMembership) {
    const runtimeMemberModel = createRuntimeMemberModel();
    const legacyMembership = createLegacyMembership();
    if (typeof module === 'object' && module.exports) {
        module.exports = Object.freeze({ runtimeMemberModel, legacyMembership }); return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.runtimeMemberModel = runtimeMemberModel;
    modules.legacyMembership = legacyMembership;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    const vmRuntimeStateKind = (value) => {
        const state = String(value || '').trim().toLowerCase();
        if (state === 'running' || state === 'started') return 'started';
        if (state === 'paused' || state === 'pmsuspended') return 'paused';
        if (['stopped', 'shutoff', 'shut off', 'crashed'].includes(state)) return 'stopped';
        return 'unknown';
    };
    const vmRuntimeStateMeta = (entry = {}) => {
        const raw = String(entry?.state || entry?.State || '').trim().toLowerCase();
        const key = vmRuntimeStateKind(raw);
        if (key === 'started') return { state: raw, key, icon: 'fa-play', className: key, colorClass: 'green-text', active: true, paused: false };
        if (key === 'paused') return { state: raw, key, icon: 'fa-pause', className: key, colorClass: 'orange-text', active: true, paused: true };
        if (key === 'stopped') return { state: raw, key, icon: 'fa-square', className: key, colorClass: 'red-text', active: false, paused: false };
        return { state: 'unknown', key, icon: 'fa-question-circle', className: key, colorClass: '', active: false, paused: false };
    };
    const aggregateFolderState = counts => {
        const key = ['started', 'paused', 'unknown'].find(key => counts[key] > 0) || 'stopped';
        return { ...vmRuntimeStateMeta({ state: key }), count: counts[key] };
    };
    const dockerIdentityId = (value) => {
        const id = String(value || '').trim().replace(/^sha256:/i, '').toLowerCase();
        return /^(?:[a-f0-9]{12}|[a-f0-9]{64})$/.test(id) ? id : '';
    };
    const runtimeMemberIdentityFacts = (type, entry = {}) => {
        entry ||= {};
        if (type === 'vm') return { uuid: String(entry.uuid || entry.UUID || entry.id || '').trim().toLowerCase() };
        const labels = entry.info?.Config?.Labels || entry.Config?.Labels || entry.Labels || entry.labels || {};
        const ids = [entry.fullContainerId, entry.info?.Id, entry.Id, entry.id, entry.shortId].map(dockerIdentityId).filter(Boolean);
        const containerId = ids.find((id) => id.length === 64) || ids[0] || '';
        return {
            containerId: ids.every((id) => containerId.startsWith(id)) ? containerId : '',
            composeProject: String(labels['com.docker.compose.project'] || '').trim(),
            composeService: String(labels['com.docker.compose.service'] || '').trim(),
            templateFingerprint: String(entry.templateFingerprint || '').trim().toLowerCase()
        };
    };
    const memberIdentityPrefixCounts = (identities) => {
        const counts = new Map();
        for (const identity of identities) {
            const id = dockerIdentityId(identity?.containerId);
            if (id) {
                const prefix = id.slice(0, 12);
                counts.set(prefix, (counts.get(prefix) || 0) + 1);
            }
        }
        return counts;
    };
    const matchesDockerIdentityId = (saved, live, prefixCounts) => {
        const left = dockerIdentityId(saved);
        const right = dockerIdentityId(live);
        if (!left || !right) return false;
        if (left.length === 64 && right.length === 64) return left === right;
        const prefix = left.slice(0, 12);
        return prefix === right.slice(0, 12) && prefixCounts?.get(prefix) === 1;
    };
    const matchesSavedMemberIdentity = (type, saved, live, prefixCounts, sameName = true) => {
        if (!saved) return sameName;
        if (type === 'vm') {
            const uuid = String(saved.uuid || saved.id || '').trim().toLowerCase();
            return Boolean(uuid && uuid === live?.uuid);
        }
        if (matchesDockerIdentityId(saved.containerId || saved.container_id || saved.id, live?.containerId, prefixCounts)) return true;
        if (!sameName || !live?.containerId) return false;
        const template = String(saved.templateFingerprint || '').trim().toLowerCase(), fingerprint = /^[a-f0-9]{64}$/;
        if (fingerprint.test(template) && template === live.templateFingerprint) return true;
        if (!saved.composeProject && !saved.compose_project && !saved.composeService) return !fingerprint.test(template) && fingerprint.test(String(live.templateFingerprint || ''));
        return Boolean(saved.composeProject && saved.composeService && saved.composeProject === live.composeProject && saved.composeService === live.composeService);
    };
    const buildManualMatcher = (type, infoByName) => {
        const facts = new Map(Object.entries(infoByName || {}).map(([name, item]) => [name, item?.identity || runtimeMemberIdentityFacts(type, item)]));
        const prefixCounts = memberIdentityPrefixCounts(facts.values());
        return (folder, name) => facts.has(name) && matchesSavedMemberIdentity(type,
            folder.memberIdentities?.[name] ?? folder.member_identities?.[name], facts.get(name), prefixCounts);
    };
    const getLiveManualNames = (type, folder, infoByName) => {
        if (!Array.isArray(folder.containers)) return [];
        const matches = buildManualMatcher(type, infoByName);
        return folder.containers.filter((name) => matches(folder, name));
    };
    const normalizeSavedIdentityMap = (type, saved) => Object.fromEntries(Object.entries(saved || {})
        .filter(([, identity]) => identity && typeof identity === 'object' && !Array.isArray(identity)).sort(([left], [right]) => left.localeCompare(right))
        .map(([name, identity]) => [name, {
            uuid: String(identity.uuid || (type === 'vm' ? identity.id : '') || ''),
            containerId: String(identity.containerId || identity.container_id || (type === 'docker' ? identity.id : '') || ''),
            composeProject: String(identity.composeProject || identity.compose_project || ''),
            composeService: String(identity.composeService || ''),
            templateFingerprint: String(identity.templateFingerprint || '')
        }]));
    return Object.freeze({ dockerIdentityId, matchesDockerIdentityId, matchesSavedMemberIdentity, memberIdentityPrefixCounts,
        runtimeMemberIdentityFacts, buildManualMatcher, getLiveManualNames, normalizeSavedIdentityMap, vmRuntimeStateKind, vmRuntimeStateMeta, aggregateFolderState });
}, function() {
    const labelValue = (labels, keys) => {
        for (const key of keys) if (typeof labels[key] === 'string' && labels[key].trim() !== '') return labels[key].trim();
        return '';
    };
    const build = ({ folders, names, infoByName, type, rules, getAutoRuleDecision, getFolderLabelValue, getDockerLabels, normalizeMemberList, matchesManual }) => {
        const folderMap = folders && typeof folders === 'object' ? folders : {};
        const result = Object.create(null);
        if (!Object.values(folderMap).some((folder) => folder?.membershipPolicy === 'folderview3')) return result;
        const manual = new Map(), labels = new Map();
        for (const [id, folder] of Object.entries(folderMap)) {
            if (folder?.membershipPolicy === 'folderview3') result[id] = [];
            for (const name of normalizeMemberList(folder?.containers)) if (!manual.has(name) && matchesManual(folder, name)) manual.set(name, id);
            const label = String(folder?.name || '');
            if (label && !labels.has(label)) labels.set(label, id);
        }
        const infos = infoByName && typeof infoByName === 'object' ? infoByName : {};
        const available = new Set(normalizeMemberList([...(Array.isArray(names) ? names : []), ...Object.keys(infos)]).filter(name => Object.prototype.hasOwnProperty.call(infos, name)));
        const labelMembers = Object.fromEntries(Object.keys(result).map(id => [id, []]));
        for (const id of Object.keys(result)) result[id] = normalizeMemberList(folderMap[id].containers).filter(name => available.has(name) && manual.get(name) === id);
        for (const name of available) {
            if (manual.has(name)) continue;
            const labelOwner = type === 'docker' ? labels.get(getFolderLabelValue(getDockerLabels(infos, name))) || '' : '';
            const owner = labelOwner || String(getAutoRuleDecision({ rules, name, infoByName: infos, type, folders: folderMap }).assignedRule?.folderId || '');
            if (Object.prototype.hasOwnProperty.call(result, owner)) (labelOwner ? labelMembers : result)[owner].push(name);
        }
        for (const id of Object.keys(result)) result[id].push(...labelMembers[id]);
        return result;
    };
    const reconcileCache = (cache, membership) => {
        for (const [id, members] of Object.entries(membership)) cache[id] = { explicit: members, regex: [], label: [], rules: [] };
        return cache;
    };
    const effective = (membership, id) => Object.prototype.hasOwnProperty.call(membership, id)
        ? { members: membership[id], reasonsByName: Object.fromEntries(membership[id].map(name => [name, ['legacy']])) } : null;
    const appendConflict = (membership, id, name, folder, matches) => {
        if (!Object.prototype.hasOwnProperty.call(membership, id)) return false;
        if (membership[id].includes(name)) matches.push({ folderId: id, folderName: String(folder.name || id), reasons: ['legacy'] });
        return true;
    };
    return Object.freeze({ build, reconcileCache, labelValue, effective, appendConflict });
}));
