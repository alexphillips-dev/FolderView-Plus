(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusSettingsActionSupport = factory();
    root.FolderViewPlusSettingsActionSupportModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);
    const normalizeType = (type) => type === 'vm' ? 'vm' : 'docker';

    const createSupportActions = (deps = {}) => {
    const repairT88902831 = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
        const utils = deps.utils || {};
        const swalFn = typeof deps.swal === 'function' ? deps.swal : null;
        const ui = deps.ui || fallbackWindow?.FolderViewPlusUI || null;
        const showError = typeof deps.showError === 'function' ? deps.showError : (() => {});
        const setUpdateStatus = typeof deps.setUpdateStatus === 'function' ? deps.setUpdateStatus : (() => {});
        const setRollbackStatus = typeof deps.setRollbackStatus === 'function' ? deps.setRollbackStatus : (() => {});
        const updateTools = deps.updateTools || null;

        const notify = ({ title = '', text = '', type = 'info' } = {}) => {
            if (typeof ui?.alert === 'function') {
                return ui.alert({
                    title,
                    message: text,
                    tone: type === 'error' ? 'danger' : type
                });
            }
            swalFn?.({ title, text, type });
            return null;
        };

        const requestConfirmation = ({
            title = '', text = '', confirmButtonText = 'Confirm', cancelButtonText = 'Cancel', type = 'warning'
        } = {}) => {
            if (typeof ui?.confirm === 'function') {
                return ui.confirm({
                    title,
                    message: text,
                    confirmLabel: confirmButtonText,
                    cancelLabel: cancelButtonText,
                    tone: type === 'error' ? 'danger' : type
                });
            }
            if (!swalFn) return Promise.resolve(false);
            return new Promise((resolve) => {
                swalFn({
                    title,
                    text,
                    type,
                    showCancelButton: true,
                    confirmButtonText,
                    cancelButtonText,
                    showLoaderOnConfirm: true
                }, (confirmed) => resolve(Boolean(confirmed)));
            });
        };

        const runScheduledBackupNow = async (type) => {
            const resolvedType = normalizeType(type);
            await deps.withAdvancedOperationLock(resolvedType, 'backups', `${resolvedType.toUpperCase()} scheduled backup run`, async () => {
                try {
                    await deps.runScheduledBackup(resolvedType);
                    await Promise.all([deps.refreshType(resolvedType), deps.refreshBackups(resolvedType)]);
                    notify({
                        title: 'Scheduler run complete',
                        text: `Scheduled backup check executed for ${resolvedType.toUpperCase()}.`,
                        type: 'success'
                    });
                } catch (error) {
                    showError(repairT88902831("common.repair.scheduler-run-failed-d6ac97", "Scheduler run failed"), error);
                }
            });
        };

        const runConflictInspector = async (type) => {
            const resolvedType = normalizeType(type);
            const folders = deps.getFolderMap(resolvedType);
            const prefs = deps.prefsByType?.[resolvedType] || utils.normalizePrefs?.({}) || {};
            const info = deps.infoByType?.[resolvedType] || {};
            const report = utils.getConflictReport({
                type: resolvedType,
                folders,
                prefs,
                infoByName: info
            });
            const conflicts = report.rows.filter((row) => row.hasConflict);
            const blocked = report.rows.filter((row) => row.blockedByRule);

            const lines = [
                `${resolvedType === 'docker' ? 'Docker' : 'VM'} conflict scan`,
                `Scanned ${report.totalItems} item(s).`,
                `${report.conflictingItems} conflicting item(s), ${blocked.length} blocked by exclude rule(s).`,
                ''
            ];
            if (!conflicts.length && !blocked.length) {
                lines.push(repairT88902831("common.repair.no-conflicts-or-blocked-items-were-detected-8aedf4", "No conflicts or blocked items were detected."));
            } else {
                conflicts.forEach((row) => {
                    const folderList = Array.isArray(row.matchedFolders)
                        ? row.matchedFolders.map((entry) => `${entry.folderName} (${Array.isArray(entry.reasons) ? entry.reasons.join(', ') : '-'})`).join(' ; ')
                        : '';
                    lines.push(`CONFLICT | ${row.item || '(unknown)'} | ${folderList || 'No folder details available.'}`);
                });
                blocked.forEach((row) => {
                    const blockInfo = row.blockedByRule
                        ? `blocked by rule ${row.blockedByRule.id || '(unknown id)'} targeting ${row.blockedByRule.folderId || '(unknown folder)'}`
                        : 'blocked by an exclude rule';
                    const folderList = Array.isArray(row.matchedFolders)
                        ? row.matchedFolders.map((entry) => `${entry.folderName} (${Array.isArray(entry.reasons) ? entry.reasons.join(', ') : '-'})`).join(' ; ')
                        : '';
                    lines.push(`BLOCKED | ${row.item || '(unknown)'} | ${blockInfo}${folderList ? ` | matched folders: ${folderList}` : ''}`);
                });
            }

            deps.$?.(`#${resolvedType}-conflict-output`).text(lines.join('\n'));
            await deps.trackDiagnosticsEvent?.({
                eventType: 'conflict_scan',
                type: resolvedType,
                details: {
                    totalItems: report.totalItems,
                    conflictingItems: report.conflictingItems,
                    blockedByExcludeRules: blocked.length
                }
            });
        };

        const checkForUpdatesNow = async () => {
            if (updateTools && typeof updateTools.checkForUpdatesNow === 'function') {
                return updateTools.checkForUpdatesNow({
                    apiGetJson: deps.apiGetJson,
                    setUpdateStatus,
                    showError,
                    swalFn
                });
            }
            setUpdateStatus(repairT88902831("common.repair.update-helper-module-unavailable-0385e4", "Update helper module unavailable."));
            notify({
                title: 'Update helper unavailable',
                text: 'Reload the page to load update helper scripts.',
                type: 'warning'
            });
            return null;
        };

        const createRollbackCheckpoint = async () => {
            try {
                const checkpoint = await deps.globalRollbackApi('rollback_checkpoint', { reason: 'manual' });
                const message = checkpoint?.name ? `Created: ${checkpoint.name}` : 'Rollback checkpoint created.';
                setRollbackStatus(message);
                notify({
                    title: 'Rollback checkpoint created',
                    text: message,
                    type: 'success'
                });
            } catch (error) {
                setRollbackStatus('Rollback checkpoint failed.');
                showError(repairT88902831("common.repair.rollback-checkpoint-failed-3f552f", "Rollback checkpoint failed"), error);
            }
        };
        const rollbackLatestCheckpoint = async (selected = null) => {
            let restore;
            try {
                const checkpoint = selected ? { ...selected } : await deps.globalRollbackApi('rollback_list');
                if (!/^[a-f0-9]{64}$/.test(checkpoint?.reviewHash || '')) throw new Error(repairT88902831('common.server.no-previous-rollback-snapshot-available-d7dc01', 'No previous rollback snapshot available.'));
                const folders = repairT88902831('legacy.surface.c4d6bb200f4c058a', 'Folders');
                const prefs = repairT88902831('legacy.surface.66962f72a0888373', 'Preferences');
                const scope = ['docker', 'vm'].map(type => [type === 'docker' ? 'Docker' : 'VM', folders, checkpoint[type + 'Count'],
                    checkpoint[type + 'Prefs'] && prefs].filter(entry => entry !== false && entry != null).join(' · '));
                if (checkpoint.themeWorkspace) scope.push(repairT88902831('settings.navigation.themes', 'Themes') + ' · Theme Workspace');
                scope.push(checkpoint.nativeDockerAutostart
                    ? repairT88902831('import.folderview3.confirm-native-suffix', ' Native Docker autostart enablement and waits will also be replaced.')
                    : repairT88902831('settings.navigation.docker-start-order', 'Docker start order'));
                const confirmed = await requestConfirmation({
                    title: 'Rollback plugin settings?',
                    text: [repairT88902831('legacy.surface.7cd563c9fb21ade7', 'Rollback checkpoint: $1', checkpoint.name), ...scope].join('\n'),
                    confirmButtonText: 'Rollback now'
                });
                if (!confirmed) return;
                restore = selected
                    ? await deps.globalRollbackApi('rollback_restore_named', { name: checkpoint.name, reviewHash: checkpoint.reviewHash })
                    : await deps.globalRollbackApi('rollback_restore_previous', { expectedName: checkpoint.name, reviewHash: checkpoint.reviewHash });
                const refreshes = await Promise.allSettled([deps.refreshAll(), deps.refreshThemeWorkspace?.()]);
                const stale = refreshes.some(({ status, value }) => status === 'rejected' || value === false || value?.hasErrors || value?.degradedReasons?.length);
                const undo = restore?.undoSnapshot ? `\nUndo snapshot created: ${restore.undoSnapshot}` : '';
                const status = `Restored ${restore?.targetName || restore?.name || 'previous snapshot'}`;
                setRollbackStatus(status);
                const text = status + undo + (stale ? '\n' + repairT88902831('settings.groups.refresh-needed', 'The folders were saved. Refresh the page to show the latest configuration.') : '');
                const notice = { title: 'Rollback complete', text, type: stale ? 'warning' : 'success' };
                if (['queued', 'failed'].includes(restore?.dockerOrderSync)) await deps.offerRecoveryDockerOrderRetry?.(restore.dockerOrderSync, notice);
                else await notify(notice);
                return true;
            } catch (error) {
                if (restore) return notify({ title: 'Rollback complete', type: 'warning',
                    text: repairT88902831('settings.groups.refresh-needed', 'The folders were saved. Refresh the page to show the latest configuration.') });
                setRollbackStatus('Rollback failed.');
                showError(repairT88902831("common.repair.rollback-failed-69b0b6", "Rollback failed"), error);
            }
        };
        const fileManager = () => {
            const locationRef = deps.window?.location || fallbackWindow?.location;
            if (!locationRef) {
                return;
            }
            locationRef.href = `${locationRef.pathname}/Browse?dir=/boot/config/plugins/folderview.plus`;
        };

        const downloadDocker = (id) => deps.downloadType('docker', id);
        const downloadVm = (id) => deps.downloadType('vm', id);
        const importDocker = () => deps.importType('docker');
        const importVm = () => deps.importType('vm');
        const clearDocker = (id) => deps.clearType('docker', id);
        const clearVm = (id) => deps.clearType('vm', id);

        return Object.freeze({
            runScheduledBackupNow,
            runConflictInspector,
            checkForUpdatesNow,
            createRollbackCheckpoint,
            rollbackLatestCheckpoint,
            fileManager,
            downloadDocker,
            downloadVm,
            importDocker,
            importVm,
            clearDocker,
            clearVm
        });
    };

    const registerActions = (target, actions = {}, options = {}) => {
        const host = target && typeof target === 'object' ? target : (fallbackWindow || {});
        const registry = host?.FolderViewPlusCspEvents;
        if (!registry || typeof registry.registerActions !== 'function') {
            throw new Error('FolderView Plus declarative action registry is unavailable.');
        }
        return registry.registerActions(actions, {
            owner: String(options.owner || 'settings').trim() || 'settings'
        });
    };

    return Object.freeze({
        createSupportActions,
        registerActions
    });
}));
