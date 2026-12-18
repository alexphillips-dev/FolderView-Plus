// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./folder.webui-profiles.js'), require('./folderviewplus.membership.js').runtimeMemberModel);
        return;
    }
    root.FolderViewPlusMemberIdentity = factory(root.FolderViewPlusFoundationModules?.folderWebuiProfiles, root.FolderViewPlusFoundationModules?.runtimeMemberModel);
    root.FolderViewPlusMemberIdentityModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(webuiProfiles, memberModel) {
    'use strict';

    const asObject = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const asString = (value) => String(value ?? '').trim();
    const uniqueStrings = (value) => Array.from(new Set(
        (Array.isArray(value) ? value : [])
            .map(asString)
            .filter(Boolean)
    ));
    const normalizedIdentityKind = (value, fallback = 'docker') => (
        asString(value).toLowerCase() === 'vm' ? 'vm' : fallback
    );
    const readLabels = (entry) => asObject(
        entry?.info?.Config?.Labels
        || entry?.Config?.Labels
        || entry?.Labels
        || entry?.labels
    );
    const normalizeMountDestinations = (entry) => uniqueStrings(
        (Array.isArray(entry?.Mounts) ? entry.Mounts : (Array.isArray(entry?.info?.Mounts) ? entry.info.Mounts : []))
            .map((mount) => asString(mount?.Destination || mount?.destination || mount?.Target || mount?.target))
    ).sort();
    const normalizeMemberIdentity = (value, fallbackKind = 'docker') => {
        const source = asObject(value);
        const kind = normalizedIdentityKind(source.kind || source.type, fallbackKind);
        if (kind === 'vm') {
            return {
                kind,
                uuid: asString(source.uuid || source.id).toLowerCase()
            };
        }
        const identity = {
            kind,
            containerId: asString(source.containerId || source.container_id || source.id).replace(/^sha256:/i, '').slice(0, 64),
            image: asString(source.image || source.Image),
            imageId: asString(source.imageId || source.image_id || source.shortImageId).replace(/^sha256:/i, '').slice(0, 64),
            composeProject: asString(source.composeProject || source.compose_project),
            template: asString(source.template),
            mountDestinations: uniqueStrings(source.mountDestinations || source.mount_destinations).sort()
        };
        if (source.composeService) identity.composeService = asString(source.composeService);
        const templateFingerprint = asString(source.templateFingerprint).toLowerCase();
        if (/^[a-f0-9]{64}$/.test(templateFingerprint)) identity.templateFingerprint = templateFingerprint;
        return identity;
    };
    const hasUsefulIdentity = (identity) => identity?.kind === 'vm'
        ? Boolean(identity.uuid)
        : Boolean(identity?.containerId || identity?.image || identity?.imageId);
    const buildRuntimeIdentity = (type, entry) => {
        const source = asObject(entry);
        if (asString(type).toLowerCase() === 'vm') {
            return normalizeMemberIdentity({
                kind: 'vm',
                uuid: source.uuid || source.UUID || source.id
            }, 'vm');
        }
        const labels = readLabels(source);
        const facts = memberModel.runtimeMemberIdentityFacts(type, source);
        const identity = normalizeMemberIdentity({
            kind: 'docker',
            containerId: facts.containerId,
            image: facts.image,
            imageId: source.shortImageId || source.ImageID || source.imageId,
            composeProject: facts.composeProject,
            composeService: facts.composeService,
            template: labels['net.unraid.docker.template'] || labels['net.unraid.docker.xml'],
            templateFingerprint: facts.templateFingerprint,
            mountDestinations: normalizeMountDestinations(source)
        }, 'docker');
        // Runtime-only constraints never become saved owner keys.
        if (facts.manager) identity.manager = facts.manager;
        if (facts.incompleteInventory) identity.incompleteInventory = true;
        return identity;
    };
    const retainIdentityEvidence = (type, saved, live) => {
        if (type !== 'docker' || !live) return live;
        const next = normalizeMemberIdentity(live);
        if (!saved) return next;
        if (!memberModel.dockerImageRepository(next.image) && memberModel.dockerImageRepository(saved.image)) {
            next.image = saved.image;
        }
        if (next.containerId?.length === 12 && saved.containerId?.length === 64 && saved.containerId.startsWith(next.containerId)) {
            next.containerId = saved.containerId;
        }
        for (const key of ['image', 'composeProject', 'composeService', 'templateFingerprint']) {
            if (!next[key] && saved[key]) next[key] = saved[key];
        }
        return next;
    };
    const normalizeIdentityMap = (value, type = 'docker') => {
        const source = Array.isArray(value) ? Object.assign({}, value) : asObject(value);
        const result = {};
        Object.entries(source).forEach(([rawName, rawIdentity]) => {
            const name = asString(rawName);
            if (!name) {
                return;
            }
            const identity = normalizeMemberIdentity(rawIdentity, type === 'vm' ? 'vm' : 'docker');
            if (hasUsefulIdentity(identity)) {
                result[name] = identity;
            }
        });
        return result;
    };
    const identitiesEqual = (left, right) => JSON.stringify(normalizeMemberIdentity(left, left?.kind || 'docker'))
        === JSON.stringify(normalizeMemberIdentity(right, right?.kind || 'docker'));

    const buildRuntimeIndex = (type, runtimeEntries) => {
        const source = asObject(runtimeEntries);
        const byName = new Map();
        Object.entries(source).forEach(([fallbackName, entry]) => {
            const name = asString(entry?.info?.Name || entry?.Name || entry?.name || fallbackName);
            if (!name) {
                return;
            }
            byName.set(name, {
                name,
                entry,
                identity: buildRuntimeIdentity(type, entry)
            });
        });
        return byName;
    };

    const resolveRenameCandidate = (type, savedIdentity, availableEntries, prefixCounts = null) => {
        const entries = Array.from(availableEntries || []);
        if (!savedIdentity) return { status: 'missing-identity', candidate: null };
        const counts = prefixCounts || memberModel.memberIdentityPrefixCounts(entries.map((entry) => entry.identity));
        const matches = entries.filter((entry) => memberModel.matchesSavedMemberIdentity(type, savedIdentity, entry.identity, counts, false));
        return matches.length === 1
            ? { status: 'resolved', candidate: matches[0] }
            : { status: matches.length > 1 ? 'ambiguous' : 'not-found', candidate: null };
    };

    const renameListEntry = (value, oldName, newName) => uniqueStrings(value).map((entry) => entry === oldName ? newName : entry);
    const renameActionTargets = (actions, oldName, newName) => (Array.isArray(actions) ? actions : []).map((action) => {
        if (!action || typeof action !== 'object') {
            return action;
        }
        const next = { ...action };
        ['containers', 'conatiners'].forEach((key) => {
            if (Array.isArray(next[key])) {
                next[key] = renameListEntry(next[key], oldName, newName);
            }
        });
        return next;
    });

    const reconcileFolders = (type, folders, runtimeEntries) => {
        const safeType = asString(type).toLowerCase() === 'vm' ? 'vm' : 'docker';
        const runtimeByName = buildRuntimeIndex(safeType, runtimeEntries);
        const prefixCounts = memberModel.memberIdentityPrefixCounts(Array.from(runtimeByName.values(), (entry) => entry.identity));
        const liveNames = new Set(runtimeByName.keys());
        const claimedNames = new Set();
        const output = {};
        const patches = {};
        const diagnostics = { backfilled: 0, renamed: 0, ambiguous: [], unresolved: [] };

        Object.entries(asObject(folders)).forEach(([folderId, rawFolder]) => {
            const folder = { ...asObject(rawFolder) };
            folder.containers = uniqueStrings(folder.containers);
            folder.memberIdentities = normalizeIdentityMap(folder.memberIdentities || folder.member_identities, safeType);
            folder.hiddenPreviewMembers = uniqueStrings(folder.hiddenPreviewMembers || folder.hidden_preview);
            folder.actions = Array.isArray(folder.actions) ? folder.actions.map((action) => ({ ...asObject(action) })) : [];
            folder.settings = { ...asObject(folder.settings) };
            folder.containers.forEach((name) => {
                if (liveNames.has(name)) {
                    claimedNames.add(name);
                }
            });
            output[folderId] = folder;
        });

        Object.entries(output).forEach(([folderId, folder]) => {
            const renames = Object.create(null);
            const previousIdentities = Object.create(null);
            const memberIdentities = Object.create(null);
            const members = [...folder.containers];
            for (const oldName of members) {
                const live = runtimeByName.get(oldName);
                const savedIdentity = folder.memberIdentities[oldName];
                if (live && memberModel.matchesSavedMemberIdentity(safeType, savedIdentity, live.identity, prefixCounts)) {
                    const next = retainIdentityEvidence(safeType, savedIdentity, live.identity);
                    if (hasUsefulIdentity(next) && !identitiesEqual(savedIdentity, next)) {
                        previousIdentities[oldName] = savedIdentity ?? null;
                        folder.memberIdentities[oldName] = memberIdentities[oldName] = next;
                        diagnostics.backfilled += 1;
                    }
                    continue;
                }
                const resolution = resolveRenameCandidate(safeType, savedIdentity, runtimeByName.values(), prefixCounts);
                if (resolution.status !== 'resolved' || !resolution.candidate || claimedNames.has(resolution.candidate.name)) {
                    const record = { folderId, member: oldName };
                    if (resolution.status === 'ambiguous') {
                        diagnostics.ambiguous.push(record);
                    } else if (resolution.status !== 'missing-identity') {
                        diagnostics.unresolved.push(record);
                    }
                    continue;
                }
                const newName = resolution.candidate.name;
                folder.containers = renameListEntry(folder.containers, oldName, newName);
                folder.hiddenPreviewMembers = renameListEntry(folder.hiddenPreviewMembers, oldName, newName);
                folder.actions = renameActionTargets(folder.actions, oldName, newName);
                if (typeof webuiProfiles?.renameProfileMember === 'function') {
                    folder.settings.webui_profiles = webuiProfiles.renameProfileMember(folder.settings.webui_profiles, oldName, newName);
                }
                delete folder.memberIdentities[oldName];
                previousIdentities[oldName] = savedIdentity ?? null;
                folder.memberIdentities[newName] = memberIdentities[newName] = retainIdentityEvidence(safeType, savedIdentity, resolution.candidate.identity);
                renames[oldName] = newName;
                claimedNames.add(newName);
                diagnostics.renamed += 1;
            }
            if (Object.keys(previousIdentities).length > 0) {
                patches[folderId] = { renames, previousIdentities, memberIdentities };
            }
        });
        return { folders: output, patches, diagnostics };
    };

    const selectEditorMembers = (type, folder, available, fallbackIcon) => {
        const prefixes = memberModel.memberIdentityPrefixCounts(available.map(member => member.Identity));
        return folder.containers.map((name) => {
            const index = available.findIndex(member => member.Name === name);
            const live = index >= 0 ? available.splice(index, 1)[0] : null;
            const saved = folder.memberIdentities?.[name];
            if (live && memberModel.matchesSavedMemberIdentity(type, saved, live.Identity, prefixes)) {
                return { ...live, Identity: retainIdentityEvidence(type, saved, live.Identity) };
            }
            // Keep a single row per member name until the saved reference is removed.
            return { Name: name, Icon: fallbackIcon, Identity: saved, Unavailable: true };
        });
    };

    return Object.freeze({
        normalizeMemberIdentity,
        normalizeIdentityMap,
        buildRuntimeIdentity,
        buildRuntimeIndex,
        resolveRenameCandidate,
        selectEditorMembers,
        reconcileFolders,
        renameListEntry,
        renameActionTargets
    });
}));
