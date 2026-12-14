// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) { module.exports = factory(); return; }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.runtimeMemberModel = factory();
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
        const template = String(saved.templateFingerprint || '').trim().toLowerCase();
        if (/^[a-f0-9]{64}$/.test(template) && template === live.templateFingerprint) return true;
        return Boolean(saved.composeProject && saved.composeService
            && saved.composeProject === live.composeProject && saved.composeService === live.composeService);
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
        runtimeMemberIdentityFacts, buildManualMatcher, getLiveManualNames, normalizeSavedIdentityMap, vmRuntimeStateKind, vmRuntimeStateMeta });
}));
