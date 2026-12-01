// @ts-check
(function dockerRuntimeReconcileModule(root, factory) {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : {});
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(fallbackWindow, require('./docker.runtime.container-model.js'));
        return;
    }
    root.FolderViewPlusDockerRuntimeReconcile = factory(fallbackWindow, root.FolderViewPlusDockerContainerModel);
    root.FolderViewPlusDockerRuntimeReconcileModuleLoaded = true;
}(typeof window !== 'undefined' ? window : {}, function dockerRuntimeReconcileFactory(fallbackWindow, containerModel) {
    'use strict';

    const DEFAULT_INITIAL_DELAY_MS = 220;
    const DEFAULT_POLL_DELAY_MS = 4000;
    const DEFAULT_POLL_COUNT = 2;
    const POST_UPDATE_CALLBACK_WINDOW_MS = 15000;
    const DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME = '__fvplusDockerPostUpdateRefresh';
    const DOCKER_LIFECYCLE_REFRESH_CALLBACK_NAME = '__fvplusDockerLifecycleRefresh';
    const DOCKER_LIFECYCLE_REFRESH_DELAYS_MS = Object.freeze([0, 750, 2000]);
    const DOCKER_LIFECYCLE_ACTIONS = new Set(['start', 'stop', 'pause', 'resume', 'restart']);
    const DOCKER_LIFECYCLE_PREVIEW_SURFACE_SELECTOR = [
        '.folder-preview [data-fv-container-id]',
        '.folder-preview [data-fv-container-name]'
    ].join(', ');
    const DOCKER_LIFECYCLE_STATUS_ICON_SELECTOR = [
        '.fv-preview-status-compact i.fa',
        '.fv-preview-status-inline i.fa',
        'i.started',
        'i.paused',
        'i.stopped'
    ].join(', ');
    const DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE = 'data-fv-lifecycle-icon-class';
    const DOCKER_LIFECYCLE_SURFACE_PENDING_ATTRIBUTE = 'data-fv-lifecycle-pending';

    const normalizeLifecycleId = (value) => String(value || '').trim().split(':').pop().toLowerCase();
    const isLifecycleId = (value) => /^[a-f0-9]{12,64}$/.test(value);
    const getLifecycleEntryIds = (entry) => [entry?.id, entry?.shortId, entry?.info?.Id]
        .map(normalizeLifecycleId).filter(isLifecycleId);
    const getLifecycleTargetType = (request) => ['id', 'name'].includes(request.containerIdentityType)
        ? request.containerIdentityType : (isLifecycleId(normalizeLifecycleId(request.container)) ? 'id' : 'name');
    const getLifecycleKey = (request) => `${getLifecycleTargetType(request)}:${String(request.container || '').trim()}`;
    const resolveLifecycleEntry = (request, entries, getEntryByName) => {
        const token = String(request.container || '').trim();
        if (!token) return null;
        if (getLifecycleTargetType(request) === 'id') {
            const id = normalizeLifecycleId(token);
            if (!isLifecycleId(id)) return null;
            const exact = id.length === 64 ? entries.filter((entry) => getLifecycleEntryIds(entry).includes(id)) : [];
            if (exact.length) return exact.length === 1 ? exact[0] : null;
            const matches = entries.filter((entry) => {
                const ids = getLifecycleEntryIds(entry);
                const candidates = ids.some((candidate) => candidate.length > 12)
                    ? ids.filter((candidate) => candidate.length > 12) : ids;
                return candidates.some((candidate) => candidate.startsWith(id)
                    || (candidate.length === 12 && id.startsWith(candidate)));
            });
            return matches.length === 1 ? matches[0] : null;
        }
        const direct = getEntryByName(token);
        if (direct) return direct;
        const containers = entries.map((entry) => containerModel?.normalizeContainer?.(entry));
        const name = containerModel?.normalizeName?.(token);
        const matches = entries.filter((_, index) => containers[index]?.names?.includes(name));
        return matches.length === 1 ? matches[0] : null;
    };

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || win.document || null;
        const folderEvents = deps.folderEvents || win.folderEvents || null;
        const readDockerListViewMode = typeof deps.readDockerListViewMode === 'function'
            ? deps.readDockerListViewMode
            : (() => 'basic');
        const isDockerHostUpdateCommand = typeof deps.isDockerHostUpdateCommand === 'function'
            ? deps.isDockerHostUpdateCommand
            : (() => false);
        const suspendDockerHostUpdateSync = typeof deps.suspendDockerHostUpdateSync === 'function'
            ? deps.suspendDockerHostUpdateSync
            : (() => 0);
        const isDockerHostUpdateSyncSuspended = typeof deps.isDockerHostUpdateSyncSuspended === 'function'
            ? deps.isDockerHostUpdateSyncSuspended
            : (() => false);
        const refreshDockerRuntimeStateInPlace = typeof deps.refreshDockerRuntimeStateInPlace === 'function'
            ? deps.refreshDockerRuntimeStateInPlace
            : (() => Promise.resolve(false));
        const waitForDockerRenderFrame = typeof deps.waitForDockerRenderFrame === 'function'
            ? deps.waitForDockerRenderFrame
            : (() => Promise.resolve());
        const appendDockerBulkUpdateTrace = typeof deps.appendDockerBulkUpdateTrace === 'function'
            ? deps.appendDockerBulkUpdateTrace
            : (() => false);
        const queueDockerSupportBundlePageSnapshot = typeof deps.queueDockerSupportBundlePageSnapshot === 'function'
            ? deps.queueDockerSupportBundlePageSnapshot
            : (() => {});
        const getDockerHostGuardsApi = typeof deps.getDockerHostGuardsApi === 'function'
            ? deps.getDockerHostGuardsApi
            : (() => null);
        const getDockerRuntimeContainerInfo = typeof deps.getDockerRuntimeContainerInfo === 'function'
            ? deps.getDockerRuntimeContainerInfo
            : (() => null);
        const getDockerRuntimeInfoEntries = typeof deps.getDockerRuntimeInfoEntries === 'function'
            ? deps.getDockerRuntimeInfoEntries
            : (() => []);
        const syncDockerVisibleFoldersFromRuntimeCache = typeof deps.syncDockerVisibleFoldersFromRuntimeCache === 'function'
            ? deps.syncDockerVisibleFoldersFromRuntimeCache
            : (() => 0);
        const resolveDockerLifecycleEntry = (request = {}) => resolveLifecycleEntry(
            request, getDockerRuntimeInfoEntries() || [], getDockerRuntimeContainerInfo
        );
        const defaultLifecycleStateSnapshot = (request = {}) => {
            const state = resolveDockerLifecycleEntry(request)?.info?.State;
            if (!state || typeof state.Running !== 'boolean') return null;
            const active = state.Running === true;
            const paused = state.Paused === true;
            return { state: paused ? 'paused' : (active ? 'running' : 'stopped'), active, paused };
        };
        const defaultLifecycleStateSettled = (request = {}) => {
            const action = String(request?.action || '').trim().toLowerCase();
            const state = defaultLifecycleStateSnapshot(request);
            if (!state) return false;
            if (action === 'stop') return state.active !== true;
            if (action === 'pause') return state.active === true && state.paused === true;
            return ['start', 'resume', 'restart'].includes(action) && state.active === true && state.paused !== true;
        };
        const getDockerLifecyclePreviewSurfaces = (request = {}) => {
            const entry = resolveDockerLifecycleEntry(request);
            const requestId = getLifecycleTargetType(request) === 'id' ? request.container : '';
            const entryIds = [
                requestId,
                entry?.shortId,
                entry?.id,
                entry?.info?.Id
            ].map((value) => String(value || '').replace(/^sha256:/i, '').trim()).filter(Boolean);
            const entryName = String(entry?.name || entry?.info?.Name || '').trim();
            const matchesIdentity = (surface) => {
                const surfaceId = String(surface?.getAttribute?.('data-fv-container-id') || '').replace(/^sha256:/i, '').trim();
                const surfaceName = String(surface?.getAttribute?.('data-fv-container-name') || '').trim();
                const idMatch = surfaceId && entryIds.some((candidate) => (
                    candidate === surfaceId
                    || (candidate.length >= 12 && surfaceId.length >= 12 && candidate.slice(0, 12) === surfaceId.slice(0, 12))
                ));
                return Boolean(idMatch || (entryName && surfaceName === entryName));
            };
            return Array.from(doc?.querySelectorAll?.(DOCKER_LIFECYCLE_PREVIEW_SURFACE_SELECTOR) || [])
                .filter(matchesIdentity);
        };
        const getDockerLifecycleStatusIcons = (surface) => Array.from(
            surface?.querySelectorAll?.(DOCKER_LIFECYCLE_STATUS_ICON_SELECTOR) || []
        );
        const markDockerLifecycleSurfacePending = (request = {}) => {
            const action = String(request?.action || '').trim().toLowerCase();
            const surfaces = getDockerLifecyclePreviewSurfaces(request);
            let iconCount = 0;
            surfaces.forEach((surface) => {
                surface?.setAttribute?.(DOCKER_LIFECYCLE_SURFACE_PENDING_ATTRIBUTE, 'true');
                surface?.setAttribute?.('aria-busy', 'true');
                surface?.setAttribute?.('data-fv-lifecycle-action', action);
                getDockerLifecycleStatusIcons(surface).forEach((icon) => {
                    if (!icon?.hasAttribute?.(DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE)) {
                        icon?.setAttribute?.(DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE, String(icon?.getAttribute?.('class') || ''));
                    }
                    const classNames = String(icon?.getAttribute?.('class') || '')
                        .split(/\s+/)
                        .filter((className) => className && ![
                            'fa-play', 'fa-pause', 'fa-square', 'fa-refresh', 'fa-spin',
                            'started', 'paused', 'stopped', 'green-text', 'orange-text', 'red-text',
                            'fv-preview-status-started', 'fv-preview-status-paused', 'fv-preview-status-stopped',
                            'fv-preview-lifecycle-pending'
                        ].includes(className));
                    icon?.setAttribute?.('class', [...new Set([...classNames, 'fa', 'fa-refresh', 'fa-spin', 'fv-preview-lifecycle-pending'])].join(' '));
                    icon?.setAttribute?.('aria-busy', 'true');
                    iconCount += 1;
                });
            });
            return { surfaces, iconCount };
        };
        const clearDockerLifecycleSurfacePending = (request = {}) => {
            const surfaces = getDockerLifecyclePreviewSurfaces(request);
            let restoredIconCount = 0;
            surfaces.forEach((surface) => {
                getDockerLifecycleStatusIcons(surface).forEach((icon) => {
                    if (icon?.hasAttribute?.(DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE)) {
                        icon?.setAttribute?.('class', String(icon?.getAttribute?.(DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE) || ''));
                        icon?.removeAttribute?.(DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE);
                        restoredIconCount += 1;
                    }
                    icon?.removeAttribute?.('aria-busy');
                });
                surface?.removeAttribute?.(DOCKER_LIFECYCLE_SURFACE_PENDING_ATTRIBUTE);
                surface?.removeAttribute?.('data-fv-lifecycle-action');
                surface?.removeAttribute?.('aria-busy');
            });
            return { surfaces, restoredIconCount };
        };
        const countBusyPreviewActionIcons = () => doc?.querySelectorAll?.([
            '.folder-preview .fv-preview-action-slot i.fa-spin',
            '.folder-preview .fv-preview-action-slot i.fa-spinner',
            '.folder-preview .fv-preview-action-slot i.fa-circle-o-notch',
            `.folder-preview i[${DOCKER_LIFECYCLE_ICON_SNAPSHOT_ATTRIBUTE}]`
        ].join(', ')).length || 0;
        const defaultPrepareLifecycleSurface = (request = {}) => {
            const pendingSurface = markDockerLifecycleSurfacePending(request);
            appendDockerBulkUpdateTrace('lifecycleSurfacePrepared', {
                action: String(request?.action || '').trim().toLowerCase(),
                observedState: defaultLifecycleStateSnapshot(request),
                previewSurfaceCount: pendingSurface.surfaces.length,
                pendingStatusIconCount: pendingSurface.iconCount,
                busyPreviewActionIconCount: countBusyPreviewActionIcons()
            });
            return pendingSurface.surfaces.length > 0;
        };
        const defaultFinalizeLifecycleSurface = (request = {}, outcome = {}) => {
            const entry = resolveDockerLifecycleEntry(request);
            const name = String(entry?.info?.Name || '').trim();
            const restoredSurface = clearDockerLifecycleSurfacePending(request);
            syncDockerVisibleFoldersFromRuntimeCache(name ? new Set([name]) : null);
            const remainingBusyIconCount = countBusyPreviewActionIcons();
            appendDockerBulkUpdateTrace('lifecycleSurfaceFinalized', {
                action: String(request?.action || '').trim().toLowerCase(),
                reason: String(outcome?.reason || '').trim() || 'unknown',
                settled: outcome?.settled === true,
                success: outcome?.success === true,
                attempt: Number(outcome?.attempt || 0),
                observedState: outcome?.observedState || defaultLifecycleStateSnapshot(request),
                matchedRuntimeEntry: Boolean(entry),
                previewSurfaceCount: restoredSurface.surfaces.length,
                restoredStatusIconCount: restoredSurface.restoredIconCount,
                remainingBusyPreviewActionIconCount: remainingBusyIconCount
            });
            queueDockerSupportBundlePageSnapshot('lifecycle-surface-finalized', 80);
            return remainingBusyIconCount === 0;
        };
        const isDockerLifecycleStateSettled = typeof deps.isDockerLifecycleStateSettled === 'function'
            ? deps.isDockerLifecycleStateSettled
            : defaultLifecycleStateSettled;
        const prepareDockerLifecycleSurface = typeof deps.prepareDockerLifecycleSurface === 'function'
            ? deps.prepareDockerLifecycleSurface
            : defaultPrepareLifecycleSurface;
        const getDockerLifecycleStateSnapshot = typeof deps.getDockerLifecycleStateSnapshot === 'function'
            ? deps.getDockerLifecycleStateSnapshot
            : defaultLifecycleStateSnapshot;
        const finalizeDockerLifecycleSurface = typeof deps.finalizeDockerLifecycleSurface === 'function'
            ? deps.finalizeDockerLifecycleSurface
            : defaultFinalizeLifecycleSurface;
        const dockerLifecycleRefreshDelaysMs = Array.isArray(deps.lifecycleRefreshDelaysMs)
            && deps.lifecycleRefreshDelaysMs.length > 0
            ? Object.freeze(deps.lifecycleRefreshDelaysMs.map((delayMs) => Math.max(0, Number(delayMs) || 0)))
            : DOCKER_LIFECYCLE_REFRESH_DELAYS_MS;
        const requestedLifecycleCallbackName = String(deps.lifecycleRefreshCallbackName || '').trim();
        const dockerLifecycleRefreshCallbackName = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(requestedLifecycleCallbackName)
            ? requestedLifecycleCallbackName
            : DOCKER_LIFECYCLE_REFRESH_CALLBACK_NAME;
        const initialDelayMsDefault = Math.max(0, Number(deps.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS) || DEFAULT_INITIAL_DELAY_MS);
        const pollDelayMsDefault = Math.max(0, Number(deps.pollDelayMs ?? DEFAULT_POLL_DELAY_MS) || DEFAULT_POLL_DELAY_MS);

        let dockerPostUpdateRenderReconcilePending = false;
        let dockerPostUpdateRenderReconcileQueued = false;
        let dockerPostUpdateRenderReconcileBound = false;
        let dockerHostOpenDockerPatchBound = false;
        let dockerUpdateActionClickCaptureBound = false;
        let dockerPostUpdateRuntimePollTimer = null;
        let dockerPostUpdateRuntimePollPending = false;
        let dockerPostUpdateRuntimePollIntervalMs = pollDelayMsDefault;
        let dockerPostUpdateRuntimePollRemaining = 0;
        const dockerLifecycleRefreshes = new Map();
        const dockerLifecycleCallbacks = new Map();
        const hasPendingLifecycleActions = () => dockerLifecycleRefreshes.size > 0 || dockerLifecycleCallbacks.size > 0;
        let dockerLifecycleCallbackCount = 0;
        let dockerLifecycleDisposed = false;
        let pendingDockerLifecycleRequest = {};

        const bindDockerContainerContextStatePatch = () => {
            if (!win || (typeof win !== 'object' && typeof win !== 'function')) {
                return false;
            }
            const hostGuards = getDockerHostGuardsApi();
            if (!hostGuards || typeof hostGuards.wrapHostHook !== 'function') {
                return false;
            }
            hostGuards.wrapHostHook('addDockerContainerContext', ({ args, invokeOriginal }) => {
                const containerName = String(args?.[0] || '').trim();
                const runtimeEntry = containerName ? getDockerRuntimeContainerInfo(containerName) : null;
                const menuDiagnostics = win?.FolderViewPlusFoundationModules?.runtimeMenuDiagnostics;
                menuDiagnostics?.recordMenuAction?.({ surface: 'docker', source: menuDiagnostics.nativeDockerMenuSource(),
                    nativeTemplatePresent: typeof args[2] === 'string' && args[2].trim() !== '',
                    pluginTemplatePresent: menuDiagnostics.dockerTemplatePresent(runtimeEntry) });
                const runtimeState = runtimeEntry?.info?.State && typeof runtimeEntry.info.State === 'object'
                    ? runtimeEntry.info.State
                    : null;
                if (runtimeState && typeof runtimeState.Running === 'boolean') {
                    args[3] = runtimeState.Running;
                    args[4] = runtimeState.Running && runtimeState.Paused === true;
                    if (runtimeEntry?.isRebuildReady === true) {
                        args[5] = 2;
                    } else if (typeof runtimeState.Updated === 'boolean') {
                        args[5] = runtimeState.Updated === false ? 1 : 0;
                    }
                    if (typeof runtimeState.Autostart === 'boolean') {
                        args[6] = runtimeState.Autostart;
                    }
                    appendDockerBulkUpdateTrace('lifecycleContextStateResolved', {
                        containerName,
                        running: runtimeState.Running,
                        paused: runtimeState.Running && runtimeState.Paused === true,
                        autostart: runtimeState.Autostart === true
                    });
                }
                return invokeOriginal(...args);
            }, {
                legacyAlias: 'addDockerContainerContext_original',
                captureStep: 'Docker container context hook captured',
                missingMessage: 'Docker host container context hook was unavailable during bootstrap.',
                missingDetails: ['window.addDockerContainerContext was not a function when FolderView Plus initialized.'],
                describeInvocation: (args) => ({
                    container: String(args?.[0] || '').trim(),
                    runtimeStateAvailable: !!getDockerRuntimeContainerInfo(String(args?.[0] || '').trim())?.info?.State
                })
            });
            return true;
        };

        const clearPostUpdateRuntimePoll = () => {
            if (dockerPostUpdateRuntimePollTimer) {
                const cancel = typeof win?.clearTimeout === 'function'
                    ? win.clearTimeout.bind(win)
                    : clearTimeout;
                cancel(dockerPostUpdateRuntimePollTimer);
                dockerPostUpdateRuntimePollTimer = null;
            }
        };

        const schedulePostUpdateRuntimePoll = (reason = 'post-update-runtime-poll', delayMs = pollDelayMsDefault) => {
            if (!isDockerHostUpdateSyncSuspended() || dockerPostUpdateRuntimePollRemaining <= 0) {
                clearPostUpdateRuntimePoll();
                dockerPostUpdateRuntimePollRemaining = 0;
                return;
            }
            if (dockerPostUpdateRuntimePollTimer || dockerPostUpdateRuntimePollPending) {
                return;
            }
            const safeReason = String(reason || '').trim() || 'post-update-runtime-poll';
            const safeDelayMs = Math.max(0, Number(delayMs) || 0);
            const schedule = typeof win?.setTimeout === 'function'
                ? win.setTimeout.bind(win)
                : setTimeout;
            dockerPostUpdateRuntimePollTimer = schedule(() => {
                dockerPostUpdateRuntimePollTimer = null;
                if (!isDockerHostUpdateSyncSuspended()) {
                    dockerPostUpdateRuntimePollRemaining = 0;
                    return;
                }
                dockerPostUpdateRuntimePollRemaining = Math.max(0, dockerPostUpdateRuntimePollRemaining - 1);
                dockerPostUpdateRuntimePollPending = true;
                appendDockerBulkUpdateTrace('postUpdateRuntimePoll', {
                    reason: safeReason,
                    pollDelayMs: dockerPostUpdateRuntimePollIntervalMs,
                    remainingPolls: dockerPostUpdateRuntimePollRemaining
                });
                Promise.resolve(refreshDockerRuntimeStateInPlace({
                    liveUpdateStatus: true,
                    preserveGroupedDom: true
                }))
                    .then((success) => {
                        appendDockerBulkUpdateTrace('postUpdateRuntimePollResult', {
                            reason: safeReason,
                            success: success === true
                        });
                    })
                    .catch(() => {
                        appendDockerBulkUpdateTrace('postUpdateRuntimePollResult', {
                            reason: safeReason,
                            success: false
                        });
                    })
                    .finally(() => {
                        dockerPostUpdateRuntimePollPending = false;
                        if (isDockerHostUpdateSyncSuspended() && dockerPostUpdateRuntimePollRemaining > 0) {
                            schedulePostUpdateRuntimePoll('post-update-runtime-poll', dockerPostUpdateRuntimePollIntervalMs);
                        } else {
                            queueDockerSupportBundlePageSnapshot('post-update-runtime-poll-complete', 80);
                        }
                    });
            }, safeDelayMs);
        };

        const queuePostUpdateRuntimeRefresh = (reason = 'host-update-callback', options = {}) => {
            const tailPolls = Math.max(0, Number(options?.tailPolls ?? 1) || 0);
            suspendDockerHostUpdateSync(POST_UPDATE_CALLBACK_WINDOW_MS);
            dockerPostUpdateRuntimePollRemaining = Math.max(
                dockerPostUpdateRuntimePollRemaining,
                1 + tailPolls
            );
            clearPostUpdateRuntimePoll();
            appendDockerBulkUpdateTrace('postUpdateRuntimeRefreshQueued', {
                reason: String(reason || '').trim() || 'host-update-callback',
                tailPolls
            });
            schedulePostUpdateRuntimePoll(reason, 0);
        };

        const getPostUpdateRefreshCallbackName = () => {
            if (!win || (typeof win !== 'object' && typeof win !== 'function')) {
                return DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME;
            }
            if (typeof win[DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME] !== 'function') {
                win[DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME] = () => {
                    queuePostUpdateRuntimeRefresh('host-update-dialog-callback', { tailPolls: 1 });
                };
            }
            return DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME;
        };

        const queuePostUpdateRenderReconcile = (reason = 'docker-post-folders-creation') => {
            if (!isDockerHostUpdateSyncSuspended()) {
                return;
            }
            const safeReason = String(reason || '').trim() || 'docker-post-folders-creation';
            if (dockerPostUpdateRenderReconcilePending) {
                dockerPostUpdateRenderReconcileQueued = true;
                appendDockerBulkUpdateTrace('postUpdateRenderReconcileQueued', {
                    reason: safeReason
                });
                return;
            }
            dockerPostUpdateRenderReconcilePending = true;
            Promise.resolve()
                .then(() => waitForDockerRenderFrame())
                .then(() => {
                    if (!isDockerHostUpdateSyncSuspended()) {
                        return false;
                    }
                    appendDockerBulkUpdateTrace('postUpdateRenderReconcile', {
                        reason: safeReason
                    });
                    return refreshDockerRuntimeStateInPlace({
                        followupDelayMs: 650,
                        liveUpdateStatus: true,
                        preserveGroupedDom: true
                    });
                })
                .catch(() => {})
                .finally(() => {
                    dockerPostUpdateRenderReconcilePending = false;
                    if (!dockerPostUpdateRenderReconcileQueued) {
                        return;
                    }
                    dockerPostUpdateRenderReconcileQueued = false;
                    if (isDockerHostUpdateSyncSuspended()) {
                        queuePostUpdateRenderReconcile('post-render-requeue');
                    }
                });
        };

        const bindPostUpdateRenderReconcile = () => {
            if (dockerPostUpdateRenderReconcileBound || typeof folderEvents?.addEventListener !== 'function') {
                return;
            }
            folderEvents.addEventListener('docker-post-folders-creation', () => {
                queuePostUpdateRenderReconcile('docker-post-folders-creation');
            });
            dockerPostUpdateRenderReconcileBound = true;
        };

        const armPostUpdateRuntimeReconcileWindow = (durationMs = 0, options = {}) => {
            const resolvedUntil = suspendDockerHostUpdateSync(durationMs);
            const initialDelayMs = Math.max(
                0,
                Number(options?.initialDelayMs ?? initialDelayMsDefault) || 0
            );
            const pollDelayMs = Math.max(
                0,
                Number(options?.pollDelayMs ?? pollDelayMsDefault) || 0
            );
            const pollCount = Math.max(
                1,
                Number(options?.pollCount ?? DEFAULT_POLL_COUNT) || DEFAULT_POLL_COUNT
            );
            appendDockerBulkUpdateTrace('reconcileWindowArmed', {
                durationMs: Math.max(0, Number(durationMs) || 0),
                initialDelayMs,
                pollDelayMs,
                pollCount,
                strategy: 'event-driven-incremental-with-finite-backstops'
            });
            dockerPostUpdateRuntimePollIntervalMs = pollDelayMs;
            dockerPostUpdateRuntimePollRemaining = Math.max(dockerPostUpdateRuntimePollRemaining, pollCount);
            schedulePostUpdateRuntimePoll('reconcile-window-armed', initialDelayMs);
            return resolvedUntil;
        };

        const parseHostUpdateContainerNames = (command) => {
            const rawCommand = String(command || '').trim();
            if (!isDockerHostUpdateCommand(rawCommand)) {
                return [];
            }
            return rawCommand
                .replace(/^\s*update_container(?:\s|$)/i, '')
                .split('*')
                .map((entry) => String(entry || '').trim())
                .filter(Boolean);
        };

        const armForHostCommand = (command, origin = 'host-openDocker') => {
            const rawCommand = String(command || '').trim();
            if (!isDockerHostUpdateCommand(rawCommand)) {
                return false;
            }
            const containerNames = parseHostUpdateContainerNames(rawCommand);
            appendDockerBulkUpdateTrace('hostUpdateCommand', {
                origin: String(origin || '').trim() || 'host-openDocker',
                currentPage: String(win?.location?.pathname || ''),
                listViewMode: readDockerListViewMode(),
                containerCount: containerNames.length,
                containerNames: containerNames.slice(0, 10)
            });
            armPostUpdateRuntimeReconcileWindow(120000, {
                initialDelayMs: initialDelayMsDefault,
                pollDelayMs: pollDelayMsDefault
            });
            queueDockerSupportBundlePageSnapshot('host-update-command', 80);
            return true;
        };

        const bindHostOpenDockerPatch = () => {
            if (dockerHostOpenDockerPatchBound || !win || typeof win !== 'object') {
                return;
            }
            const hostGuards = getDockerHostGuardsApi();
            if (!hostGuards || typeof hostGuards.wrapHostHook !== 'function') {
                return;
            }
            hostGuards.wrapHostHook('openDocker', ({ args, invokeOriginal }) => {
                const rawCommand = String(args?.[0] || '').trim();
                const isUpdateCommand = isDockerHostUpdateCommand(rawCommand);
                const containerNames = parseHostUpdateContainerNames(rawCommand);
                armForHostCommand(args[0], 'host-openDocker');
                if (isUpdateCommand) {
                    const previousCallback = String(args?.[3] || '').trim();
                    args[3] = getPostUpdateRefreshCallbackName();
                    appendDockerBulkUpdateTrace('hostUpdateRefreshCallbackIntercepted', {
                        previousCallback: previousCallback || 'none',
                        replacementCallback: args[3],
                        containerCount: containerNames.length
                    });
                }
                return invokeOriginal(...args);
            }, {
                legacyAlias: 'openDocker_original',
                captureStep: 'Docker openDocker hook captured',
                missingMessage: 'Docker host openDocker hook was unavailable during bootstrap.',
                missingDetails: ['window.openDocker was not a function when FolderView Plus initialized.'],
                describeInvocation: (args) => {
                    const command = String(args?.[0] || '').trim();
                    const isUpdate = isDockerHostUpdateCommand(command);
                    const names = parseHostUpdateContainerNames(command);
                    return {
                        commandType: isUpdate ? 'update_container' : 'other',
                        containerCount: names.length,
                        containerNames: names.slice(0, 10)
                    };
                }
            });
            dockerHostOpenDockerPatchBound = true;
        };

        const shouldArmFromClick = (target) => {
            const actionNode = target instanceof Element
                ? target.closest('#docker_list td.updatecolumn a.exec, #docker_view td.updatecolumn a.exec')
                : null;
            if (!(actionNode instanceof HTMLAnchorElement)) {
                return false;
            }
            const rawOnClick = String(actionNode.getAttribute('onclick') || '').trim();
            const updateText = String(actionNode.closest('td.updatecolumn')?.textContent || '').replace(/\s+/g, ' ').trim();
            return /(?:^|[^A-Za-z0-9_])(?:updateFolder|forceUpdateFolder)\(/.test(rawOnClick)
                || /\b(?:apply update|force update)\b/i.test(updateText);
        };

        const handleUpdateActionClickCapture = (event) => {
            const member = event?.target instanceof Element
                ? event.target.closest('[data-fvplus-update-member]')
                : null;
            const memberName = member?.getAttribute('data-fvplus-update-member');
            if (memberName && getDockerRuntimeContainerInfo(memberName)?.isRebuildReady === true) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            if (!shouldArmFromClick(event?.target)) {
                return;
            }
            appendDockerBulkUpdateTrace('updateActionClick', {
                currentPage: String(win?.location?.pathname || ''),
                listViewMode: readDockerListViewMode()
            });
            armPostUpdateRuntimeReconcileWindow(120000, {
                initialDelayMs: initialDelayMsDefault,
                pollDelayMs: pollDelayMsDefault
            });
            queueDockerSupportBundlePageSnapshot('update-action-click', 80);
        };

        const bindUpdateActionClickCapture = () => {
            if (dockerUpdateActionClickCaptureBound || typeof doc?.addEventListener !== 'function') {
                return;
            }
            doc.addEventListener('click', handleUpdateActionClickCapture, true);
            dockerUpdateActionClickCaptureBound = true;
        };

        const isDockerLifecycleRequest = (request) => {
            const action = String(request?.action || '').trim().toLowerCase();
            const container = String(request?.container || '').trim();
            return DOCKER_LIFECYCLE_ACTIONS.has(action) && container.length > 0;
        };
        const runDockerLifecycleRefresh = (request = {}, failureReason = '') => {
            const action = String(request?.action || '').trim().toLowerCase();
            const container = String(request?.container || '').trim();
            if (dockerLifecycleDisposed || !container) return;
            const refreshKey = getLifecycleKey(request);
            const refresh = {};
            dockerLifecycleRefreshes.set(refreshKey, refresh);
            const isCurrentRefresh = () => !dockerLifecycleDisposed && dockerLifecycleRefreshes.get(refreshKey) === refresh;
            const finalizeGeneration = (outcome = {}) => {
                if (!isCurrentRefresh()) return;
                dockerLifecycleRefreshes.delete(refreshKey);
                if ([...dockerLifecycleCallbacks.values()].some((entry) => getLifecycleKey(entry.request) === refreshKey)) return;
                try {
                    finalizeDockerLifecycleSurface(request, { ...outcome, reason: failureReason || outcome.reason });
                    if (!hasPendingLifecycleActions()) deps.onLifecycleIdle?.();
                } catch (_error) {
                    // Diagnostics and visual cleanup must never break host lifecycle actions.
                }
            };
            appendDockerBulkUpdateTrace('lifecycleRefreshScheduled', {
                action,
                containerId: String(request?.container || '').trim(),
                strategy: 'incremental-runtime-rows',
                attempts: dockerLifecycleRefreshDelaysMs.length
            });
            dockerLifecycleRefreshDelaysMs.forEach((delayMs, attemptIndex) => {
                const schedule = typeof win?.setTimeout === 'function'
                    ? win.setTimeout.bind(win)
                    : setTimeout;
                schedule(() => {
                    if (!isCurrentRefresh()) return;
                    const namedEntry = getLifecycleTargetType(request) === 'name' ? resolveDockerLifecycleEntry(request) : null;
                    Promise.resolve(refreshDockerRuntimeStateInPlace({
                        liveUpdateStatus: true,
                        preserveGroupedDom: true,
                        containerId: namedEntry?.id || namedEntry?.info?.Id || namedEntry?.shortId || container,
                        isCurrent: isCurrentRefresh
                    }))
                        .then((success) => {
                            if (!isCurrentRefresh()) return;
                            const observedState = getDockerLifecycleStateSnapshot(request);
                            const restartWarmupPending = action === 'restart'
                                && attemptIndex === 0
                                && dockerLifecycleRefreshDelaysMs.length > 1;
                            const settled = success === true
                                && restartWarmupPending !== true
                                && isDockerLifecycleStateSettled
                                && isDockerLifecycleStateSettled(request) === true;
                            appendDockerBulkUpdateTrace('lifecycleRefreshResult', {
                                action,
                                containerId: String(request?.container || '').trim(),
                                attempt: attemptIndex + 1,
                                delayMs,
                                success: success === true,
                                settled: settled === true,
                                observedState
                            });
                            if (settled) {
                                finalizeGeneration({
                                    reason: 'settled',
                                    settled: true,
                                    success: success === true,
                                    attempt: attemptIndex + 1,
                                    observedState
                                });
                            } else if (attemptIndex === dockerLifecycleRefreshDelaysMs.length - 1) {
                                finalizeGeneration({
                                    reason: 'attempts-exhausted',
                                    settled: false,
                                    success: success === true,
                                    attempt: attemptIndex + 1,
                                    observedState
                                });
                            }
                        })
                        .catch(() => {
                            if (!isCurrentRefresh()) return;
                            appendDockerBulkUpdateTrace('lifecycleRefreshResult', {
                                action,
                                containerId: String(request?.container || '').trim(),
                                attempt: attemptIndex + 1,
                                delayMs,
                                success: false
                            });
                            if (attemptIndex === dockerLifecycleRefreshDelaysMs.length - 1) {
                                finalizeGeneration({
                                    reason: 'attempts-exhausted',
                                    settled: false,
                                    success: false,
                                    attempt: attemptIndex + 1,
                                    observedState: getDockerLifecycleStateSnapshot(request)
                                });
                            }
                        });
                }, delayMs);
            });
        };
        const removeLifecycleCallback = (name) => {
            const registered = dockerLifecycleCallbacks.get(name);
            if (!registered) return null;
            dockerLifecycleCallbacks.delete(name);
            if (registered.timer !== null) win?.clearTimeout?.(registered.timer);
            if (win?.[name] === registered.callback) delete win[name];
            return registered.request;
        };
        const failLifecycleCallback = (name, reason) => {
            const registered = dockerLifecycleCallbacks.get(name);
            if (!registered) return;
            const request = removeLifecycleCallback(name);
            if (request && !dockerLifecycleDisposed) {
                try { runDockerLifecycleRefresh(request, reason); }
                catch (_error) { /* Host failures must not break page cleanup. */ }
            }
        };
        const disposeLifecycleRefreshes = () => {
            dockerLifecycleDisposed = true;
            dockerLifecycleRefreshes.clear();
            for (const name of dockerLifecycleCallbacks.keys()) removeLifecycleCallback(name);
            if (win?.[dockerLifecycleRefreshCallbackName] === fallbackLifecycleCallback) {
                delete win[dockerLifecycleRefreshCallbackName];
            }
        };
        const fallbackLifecycleCallback = () => {
            if (!dockerLifecycleDisposed) runDockerLifecycleRefresh(pendingDockerLifecycleRequest);
        };
        const bindLifecycleEventControlPatch = () => {
            if (dockerLifecycleDisposed || !win || (typeof win !== 'object' && typeof win !== 'function')) {
                return false;
            }
            if (typeof win[dockerLifecycleRefreshCallbackName] !== 'function') {
                win[dockerLifecycleRefreshCallbackName] = fallbackLifecycleCallback;
            }
            if (typeof win.eventControl !== 'function') {
                return false;
            }
            const hostGuards = getDockerHostGuardsApi();
            if (!hostGuards || typeof hostGuards.wrapHostHook !== 'function') {
                return false;
            }
            hostGuards.wrapHostHook('eventControl', ({ args, invokeOriginal }) => {
                const request = args?.[0] && typeof args[0] === 'object' ? args[0] : {};
                const refreshTarget = String(args?.[1] || '').trim();
                if (
                    isDockerLifecycleRequest(request)
                    && (refreshTarget === 'loadlist' || refreshTarget === dockerLifecycleRefreshCallbackName)
                ) {
                    const interceptedHostLoadlist = refreshTarget === 'loadlist';
                    const callbackRequest = {
                        action: String(request.action || '').trim().toLowerCase(),
                        container: String(request.container || '').trim(),
                        // Native controls pass an ID. Keep an explicitly named target distinct.
                        containerIdentityType: request.containerIdentityType === 'name' ? 'name' : 'id'
                    };
                    if (Object.hasOwn(request, 'containerIdentityType')) {
                        args[0] = { ...request };
                        delete args[0].containerIdentityType;
                    }
                    const callbackName = `${dockerLifecycleRefreshCallbackName}_${++dockerLifecycleCallbackCount}`;
                    const callback = () => {
                        removeLifecycleCallback(callbackName);
                        if (!dockerLifecycleDisposed) runDockerLifecycleRefresh(callbackRequest);
                    };
                    const timer = win.setTimeout?.(() => failLifecycleCallback(callbackName, 'callback-timeout'), 120000) ?? null;
                    dockerLifecycleCallbacks.set(callbackName, { request: callbackRequest, callback, timer });
                    dockerLifecycleRefreshes.delete(getLifecycleKey(callbackRequest));
                    win[callbackName] = callback;
                    args[1] = callbackName;
                    pendingDockerLifecycleRequest = callbackRequest;
                    try {
                        prepareDockerLifecycleSurface(callbackRequest);
                        if (interceptedHostLoadlist) {
                            appendDockerBulkUpdateTrace('lifecycleLoadlistIntercepted', {
                                action: callbackRequest.action,
                                containerId: callbackRequest.container,
                                strategy: 'incremental-runtime-rows'
                            });
                        }
                    } catch (error) {
                        failLifecycleCallback(callbackName, 'preparation-failed');
                        throw error;
                    }
                }
                try {
                    const result = invokeOriginal(...args);
                    if (result && typeof result.then === 'function') {
                        Promise.resolve(result).catch(() => failLifecycleCallback(args[1], 'host-action-failed'));
                    }
                    return result;
                } catch (error) {
                    failLifecycleCallback(args[1], 'host-action-failed');
                    throw error;
                }
            }, {
                legacyAlias: 'eventControl_original',
                captureStep: 'Docker lifecycle action hook captured',
                missingMessage: 'Docker host eventControl hook was unavailable during bootstrap.',
                missingDetails: ['window.eventControl was not a function when FolderView Plus initialized.'],
                describeInvocation: (args) => ({
                    action: String(args?.[0]?.action || '').trim(),
                    hasContainer: String(args?.[0]?.container || '').trim().length > 0,
                    refreshTarget: String(args?.[1] || '').trim()
                })
            });
            return true;
        };

        return {
            queuePostUpdateRenderReconcile,
            bindPostUpdateRenderReconcile,
            armForHostCommand,
            bindHostOpenDockerPatch,
            armPostUpdateRuntimeReconcileWindow,
            handleUpdateActionClickCapture,
            bindUpdateActionClickCapture,
            bindDockerContainerContextStatePatch,
            isDockerLifecycleRequest,
            hasPendingLifecycleActions,
            runDockerLifecycleRefresh,
            bindLifecycleEventControlPatch,
            disposeLifecycleRefreshes,
            getLifecycleRefreshCallbackName: () => dockerLifecycleRefreshCallbackName
        };
    };

    return {
        DEFAULT_INITIAL_DELAY_MS,
        DEFAULT_POLL_DELAY_MS,
        DEFAULT_POLL_COUNT,
        POST_UPDATE_CALLBACK_WINDOW_MS,
        DOCKER_POST_UPDATE_REFRESH_CALLBACK_NAME,
        DOCKER_LIFECYCLE_REFRESH_CALLBACK_NAME,
        DOCKER_LIFECYCLE_REFRESH_DELAYS_MS,
        resolveLifecycleEntry,
        createApi
    };
}));
