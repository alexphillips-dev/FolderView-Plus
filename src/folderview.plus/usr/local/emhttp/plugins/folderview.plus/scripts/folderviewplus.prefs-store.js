(function(root, factory) {
    const outbox = typeof module === 'object' && module.exports
        ? require('./folderviewplus.prefs-outbox.js') : root.FolderViewPlusFoundationModules?.prefsOutbox;
    const api = factory(root, outbox);
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
        return;
    }
    root.FolderViewPlusPrefsStore = api;
    root.FolderViewPlusPrefsStoreModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(root, outboxApi) {
    const STORAGE_PREFIX = 'fvplus.prefs.outbox.v1.';
    const CHANNEL_NAME = 'fvplus-prefs-sync-v1';
    const DEFAULT_DEBOUNCE_MS = 160;
    const DEFAULT_RETRY_DELAY_MS = 1200;
    const MAX_CONFLICT_RETRIES = 2;
    const DASHBOARD_LAYOUT_TRANSITION_LIMIT = 16;
    const DASHBOARD_LAYOUT_STORAGE_KEYS = Object.freeze({
        docker: 'fv.support.bundle.dashboard.layout.docker.v1',
        vm: 'fv.support.bundle.dashboard.layout.vm.v1'
    });

    const { isPlainObject, cloneValue, mergeValues, patchIsEmpty } = outboxApi;
    const mergePatch = (base, patch) => outboxApi.applyStartOrderBatchChanges(outboxApi.applyFolderVisibilityChanges(mergeValues(base, patch)));
    const cleanPatch = (patch, baseline = null) => {
        if (!isPlainObject(patch)) return {};
        return Object.fromEntries(Object.entries(patch).flatMap(([key, value]) => {
            if (key === '_metadata') return [];
            const previous = baseline?.[key];
            const next = isPlainObject(value) && key !== 'folderDefaults' ? cleanPatch(value, previous) : cloneValue(value);
            const unchanged = isPlainObject(value) && key !== 'folderDefaults' ? Object.keys(next).length === 0 : JSON.stringify(value) === JSON.stringify(previous);
            return isPlainObject(baseline) && unchanged ? [] : [[key, next]];
        }));
    };

    const protectDashboardLayoutFromBroadPrefsWrite = (prefs, options = {}) => {
        if (!isPlainObject(prefs) || options.allowDashboardLayoutWrite === true) {
            return prefs;
        }
        const dashboard = prefs.dashboard;
        if (!isPlainObject(dashboard) || !Object.prototype.hasOwnProperty.call(dashboard, 'layout')) {
            return prefs;
        }
        const topLevelKeys = Object.keys(prefs).filter((key) => key !== '_metadata');
        const dashboardKeys = Object.keys(dashboard);
        const layoutOnlyPatch = topLevelKeys.length === 1 && topLevelKeys[0] === 'dashboard'
            && dashboardKeys.length === 1 && dashboardKeys[0] === 'layout';
        if (layoutOnlyPatch) {
            return cloneValue(prefs);
        }
        const next = cloneValue(prefs);
        delete next.dashboard.layout;
        if (Object.keys(next.dashboard).length === 0) {
            delete next.dashboard;
        }
        return next;
    };

    const preferencesChangedMessage = 'Preferences changed in another page. Review and save your changes again.';
    const readRevision = (prefs) => Math.max(0, Number.parseInt(String(prefs?._metadata?.prefsRevision ?? '0'), 10) || 0);
    const normalizeType = (value) => (String(value || '').trim().toLowerCase() === 'vm' ? 'vm' : 'docker');
    const createSourceId = () => `prefs-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
    const createMutationId = (sourceId, generation) => `${sourceId}-${Math.max(0, Number(generation) || 0).toString(36)}`.slice(0, 96);

    const normalizeDashboardLayout = (value, fallback = null) => {
        const normalized = String(value || '').trim().toLowerCase();
        return ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed'].includes(normalized)
            ? normalized
            : fallback;
    };

    const createDashboardLayoutStateStore = (options = {}) => {
        const storage = options.storage || (() => {
            try {
                return options.window?.localStorage || root?.localStorage || null;
            } catch (_error) {
                return null;
            }
        })();
        const now = typeof options.now === 'function' ? options.now : Date.now;
        const transitionLimit = Math.max(4, Number(options.transitionLimit || DASHBOARD_LAYOUT_TRANSITION_LIMIT) || DASHBOARD_LAYOUT_TRANSITION_LIMIT);

        const emptyRecord = (type) => ({
            schemaVersion: 2,
            type: normalizeType(type),
            currentPreference: null,
            preferenceRevision: 0,
            measurementStatus: 'unmeasured',
            measuredLayout: null,
            widgetWidthPx: null,
            folderCount: null,
            folderColumns: null,
            folderRows: null,
            estimatedFolderWidthPx: null,
            memberColumns: null,
            estimatedMemberWidthPx: null,
            measuredAt: null,
            transitions: []
        });
        const isoTimestamp = (value = null) => {
            const date = value ? new Date(value) : new Date(now());
            return Number.isNaN(date.getTime()) ? new Date(now()).toISOString() : date.toISOString();
        };
        const nonNegativeInteger = (value, fallback = null) => {
            const numeric = Number(value);
            return Number.isFinite(numeric) && numeric >= 0 ? Math.floor(numeric) : fallback;
        };
        const normalizeRecord = (type, value = {}) => {
            const base = emptyRecord(type);
            const source = isPlainObject(value) ? value : {};
            const legacyWidth = nonNegativeInteger(source.widgetWidthPx, null);
            const legacyLayout = normalizeDashboardLayout(source.layout, null);
            const measuredLayout = normalizeDashboardLayout(
                source.measuredLayout,
                legacyWidth > 0 ? legacyLayout : null
            );
            const currentPreference = normalizeDashboardLayout(source.currentPreference, legacyLayout);
            const next = {
                ...base,
                currentPreference,
                preferenceRevision: nonNegativeInteger(source.preferenceRevision, 0),
                measuredLayout,
                widgetWidthPx: measuredLayout ? legacyWidth : null,
                folderCount: measuredLayout ? nonNegativeInteger(source.folderCount, 0) : null,
                folderColumns: measuredLayout ? nonNegativeInteger(source.folderColumns, 1) : null,
                folderRows: measuredLayout ? nonNegativeInteger(source.folderRows, 1) : null,
                estimatedFolderWidthPx: measuredLayout ? nonNegativeInteger(source.estimatedFolderWidthPx, 0) : null,
                memberColumns: measuredLayout ? nonNegativeInteger(source.memberColumns, 1) : null,
                estimatedMemberWidthPx: measuredLayout ? nonNegativeInteger(source.estimatedMemberWidthPx, 0) : null,
                measuredAt: measuredLayout ? String(source.measuredAt || source.observedAt || '') || null : null,
                currentPreferenceUpdatedAt: String(source.currentPreferenceUpdatedAt || '') || null,
                transitions: Array.isArray(source.transitions)
                    ? source.transitions.slice(-transitionLimit).filter((entry) => isPlainObject(entry))
                    : []
            };
            next.measurementStatus = !next.currentPreference || !next.measuredLayout
                ? 'unmeasured'
                : (next.measuredLayout === next.currentPreference ? 'measured' : 'stale');
            return next;
        };
        const read = (type) => {
            const resolvedType = normalizeType(type);
            const key = DASHBOARD_LAYOUT_STORAGE_KEYS[resolvedType];
            if (!storage || typeof storage.getItem !== 'function') {
                return emptyRecord(resolvedType);
            }
            try {
                return normalizeRecord(resolvedType, JSON.parse(String(storage.getItem(key) || 'null')) || {});
            } catch (_error) {
                return emptyRecord(resolvedType);
            }
        };
        const write = (type, value) => {
            const resolvedType = normalizeType(type);
            const record = normalizeRecord(resolvedType, value);
            if (storage && typeof storage.setItem === 'function') {
                try {
                    storage.setItem(DASHBOARD_LAYOUT_STORAGE_KEYS[resolvedType], JSON.stringify(record));
                } catch (_error) {
                    // Layout diagnostics must never interfere with preference persistence.
                }
            }
            return record;
        };
        const recordTransition = (type, event = {}) => {
            const resolvedType = normalizeType(type);
            const record = read(resolvedType);
            const requestedLayout = normalizeDashboardLayout(event.requestedLayout, null);
            const previousLayout = normalizeDashboardLayout(event.previousLayout, null);
            const committedLayout = normalizeDashboardLayout(event.committedLayout, null);
            const incomingRevision = nonNegativeInteger(event.preferenceRevision, 0);
            const outcome = String(event.outcome || 'requested').trim().slice(0, 40) || 'requested';
            const source = String(event.source || 'hydration').trim().slice(0, 40) || 'hydration';
            let effectiveOutcome = outcome;
            const commitsPreference = committedLayout && ['committed', 'hydrated', 'reconciled'].includes(outcome);
            const staleRevision = commitsPreference
                && incomingRevision > 0
                && record.preferenceRevision > 0
                && incomingRevision < record.preferenceRevision;
            if (staleRevision) {
                effectiveOutcome = 'ignored-stale';
            } else if (commitsPreference) {
                record.currentPreference = committedLayout;
                record.preferenceRevision = Math.max(record.preferenceRevision, incomingRevision);
                record.currentPreferenceUpdatedAt = isoTimestamp(event.timestamp);
            }
            record.transitions = [...record.transitions, {
                requestedLayout,
                previousLayout,
                committedLayout,
                source,
                preferenceRevision: incomingRevision,
                outcome: effectiveOutcome,
                timestamp: isoTimestamp(event.timestamp)
            }].slice(-transitionLimit);
            return write(resolvedType, record);
        };
        const recordMeasurement = (type, measurement = {}) => {
            const resolvedType = normalizeType(type);
            const record = read(resolvedType);
            const measuredLayout = normalizeDashboardLayout(measurement.measuredLayout, null);
            const widgetWidthPx = nonNegativeInteger(measurement.widgetWidthPx, 0);
            const valid = measurement.renderComplete === true
                && widgetWidthPx > 0
                && Boolean(record.currentPreference)
                && measuredLayout === record.currentPreference;
            if (!valid) {
                return write(resolvedType, record);
            }
            record.measuredLayout = measuredLayout;
            record.widgetWidthPx = widgetWidthPx;
            record.folderCount = nonNegativeInteger(measurement.folderCount, 0);
            record.folderColumns = nonNegativeInteger(measurement.folderColumns, 1);
            record.folderRows = nonNegativeInteger(measurement.folderRows, 1);
            record.estimatedFolderWidthPx = nonNegativeInteger(measurement.estimatedFolderWidthPx, 0);
            record.memberColumns = nonNegativeInteger(measurement.memberColumns, 1);
            record.estimatedMemberWidthPx = nonNegativeInteger(measurement.estimatedMemberWidthPx, 0);
            record.measuredAt = isoTimestamp(measurement.measuredAt);
            return write(resolvedType, record);
        };

        return Object.freeze({ read, recordTransition, recordMeasurement });
    };

    const createPreferenceSaveCoordinator = (options = {}) => {
        const normalizePrefs = typeof options.normalizePrefs === 'function' ? options.normalizePrefs : ((value) => value || {});
        const fetchPrefs = typeof options.fetchPrefs === 'function' ? options.fetchPrefs : null;
        const writePrefs = typeof options.writePrefs === 'function' ? options.writePrefs : null;
        const win = options.window || root || null;
        const storage = options.storage || (() => {
            try {
                return win?.localStorage || null;
            } catch (_error) {
                return null;
            }
        })();
        const storagePrefix = String(options.storagePrefix || STORAGE_PREFIX);
        const sourceId = String(options.sourceId || createSourceId());
        const debounceMs = Math.max(0, Number(options.debounceMs ?? DEFAULT_DEBOUNCE_MS) || 0);
        const retryDelayMs = Math.max(250, Number(options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS) || DEFAULT_RETRY_DELAY_MS);
        const setTimer = typeof options.setTimeout === 'function' ? options.setTimeout : setTimeout;
        const clearTimer = typeof options.clearTimeout === 'function' ? options.clearTimeout : clearTimeout;
        const now = typeof options.now === 'function' ? options.now : Date.now;
        const outbox = outboxApi.createStorage({ storage, prefix: storagePrefix, sourceId, now,
            readRevision, mutationIdFor: generation => createMutationId(sourceId, generation) });
        const states = new Map();
        const subscribers = new Set();
        let broadcastChannel = null;
        const storageKeyForType = (type) => outbox?.key(normalizeType(type)) || `${storagePrefix}${normalizeType(type)}`;
        const newState = (type) => ({
            type: normalizeType(type),
            hydrated: false,
            confirmedPrefs: null,
            optimisticPrefs: null,
            pendingPatch: {},
            pendingCollectionBases: {},
            pendingRecoveryRevision: null,
            inFlightBatch: null,
            retryBatch: null,
            restoring: [],
            externalPatch: {},
            generation: 0,
            settledGeneration: 0,
            publicationGeneration: 0,
            mutationPublicationGeneration: 0,
            flushTimer: null,
            retryTimer: null,
            flushing: false,
            conflictRetries: 0,
            failureStreak: 0,
            lastRetryDelayMs: 0,
            waiters: [],
            status: 'saved',
            lastError: '',
            recoveryConflict: false,
            lastMutationId: '',
            lastBackup: null,
            lastSavedAt: '',
            lastLatencyMs: 0,
            stats: {
                queuedMutations: 0,
                requests: 0,
                commits: 0,
                failures: 0,
                conflicts: 0,
                retries: 0,
                coalescedMutations: 0,
                totalLatencyMs: 0,
                maxLatencyMs: 0
            }
        });
        const getState = (type) => {
            const resolvedType = normalizeType(type);
            if (!states.has(resolvedType)) {
                states.set(resolvedType, newState(resolvedType));
            }
            return states.get(resolvedType);
        };

        const hasQueuedWork = (state) => !patchIsEmpty(state.pendingPatch) || state.restoring.length > 0 || state.retryBatch !== null;
        const buildOptimisticPrefs = (state) => normalizePrefs(
            [state.externalPatch, ...outbox.queuedPatches(state)]
                .reduce(mergePatch, state.confirmedPrefs || normalizePrefs({}))
        );

        const synchronizationSnapshot = (state, emptyValue = '') => ({
            status: state.status,
            hydrated: state.hydrated,
            pending: hasQueuedWork(state) || state.inFlightBatch !== null,
            pendingFieldCount: new Set(outbox.queuedPatches(state).flatMap(Object.keys)).size,
            revision: readRevision(state.confirmedPrefs),
            lastSavedAt: state.lastSavedAt || emptyValue,
            lastLatencyMs: state.lastLatencyMs,
            lastError: state.lastError || emptyValue
        });
        const publicSnapshot = (state, includePrefs = true) => ({
            type: state.type,
            ...synchronizationSnapshot(state),
            ...(state.recoveryConflict ? { recoveryConflict: true } : {}),
            lastMutationId: state.lastMutationId,
            lastBackup: state.lastBackup,
            stats: { ...state.stats },
            ...(includePrefs ? { prefs: state.optimisticPrefs || state.confirmedPrefs || normalizePrefs({}) } : {})
        });

        const emit = (state, showRecoveryConflict = false, dockerOrderSync = '', startupBatchConflict = false) => {
            state.optimisticPrefs = buildOptimisticPrefs(state);
            const snapshot = publicSnapshot(state, true);
            for (const subscriber of subscribers) {
                try {
                    subscriber(snapshot);
                } catch (_error) {
                    // A feature subscriber must not stop preference persistence.
                }
            }
            try {
                if ((showRecoveryConflict || startupBatchConflict) && win?.FolderViewPlusUI?.alert) {
                    const i18n = win.FolderViewPlusI18n;
                    win.FolderViewPlusUI.alert({
                        title: i18n?.t?.('legacy.surface.53ad6f999b1f062f', 'Save failed') || 'Save failed',
                        message: i18n?.serverMessage?.(state.lastError, state.lastError) || state.lastError,
                        tone: 'warning'
                    });
                }
                if (win && typeof win.dispatchEvent === 'function' && typeof win.CustomEvent === 'function') {
                    win.dispatchEvent(new win.CustomEvent('fvplus:prefs-save-state', {
                        detail: { ...publicSnapshot(state, false), recoveryConflict: showRecoveryConflict,
                            ...(dockerOrderSync ? { dockerOrderSync } : {}) }
                    }));
                }
            } catch (_error) {
                // Custom events are an optional integration surface.
            }
        };

        const broadcast = (payload) => {
            try {
                broadcastChannel?.postMessage({ ...payload, sourceId });
            } catch (_error) {
                // Storage events and server hydration remain as fallbacks.
            }
        };

        const publishConfirmedPrefs = (state, prefs, generation, fromHydration = false) => {
            const normalized = normalizePrefs(prefs || {});
            const incomingRevision = readRevision(normalized);
            const currentRevision = readRevision(state.confirmedPrefs);
            const currentGeneration = fromHydration ? state.publicationGeneration : state.mutationPublicationGeneration;
            if (state.hydrated && (incomingRevision < currentRevision
                || (incomingRevision === currentRevision && generation !== undefined && generation !== currentGeneration))) return false;
            state.confirmedPrefs = normalized;
            state.hydrated = true;
            state.publicationGeneration += 1;
            if (!fromHydration) state.mutationPublicationGeneration += 1;
            return true;
        };

        const reconcile = (type, prefs, settings = {}) => {
            const state = getState(type);
            let restoredPendingChanges = false;
            const priorRevision = readRevision(state.confirmedPrefs);
            const accepted = publishConfirmedPrefs(state, prefs, settings.publicationGeneration, settings.fromHydration === true);
            if (settings.notifyPeers && accepted && readRevision(state.confirmedPrefs) > priorRevision) {
                broadcast({ action: 'committed', type: state.type, prefs: state.confirmedPrefs });
            }
            state.externalPatch = outbox.externalPatch(state);
            if (settings.restoreOutbox !== false && !hasQueuedWork(state) && !state.flushing) {
                restoredPendingChanges = outbox.restore(state);
            }
            if (!hasQueuedWork(state) && !state.flushing) {
                state.status = 'saved';
                state.lastError = '';
            }
            emit(state);
            if (restoredPendingChanges && settings.replay !== false) {
                scheduleFlush(state, 0);
            }
            return state.optimisticPrefs;
        };

        const hydrateFromServer = async (type, settings = {}) => {
            if (!fetchPrefs) {
                return getState(type).optimisticPrefs || normalizePrefs({});
            }
            const publicationGeneration = getState(type).publicationGeneration;
            const response = await fetchPrefs(normalizeType(type));
            const prefs = response?.prefs && isPlainObject(response.prefs)
                ? { ...response.prefs, _metadata: response.metadata || response.prefs._metadata || {} }
                : response;
            const optimistic = reconcile(type, prefs || {}, { ...settings, publicationGeneration, fromHydration: true });
            const state = getState(type);
            if (hasQueuedWork(state) && settings.replay !== false) {
                scheduleFlush(state, 0);
            }
            return optimistic;
        };
        const resolveWaiters = (state, generation, value, restored = false) => {
            const remaining = [];
            for (const waiter of state.waiters) {
                if (waiter.drain ? !state.restoring.length && waiter.generation <= state.settledGeneration
                    : !restored && waiter.generation <= generation) {
                    waiter.resolve(value);
                } else {
                    remaining.push(waiter);
                }
            }
            state.waiters = remaining;
        };

        const rejectWaiters = (state, generation, error, restored = false, willRetry = false) => {
            const remaining = [];
            for (const waiter of state.waiters) {
                if (waiter.generation <= generation && (!restored || waiter.drain) && !(willRetry && waiter.waitForRetry)) {
                    waiter.reject(error);
                } else {
                    remaining.push(waiter);
                }
            }
            state.waiters = remaining;
        };

        const scheduleRetry = (state) => {
            if (state.retryTimer || !hasQueuedWork(state)) {
                return;
            }
            const delayMs = Math.min(30000, retryDelayMs * Math.max(1, 2 ** Math.max(0, state.failureStreak - 1)));
            state.lastRetryDelayMs = delayMs;
            state.retryTimer = setTimer(() => {
                state.retryTimer = null;
                state.stats.retries += 1;
                scheduleFlush(state, 0);
            }, delayMs);
        };

        const runFlush = async (state) => {
            if (state.flushing || !hasQueuedWork(state) || !writePrefs) {
                return;
            }
            if (!state.hydrated && fetchPrefs) {
                try {
                    await hydrateFromServer(state.type, { replay: false });
                } catch (_error) {
                    // The write can still proceed without a revision for legacy servers.
                }
            }
            // Hydration can yield while another flush takes the queued work.
            if (state.flushing) return;
            state.restoring = state.restoring.filter(entry => outbox?.isCurrent(entry));
            if (!hasQueuedWork(state)) {
                state.externalPatch = outbox.externalPatch(state);
                state.status = 'saved';
                emit(state);
                resolveWaiters(state, state.generation, state.optimisticPrefs, true);
                return;
            }
            const restored = state.restoring[0] || null;
            const recovered = restored && outbox.recoverOperation(restored);
            if (restored && !recovered) {
                const error = new Error(preferencesChangedMessage);
                outbox.finish(state, restored);
                state.lastError = error.message;
                state.recoveryConflict = true;
                state.status = hasQueuedWork(state) ? 'sync-pending' : 'failed';
                state.stats.failures += 1;
                emit(state, true);
                rejectWaiters(state, state.generation, error, true);
                if (hasQueuedWork(state)) scheduleFlush(state, 0);
                return;
            }
            const { batch, retry } = outbox.prepare(state, restored, recovered);
            const { patch: batchPatch, mutationId, expectedRevision, expectedRecoveryRevision } = batch;
            const batchGeneration = batch.generation ?? state.generation;
            state.flushing = true;
            state.status = 'saving';
            state.lastMutationId = mutationId;
            outbox.persist(state);
            emit(state);
            const startedAt = now();
            const mutationPublicationGeneration = state.mutationPublicationGeneration;
            try {
                if (outbox.recoveryChangedSinceEdit(batch, state)) {
                    throw Object.assign(new Error(preferencesChangedMessage), { status: 422 });
                }
                if (outbox.collectionConflictBeforeWrite(batch, state, restored || retry)) {
                    throw Object.assign(new Error(preferencesChangedMessage), { status: 409, collectionConflict: true });
                }
                state.stats.requests += 1;
                const response = await writePrefs(state.type, batchPatch, {
                    expectedRevision,
                    ...(expectedRecoveryRevision != null ? { expectedRecoveryRevision } : {}),
                    clientMutationId: mutationId
                });
                if (response?.ok === false) {
                    throw new Error(String(response.error || 'Failed to save preferences.'));
                }
                const savedPrefs = response?.prefs && isPlainObject(response.prefs)
                    ? { ...response.prefs, _metadata: response.metadata || response.prefs._metadata || {} }
                    : response;
                const published = publishConfirmedPrefs(state, savedPrefs || mergePatch(state.confirmedPrefs, batchPatch), mutationPublicationGeneration);
                state.lastBackup = response?.backup || null;
                state.inFlightBatch = null;
                if (!outbox.advanceAfterCommit(restored, readRevision(savedPrefs), expectedRevision)) {
                    outbox.finish(state, restored);
                }
                if (!restored) state.settledGeneration = batchGeneration;
                state.flushing = false;
                state.conflictRetries = 0;
                state.failureStreak = 0;
                state.lastRetryDelayMs = 0;
                state.stats.commits += 1;
                state.lastLatencyMs = Math.max(0, now() - startedAt);
                state.stats.totalLatencyMs += state.lastLatencyMs;
                state.stats.maxLatencyMs = Math.max(state.stats.maxLatencyMs, state.lastLatencyMs);
                state.lastSavedAt = new Date(now()).toISOString();
                const startupBatchConflict = Number(response?.startupBatchConflicts) > 0;
                state.lastError = startupBatchConflict ? preferencesChangedMessage : '';
                state.recoveryConflict = false;
                state.status = hasQueuedWork(state) ? 'saving' : 'saved';
                outbox.persist(state);
                state.externalPatch = outbox.externalPatch(state);
                emit(state, false, published && state.type === 'docker' ? response?.dockerOrderSync : '', startupBatchConflict);
                resolveWaiters(state, batchGeneration, state.optimisticPrefs, Boolean(restored));
                broadcast({
                    action: 'committed',
                    type: state.type,
                    mutationId,
                    prefs: state.confirmedPrefs
                });
                if (hasQueuedWork(state)) {
                    scheduleFlush(state, 0);
                }
            } catch (error) {
                state.inFlightBatch = null;
                let { isConflict, recoveredConflict, rejected } = outboxApi.classifyWriteError(error, restored || retry);
                let recoveryConflict = Number(error?.status || error?.httpStatus) === 422;
                if (isConflict && !rejected && fetchPrefs && state.conflictRetries < MAX_CONFLICT_RETRIES) {
                    outbox.beginRebase(state, batch);
                    state.lastError = 'Preferences changed in another page. Rebasing pending changes.';
                    emit(state);
                    try {
                        await hydrateFromServer(state.type, { restoreOutbox: false, replay: false, force: true });
                        recoveryConflict = outbox.recoveryChangedSinceEdit(batch, state);
                        if (recoveryConflict || outbox.collectionChangedSinceEdit(batch, state)) {
                            rejected = true;
                            error = new Error(preferencesChangedMessage);
                        } else {
                            outbox.completeRebase(state, batch);
                            scheduleFlush(state, 0);
                            return;
                        }
                    } catch (refreshError) {
                        error = refreshError;
                    }
                    state.inFlightBatch = null;
                }
                if (rejected) {
                    state.recoveryConflict = Boolean(recoveredConflict || recoveryConflict);
                    state.conflictRetries = 0;
                    if (!restored) state.settledGeneration = batchGeneration;
                    if ((recoveredConflict || recoveryConflict) && fetchPrefs) {
                        try { await hydrateFromServer(state.type, { restoreOutbox: false, replay: false }); } catch (_error) {}
                    }
                    if (!outbox.keepPendingEdit(restored, state, recoveryConflict)) outbox.finish(state, restored);
                } else if (!restored) {
                    if (isConflict) outbox.requeue(state, batch);
                    else state.retryBatch = batch;
                }
                state.flushing = false;
                state.stats.failures += 1;
                state.failureStreak = rejected ? 0 : state.failureStreak + 1;
                state.status = rejected && !hasQueuedWork(state) ? 'failed' : 'sync-pending';
                state.lastError = String(error?.message || error || 'Preference synchronization failed.');
                outbox.persist(state);
                emit(state, Boolean(recoveredConflict || recoveryConflict));
                const willRetry = !rejected && outboxApi.isRetryableSyncError(error);
                rejectWaiters(state, batchGeneration, error, Boolean(restored), willRetry);
                if (rejected && hasQueuedWork(state)) {
                    scheduleFlush(state, 0);
                } else if (willRetry) {
                    scheduleRetry(state);
                }
            }
        };

        function scheduleFlush(state, delayMs = debounceMs) {
            if (state.flushTimer) {
                clearTimer(state.flushTimer);
            }
            state.flushTimer = setTimer(() => {
                state.flushTimer = null;
                runFlush(state);
            }, Math.max(0, Number(delayMs) || 0));
        }

        const save = (type, patch, settings = {}) => {
            const state = getState(type);
            const normalizedPatch = cleanPatch(patch);
            if (patchIsEmpty(normalizedPatch)) {
                return Promise.resolve(state.optimisticPrefs || state.confirmedPrefs || normalizePrefs({}));
            }
            if (!state.hydrated && settings.currentPrefs) {
                reconcile(state.type, settings.currentPrefs, { restoreOutbox: true, force: true });
            }
            if (outbox.viewRecoveryConflict(settings.currentPrefs, state)) {
                return Promise.reject(Object.assign(new Error(preferencesChangedMessage), { status: 422 }));
            }
            if (outbox.pendingRecoveryConflict(state)) {
                return flush(state.type).catch(() => {}).then(() => save(state.type, normalizedPatch, settings));
            }
            const alreadyPending = !patchIsEmpty(state.pendingPatch);
            outbox.queuePatch(state, normalizedPatch, settings.currentPrefs || state.optimisticPrefs || state.confirmedPrefs);
            state.generation += 1;
            state.stats.queuedMutations += 1;
            if (alreadyPending || state.flushing) {
                state.stats.coalescedMutations += 1;
            }
            state.status = state.flushing ? 'saving' : 'sync-pending';
            state.lastError = '';
            state.recoveryConflict = false;
            if (outbox.persist(state)) settings.onDurablyQueued?.();
            emit(state);
            const promise = new Promise((resolve, reject) => {
                state.waiters.push({ generation: state.generation, resolve, reject, waitForRetry: settings.waitForRetry === true });
            });
            scheduleFlush(state, settings.immediate === true ? 0 : debounceMs);
            return promise;
        };

        const flush = (type) => {
            const state = getState(type);
            if (!hasQueuedWork(state) && !state.flushing) {
                return Promise.resolve(state.optimisticPrefs || state.confirmedPrefs || normalizePrefs({}));
            }
            const promise = new Promise((resolve, reject) => {
                state.waiters.push({ generation: state.generation, resolve, reject, drain: true });
            });
            if (hasQueuedWork(state)) {
                scheduleFlush(state, 0);
            }
            return promise;
        };

        const getDiagnostics = () => {
            const types = {};
            for (const type of ['docker', 'vm']) {
                const state = getState(type);
                const stats = { ...state.stats };
                types[type] = {
                    ...synchronizationSnapshot(state, null),
                    averageLatencyMs: stats.commits > 0 ? Math.round(stats.totalLatencyMs / stats.commits) : 0,
                    maxLatencyMs: stats.maxLatencyMs,
                    requests: stats.requests,
                    commits: stats.commits,
                    failures: stats.failures,
                    conflicts: stats.conflicts,
                    retries: stats.retries,
                    failureStreak: state.failureStreak,
                    nextRetryDelayMs: state.lastRetryDelayMs,
                    queuedMutations: stats.queuedMutations,
                    coalescedMutations: stats.coalescedMutations
                };
            }
            return {
                schemaVersion: 1,
                debounceMs,
                retryDelayMs,
                types
            };
        };

        const subscribe = (listener) => {
            if (typeof listener !== 'function') {
                return () => {};
            }
            subscribers.add(listener);
            return () => subscribers.delete(listener);
        };

        const handleStorageEvent = (event) => {
            const key = String(event?.key || '');
            if (!key.startsWith(storagePrefix)) {
                return;
            }
            const type = key.slice(storagePrefix.length).split('.')[0];
            if (type !== 'docker' && type !== 'vm') return;
            const state = getState(type);
            state.externalPatch = outbox.externalPatch(state);
            if (!event?.newValue) {
                if (fetchPrefs) {
                    hydrateFromServer(type, { restoreOutbox: false, replay: false, force: true }).catch(() => {});
                } else {
                    emit(state);
                }
                return;
            }
            if (!patchIsEmpty(state.externalPatch)) {
                state.status = state.flushing ? 'saving' : 'sync-pending';
            }
            emit(state);
        };

        const handleBroadcast = (event) => {
            const message = event?.data;
            if (!isPlainObject(message) || message.sourceId === sourceId || message.action !== 'committed') {
                return;
            }
            reconcile(message.type, message.prefs || {}, { restoreOutbox: false });
        };

        try {
            const Channel = options.BroadcastChannel || win?.BroadcastChannel;
            if (typeof Channel === 'function') {
                broadcastChannel = new Channel(CHANNEL_NAME);
                broadcastChannel.addEventListener('message', handleBroadcast);
            }
        } catch (_error) {
            broadcastChannel = null;
        }
        try {
            win?.addEventListener?.('storage', handleStorageEvent);
            win?.addEventListener?.('online', () => {
                for (const state of states.values()) {
                    if (hasQueuedWork(state) && !state.flushing) {
                        if (state.retryTimer) {
                            clearTimer(state.retryTimer);
                            state.retryTimer = null;
                        }
                        scheduleFlush(state, 0);
                    }
                }
            });
        } catch (_error) {
            // Cross-tab synchronization is best effort.
        }

        return Object.freeze({
            save,
            flush,
            reconcile,
            hydrateFromServer,
            subscribe,
            getSnapshot: (type) => publicSnapshot(getState(type), true),
            getConfirmedPrefs: (type) => getState(type).confirmedPrefs,
            getOptimisticPrefs: (type) => getState(type).optimisticPrefs || getState(type).confirmedPrefs || normalizePrefs({}),
            getDiagnostics,
            mergePatch,
            storageKeyForType
        });
    };
    let defaultCoordinator = null;
    let defaultDashboardLayoutStateStore = null;
    const getDefaultCoordinator = (options = {}) => {
        if (defaultCoordinator) {
            return defaultCoordinator;
        }
        const normalizePrefs = typeof options.normalizePrefs === 'function'
            ? options.normalizePrefs
            : (root?.FolderViewPlusUtils?.normalizePrefs || ((value) => value || {}));
        const request = options.request || root?.FolderViewPlusRequest || null;
        defaultCoordinator = createPreferenceSaveCoordinator({
            ...options,
            window: options.window || root,
            normalizePrefs,
            fetchPrefs: options.fetchPrefs || (async (type) => {
                if (!request?.getJson) {
                    throw new Error('Preference request client is unavailable.');
                }
                return request.getJson(`/plugins/folderview.plus/server/prefs.php?type=${type}&_=${Date.now()}`, {
                    retries: 0,
                    retryDelayMs: 220
                });
            }),
            writePrefs: options.writePrefs || (async (type, patch, context = {}) => {
                if (!request?.postJson) {
                    throw new Error('Preference request client is unavailable.');
                }
                const payload = {
                    type,
                    prefs: JSON.stringify(cleanPatch(patch)),
                    clientMutationId: String(context.clientMutationId || '')
                };
                if (Number(context.expectedRevision) > 0) {
                    payload.expectedRevision = Number(context.expectedRevision);
                }
                if (context.expectedRecoveryRevision != null) {
                    payload.expectedRecoveryRevision = context.expectedRecoveryRevision;
                }
                return request.postJson('/plugins/folderview.plus/server/prefs.php', payload, {
                    retries: 0,
                    retryDelayMs: 260
                });
            })
        });
        return defaultCoordinator;
    };

    const getDefaultDashboardLayoutStateStore = (options = {}) => {
        if (!defaultDashboardLayoutStateStore) {
            defaultDashboardLayoutStateStore = createDashboardLayoutStateStore({
                ...options,
                window: options.window || root
            });
        }
        return defaultDashboardLayoutStateStore;
    };

    return Object.freeze({
        createPreferenceSaveCoordinator,
        getDefaultCoordinator,
        createDashboardLayoutStateStore,
        getDefaultDashboardLayoutStateStore,
        mergePatch,
        cleanPatch,
        protectDashboardLayoutFromBroadPrefsWrite,
        isRetryableSyncError: outboxApi.isRetryableSyncError,
        STORAGE_PREFIX,
        CHANNEL_NAME,
        DASHBOARD_LAYOUT_STORAGE_KEYS,
        DASHBOARD_LAYOUT_TRANSITION_LIMIT
    });
}));
