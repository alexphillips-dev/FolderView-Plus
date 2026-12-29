// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    root.FolderViewPlusFoundationModules.folderEditorSubmit = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const recordSubmitDiagnostics = (win, storageKey, details) => {
        try {
            const lastSubmit = { checkedAt: new Date().toISOString(), ok: details.ok === true,
                unchanged: details.unchanged === true, ...(details.syncFailed === true ? { syncFailed: true } : {}) };
            for (const key of ['preparationMs', 'requestMs', 'syncMs', 'durationMs', 'bootstrapMs', 'guardMs', 'saveMs']) {
                if (typeof details[key] === 'number' && Number.isFinite(details[key])) {
                    lastSubmit[key] = Math.max(0, Math.min(600000, Math.round(details[key])));
                }
            }
            const previous = JSON.parse(win.localStorage.getItem(storageKey) || '{}');
            win.localStorage.setItem(storageKey, JSON.stringify({
                ...(previous && typeof previous === 'object' && !Array.isArray(previous) ? previous : {}),
                lastSubmit
            }));
        } catch (_error) {
            // Saving must remain available when browser diagnostics storage is blocked.
        }
    };

    const createSubmitHandler = (deps) => {
        const win = deps.window;
        const { validateForm, buildFolderPayloadFromForm, normalizeFolderRecordForEditor,
            generateCopyName, setFieldError, surfaceT = (_key, fallback) => fallback, computeFormSnapshot, securePost,
            flushPostSaveTypeSync, extractAjaxErrorMessage } = deps;
        const recordDiagnostics = deps.recordDiagnostics
            || (details => recordSubmitDiagnostics(win, deps.storageKey, details));
        let submission = 'idle';
        const leave = (destination = win.location.pathname.split('/').slice(0, -1).join('/')) => {
            deps.setSuppressUnloadPrompt(true);
            win.location.href = destination;
            return destination;
        };
        const confirmedRevision = (response, key = 'folderRevision') => {
            const revision = response?.metadata?.[key];
            if (response?.ok !== true || !Number.isSafeInteger(revision) || revision < 0) {
                throw new Error(surfaceT('legacy.surface.53ad6f999b1f062f', 'Save failed'));
            }
            return revision;
        };
        const orderDecision = (response) => {
            if (response?.editorOrder !== 'pending') return response?.editorOrder;
            const revision = response.metadata?.pendingDockerOrderRevision;
            return Number.isSafeInteger(revision) && revision > 0 && revision === response.metadata?.folderRevision
                ? 'pending' : 'required';
        };
        const syncSavedFolder = async (options) => {
            for (;;) {
                try {
                    await flushPostSaveTypeSync(options);
                    return true;
                } catch (error) {
                    const title = error?.syncOutcome === 'queued'
                        ? surfaceT('common.repair.runtime-preference-sync-pending-fa357c', 'Runtime preference sync pending')
                        : surfaceT('common.repair.docker-start-order-sync-failed-5c0ab5', 'Docker start order sync failed');
                    const message = extractAjaxErrorMessage(error, title);
                    if (typeof win.swal !== 'function') {
                        win.alert(`${title}: ${win.FolderViewPlusI18n?.message?.(message) || message}`);
                        return false;
                    }
                    const retry = await new Promise((resolve) => win.swal({
                        title, text: message, type: 'warning', showCancelButton: true,
                        confirmButtonText: surfaceT('diagnostics.actions.retry', 'Retry'),
                        cancelButtonText: surfaceT('common.close', 'Close')
                    }, resolve));
                    if (!retry) return false;
                }
            }
        };
        return async (e, saveAsCopy = false) => {
            const startedAt = Date.now();
            if (submission !== 'idle') return false;
            const { activeFolderEditorFolderId, folderId, allFoldersById, editingFolderDefaults,
                initialSnapshot, folderEditorExpectedFolderRevision, missingEditTarget, type, draftReview } = deps.getState();
            const currentFolderId = String(activeFolderEditorFolderId || '').trim();
            if (!editingFolderDefaults && folderEditorExpectedFolderRevision === null) return false;
            if (missingEditTarget || (folderId && !currentFolderId)) {
                setFieldError('name', surfaceT('common.server.folder-not-found-ccbf07', 'Folder not found.'));
                return false;
            }
            if (!validateForm()) return false;
            // Check before serializing member identities and custom actions.
            const original = !saveAsCopy && currentFolderId && allFoldersById[currentFolderId];
            if (!draftReview && !editingFolderDefaults && original && initialSnapshot && computeFormSnapshot() === initialSnapshot) {
                const durationMs = Date.now() - startedAt;
                recordDiagnostics({ preparationMs: durationMs, requestMs: 0, syncMs: 0, unchanged: true, ok: true, durationMs });
                leave();
                return false;
            }
            if (draftReview) {
                if (saveAsCopy || editingFolderDefaults || draftReview.id !== currentFolderId
                    || draftReview.revision !== folderEditorExpectedFolderRevision) return false;
                const question = currentFolderId
                    ? surfaceT('editor.recovery.confirm-update', 'Replace the saved folder at revision $1 with these changes?', draftReview.revision)
                    : surfaceT('editor.recovery.confirm-create', 'Create a new folder from this draft using revision $1?', draftReview.revision);
                if (!win.confirm(question)) return false;
            }
            const folder = buildFolderPayloadFromForm(e);
            const previousFolder = original ? normalizeFolderRecordForEditor(original) : null;
            if (saveAsCopy) {
                folder.name = generateCopyName(folder.name, folder.parentId);
                // Copies do not inherit ownership of the source's children.
                if (folder.settings) folder.settings.child_folder_order = folder.settings.childFolderOrder = [];
            }
            if (!folder.name && !editingFolderDefaults) {
                setFieldError('name', surfaceT('common.runtime.folder-name-is-required', 'Folder name is required.'));
                return false;
            }
            const timings = { preparationMs: Date.now() - startedAt, requestMs: 0, syncMs: 0 };
            submission = 'saving';
            const form = e?.tagName === 'FORM' ? e : null;
            const wasInert = form?.inert;
            const wasBusy = form?.getAttribute('aria-busy');
            const status = form?.ownerDocument?.getElementById('fvFolderSaveStatus');
            const restore = () => {
                if (status) {
                    status.textContent = '';
                    delete status.dataset.saved;
                }
                if (form) {
                    form.inert = wasInert;
                    if (wasBusy === null) form.removeAttribute('aria-busy');
                    else form.setAttribute('aria-busy', wasBusy);
                }
                if (submission === 'saving') submission = 'idle';
            };
            let leaving = false;
            if (form) {
                form.inert = true;
                form.setAttribute('aria-busy', 'true');
            }
            const requestStartedAt = Date.now();
            const orderRequest = type === 'docker' ? { deferOrder: '1' } : {};
            let editorOrder;
            let pending = false;
            try {
                if (editingFolderDefaults && status) status.textContent = surfaceT('common.runtime.applying-changes', 'Applying changes');
                try {
                    const updating = currentFolderId && !saveAsCopy;
                    const payload = editingFolderDefaults ? null : {
                        type, content: JSON.stringify(folder), ...orderRequest,
                        expectedRevision: folderEditorExpectedFolderRevision, ...(updating ? { id: currentFolderId } : {})
                    };
                    const dispatch = payload && !draftReview && win.FolderViewPlusFoundationModules?.editorSave?.dispatch(payload);
                    if (dispatch === 'blocked') {
                        const review = surfaceT('diagnostics.capture.review', 'Review');
                        const pendingLabel = surfaceT('diagnostics.support.pending', 'Pending');
                        throw new Error(`${pendingLabel} · ${review} → ${type === 'docker' ? 'Docker' : 'VMs'}`);
                    }
                    if (draftReview) {
                        try {
                            const result = await draftReview.save(payload);
                            deps.setExpectedRevision(confirmedRevision(result));
                            editorOrder = orderDecision(result);
                            submission = 'resolved';
                        } catch (error) {
                            // The replacement draft now owns recovery. Do not re-enable
                            // controls bound to the superseded revision after a lost reply.
                            if (!draftReview.reserved?.()) throw error;
                            submission = 'pending';
                            pending = true;
                        }
                    } else if (editingFolderDefaults) {
                        confirmedRevision(await deps.saveDefaults(folder), 'prefsRevision');
                    } else if (dispatch === true) {
                        // The landing page owns confirmation. Never report success on dispatch.
                        pending = true;
                        submission = 'pending';
                    } else if (updating) {
                        const saveResponse = await securePost('/plugins/folderview.plus/server/update.php', payload);
                        const savedRevision = confirmedRevision(saveResponse);
                        editorOrder = orderDecision(saveResponse);
                        deps.setExpectedRevision(savedRevision);
                        for (const key of ['bootstrapMs', 'guardMs', 'saveMs']) {
                            const value = saveResponse?.timings?.[key];
                            if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
                                timings[key] = Math.min(600000, Math.round(value));
                            }
                        }
                    } else {
                        const created = await securePost('/plugins/folderview.plus/server/create.php', payload);
                        confirmedRevision(created);
                        editorOrder = orderDecision(created);
                        submission = 'created';
                    }
                } catch (error) {
                    timings.requestMs = Date.now() - requestStartedAt;
                    recordDiagnostics({ ...timings, unchanged: false, ok: false, durationMs: Date.now() - startedAt });
                    const message = extractAjaxErrorMessage(error, 'folder save');
                    if (typeof win.swal === 'function') win.swal({ title: 'Save failed', text: message, type: 'error' });
                    else win.alert(win.FolderViewPlusI18n?.message?.(message) || message);
                    return false;
                }
                timings.requestMs = Date.now() - requestStartedAt;
                if (editingFolderDefaults && status) {
                    status.dataset.saved = 'true';
                    status.textContent = surfaceT('legacy.surface.b5c120b316c237a0', 'Saved');
                }
                let syncFailed = false;
                if (!pending && !editingFolderDefaults && !['unmanaged', 'unchanged', 'pending'].includes(editorOrder)) {
                    const syncStartedAt = Date.now();
                    syncFailed = !await syncSavedFolder({ force: saveAsCopy || !currentFolderId || editorOrder === 'required',
                        folder, folderId: currentFolderId, previousFolder });
                    timings.syncMs = Date.now() - syncStartedAt;
                }
                if (!pending) recordDiagnostics({ ...timings, unchanged: false, ok: true, syncFailed, durationMs: Date.now() - startedAt });
                const destination = leave(editingFolderDefaults ? '/Settings/FolderViewPlus' : undefined);
                // Navigate immediately. Keep the form locked against duplicate creates.
                if (status && win.addEventListener) {
                    const offerExit = () => {
                        const close = status.ownerDocument.createElement('a');
                        close.href = destination;
                        close.textContent = surfaceT('common.close', 'Close');
                        status.append(close);
                    };
                    // Only offer a way out if the editor is stranded by a blocked navigation.
                    let fallback;
                    if (editingFolderDefaults) offerExit();
                    else fallback = win.setTimeout(offerExit, 5000);
                    win.addEventListener('pagehide', (event) => {
                        if (fallback !== undefined) win.clearTimeout(fallback);
                        restore();
                        if (event.persisted) win.addEventListener('pageshow', () => win.location.reload(), { once: true });
                    }, { once: true });
                    leaving = true;
                }
                return false;
            } finally {
                if (!leaving) restore();
            }
        };
    };
    return Object.freeze({ createSubmitHandler, recordSubmitDiagnostics });
}));
