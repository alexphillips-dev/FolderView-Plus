// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.dockerIdentity = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    const fullId = /^[a-f0-9]{64}$/;
    const dockerIdentityId = (value) => {
        const id = String(value || '').trim().replace(/^sha256:/i, '').toLowerCase();
        return /^(?:[a-f0-9]{12}|[a-f0-9]{64})$/.test(id) ? id : '';
    };
    const matchesDockerIdentityId = (saved, live, prefixCounts) => {
        const left = dockerIdentityId(saved);
        const right = dockerIdentityId(live);
        if (!left || !right) return false;
        if (left.length === 64 && right.length === 64) return left === right;
        const prefix = left.slice(0, 12);
        return prefix === right.slice(0, 12) && prefixCounts?.get(prefix) === 1;
    };
    // Tags and digests change on updates. Keep the registry (including its port) and namespace.
    const repository = (value) => {
        const image = String(value || '').trim();
        if (/^(?:sha256:|[a-f0-9]{12,64}$)/i.test(image)) return '';
        const name = image.replace(/@sha256:[a-f0-9]{64}$/i, '').replace(/:\w[\w.-]{0,127}$/, '');
        return /^(?:[a-z0-9.-]+:[0-9]+\/)?[a-z0-9]+(?:[._/-]+[a-z0-9]+)*$/.test(name) ? name : '';
    };
    const matches = (saved, live, counts, sameName) => {
        const id = dockerIdentityId(saved.containerId || saved.container_id || saved.id);
        if (matchesDockerIdentityId(id, live?.containerId, counts)) return true;
        // A surviving original or an ambiguous prefix takes precedence over all name-based recovery.
        if (!sameName || !live?.containerId || !counts || live.incompleteInventory || (id && counts.has(id.slice(0, 12)))) return false;
        const fingerprint = String(saved.templateFingerprint || '').trim().toLowerCase();
        const project = saved.composeProject || saved.compose_project || '';
        const service = saved.composeService || '';
        if (fingerprint && (!fullId.test(fingerprint) || fingerprint !== live.templateFingerprint)) return false;
        if (project && project !== live.composeProject) return false;
        if (service && (!project || service !== live.composeService)) return false;
        if (fingerprint || service) return true;

        // Only upgrade weak identities with an unambiguous live ID and supporting repository evidence.
        if (!id || counts.has('') || !fullId.test(live.containerId) || counts.get(live.containerId.slice(0, 12)) !== 1) return false;
        const repo = repository(saved.image || saved.Image);
        if (!repo || repo !== repository(live.image)) return false;
        if (project) return !live.templateFingerprint && live.manager !== 'dockerman';
        return id.length === 12 && (!live.manager || live.manager === 'dockerman') && !live.composeProject && !live.composeService && fullId.test(live.templateFingerprint || '');
    };
    return Object.freeze({ dockerIdentityId, matchesDockerIdentityId, matches, repository });
}));
