(function folderViewPlusRuntimeSnapshotScope(window) {
    'use strict';

    const ENDPOINT = '/plugins/folderview.plus/server/runtime_snapshot.php';
    const SCHEMA_VERSION = 1;
    const requestClient = window.FolderViewPlusRequest || null;

    const parsePayload = (payload) => {
        let parsed = payload;
        if (typeof parsed === 'string') {
            parsed = JSON.parse(parsed);
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Runtime snapshot response was empty.');
        }
        if (parsed.ok === false) {
            throw new Error(String(parsed.error || 'Runtime snapshot request failed.'));
        }
        if (String(parsed.kind || '') !== 'runtime_snapshot') {
            throw new Error('Runtime snapshot response kind was invalid.');
        }
        if (Number(parsed.schemaVersion || 0) !== SCHEMA_VERSION) {
            throw new Error('Runtime snapshot schema is not supported.');
        }
        return parsed;
    };

    const parseConfigBootstrapPayload = (payload) => {
        let parsed = payload;
        if (typeof parsed === 'string') {
            parsed = JSON.parse(parsed);
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Combined configuration snapshot response was empty.');
        }
        if (parsed.ok === false) {
            throw new Error(String(parsed.error || 'Combined configuration snapshot request failed.'));
        }
        if (String(parsed.kind || '') !== 'runtime_config_bootstrap' || Number(parsed.schemaVersion || 0) !== SCHEMA_VERSION) {
            throw new Error('Combined configuration snapshot response was invalid.');
        }
        const snapshots = parsed.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : {};
        return {
            ...parsed,
            snapshots: {
                docker: parsePayload(snapshots.docker),
                vm: parsePayload(snapshots.vm)
            }
        };
    };

    const buildUrl = (type, mode = 'state', options = {}) => {
        const safeType = type === 'vm' ? 'vm' : 'docker';
        const safeMode = ['config', 'state', 'full', 'check'].includes(String(mode || '').toLowerCase())
            ? String(mode).toLowerCase()
            : 'state';
        const query = { type: safeType, mode: safeMode };
        if (safeType === 'vm' && safeMode === 'full' && options?.vmPage === true) query.vmPage = 1;
        const since = String(options?.since || '').trim().toLowerCase();
        if (/^[a-f0-9]{64}$/.test(since)) {
            query.since = since;
        }
        if (safeMode === 'check' && options?.includeState === true) query.includeState = 1;
        if (options?.liveUpdateStatus === true && safeType === 'docker' && safeMode !== 'full' && safeMode !== 'config') {
            query.liveupdate = 1;
        }
        if (options?.forceRefresh === true || safeMode === 'check') {
            query.nocache = 1;
        }
        if (Number.isFinite(Number(options?.ttl))) {
            query.ttl = Math.max(0, Math.min(30, Math.round(Number(options.ttl))));
        }
        query._ = String(options?.cacheBust || Date.now());
        if (!requestClient || typeof requestClient.buildUrl !== 'function') {
            throw new Error('FolderView Plus request URL builder is unavailable.');
        }
        return requestClient.buildUrl(ENDPOINT, query);
    };

    const buildConfigBootstrapUrl = (options = {}) => {
        if (!requestClient || typeof requestClient.buildUrl !== 'function') {
            throw new Error('FolderView Plus request URL builder is unavailable.');
        }
        return requestClient.buildUrl(ENDPOINT, {
            type: 'all',
            mode: 'config',
            _: String(options?.cacheBust || Date.now())
        });
    };

    const projectValue = (snapshot, field) => {
        if (field === 'prefsResponse') {
            return {
                ok: true,
                prefs: snapshot?.prefs && typeof snapshot.prefs === 'object' ? snapshot.prefs : {},
                metadata: snapshot?.metadata && typeof snapshot.metadata === 'object' ? snapshot.metadata : {}
            };
        }
        const value = snapshot?.[field];
        if (Array.isArray(value)) {
            return value;
        }
        return value && typeof value === 'object' ? value : {};
    };

    const buildRuntimeOrderKey = (snapshot) => {
        if (!Array.isArray(snapshot?.order) || !Array.isArray(snapshot?.unraidOrder)) return null;
        return JSON.stringify([snapshot.order.map(String), snapshot.unraidOrder.map(String)]);
    };

    const createProjectedBundle = (requestPromise, fields, options = {}) => {
        const objects = options?.objects === true;
        const normalizedPromise = Promise.resolve(requestPromise).then(payload => {
            const snapshot = parsePayload(payload);
            // Text responses already belong exclusively to this render. Preserve the
            // caller's copy when a provider supplies an already decoded snapshot.
            if (!objects || typeof payload === 'string') return snapshot;
            return typeof structuredClone === 'function' ? structuredClone(snapshot) : JSON.parse(JSON.stringify(snapshot));
        });
        if (typeof options?.onSnapshot === 'function') {
            normalizedPromise.then((snapshot) => options.onSnapshot(snapshot)).catch(() => {});
        }
        const fallbackFactories = Array.isArray(options?.fallbackFactories) ? options.fallbackFactories : [];
        return (Array.isArray(fields) ? fields : []).map((field, index) => normalizedPromise
            .then(snapshot => {
                const value = projectValue(snapshot, field);
                if (!objects) return JSON.stringify(value);
                // Grouping may insert folder slots. Keep the server order intact.
                return Array.isArray(value) ? value.slice() : value;
            })
            .catch((error) => {
                const fallbackFactory = fallbackFactories[index];
                if (typeof fallbackFactory === 'function') {
                    return fallbackFactory(error);
                }
                throw error;
            }));
    };

    const projectRequest = (requestPromise, field, fallbackFactory = null, onSnapshot = null) => {
        const normalizedPromise = Promise.resolve(requestPromise).then(parsePayload);
        if (typeof onSnapshot === 'function') {
            normalizedPromise.then((snapshot) => onSnapshot(snapshot)).catch(() => {});
        }
        return normalizedPromise
            .then((snapshot) => JSON.stringify(projectValue(snapshot, field)))
            .catch((error) => {
                if (typeof fallbackFactory === 'function') {
                    return fallbackFactory(error);
                }
                throw error;
            });
    };

    const normalizeRuntimeBoolean = (value) => {
        if (typeof value === 'boolean') {
            return value;
        }
        if (typeof value === 'number') {
            return value === 1;
        }
        return ['1', 'true', 'yes', 'on', 'running', 'started'].includes(String(value || '').trim().toLowerCase());
    };

    const buildRuntimeRowToken = (type, entry) => {
        const safeType = type === 'vm' ? 'vm' : 'docker';
        const source = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {};
        if (safeType === 'vm') {
            return JSON.stringify([
                String(source.uuid || source.id || '').trim(),
                String(source.state || 'unknown').trim().toLowerCase(),
                normalizeRuntimeBoolean(source.autostart)
            ]);
        }
        const info = source.info && typeof source.info === 'object' ? source.info : {};
        const stateNode = info.State && typeof info.State === 'object' ? info.State : {};
        const labels = source.Labels && typeof source.Labels === 'object' ? source.Labels : {};
        const running = Object.prototype.hasOwnProperty.call(source, 'running')
            ? normalizeRuntimeBoolean(source.running)
            : normalizeRuntimeBoolean(stateNode.Running);
        const paused = Object.prototype.hasOwnProperty.call(source, 'paused')
            ? normalizeRuntimeBoolean(source.paused)
            : normalizeRuntimeBoolean(stateNode.Paused);
        const state = String(source.state || '').trim().toLowerCase() || (running ? (paused ? 'paused' : 'running') : 'stopped');
        const identity = String(source.id || source.shortId || source.Id || '').replace(/^sha256:/i, '').slice(0, 12);
        const updated = Object.prototype.hasOwnProperty.call(source, 'Updated') ? source.Updated : stateNode.Updated;
        const folderLabel = String(
            source.folderLabel
            || labels['folderview.plus']
            || labels['folder.view3']
            || labels['folder.view2']
            || labels['folder.view']
            || ''
        ).trim();
        return JSON.stringify([
            identity,
            state,
            running,
            paused,
            normalizeRuntimeBoolean(Object.prototype.hasOwnProperty.call(source, 'autostart') ? source.autostart : stateNode.Autostart),
            typeof updated === 'boolean' ? updated : null,
            typeof source.isRebuildReady === 'boolean' ? source.isRebuildReady : null,
            String(source.manager || stateNode.manager || '').trim(),
            folderLabel
        ]);
    };

    const diffRuntimeRows = (type, previousRows, nextRows) => {
        const previous = previousRows && typeof previousRows === 'object' && !Array.isArray(previousRows) ? previousRows : {};
        const next = nextRows && typeof nextRows === 'object' && !Array.isArray(nextRows) ? nextRows : {};
        const previousKeys = Object.keys(previous);
        const nextKeys = Object.keys(next);
        const previousSet = new Set(previousKeys);
        const nextSet = new Set(nextKeys);
        const added = nextKeys.filter((key) => !previousSet.has(key)).sort((a, b) => a.localeCompare(b));
        const removed = previousKeys.filter((key) => !nextSet.has(key)).sort((a, b) => a.localeCompare(b));
        const changed = [];
        const unchanged = [];
        nextKeys.forEach((key) => {
            if (!previousSet.has(key)) {
                return;
            }
            if (buildRuntimeRowToken(type, previous[key]) === buildRuntimeRowToken(type, next[key])) {
                unchanged.push(key);
            } else {
                changed.push(key);
            }
        });
        changed.sort((a, b) => a.localeCompare(b));
        unchanged.sort((a, b) => a.localeCompare(b));
        return Object.freeze({
            type: type === 'vm' ? 'vm' : 'docker',
            added: Object.freeze(added),
            removed: Object.freeze(removed),
            changed: Object.freeze(changed),
            unchanged: Object.freeze(unchanged),
            structuralChanged: added.length > 0 || removed.length > 0,
            hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0
        });
    };

    // Regrouping replaces the rendered map. Command view keeps saved arrays, so
    // its resolved membership snapshot also participates in invalidation.
    const folderIndexes = new WeakMap();
    const lookupRuntimeFolders = (folders, changedNames, membershipSnapshot = null, getAncestors = null) => {
        if (!folders || typeof folders !== 'object' || !changedNames) return null;
        let index = folderIndexes.get(folders);
        if (!index || index.snapshot !== membershipSnapshot) {
            const byName = new Map();
            for (const [id, folder] of Object.entries(folders)) {
                const members = folder?.containers;
                if (!members || typeof members !== 'object') return null;
                const names = Array.isArray(members)
                    ? membershipSnapshot?.byFolder?.[id]?.liveMembers
                    : Object.keys(members);
                // Unresolved legacy membership requires the existing full scan.
                if (!Array.isArray(names)) return null;
                for (const name of names) {
                    if (!byName.has(name)) byName.set(name, []);
                    byName.get(name).push(id);
                }
            }
            index = { snapshot: membershipSnapshot, byName };
            folderIndexes.set(folders, index);
        }
        const affected = new Set();
        for (const name of changedNames) {
            for (const id of index.byName.get(name) || []) affected.add(id);
        }
        // Use the page's current, normalized hierarchy, including optimistic moves.
        if (getAncestors) {
            for (const id of [...affected]) {
                for (const parent of getAncestors(id)) {
                    if (Object.hasOwn(folders, parent)) affected.add(parent);
                }
            }
        }
        return affected;
    };

    window.FolderViewPlusRuntimeSnapshot = Object.freeze({
        ENDPOINT,
        SCHEMA_VERSION,
        parsePayload,
        parseConfigBootstrapPayload,
        buildUrl,
        buildConfigBootstrapUrl,
        projectValue,
        buildRuntimeOrderKey,
        createProjectedBundle,
        projectRequest,
        buildRuntimeRowToken,
        diffRuntimeRows,
        lookupRuntimeFolders
    });
})(window);
