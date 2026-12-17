(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./folderviewplus.theme-integration.js'));
        return;
    }
    root.FolderViewPlusRuntimeStateObservers = factory(root.FolderViewPlusFoundationModules?.themeIntegration);
    root.FolderViewPlusRuntimeStateObserversModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(themeIntegration) {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);

    const normalizeExpandedStateMap = (value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return {};
        }
        const next = {};
        for (const [rawId, expanded] of Object.entries(value)) {
            const id = String(rawId || '').trim();
            if (!id) {
                continue;
            }
            next[id] = expanded === true;
        }
        return next;
    };

    const createExpandedStateController = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || (typeof document !== 'undefined' ? document : null);
        const jq = deps.$;
        const normalizePrefs = typeof deps.normalizePrefs === 'function' ? deps.normalizePrefs : ((value) => value || {});
        const readServerMap = typeof deps.readServerMap === 'function' ? deps.readServerMap : (() => ({}));
        const writeServerMap = typeof deps.writeServerMap === 'function' ? deps.writeServerMap : (() => {});
        const readFolders = typeof deps.readFolders === 'function' ? deps.readFolders : (() => ({}));
        const storageWriter = deps.storageWriter || null;
        const storageKey = String(deps.storageKey || '').trim();
        const syncDelayMs = Number.isFinite(Number(deps.syncDelayMs)) ? Math.max(0, Number(deps.syncDelayMs)) : 420;
        const prefsType = String(deps.type || '').trim();
        const preferenceCoordinator = deps.preferenceCoordinator || null;
        const readPrefs = typeof deps.readPrefs === 'function' ? deps.readPrefs : (() => ({}));
        const draftKey = storageKey && storageKey + '.pending';
        const readDraft = () => {
            try {
                return draftKey ? normalizeExpandedStateMap(JSON.parse(win.sessionStorage?.getItem(draftKey) || '{}')) : {};
            } catch (_error) {
                return {};
            }
        };

        let syncTimer = null;
        let syncInFlight = false;
        let syncQueued = false;
        let lifecycleHooksBound = false;
        let latestStateMap = {};
        const draftIntents = new Map(Object.entries(readDraft()));
        const pendingIntents = new Map(draftIntents);
        const persistDraft = () => {
            if (!draftKey) return;
            try {
                if (draftIntents.size) win.sessionStorage?.setItem(draftKey, JSON.stringify(Object.fromEntries(draftIntents)));
                else win.sessionStorage?.removeItem(draftKey);
            } catch (_error) {
                // Persistence is best effort if storage is disabled.
            }
        };

        const readLocalMap = () => {
            try {
                const raw = win.localStorage && storageKey ? win.localStorage.getItem(storageKey) : '';
                if (!raw) {
                    return {};
                }
                return normalizeExpandedStateMap(JSON.parse(raw));
            } catch (_error) {
                return {};
            }
        };

        const writeLocalMap = (map) => {
            try {
                if (!win.localStorage || !storageKey) {
                    return;
                }
                const serialized = JSON.stringify(normalizeExpandedStateMap(map));
                if (storageWriter && typeof storageWriter.setItem === 'function') {
                    storageWriter.setItem(storageKey, serialized, { delayMs: 80, idle: true });
                } else {
                    win.localStorage.setItem(storageKey, serialized);
                }
            } catch (_error) {
                // Best effort only.
            }
        };

        const readServerExpandedStateMap = () => normalizeExpandedStateMap(readServerMap() || {});

        const writeServerExpandedStateMap = (map) => {
            latestStateMap = normalizeExpandedStateMap(map);
            writeServerMap(latestStateMap);
        };

        const syncExpandedStateToServer = async () => {
            const request = deps.requestClient || win.FolderViewPlusRequest;
            const coordinatorAvailable = preferenceCoordinator && typeof preferenceCoordinator.save === 'function';
            if ((!coordinatorAvailable && (!request || typeof request.postJson !== 'function')) || !prefsType) {
                return;
            }
            if (syncInFlight) {
                syncQueued = true;
                return;
            }

            if (!pendingIntents.size) return;
            const submitted = new Map(pendingIntents);
            const payloadMap = Object.fromEntries(submitted);
            const releaseDraft = () => {
                for (const [id, expanded] of submitted) {
                    if (draftIntents.get(id) === expanded) draftIntents.delete(id);
                }
                persistDraft();
            };

            syncInFlight = true;
            try {
                const nextPrefs = preferenceCoordinator && typeof preferenceCoordinator.save === 'function'
                    ? normalizePrefs(await preferenceCoordinator.save(prefsType, {
                        expandedFolderState: payloadMap
                    }, {
                        currentPrefs: readPrefs(),
                        immediate: true,
                        waitForRetry: true,
                        onDurablyQueued: releaseDraft
                    }))
                    : normalizePrefs((await request.postJson('/plugins/folderview.plus/server/prefs.php', {
                        type: prefsType,
                        prefs: JSON.stringify({
                            expandedFolderState: payloadMap
                        })
                    }, {
                        retries: 0,
                        retryDelayMs: 260
                    }))?.prefs || {});
                const committedMap = normalizeExpandedStateMap(nextPrefs.expandedFolderState || { ...readServerExpandedStateMap(), ...payloadMap });
                for (const [id, expanded] of submitted) {
                    if (pendingIntents.get(id) === expanded) pendingIntents.delete(id);
                }
                releaseDraft();
                // The coordinator can publish an older response before resolving.
                const reconciled = { ...committedMap, ...Object.fromEntries(pendingIntents) };
                writeLocalMap(reconciled);
                writeServerExpandedStateMap(reconciled);
                if (pendingIntents.size) syncQueued = true;
            } catch (_error) {
                // Best effort only; local persistence still retains behavior.
            } finally {
                syncInFlight = false;
                if (syncQueued) {
                    syncQueued = false;
                    scheduleExpandedStateSync();
                }
            }
        };

        const scheduleExpandedStateSync = () => {
            if (syncTimer) {
                win.clearTimeout(syncTimer);
            }
            syncTimer = win.setTimeout(() => {
                syncTimer = null;
                syncExpandedStateToServer();
            }, syncDelayMs);
        };

        const buildStateMap = (folders, previousFolders = {}, serverMap = {}) => {
            const source = folders && typeof folders === 'object' ? folders : {};
            const previous = previousFolders && typeof previousFolders === 'object' ? previousFolders : {};
            const persistedServer = normalizeExpandedStateMap(serverMap);
            const persistedLocal = readLocalMap();
            const resolved = {};
            for (const id of pendingIntents.keys()) {
                if (!Object.hasOwn(source, id)) {
                    pendingIntents.delete(id);
                    draftIntents.delete(id);
                }
            }
            for (const [id, folder] of Object.entries(source)) {
                if (pendingIntents.has(id)) {
                    resolved[id] = pendingIntents.get(id);
                    continue;
                }
                if (Object.prototype.hasOwnProperty.call(persistedServer, id)) {
                    resolved[id] = persistedServer[id] === true;
                    continue;
                }
                if (Object.prototype.hasOwnProperty.call(persistedLocal, id)) {
                    resolved[id] = persistedLocal[id] === true;
                    continue;
                }
                resolved[id] = (previous[id]?.status?.expanded === true) || folder?.settings?.expand_tab === true;
            }
            writeLocalMap(resolved);
            writeServerExpandedStateMap(resolved);
            persistDraft();
            if (pendingIntents.size && !syncTimer && !syncInFlight) scheduleExpandedStateSync();
            return resolved;
        };

        const persistStateMap = (map, syncServer = true) => {
            const normalized = normalizeExpandedStateMap(map);
            for (const [id, expanded] of Object.entries(normalized)) {
                if (latestStateMap[id] !== expanded) {
                    pendingIntents.set(id, expanded);
                    draftIntents.set(id, expanded);
                }
            }
            persistDraft();
            writeLocalMap(normalized);
            writeServerExpandedStateMap(normalized);
            if (syncServer && pendingIntents.size) scheduleExpandedStateSync();
        };

        const persistStateFromGlobal = (syncServer = true) => {
            const previous = readServerExpandedStateMap();
            const map = {};
            for (const id of deps.readPreservedIds?.() || []) {
                if (Object.prototype.hasOwnProperty.call(previous, id)) map[id] = previous[id];
            }
            for (const [id, folder] of Object.entries(readFolders() || {})) {
                map[id] = folder?.status?.expanded === true;
            }
            if (typeof deps.onPersistFromGlobal === 'function') {
                deps.onPersistFromGlobal(map);
            }
            persistStateMap(map, syncServer);
        };

        const readStateFromDom = () => {
            const map = {};
            const seen = new Set();
            jq?.('button.folder-dropdown').each((_, node) => {
                const className = String(node.className || '');
                const match = className.match(/(?:^|\s)dropDown-([A-Za-z0-9_.:-]+)(?:\s|$)/);
                if (!match || !match[1]) {
                    return;
                }
                const id = String(match[1]);
                if (seen.has(id)) {
                    return;
                }
                seen.add(id);
                map[id] = String(jq(node).attr('active') || '').toLowerCase() === 'true';
            });
            return map;
        };

        const persistStateFromDom = () => {
            const domState = readStateFromDom();
            if (!Object.keys(domState).length) {
                return;
            }
            writeLocalMap({ ...readLocalMap(), ...domState, ...Object.fromEntries(pendingIntents) });
        };

        const ensureLifecycleHooks = () => {
            if (lifecycleHooksBound || !doc || !win?.addEventListener) {
                return;
            }
            lifecycleHooksBound = true;
            win.addEventListener('pagehide', persistStateFromDom, { passive: true });
            win.addEventListener('beforeunload', persistStateFromDom, { passive: true });
            doc.addEventListener('visibilitychange', () => {
                if (doc.hidden) {
                    persistStateFromDom();
                }
            });
        };

        return Object.freeze({
            normalizeExpandedStateMap,
            readLocalMap,
            readServerExpandedStateMap,
            buildStateMap,
            persistStateMap,
            persistStateFromGlobal,
            readStateFromDom,
            persistStateFromDom,
            ensureLifecycleHooks,
            scheduleExpandedStateSync,
            syncExpandedStateToServer
        });
    };

    const createThemeReflowController = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || (typeof document !== 'undefined' ? document : null);
        const scheduleReflow = typeof deps.scheduleReflow === 'function' ? deps.scheduleReflow : (() => {});
        const onQueueReason = typeof deps.onQueueReason === 'function' ? deps.onQueueReason : null;
        const viewportReason = String(deps.viewportReason || 'viewport-change');
        const viewportDelayMs = Number.isFinite(Number(deps.viewportDelayMs)) ? Math.max(0, Number(deps.viewportDelayMs)) : 48;
        const themeDelayMs = Number.isFinite(Number(deps.themeDelayMs)) ? Math.max(0, Number(deps.themeDelayMs)) : 40;
        const themeReasonPrefix = String(deps.themeReasonPrefix || 'theme');

        let viewportBound = false;
        let themeReflowBound = false;
        let themeUnsubscribe = null;
        let viewportReapply = null;
        let themeReflowTimer = null;

        const bindViewportWidthSync = () => {
            if (viewportBound || !win?.addEventListener) {
                return;
            }
            viewportBound = true;
            const reapply = () => scheduleReflow(viewportReason, viewportDelayMs);
            viewportReapply = reapply;
            win.addEventListener('resize', reapply, { passive: true });
            win.addEventListener('orientationchange', reapply, { passive: true });
        };

        const queueThemeReflow = (reason = 'theme-change') => {
            const nextReason = String(reason || 'theme-change');
            if (themeReflowTimer !== null) {
                win.clearTimeout(themeReflowTimer);
            }
            themeReflowTimer = win.setTimeout(() => {
                themeReflowTimer = null;
                onQueueReason?.(nextReason);
                scheduleReflow(`${themeReasonPrefix}:${nextReason}`, 20);
            }, themeDelayMs);
        };

        const bindThemeReflow = () => {
            if (themeReflowBound || !doc) {
                return;
            }
            themeReflowBound = true;
            const integration = win?.FolderViewPlusFoundationModules?.themeIntegration || themeIntegration;
            themeUnsubscribe = integration?.observeThemeChanges(queueThemeReflow, { document:doc, window:win,
                onSuspend:() => { if (themeReflowTimer !== null) win.clearTimeout(themeReflowTimer); themeReflowTimer = null; } });
            win?.addEventListener?.('pagehide', dispose);
        };
        const dispose = (event = null) => {
            if (event?.persisted) return;
            if (themeReflowTimer !== null) win.clearTimeout(themeReflowTimer);
            themeReflowTimer = null; themeUnsubscribe?.(); themeUnsubscribe = null;
            if (viewportReapply) {
                win?.removeEventListener?.('resize', viewportReapply);
                win?.removeEventListener?.('orientationchange', viewportReapply);
            }
            win?.removeEventListener?.('pagehide', dispose);
            viewportReapply = null; viewportBound = false; themeReflowBound = false;
        };

        return Object.freeze({
            bindViewportWidthSync,
            queueThemeReflow,
            bindThemeReflow, dispose
        });
    };

    // Batch width changes for the affected previews. Height changes caused by
    // wrapping must not schedule another layout pass.
    const createPreviewLayoutObserver = (win = fallbackWindow) => {
        if (typeof win?.ResizeObserver !== 'function' || !win.requestAnimationFrame) return null;
        const layouts = new Map();
        const changed = new Set();
        let frame = null;
        const reflow = () => {
            frame = null;
            const targets = [...changed];
            changed.clear();
            for (const target of targets) {
                const layout = layouts.get(target);
                if (!target.isConnected) remove(target);
                else if (layout?.width > 0 && !target.classList.contains('fv-preview-deferred')) layout.callback(target);
            }
        };
        const observer = new win.ResizeObserver(entries => {
            for (const { target, contentRect } of entries) {
                const layout = layouts.get(target);
                if (!layout) continue;
                const width = Math.floor(contentRect.width);
                if (layout.width !== null && layout.width !== width && width > 0) changed.add(target);
                layout.width = width;
            }
            if (changed.size && frame === null) frame = win.requestAnimationFrame(reflow);
        });
        const observe = (target, callback) => {
            const layout = layouts.get(target);
            if (layout) layout.callback = callback;
            else {
                layouts.set(target, { width: null, callback });
                observer.observe(target);
            }
        };
        const remove = target => {
            if (layouts.delete(target)) observer.unobserve(target);
            changed.delete(target);
        };
        const clear = () => {
            observer.disconnect();
            layouts.clear();
            changed.clear();
            if (frame !== null) win.cancelAnimationFrame(frame);
            frame = null;
        };
        const discardDisconnected = () => {
            for (const target of layouts.keys()) if (!target.isConnected) remove(target);
        };
        return { observe, remove, clear, discardDisconnected };
    };

    return Object.freeze({
        createPreviewLayoutObserver,
        createExpandedStateController,
        createThemeReflowController
    });
}));
