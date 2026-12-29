// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusDockerRuntimeActions = factory();
    root.FolderViewPlusDockerRuntimeActionsModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);
    const surfaceT = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
    const EDITOR_PREFILL_STORAGE_KEY = 'fv.folder.editor.prefill.v1';
    const EDITOR_PREFILL_LOCAL_STORAGE_KEY = 'fv.folder.editor.prefill.persist.v1';
    const EDITOR_WINDOW_NAME_PREFIX = 'fv.folder.editor.v1:';
    const EDITOR_BOOTSTRAP_COOKIE_NAME = 'fv_folder_editor_bootstrap';
    const EDITOR_DEBUG_LAUNCH_STORAGE_KEY = 'fv.folder.editor.debug.launch.v1';
    const DOCKER_BULK_UPDATE_TRACE_STORAGE_KEY = 'fv.support.bundle.docker.bulkUpdateTrace.v1';
    const DOCKER_BULK_UPDATE_TRACE_LIMIT = 30;

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || win?.document || (typeof document !== 'undefined' ? document : null);
        const jq = deps.$ || win?.jQuery || win?.$;
        const swalFn = typeof deps.swal === 'function'
            ? deps.swal
            : (typeof win?.swal === 'function' ? win.swal : (() => {}));
        const openDockerDialog = typeof deps.openDocker === 'function' ? deps.openDocker : (() => {});
        const hideAllTips = typeof deps.hideAllTips === 'function' ? deps.hideAllTips : (() => {});
        const getGlobalFolders = typeof deps.getGlobalFolders === 'function' ? deps.getGlobalFolders : (() => ({}));
        const utils = deps.utils || win?.FolderViewPlusUtils;
        const isPageCurrent = deps.isPageCurrent || (() => true);
        const getFolderDescendants = typeof deps.getFolderDescendants === 'function' ? deps.getFolderDescendants : (() => []);
        const isDockerFolderLocked = typeof deps.isDockerFolderLocked === 'function' ? deps.isDockerFolderLocked : (() => false);
        const ensureDockerFolderUnlocked = typeof deps.ensureDockerFolderUnlocked === 'function'
            ? deps.ensureDockerFolderUnlocked
            : (() => true);
        const normalizeFolderParentId = typeof deps.normalizeFolderParentId === 'function'
            ? deps.normalizeFolderParentId
            : ((value) => String(value || '').trim());
        const escapeHtml = typeof deps.escapeHtml === 'function'
            ? deps.escapeHtml
            : ((value) => String(value ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;'));
        const getSafeWebuiUrl = typeof deps.getSafeWebuiUrl === 'function'
            ? deps.getSafeWebuiUrl
            : ((value) => String(value || '').trim());
        const openWebuiPopupWindow = typeof deps.openWebuiPopupWindow === 'function'
            ? deps.openWebuiPopupWindow
            : (() => false);
        const getScopedRuntimeContainersForFolder = typeof deps.getScopedRuntimeContainersForFolder === 'function'
            ? deps.getScopedRuntimeContainersForFolder
            : (() => ({}));
        const getProfileRuntimeEntries = deps.getProfileRuntimeEntries || ((id) => getScopedRuntimeContainersForFolder(id, false));
        const runDockerGuardedAction = typeof deps.runDockerGuardedAction === 'function'
            ? deps.runDockerGuardedAction
            : (async (_actionName, action) => ({ ok: true, value: await action() }));
        const getDockerMenuLabel = typeof deps.getDockerMenuLabel === 'function'
            ? deps.getDockerMenuLabel
            : ((_key, fallback) => String(fallback || _key || '').trim());
        const webuiProfiles = deps.webuiProfiles || win?.FolderViewPlusFoundationModules?.folderWebuiProfiles || null, requestClient = deps.requestClient || win?.FolderViewPlusRequest || null;
        const folderSettingsTransfer = deps.folderSettingsTransfer
            || (typeof win?.FolderViewPlusFolderSettingsTransfer?.createApi === 'function'
                ? win.FolderViewPlusFolderSettingsTransfer.createApi({ window: win })
                : null);
        const refreshDockerList = typeof deps.loadlist === 'function' ? deps.loadlist : (() => {});
        const refreshDockerRuntimeState = typeof deps.refreshDockerRuntimeState === 'function'
            ? deps.refreshDockerRuntimeState
            : refreshDockerList;
        const armDockerPostUpdateRuntimeReconcileWindow = typeof deps.armDockerPostUpdateRuntimeReconcileWindow === 'function'
            ? deps.armDockerPostUpdateRuntimeReconcileWindow
            : null;
        const suspendDockerHostUpdateSync = typeof deps.suspendDockerHostUpdateSync === 'function'
            ? deps.suspendDockerHostUpdateSync
            : (() => 0);
        const eventUrl = String(deps.eventURL || win?.eventURL || '').trim();
        const debugEnabled = deps.debugEnabled === true;
        const consoleRef = deps.console || win?.console || null;
        const defer = typeof win?.setTimeout === 'function'
            ? win.setTimeout.bind(win)
            : ((handler, delay) => setTimeout(handler, delay));
        const promptFn = typeof win?.prompt === 'function' ? win.prompt.bind(win) : (() => '');
        const writeDockerBulkUpdateTrace = (eventType, details = {}) => {
            try {
                if (typeof win?.localStorage === 'undefined') {
                    return;
                }
                const existingRaw = String(win.localStorage.getItem(DOCKER_BULK_UPDATE_TRACE_STORAGE_KEY) || '').trim();
                let existing = {};
                if (existingRaw) {
                    try {
                        existing = JSON.parse(existingRaw);
                    } catch (_parseError) {
                        existing = {};
                    }
                }
                const entries = Array.isArray(existing?.entries) ? existing.entries.slice(-DOCKER_BULK_UPDATE_TRACE_LIMIT) : [];
                entries.push({
                    at: new Date().toISOString(),
                    eventType: String(eventType || '').trim() || 'unknown',
                    details: details && typeof details === 'object' && !Array.isArray(details) ? details : {}
                });
                while (entries.length > DOCKER_BULK_UPDATE_TRACE_LIMIT) {
                    entries.shift();
                }
                win.localStorage.setItem(DOCKER_BULK_UPDATE_TRACE_STORAGE_KEY, JSON.stringify({
                    updatedAt: new Date().toISOString(),
                    count: entries.length,
                    entries
                }));
            } catch (_error) {}
        };

        const debugLog = (...args) => {
            if (debugEnabled && consoleRef && typeof consoleRef.log === 'function') {
                consoleRef.log(...args);
            }
        };

        const debugWarn = (...args) => {
            if (debugEnabled && consoleRef && typeof consoleRef.warn === 'function') {
                consoleRef.warn(...args);
            }
        };

        const getFolderMap = () => {
            const folders = getGlobalFolders();
            return folders && typeof folders === 'object' ? folders : {};
        };

        const getFolderById = (id) => {
            const folders = getFolderMap();
            return folders[String(id || '').trim()] || null;
        };

        const getSpinner = () => (typeof jq === 'function' ? jq('div.spinner.fixed') : null);
        const DOCKER_DIALOG_REFRESH_CALLBACK_NAME = '__fvplusDockerDialogRefresh';
        const DOCKER_DIALOG_RUNTIME_REFRESH_DELAY_MS = 180;
        const DOCKER_DIALOG_RUNTIME_REFRESH_FOLLOWUP_DELAY_MS = 650;
        const DOCKER_DIALOG_BACKSTOP_REFRESH_DELAYS_MS = [3200, 9000];
        const DOCKER_DIALOG_POST_RENDER_RECONCILE_WINDOW_MS = 120000;

        const formatI18nFallback = (message, params = []) => {
            let formatted = String(message || '');
            params.forEach((param, index) => {
                formatted = formatted.replace(new RegExp(`\\$${index + 1}`, 'g'), String(param ?? ''));
            });
            return formatted;
        };

        const i18nLabel = (key, fallback = '', ...params) => {
            const safeKey = String(key || '').trim();
            const safeFallback = String(fallback || safeKey || '').trim();
            try {
                if (typeof jq?.i18n !== 'function') {
                    return formatI18nFallback(safeFallback, params);
                }
                const localized = String(jq.i18n(safeKey, ...params) || '').trim();
                return localized && localized !== safeKey
                    ? formatI18nFallback(localized, params)
                    : formatI18nFallback(safeFallback, params);
            } catch (_error) {
                return formatI18nFallback(safeFallback, params);
            }
        };

        const runDockerDialogRefresh = () => {
            writeDockerBulkUpdateTrace('dialogCallback', {
                reconcileWindowMs: DOCKER_DIALOG_POST_RENDER_RECONCILE_WINDOW_MS
            });
            defer(() => {
                Promise.resolve(refreshDockerRuntimeState({
                    followupDelayMs: DOCKER_DIALOG_RUNTIME_REFRESH_FOLLOWUP_DELAY_MS,
                    liveUpdateStatus: true,
                    preserveGroupedDom: true
                })).catch((error) => {
                    debugWarn('[FV3_DEBUG] Docker dialog refresh: runtime state refresh failed.', error);
                    writeDockerBulkUpdateTrace('dialogCallbackRuntimeRefreshFailed', {
                        message: String(error?.message || 'runtime refresh failed')
                    });
                });
            }, DOCKER_DIALOG_RUNTIME_REFRESH_DELAY_MS);
        };

        const scheduleDockerDialogRefreshBackstops = () => {
            DOCKER_DIALOG_BACKSTOP_REFRESH_DELAYS_MS.forEach((delayMs) => {
                defer(() => {
                    writeDockerBulkUpdateTrace('backstopRefresh', {
                        delayMs
                    });
                    Promise.resolve(refreshDockerRuntimeState({
                        followupDelayMs: DOCKER_DIALOG_RUNTIME_REFRESH_FOLLOWUP_DELAY_MS,
                        liveUpdateStatus: true,
                        preserveGroupedDom: true
                    })).catch((error) => {
                        debugWarn('[FV3_DEBUG] Docker dialog refresh: runtime-state backstop failed.', error);
                        writeDockerBulkUpdateTrace('backstopRefreshFailed', {
                            delayMs,
                            message: String(error?.message || 'runtime-state backstop failed')
                        });
                    });
                }, delayMs);
            });
        };

        const getDockerDialogRefreshCallbackName = () => {
            if (!win || (typeof win !== 'object' && typeof win !== 'function')) {
                return 'loadlist';
            }
            if (typeof win[DOCKER_DIALOG_REFRESH_CALLBACK_NAME] !== 'function') {
                win[DOCKER_DIALOG_REFRESH_CALLBACK_NAME] = () => {
                    runDockerDialogRefresh();
                };
            }
            return DOCKER_DIALOG_REFRESH_CALLBACK_NAME;
        };

        const openDockerFolderUpdateDialog = (containersToUpdate, title) => {
            if (armDockerPostUpdateRuntimeReconcileWindow) {
                armDockerPostUpdateRuntimeReconcileWindow(DOCKER_DIALOG_POST_RENDER_RECONCILE_WINDOW_MS, {
                    initialDelayMs: DOCKER_DIALOG_RUNTIME_REFRESH_DELAY_MS,
                    pollDelayMs: Math.max(...DOCKER_DIALOG_BACKSTOP_REFRESH_DELAYS_MS)
                });
            } else {
                suspendDockerHostUpdateSync(DOCKER_DIALOG_POST_RENDER_RECONCILE_WINDOW_MS);
            }
            const containerNames = String(containersToUpdate || '')
                .split('*')
                .map((entry) => String(entry || '').trim())
                .filter(Boolean);
            writeDockerBulkUpdateTrace('dialogOpened', {
                title: String(title || '').trim(),
                containerCount: containerNames.length,
                containerNames: containerNames.slice(0, 10)
            });
            scheduleDockerDialogRefreshBackstops();
            openDockerDialog('update_container ' + containersToUpdate, title, '', getDockerDialogRefreshCallbackName());
        };

        const summarizeFolderActionCounts = (containersMap) => {
            const entries = Object.values(containersMap || {});
            let startable = 0;
            let stoppable = 0;
            let pausable = 0;
            let resumable = 0;
            let restartable = 0;
            let managed = 0;
            let updateReady = 0;
            for (const entry of entries) {
                const isRunning = entry?.state === true;
                const isPaused = entry?.pause === true;
                const isManaged = entry?.managed === true;
                const hasUpdate = entry?.update === true;
                if (entry?.state === false) {
                    startable += 1;
                }
                if (isRunning) {
                    stoppable += 1;
                }
                if (isRunning && !isPaused) {
                    pausable += 1;
                }
                if (isRunning && isPaused) {
                    resumable += 1;
                }
                if (typeof entry?.state === 'boolean') restartable += 1;
                if (isManaged) {
                    managed += 1;
                    if (hasUpdate) {
                        updateReady += 1;
                    }
                }
            }
            return {
                total: entries.length,
                startable,
                stoppable,
                pausable,
                resumable,
                restartable,
                managed,
                updateReady
            };
        };

        const rmFolder = async (id) => {
            debugLog(`[FV3_DEBUG] rmFolder (id: ${id}): Entry.`);
            if (!isPageCurrent() || !ensureDockerFolderUnlocked(id, 'Delete folder')) {
                return;
            }
            const rendered = getFolderById(id);
            const context = { get userVisible() { return isPageCurrent(); }, userMessage: surfaceT('common.repair.delete-failed-8727e2', 'Delete failed') };
            const review = await runDockerGuardedAction('review-delete-folder', async () => {
                const snapshot = await readDockerFolderDefinitions();
                return utils.buildFolderDeletionReview(snapshot, id, rendered);
            }, context);
            if (!isPageCurrent() || !review.ok || !review.value || !ensureDockerFolderUnlocked(id, 'Delete folder')) return;
            const { expectedRevision, directChildCount, descendantCount } = review.value;
            const folderName = escapeHtml(review.value.name);
            const parentName = escapeHtml(review.value.parentName || 'root');
            const impactLines = [`${i18nLabel('remove-folder', 'Remove folder')}: ${folderName}`];
            if (directChildCount > 0) {
                impactLines.push(
                    surfaceT("common.repair.direct-child-folders-1-total-nested-folders-in-this-branch-2-c4f8b2", "Direct child folders: $1. Total nested folders in this branch: $2.", directChildCount, descendantCount),
                    `Children will be re-parented under <strong>${parentName}</strong>.`
                );
            }
            swalFn({
                title: i18nLabel('are-you-sure', 'Are you sure?'),
                text: impactLines.join('<br>'),
                type: 'warning',
                html: true,
                showCancelButton: true,
                confirmButtonText: i18nLabel('yes-delete', 'Yes, delete'),
                cancelButtonText: i18nLabel('cancel', 'Cancel'),
                showLoaderOnConfirm: true
            },
            async (c) => {
                debugLog(`[FV3_DEBUG] rmFolder (id: ${id}): Swal callback. Confirmed: ${c}`);
                if (!isPageCurrent()) return;
                if (!c) {
                    defer(() => { if (isPageCurrent()) refreshDockerList(); }, 0);
                    return;
                }
                if (!ensureDockerFolderUnlocked(id, 'Delete folder')) return;
                getSpinner()?.show('slow');
                try {
                    await runDockerGuardedAction('delete-folder', async () => {
                        const response = await requestClient.postJson('/plugins/folderview.plus/server/delete.php', { type: 'docker', id, expectedRevision });
                        if (response?.ok !== true) throw new Error(context.userMessage);
                        defer(() => { if (isPageCurrent()) refreshDockerList(); }, 500);
                    }, context);
                } finally {
                    getSpinner()?.hide('slow');
                }
            });
        };

        const getLockedDockerBranchFolderIds = (id, branchIds = [id, ...getFolderDescendants(id)]) => {
            return branchIds.filter((folderId) => isDockerFolderLocked(folderId));
        };

        const ensureDockerBranchUnlocked = (id, actionLabel = 'This action', branchIds) => {
            const lockedIds = getLockedDockerBranchFolderIds(id, branchIds);
            if (!lockedIds.length) {
                return true;
            }
            const folders = getFolderMap();
            const previewNames = lockedIds
                .slice(0, 4)
                .map((folderId) => escapeHtml(String(folders?.[folderId]?.name || folderId)))
                .join(', ');
            const hiddenCount = Math.max(0, lockedIds.length - Math.min(4, lockedIds.length));
            const lockedLabel = lockedIds.length === 1
                ? 'A folder in this branch is locked.'
                : `${lockedIds.length} folders in this branch are locked.`;
            const hiddenSuffix = hiddenCount > 0 ? ` (+${hiddenCount} more)` : '';
            const detailsLine = previewNames ? `<br><strong>Locked:</strong> ${previewNames}${hiddenSuffix}` : '';
            swalFn({
                title: 'Folder branch locked',
                text: `${escapeHtml(actionLabel)} is blocked while ${lockedLabel}${detailsLine}<br>Unlock the locked folder rows first and try again.`,
                type: 'info',
                html: true,
                confirmButtonText: 'OK'
            });
            return false;
        };

        const requestDockerBranchDeletion = async (id, preview, expectedRevision) => {
            const response = await requestClient.postJson('/plugins/folderview.plus/server/batch.php', {
                type: 'docker', expectedRevision,
                operations: JSON.stringify({ deleteBranch: id, preview })
            }, { retries: 0 });
            if (!response?.ok || !response.result) throw new Error(response?.error || 'Folder batch transaction failed.');
            return response.result;
        };

        const deleteDockerFolderBranch = async (id, expectedRevision) => {
            if (!Number.isInteger(expectedRevision) || expectedRevision < 1) throw new Error('Folder revision is required.');
            return requestDockerBranchDeletion(id, false, expectedRevision);
        };

        const rmFolderBranch = async (id) => {
            debugLog(`[FV3_DEBUG] rmFolderBranch (id: ${id}): Entry.`);
            if (!ensureDockerBranchUnlocked(id, 'Delete branch folders', [id])) {
                return;
            }
            const review = await runDockerGuardedAction('review-delete-folder-branch', async () => {
                const result = await requestDockerBranchDeletion(id, true, '');
                if (!Array.isArray(result.folders) || result.folders[0]?.id !== id
                    || !Number.isInteger(result.folderRevision) || result.folderRevision < 1) {
                    throw new Error('Invalid folder branch review.');
                }
                return result;
            }, { userVisible: true });
            if (!review.ok || !review.value) {
                defer(refreshDockerList, 0);
                return;
            }
            const { folders, folderRevision } = review.value;
            const branchIds = folders.map((folder) => folder.id);
            if (!ensureDockerBranchUnlocked(id, 'Delete branch folders', branchIds)) return;
            const folderName = escapeHtml(String(folders[0].name || id));
            const previewNames = folders
                .slice(0, 5)
                .map((folder) => escapeHtml(String(folder.name || folder.id)))
                .join(', ');
            const hiddenCount = Math.max(0, branchIds.length - Math.min(5, branchIds.length));
            const impactLines = [
                `Delete branch folders: ${folderName}`,
                escapeHtml(surfaceT("docker.folder.delete-branch-review", "Delete $1 folders in this branch? FolderView Plus will save a backup first.", branchIds.length)),
                escapeHtml(surfaceT("common.actions.delete-children", "Child folders will also be deleted. They will not be moved to another parent."))
            ];
            if (previewNames) {
                impactLines.push(`<strong>Branch:</strong> ${previewNames}${hiddenCount > 0 ? ` (+${hiddenCount} more)` : ''}`);
            }
            swalFn({
                title: i18nLabel('are-you-sure', 'Are you sure?'),
                text: impactLines.join('<br>'),
                type: 'warning',
                html: true,
                showCancelButton: true,
                confirmButtonText: i18nLabel('yes-delete', 'Yes, delete'),
                cancelButtonText: i18nLabel('cancel', 'Cancel'),
                showLoaderOnConfirm: true
            },
            async (confirmed) => {
                debugLog(`[FV3_DEBUG] rmFolderBranch (id: ${id}): Swal callback. Confirmed: ${confirmed}`);
                if (!confirmed) {
                    defer(refreshDockerList, 0);
                    return;
                }
                if (!ensureDockerBranchUnlocked(id, 'Delete branch folders', branchIds)) return;
                getSpinner()?.show('slow');
                try {
                    const result = await runDockerGuardedAction('delete-folder-branch', async () => {
                        await deleteDockerFolderBranch(id, folderRevision);
                        defer(refreshDockerList, 500);
                    }, {
                        userMessage: getDockerMenuLabel('delete-branch-folders-failed', 'Failed to delete branch folders.'),
                        userVisible: true
                    });
                    if (!result.ok) {
                        defer(refreshDockerList, 0);
                    }
                } finally {
                    getSpinner()?.hide('slow');
                }
            });
        };

        const clearFolderEditorPrefill = () => {
            try {
                if (typeof win?.sessionStorage !== 'undefined') {
                    win.sessionStorage.removeItem(EDITOR_PREFILL_STORAGE_KEY);
                }
                if (typeof win?.localStorage !== 'undefined') {
                    win.localStorage.removeItem(EDITOR_PREFILL_LOCAL_STORAGE_KEY);
                }
                if (String(win?.name || '').startsWith(EDITOR_WINDOW_NAME_PREFIX)) {
                    win.name = '';
                }
                if (doc) {
                    doc.cookie = `${EDITOR_BOOTSTRAP_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
                }
            } catch (_error) {
                // Editor prefill cleanup is best-effort only.
            }
        };

        const recordFolderEditorLaunchDebug = (sourcePage, folderType, id, targetUrl) => {
            try {
                if (typeof win?.localStorage === 'undefined') {
                    return;
                }
                const normalizedId = String(id || '').trim();
                const folder = getFolderById(normalizedId);
                win.localStorage.setItem(EDITOR_DEBUG_LAUNCH_STORAGE_KEY, JSON.stringify({
                    storedAt: new Date().toISOString(),
                    source: String(sourcePage || 'docker').trim() || 'docker',
                    type: String(folderType || '').trim() === 'vm' ? 'vm' : 'docker',
                    id: normalizedId,
                    folderName: String(folder?.name || normalizedId || '').trim(),
                    currentUrl: String(win?.location?.href || ''),
                    targetUrl: String(targetUrl || '').trim(),
                    hasFolderRecord: Boolean(folder && typeof folder === 'object'),
                    sessionStorageAvailable: typeof win?.sessionStorage !== 'undefined',
                    localStorageAvailable: typeof win?.localStorage !== 'undefined',
                    cookiePresent: String(doc?.cookie || '').includes(`${EDITOR_BOOTSTRAP_COOKIE_NAME}=`)
                }));
            } catch (_error) {
                // Folder editor launch diagnostics are best-effort only.
            }
        };

        const seedFolderEditorPrefill = (folderType, id) => {
            try {
                const normalizedId = String(id || '').trim();
                const folder = getFolderById(normalizedId);
                if (!normalizedId || !folder) {
                    return;
                }
                const payload = JSON.stringify({
                    type: folderType,
                    id: normalizedId,
                    folder,
                    storedAt: Date.now()
                });
                if (typeof win?.sessionStorage !== 'undefined') {
                    win.sessionStorage.setItem(EDITOR_PREFILL_STORAGE_KEY, payload);
                }
                if (typeof win?.localStorage !== 'undefined') {
                    win.localStorage.setItem(EDITOR_PREFILL_LOCAL_STORAGE_KEY, payload);
                }
                if (win) {
                    win.name = `${EDITOR_WINDOW_NAME_PREFIX}${payload}`;
                }
                if (doc) {
                    doc.cookie = `${EDITOR_BOOTSTRAP_COOKIE_NAME}=${encodeURIComponent(JSON.stringify({
                        type: folderType,
                        id: normalizedId,
                        storedAt: Date.now()
                    }))}; path=/; max-age=900; SameSite=Lax`;
                }
            } catch (_error) {
                // Editor prefill is best-effort only.
            }
        };
        const buildDockerFolderEditorUrl = (id = '', options = {}) => {
            const params = new URLSearchParams();
            const hashParams = new URLSearchParams();
            params.set('type', 'docker');
            hashParams.set('type', 'docker');
            if (String(id || '').trim()) {
                params.set('id', String(id || '').trim());
                hashParams.set('id', String(id || '').trim());
            }
            const parentId = normalizeFolderParentId(options?.parentId || '');
            if (parentId) {
                params.set('parentId', parentId);
                hashParams.set('parentId', parentId);
            }
            const section = String(options?.section || '').trim();
            if (section === 'webuiProfiles') { params.set('section', section); hashParams.set('section', section); }
            params.set('_', String(Date.now()));
            return `/Docker/Folder?${params.toString()}#${hashParams.toString()}`;
        };
        const editFolder = (id, options = {}) => {
            if (!ensureDockerFolderUnlocked(id, 'Edit folder')) {
                return;
            }
            debugLog(`[FV3_DEBUG] editFolder (id: ${id}): Redirecting to edit page.`);
            seedFolderEditorPrefill('docker', id);
            const targetUrl = buildDockerFolderEditorUrl(id, options);
            recordFolderEditorLaunchDebug('docker', 'docker', id, targetUrl);
            if (win?.location) {
                win.location.href = targetUrl;
            }
        };
        const createChildFolder = (parentId) => {
            const safeParentId = normalizeFolderParentId(parentId);
            if (!safeParentId || !getFolderById(safeParentId)) {
                return;
            }
            if (!ensureDockerFolderUnlocked(safeParentId, 'Add child folder')) {
                return;
            }
            clearFolderEditorPrefill();
            const targetUrl = buildDockerFolderEditorUrl('', { parentId: safeParentId });
            recordFolderEditorLaunchDebug('docker', 'docker', '', targetUrl);
            if (win?.location) {
                win.location.href = targetUrl;
            }
        };

        const forceUpdateFolder = (id, { includeDescendants = true } = {}) => {
            debugLog(`[FV3_DEBUG] forceUpdateFolder (id: ${id}, includeDescendants: ${includeDescendants}): Entry.`);
            hideAllTips();
            const folder = getFolderById(id);
            if (!folder) {
                return;
            }
            debugLog(`[FV3_DEBUG] forceUpdateFolder (id: ${id}): Folder data:`, { ...folder });
            const containersMap = getScopedRuntimeContainersForFolder(id, includeDescendants);
            const containersToUpdate = Object.entries(containersMap)
                .filter(([, value]) => value.managed && value.isRebuildReady !== true)
                .map((entry) => entry[0])
                .join('*');
            if (!containersToUpdate) {
                debugLog(`[FV3_DEBUG] forceUpdateFolder (id: ${id}): No managed containers in selected scope.`);
                return;
            }
            debugLog(`[FV3_DEBUG] forceUpdateFolder (id: ${id}): Containers to force update: ${containersToUpdate}. Calling openDocker.`);
            openDockerFolderUpdateDialog(containersToUpdate, i18nLabel('updating', 'Updating $1 folder containers', folder.name));
        };

        const updateFolder = (id, { includeDescendants = true } = {}) => {
            debugLog(`[FV3_DEBUG] updateFolder (id: ${id}, includeDescendants: ${includeDescendants}): Entry.`);
            hideAllTips();
            const folder = getFolderById(id);
            if (!folder) {
                return;
            }
            debugLog(`[FV3_DEBUG] updateFolder (id: ${id}): Folder data:`, { ...folder });
            const containersMap = getScopedRuntimeContainersForFolder(id, includeDescendants);
            const containersToUpdate = Object.entries(containersMap)
                .filter(([, value]) => value.managed && value.update && value.isRebuildReady !== true)
                .map((entry) => entry[0])
                .join('*');
            if (!containersToUpdate) {
                debugLog(`[FV3_DEBUG] updateFolder (id: ${id}): No updatable managed containers in selected scope.`);
                return;
            }
            debugLog(`[FV3_DEBUG] updateFolder (id: ${id}): Containers to update (ready): ${containersToUpdate}. Calling openDocker.`);
            openDockerFolderUpdateDialog(containersToUpdate, i18nLabel('updating', 'Updating $1 folder containers', folder.name));
        };

        const collectFolderWebuiTargets = (id, includeDescendants = true, runningOnly = true) =>
            Object.values(getScopedRuntimeContainersForFolder(id, includeDescendants) || {}).reduce((out, entry) => {
                const url = getSafeWebuiUrl(entry?.webui);
                if (url && (!runningOnly || (entry?.state === true && entry?.pause !== true))) {
                    out.push(url);
                }
                return out;
            }, []);

        const showFolderWebuiPopupWarning = (openedCount, totalCount, blockedUrls, retryLabel = 'Open all WebUIs') => {
            const blockedList = Array.isArray(blockedUrls) ? blockedUrls.slice(0, 6) : [];
            const linkHtml = blockedList
                .map((url) => `<li data-fvplus-style="fv-u-1hp70hq"><a class="fv-popup-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a></li>`)
                .join('');
            const overflowCount = Math.max(0, (blockedUrls?.length || 0) - blockedList.length);
            const overflowHint = overflowCount > 0
                ? `<div data-fvplus-style="fv-u-hogw00">${escapeHtml(surfaceT("common.repair.additional-blocked-links-not-shown-1-c7f3a6", "Additional blocked links not shown: $1.", overflowCount))}</div>`
                : '';
            const host = escapeHtml(String(win?.location?.host || '').trim() || 'this Unraid server');
            const blockedCount = Math.max(0, totalCount - openedCount);
            const popupBody = [
                `<div class="fv-popup-guide">`,
                `<div data-fvplus-style="fv-u-3n5irl">`,
                `<span class="fv-popup-count is-opened">Opened ${openedCount}</span>`,
                `<span class="fv-popup-count is-blocked">Blocked ${blockedCount}</span>`,
                `<span class="fv-popup-count is-total">Total ${totalCount}</span>`,
                `</div>`,
                `<div class="fv-popup-panel">`,
                `<div class="fv-popup-kicker">Current Unraid Host</div>`,
                `<div data-fvplus-style="fv-u-tm1ak6">${host}</div>`,
                `</div>`,
                `<div class="fv-popup-panel">`,
                `<div data-fvplus-style="fv-u-1qwy1qy">Allow Popups Once</div>`,
                `<ol data-fvplus-style="fv-u-wbhnsm">`,
                `<li>Click the popup-blocked icon in your browser address bar.</li>`,
                `<li>Choose to always allow popups/redirects for this Unraid host.</li>`,
                `<li>${escapeHtml(surfaceT("common.actions.run-again", "Run $1 again.", retryLabel))}</li>`,
                `</ol>`,
                `</div>`,
                `<div class="fv-popup-panel">`,
                `<div data-fvplus-style="fv-u-1qwy1qy">Browser Quick Guide</div>`,
                `<ul data-fvplus-style="fv-u-wbhnsm">`,
                `<li><strong>Chrome / Edge:</strong> address bar popup icon -> <em>Always allow pop-ups and redirects</em>.</li>`,
                `<li><strong>Firefox:</strong> address bar popup indicator -> allow popups for this site.</li>`,
                `<li><strong>Safari (iPhone):</strong> Settings -> Safari -> turn off <em>Block Pop-ups</em>.</li>`,
                `</ul>`,
                `</div>`,
                linkHtml
                    ? `<div class="fv-popup-panel is-last">`
                        + `<div data-fvplus-style="fv-u-1qwy1qy">Blocked WebUIs (manual open)</div>`
                        + `<ul data-fvplus-style="fv-u-vwcx5h">${linkHtml}</ul>${overflowHint}`
                        + `</div>`
                    : '',
                `</div>`
            ].join('');
            swalFn({
                title: 'Popup blocked',
                text: popupBody,
                type: 'warning',
                html: true,
                confirmButtonText: 'Got it'
            });
        };
        const openFolderWebuisFromMenu = (id, runningOnly = true, includeDescendants = false, profileId = '') => {
            runDockerGuardedAction('open-folder-webuis', async () => {
                hideAllTips();
                const profileResult = profileId && typeof webuiProfiles?.resolveProfileLaunch === 'function' ? webuiProfiles.resolveProfileLaunch(
                    getFolderById(id)?.settings, profileId, getProfileRuntimeEntries(id), { runningOnly, getSafeWebuiUrl }
                ) : null;
                const profile = profileResult?.profile || null;
                const urls = Array.from(new Set(profileId ? (profileResult?.urls || []) : collectFolderWebuiTargets(id, includeDescendants, runningOnly)));
                if (!urls.length) {
                    if (profile) swalFn({ title: getDockerMenuLabel('docker.webui-profiles.none-title', 'No WebUIs ready'), text: getDockerMenuLabel('docker.webui-profiles.none-body', 'None of the selected containers are running with an available WebUI.'), type: 'info' });
                    return;
                }
                const blocked = [];
                const stamp = Date.now();
                for (let index = 0; index < urls.length; index += 1) {
                    try {
                        if (!openWebuiPopupWindow(urls[index], `fvw-${stamp}-${index}`)) {
                            blocked.push(urls[index]);
                        }
                    } catch {
                        blocked.push(urls[index]);
                    }
                }
                if (blocked.length > 0) {
                    showFolderWebuiPopupWarning(urls.length - blocked.length, urls.length, blocked, profile?.name || 'Open all WebUIs');
                }
            }, { userVisible: false });
        };
        const buildDockerFolderClonePayload = (source, overrides = {}) => {
            const sourceName = String(source?.name || '').trim() || 'Folder';
            const sourceParentId = normalizeFolderParentId(source?.parentId || source?.parent_id || '');
            const overrideName = overrides && Object.prototype.hasOwnProperty.call(overrides, 'name')
                ? overrides.name
                : undefined;
            const overrideParentId = overrides && Object.prototype.hasOwnProperty.call(overrides, 'parentId')
                ? overrides.parentId
                : undefined;
            const resolvedName = String(overrideName ?? sourceName).trim() || 'Folder';
            const resolvedParentId = normalizeFolderParentId(overrideParentId ?? sourceParentId);
            const definition = utils.cloneStoredFolder(source, resolvedName);
            definition.parentId = resolvedParentId;
            definition.icon = String(source.icon || '');
            definition.regex = String(source.regex || '');
            if (!definition.settings || typeof definition.settings !== 'object') definition.settings = {};
            if (!Array.isArray(definition.actions)) definition.actions = [];
            return definition;
        };

        let settingsMenuApi = null;
        const getSettingsMenuApi = () => {
            if (!settingsMenuApi) settingsMenuApi = win.FolderViewPlusFolderSettingsMenu?.createApi?.({ window: win,
                transfer: folderSettingsTransfer, escapeHtml, getFolder: getFolderById, ensureUnlocked: ensureDockerFolderUnlocked,
                post: (url, data) => requestClient.postJson(url, data, { retries: 0 }), refresh: refreshDockerList,
                reflow: () => win.dispatchEvent?.(new win.Event('resize')) });
            return settingsMenuApi;
        };
        const copyDockerFolderSettingsFromMenu = async (id, category = 'all') => getSettingsMenuApi()?.copy(id, category);
        const pasteDockerFolderSettingsFromMenu = async (id, category = 'all') => getSettingsMenuApi()?.paste(id, category);
        const buildDockerFolderSettingsMenu = id => getSettingsMenuApi()?.buildMenuItems(id) || [];
        const decorateDockerFolderSettingsMenu = menus => getSettingsMenuApi()?.decorate(menus);
        const cloneName = (source, folders = getFolderMap()) => {
            let base = String(source?.name || 'Folder').trim() || 'Folder';
            while (encodeURIComponent(base).replace(/%[0-9A-F]{2}|./g, 'x').length > 140) base = [...base].slice(0, -1).join('');
            const parent = normalizeFolderParentId(source?.parentId || source?.parent_id || '');
            const names = new Set(Object.values(folders).filter(folder => normalizeFolderParentId(folder?.parentId || folder?.parent_id || '') === parent)
                .map(folder => String(folder?.name || '').trim().toLowerCase()));
            let index = 1;
            while (names.has(`${base} (Copy${index === 1 ? '' : ' ' + index})`.toLowerCase())) index++;
            return `${base} (Copy${index === 1 ? '' : ' ' + index})`;
        };
        const cloneDockerFolderSettingsOnlyFromMenu = async id => runDockerGuardedAction('clone-folder-settings', async () => {
            if (!ensureDockerFolderUnlocked(id, surfaceT('docker.transfer.clone-settings', 'Clone settings only'))) return;
            await folderSettingsTransfer.loadSchema();
            const source = getFolderById(id);
            if (!source) return;
            const name = String(promptFn(surfaceT('common.repair.clone-folder-name-b9cbd2', 'Clone folder name'), cloneName(source)) || '').trim();
            if (!name) return;
            const portable = folderSettingsTransfer.selectPayload(source, ['appearance', 'layout', 'behavior']);
            const payload = buildDockerFolderClonePayload({ name: source.name, icon: source.icon, parentId: source.parentId || source.parent_id, ...portable, regex: '', containers: [], actions: [] }, { name });
            getSpinner()?.show('slow');
            try {
                await persistDockerFolderClonePayload(payload);
                await requestClient.postJson('/plugins/folderview.plus/server/sync_order.php', { type: 'docker' });
                refreshDockerList();
            } finally { getSpinner()?.hide('slow'); }
        }, { userMessage: getDockerMenuLabel('clone-folder-failed', 'Failed to clone folder.'), userVisible: true });

        const buildDockerFolderCloneIdFallback = (reservedIds = new Set()) => {
            const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
            const reserved = reservedIds instanceof Set ? reservedIds : new Set();
            const cryptoObject = win?.crypto || win?.msCrypto || null;
            const folders = getFolderMap();
            for (let attempt = 0; attempt < 16; attempt += 1) {
                let nextId = '';
                if (cryptoObject && typeof cryptoObject.getRandomValues === 'function') {
                    const bytes = new Uint8Array(20);
                    cryptoObject.getRandomValues(bytes);
                    nextId = Array.from(bytes, (value) => alphabet.charAt(value % alphabet.length)).join('');
                } else {
                    nextId = Array.from({ length: 20 }, () => alphabet.charAt(Math.floor(Math.random() * alphabet.length))).join('');
                }
                if (!reserved.has(nextId) && !Object.prototype.hasOwnProperty.call(folders, nextId)) {
                    return nextId;
                }
            }
            return `fvclone${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 20);
        };

        const generateDockerFolderCloneId = typeof deps.generateDockerFolderCloneId === 'function'
            ? deps.generateDockerFolderCloneId
            : buildDockerFolderCloneIdFallback;

        const getDockerFolderBranchCloneOrder = (rootId, folders = getFolderMap()) => {
            const orderedIds = [];
            const seen = new Set();
            const visit = (folderId) => {
                const safeFolderId = String(folderId || '').trim();
                if (!safeFolderId || seen.has(safeFolderId) || !folders[safeFolderId]) {
                    return;
                }
                seen.add(safeFolderId);
                orderedIds.push(safeFolderId);
                Object.keys(folders).filter(id => normalizeFolderParentId(folders[id]?.parentId || folders[id]?.parent_id || '') === safeFolderId).forEach(visit);
            };
            visit(rootId);
            return orderedIds;
        };

        const persistDockerFolderClonePayloadFallback = async (payload) => {
            await requestClient.postJson('/plugins/folderview.plus/server/create.php', {
                type: 'docker',
                content: JSON.stringify(payload)
            });
        };

        const persistDockerFolderClonePayload = typeof deps.persistDockerFolderClonePayload === 'function'
            ? deps.persistDockerFolderClonePayload
            : persistDockerFolderClonePayloadFallback;

        const readDockerFolderDefinitions = async () => {
            const snapshot = await requestClient.getJson('/plugins/folderview.plus/server/read.php?type=docker&includeMetadata=1', { cache: false });
            const folders = snapshot?.folders;
            if (snapshot?.ok === false || !folders || typeof folders !== 'object' || Array.isArray(folders) || folders.ok === false) throw new Error('Folder definitions are unavailable.');
            return snapshot;
        };
        const cloneDockerFolderFromMenu = async (id, definitions = null) => {
            await runDockerGuardedAction('clone-folder', async () => {
                if (!ensureDockerFolderUnlocked(id, 'Clone folder')) {
                    return;
                }
                const folders = definitions || (await readDockerFolderDefinitions()).folders;
                if (!isPageCurrent() || !ensureDockerFolderUnlocked(id, 'Clone folder')) return;
                const source = folders[id];
                if (!source || typeof source !== 'object') {
                    return;
                }
                const defaultName = cloneName(source, folders);
                const nextName = String(promptFn(surfaceT("common.repair.clone-folder-name-b9cbd2", "Clone folder name"), defaultName) || '').trim();
                if (!nextName) {
                    return;
                }
                const clonePayload = buildDockerFolderClonePayload(source, { name: nextName });
                getSpinner()?.show('slow');
                try {
                    await persistDockerFolderClonePayload(clonePayload);
                    await requestClient.postJson('/plugins/folderview.plus/server/sync_order.php', { type: 'docker' });
                    refreshDockerList();
                } finally {
                    getSpinner()?.hide('slow');
                }
            }, {
                userMessage: getDockerMenuLabel('clone-folder-failed', 'Failed to clone folder.'),
                userVisible: true
            });
        };

        const cloneDockerFolderBranchFromMenu = async (id) => {
            await runDockerGuardedAction('clone-branch', async () => {
                if (!ensureDockerFolderUnlocked(id, 'Clone branch')) {
                    return;
                }
                const { folders, metadata } = await readDockerFolderDefinitions();
                if (!isPageCurrent() || !ensureDockerFolderUnlocked(id, 'Clone branch')) return;
                const folderRevision = metadata?.folderRevision;
                const source = folders[id];
                if (!source || typeof source !== 'object') {
                    return;
                }
                const branchIds = getDockerFolderBranchCloneOrder(id, folders);
                if (!ensureDockerBranchUnlocked(id, 'Clone branch', branchIds)) return;
                if (branchIds.length <= 1) {
                    await cloneDockerFolderFromMenu(id, folders);
                    return;
                }
                const defaultName = cloneName(source, folders);
                const nextName = String(promptFn(surfaceT("common.repair.clone-branch-root-name-f56266", "Clone branch root name"), defaultName) || '').trim();
                if (!nextName) {
                    return;
                }
                if (!Number.isSafeInteger(folderRevision) || folderRevision < 1) {
                    throw new Error(surfaceT('legacy.surface.332e7fb224979d90', 'The current folder configuration revision is unavailable.'));
                }
                const sourceParentId = normalizeFolderParentId(source?.parentId || source?.parent_id || '');
                const reservedIds = new Set([...Object.keys(folders), ...Object.keys(getFolderMap())]);
                const cloneIdMap = new Map();
                branchIds.forEach((sourceId) => {
                    const cloneId = String(generateDockerFolderCloneId(reservedIds) || '').trim();
                    if (!cloneId) {
                        const sourceFolder = folders[sourceId];
                        throw new Error(`Clone branch failed because a clone id was not generated for folder "${sourceFolder?.name || sourceId}".`);
                    }
                    if (reservedIds.has(cloneId)) throw new Error('A unique clone identifier could not be generated.');
                    reservedIds.add(cloneId);
                    cloneIdMap.set(sourceId, cloneId);
                });
                const upserts = branchIds.map((sourceId) => {
                    const sourceFolder = folders[sourceId];
                    const rawParentId = normalizeFolderParentId(sourceFolder.parentId || sourceFolder.parent_id || '');
                    const clonedParentId = sourceId === id ? sourceParentId : cloneIdMap.get(rawParentId);
                    if (sourceId !== id && !clonedParentId) {
                        throw new Error(`Clone branch failed because parent mapping was missing for nested folder "${sourceFolder.name || sourceId}".`);
                    }
                    const clonePayload = buildDockerFolderClonePayload(sourceFolder, {
                        name: sourceId === id ? nextName : sourceFolder.name,
                        parentId: clonedParentId
                    });
                    for (const key of ['child_folder_order', 'childFolderOrder']) {
                        if (Array.isArray(clonePayload.settings[key])) {
                            clonePayload.settings[key] = clonePayload.settings[key].map(childId => cloneIdMap.get(childId)).filter(Boolean);
                        }
                    }
                    return { id: cloneIdMap.get(sourceId), createOnly: true, folder: clonePayload };
                });
                getSpinner()?.show('slow');
                try {
                    await requestClient.postJson('/plugins/folderview.plus/server/batch.php', {
                        type: 'docker',
                        expectedRevision: folderRevision,
                        operations: JSON.stringify({ upserts })
                    }, { retries: 0 });
                    refreshDockerList();
                } finally {
                    getSpinner()?.hide('slow');
                }
            }, {
                userMessage: getDockerMenuLabel('clone-branch-failed', 'Failed to clone branch.'),
                userVisible: true
            });
        };

        const actionFolder = async (id, action, { includeDescendants = true } = {}) => {
            const folder = getFolderById(id);
            const feedback = win?.FolderViewPlusDockerFolderFeedback?.getApi?.(win);
            if (!folder || !feedback || typeof jq?.ajax !== 'function') return;
            return feedback.run({ id, name: folder.name, action,
                entries: getScopedRuntimeContainersForFolder(id, includeDescendants),
                request: entry => jq.ajax({ url: eventUrl, type: 'POST', dataType: 'json', timeout: 30000,
                    data: { action, container: entry.id } }),
                refresh: () => refreshDockerRuntimeState({ followupDelayMs: 650, preserveGroupedDom: true }),
                read: () => getScopedRuntimeContainersForFolder(id, includeDescendants) });
        };

        return Object.freeze({
            summarizeFolderActionCounts,
            rmFolder,
            getLockedDockerBranchFolderIds,
            ensureDockerBranchUnlocked,
            deleteDockerFolderBranch,
            rmFolderBranch,
            clearFolderEditorPrefill,
            recordFolderEditorLaunchDebug,
            seedFolderEditorPrefill,
            buildDockerFolderEditorUrl,
            editFolder,
            createChildFolder,
            forceUpdateFolder,
            updateFolder,
            collectFolderWebuiTargets,
            showFolderWebuiPopupWarning,
            openFolderWebuisFromMenu,
            buildDockerFolderSettingsMenu, decorateDockerFolderSettingsMenu, cloneDockerFolderSettingsOnlyFromMenu,
            copyDockerFolderSettingsFromMenu,
            pasteDockerFolderSettingsFromMenu,
            cloneDockerFolderFromMenu,
            buildDockerFolderClonePayload,
            generateDockerFolderCloneId,
            getDockerFolderBranchCloneOrder,
            persistDockerFolderClonePayload,
            cloneDockerFolderBranchFromMenu,
            actionFolder
        });
    };

    const createEditorOrderSync = ({ requestClient, confirm: confirmRetry, isPageCurrent = () => true }) => {
        // Several renders can share the same snapshot. Only a new revision or an explicit retry
        // should start more work. The server retains unacknowledged revisions across page loads.
        let latestEditorOrderRevision = 0;
        let syncingEditorOrder = false;
        return async (revision) => {
            if (!isPageCurrent() || !Number.isSafeInteger(revision) || revision <= latestEditorOrderRevision) return;
            latestEditorOrderRevision = revision;
            if (syncingEditorOrder) return;
            syncingEditorOrder = true;
            try {
                while (isPageCurrent()) {
                    const pendingDockerOrderRevision = latestEditorOrderRevision;
                    let result;
                    try {
                        result = await requestClient.postJson('/plugins/folderview.plus/server/sync_order.php', {
                            type: 'docker', pendingDockerOrderRevision
                        }, { retries: 0 });
                    } catch (_error) {
                        // Never display transport details or private host data in the retry dialog.
                    }
                    if (!isPageCurrent()) return;
                    if (pendingDockerOrderRevision !== latestEditorOrderRevision) continue;
                    if (result?.ok === true && ['synced', 'unmanaged', 'superseded'].includes(result.syncOutcome)) return;
                    const retry = await confirmRetry({
                        title: surfaceT('common.repair.runtime-preference-sync-pending-fa357c', 'Runtime preference sync pending'),
                        message: result?.syncOutcome === 'queued'
                            ? surfaceT('common.server.folderview-plus-configuration-is-busy-please-retry-the-action-260891', 'FolderView Plus configuration is busy. Please retry the action.')
                            : surfaceT('common.repair.docker-start-order-sync-failed-5c0ab5', 'Docker start order sync failed'),
                        confirmLabel: surfaceT('diagnostics.actions.retry', 'Retry'),
                        cancelLabel: surfaceT('common.close', 'Close'),
                        tone: 'warning'
                    });
                    if (!retry && pendingDockerOrderRevision === latestEditorOrderRevision) return;
                }
            } catch (_error) {
                // A missing or disposed dialog leaves the pending revision for the next visit.
            } finally {
                syncingEditorOrder = false;
            }
        };
    };

    return Object.freeze({
        createApi,
        createEditorOrderSync
    });
}));
