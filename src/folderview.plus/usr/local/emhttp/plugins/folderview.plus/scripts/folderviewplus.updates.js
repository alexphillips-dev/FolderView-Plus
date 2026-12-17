(() => {
    const surfaceT = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
    const checkForUpdatesNow = async ({
        apiGetJson,
        setUpdateStatus,
        showError,
        swalFn = window.swal
    }) => {
        if (typeof setUpdateStatus === 'function') {
            setUpdateStatus(surfaceT("common.audit.checking-updates", "Checking for updates..."));
        }
        try {
            const response = await apiGetJson('/plugins/folderview.plus/server/update_check.php');
            if (!response?.ok) {
                if (typeof setUpdateStatus === 'function') {
                    setUpdateStatus('Update check failed.');
                }
                if (typeof swalFn === 'function') {
                    swalFn({
                        title: 'Update check failed',
                        text: response?.error || 'Unable to check for updates right now.',
                        type: 'error'
                    });
                }
                return response;
            }

            const message = response.updateAvailable
                ? `Update available: ${response.currentVersion} -> ${response.remoteVersion}`
                : `Up to date: ${response.currentVersion}`;
            const statusMeta = `${response.responseStatus || 'status unknown'} | ${response.durationMs ?? '?'}ms`;

            if (typeof setUpdateStatus === 'function') {
                setUpdateStatus(`${message} (checked ${response.checkedAt})`);
            }
            if (typeof swalFn === 'function') {
                swalFn({
                    title: response.updateAvailable ? 'Update available' : 'No update available',
                    text: `${message}\nSource: ${response.manifestUrl}\nRequest: ${response.requestUrl || response.manifestUrl}\nNetwork: ${statusMeta}`,
                    type: response.updateAvailable ? 'warning' : 'success'
                });
            }
            return response;
        } catch (error) {
            if (typeof setUpdateStatus === 'function') {
                setUpdateStatus('Update check failed.');
            }
            if (typeof showError === 'function') {
                showError('Update check failed', error);
            } else {
                throw error;
            }
            return null;
        }
    };

    window.FolderViewPlusUpdateTools = Object.freeze({
        checkForUpdatesNow
    });
})();
