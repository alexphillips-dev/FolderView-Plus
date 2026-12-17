// @ts-check
(function dockerRuntimeProviderHealthModule(root, factory) {
    const fallbackWindow = typeof window !== 'undefined'
        ? window
        : (typeof globalThis !== 'undefined' ? globalThis : {});
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(fallbackWindow);
        return;
    }
    root.FolderViewPlusDockerProviderHealth = factory(fallbackWindow);
}(typeof window !== 'undefined' ? window : {}, function dockerRuntimeProviderHealthFactory(
    fallbackWindow
) {
    'use strict';

    const count = (value) => Number.isFinite(value) && value >= 0 ? value : null;
    const display = value => value ?? translate('common.runtime.unknown', 'Unknown');
    const translate = (key, fallback, ...params) => fallbackWindow?.FolderViewPlusI18n?.t?.(key, fallback, ...params) || params.reduce((text, value, index) => text.split(`$${index + 1}`).join(String(value)), fallback || key);
    const createController = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const providerRegistry = deps.providerRegistry || win?.FolderViewPlusDockerProviders?.getDefaultRegistry?.();
        const refreshMs = Math.max(10000, Number(deps.refreshMs) || 60000);
        const now = typeof deps.now === 'function' ? deps.now : Date.now;
        let summary = null, refreshPromise = null, lastAttemptAt = null, providerId;
        let disposed = false;
        let abortController = null;

        const provider = () => providerRegistry?.getDefault?.() || null;
        const readProviderSnapshot = () => {
            const selected = provider();
            if (providerId !== selected?.id) {
                providerId = selected?.id;
                lastAttemptAt = summary = null;
            }
            // Seed once. After a failed refresh the provider's older cache must not replace the outcome.
            if (lastAttemptAt === null) summary = selected?.health?.getLastSummary?.() || null;
            return summary;
        };
        const refresh = (options = {}) => {
            if (disposed) return Promise.resolve(null);
            const current = readProviderSnapshot();
            const attemptedAt = now();
            if (options.force !== true && lastAttemptAt !== null && attemptedAt - lastAttemptAt < refreshMs) {
                return Promise.resolve(current);
            }
            if (refreshPromise) return refreshPromise;
            const health = provider()?.health;
            const requestedId = providerId;
            if (typeof health?.getSummary !== 'function') return Promise.resolve(null);
            const Controller = win?.AbortController
                || (typeof AbortController !== 'undefined' ? AbortController : null);
            abortController = Controller ? new Controller() : null;
            lastAttemptAt = attemptedAt;
            refreshPromise = Promise.resolve()
                .then(() => health.getSummary({
                    force: options.force === true,
                    timeoutMs: Math.max(1000, Number(options.timeoutMs) || 8000),
                    signal: options.signal || abortController?.signal,
                    staleKey: String(options.staleKey || 'docker-runtime-health')
                }))
                .then((nextSummary) => {
                    if (disposed || requestedId !== provider()?.id) return null;
                    summary = nextSummary ? Object.freeze({ ...nextSummary }) : null;
                    return summary;
                })
                .catch(() => { summary = null; return null; })
                .finally(() => {
                    refreshPromise = null;
                    abortController = null;
                });
            return refreshPromise;
        };
        const getModel = (options = {}) => {
            const current = disposed ? null : readProviderSnapshot();
            if (!disposed && !refreshPromise && (lastAttemptAt === null || now() - lastAttemptAt >= refreshMs)) {
                void refresh().then((nextSummary) => {
                    if (!disposed && (nextSummary || current?.detailsAvailable)) options.onUpdate?.();
                });
            }
            if (!current?.detailsAvailable) return null;
            const updates = count(current.updateAvailableCount);
            const rebuilds = count(current.rebuildReadyCount);
            const orphaned = count(current.orphanedCount);
            const ports = [current.containerPortConflictCount, current.lanPortConflictCount].map(count);
            const conflicts = ports.includes(null) ? null : ports[0] + ports[1];
            const incomplete = [updates, rebuilds, orphaned, conflicts].includes(null);
            return Object.freeze({
                updates, rebuilds, orphaned, conflicts,
                severity: ports.some(value => value > 0) ? 'danger' : (updates > 0 || rebuilds > 0 || orphaned > 0)
                    ? 'warning' : incomplete ? 'unknown' : 'healthy',
                text: translate("docker.health.api-summary", "Docker API: updates: $1, ready to rebuild: $2, orphaned: $3, port conflicts: $4",
                    display(updates), display(rebuilds), display(orphaned), display(conflicts))
            });
        };
        const dispose = () => {
            disposed = true;
            abortController?.abort?.();
            abortController = null;
            summary = null;
            refreshPromise = null;
        };
        return Object.freeze({
            refresh,
            getModel,
            getSnapshot: () => ({
                available: summary?.detailsAvailable === true,
                checkedAt: summary?.checkedAt || null,
                inFlight: Boolean(refreshPromise),
                disposed
            }),
            dispose
        });
    };

    return Object.freeze({
        createController
    });
}));
