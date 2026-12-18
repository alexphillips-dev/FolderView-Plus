// @ts-check
(function(root) {
    'use strict';
    const vmRuntimeStateKind = value => {
        const state = String(value || '').trim().toLowerCase();
        if (state === 'running' || state === 'started') return 'started';
        if (state === 'paused' || state === 'pmsuspended') return 'paused';
        return ['stopped', 'shutoff', 'shut off', 'crashed'].includes(state) ? 'stopped' : 'unknown';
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
    const dockerIdentityId = value => String(value || '').trim().toLowerCase().match(/^(?:sha256:)?([a-f0-9]{12}|[a-f0-9]{64})$/)?.[1] || '';
    const matchesDockerIdentityId = (saved, live, prefixCounts) => {
        const left = dockerIdentityId(saved), right = dockerIdentityId(live), prefix = left.slice(0, 12);
        if (!left || !right) return false;
        if (left.length === 64 && right.length === 64) return left === right;
        return prefix === right.slice(0, 12) && prefixCounts?.get(prefix) === 1;
    };
    const dockerImageRepository = (value) => {
        const image = String(value || '').trim();
        if (/^(?:sha256:|[a-f0-9]{12,64}$)/i.test(image)) return '';
        const name = image.replace(/@sha256:[a-f0-9]{64}$/i, '').replace(/:\w[\w.-]{0,127}$/, '');
        return /^(?:[a-z0-9.-]+:[0-9]+\/)?[a-z0-9]+(?:[._/-]+[a-z0-9]+)*$/.test(name) ? name : '';
    };
    const runtimeMemberIdentityFacts = (type, item) => {
        const entry = item || {};
        if (type === 'vm') return { uuid: String(entry.uuid || entry.UUID || entry.id || '').trim().toLowerCase() };
        const labels = entry.info?.Config?.Labels || entry.Config?.Labels || entry.Labels || entry.labels || {};
        const ids = [entry.fullContainerId, entry.info?.Id, entry.Id, entry.id, entry.shortId].map(dockerIdentityId).filter(Boolean);
        const containerId = ids.find((id) => id.length === 64) || ids[0] || '';
        return {
            containerId: ids.every((id) => containerId.startsWith(id)) ? containerId : '',
            incompleteInventory: entry.incompleteInventory === true,
            manager: String(labels['net.unraid.docker.managed'] || '').trim().toLowerCase(),
            image: String(entry.identityImage ?? entry.info?.Config?.Image ?? entry.Config?.Image ?? entry.Image ?? entry.image ?? '').trim(),
            composeProject: String(labels['com.docker.compose.project'] || '').trim(),
            composeService: String(labels['com.docker.compose.service'] || '').trim(),
            templateFingerprint: String(entry.templateFingerprint || '').trim().toLowerCase()
        };
    };
    const memberIdentityPrefixCounts = (identities) => {
        const counts = new Map();
        for (const identity of identities) {
            const prefix = dockerIdentityId(identity?.containerId).slice(0, 12);
            counts.set(prefix, (counts.get(prefix) || 0) + 1);
        }
        return counts;
    };
    const matchesSavedMemberIdentity = (type, saved, live, counts, sameName = true) => {
        if (!saved) return sameName;
        if (type === 'vm') return Boolean(live?.uuid && String(saved.uuid || saved.id || '').trim().toLowerCase() === live.uuid);
        const id = dockerIdentityId(saved.containerId || saved.container_id || saved.id);
        if (matchesDockerIdentityId(id, live?.containerId, counts)) return true;
        // A surviving original or an ambiguous prefix takes precedence over all name-based recovery.
        if (!sameName || !live?.containerId || !counts || live.incompleteInventory || (id && counts.has(id.slice(0, 12)))) return false;
        const fullId = /^[a-f0-9]{64}$/, fingerprint = String(saved.templateFingerprint || '').trim().toLowerCase();
        const project = saved.composeProject || saved.compose_project || '', service = saved.composeService || '';
        if (fingerprint && (!fullId.test(fingerprint) || fingerprint !== live.templateFingerprint)) return false;
        if (project && project !== live.composeProject) return false;
        if (service) return Boolean(project && service === live.composeService);
        if (fingerprint) return true;
        // Only upgrade weak identities with an unambiguous live ID and supporting repository evidence.
        if (!id || counts.has('') || !fullId.test(live.containerId) || counts.get(live.containerId.slice(0, 12)) !== 1) return false;
        const repo = dockerImageRepository(saved.image || saved.Image);
        if (!repo || repo !== dockerImageRepository(live.image)) return false;
        if (project) return !live.templateFingerprint && live.manager !== 'dockerman';
        return id.length === 12 && (!live.manager || live.manager === 'dockerman') && !live.composeProject && !live.composeService && fullId.test(live.templateFingerprint || '');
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
            image: String(identity.image || identity.Image || ''),
            composeProject: String(identity.composeProject || identity.compose_project || ''),
            composeService: String(identity.composeService || ''), templateFingerprint: String(identity.templateFingerprint || '')
        }]));
    const runtimeMemberModel = Object.freeze({ dockerIdentityId, dockerImageRepository, matchesDockerIdentityId, matchesSavedMemberIdentity, memberIdentityPrefixCounts,
        runtimeMemberIdentityFacts, buildManualMatcher, getLiveManualNames, normalizeSavedIdentityMap, vmRuntimeStateKind, vmRuntimeStateMeta, aggregateFolderState });
    const labelValue = (labels, keys) => {
        for (const key of keys) if (typeof labels[key] === 'string' && labels[key].trim() !== '') return labels[key].trim();
        return '';
    };
    const build = ({ folders, names, infoByName, type, rules, getAutoRuleDecision, getFolderLabelValue, getDockerLabels, normalizeMemberList, matchesManual }) => {
        const folderMap = folders && typeof folders === 'object' ? folders : {}, result = Object.create(null);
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
    const legacyMembership = Object.freeze({ build, reconcileCache, labelValue, effective, appendConflict });
    const api = { runtimeMemberModel, legacyMembership };
    if (typeof module === 'object' && module.exports) module.exports = Object.freeze(api);
    else Object.assign(root.FolderViewPlusFoundationModules ||= {}, api);
}(typeof globalThis !== 'undefined' ? globalThis : this));
