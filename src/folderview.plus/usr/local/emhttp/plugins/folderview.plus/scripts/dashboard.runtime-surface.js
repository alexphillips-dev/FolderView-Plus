// @ts-check
(function dashboardRuntimeSurfaceModule(root, factory) {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : {});
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(fallbackWindow, require('./folderviewplus.membership.js').runtimeMemberModel);
        return;
    }
    root.FolderViewPlusDashboardRuntimeSurface = factory(fallbackWindow, root.FolderViewPlusFoundationModules?.runtimeMemberModel);
    root.FolderViewPlusDashboardRuntimeSurfaceModuleLoaded = true;
}(typeof window !== 'undefined' ? window : {}, function dashboardRuntimeSurfaceFactory(fallbackWindow, memberModel) {
    'use strict';

    const RUNTIME_STATE_CLASSES = 'started paused stopped running shutoff pmsuspended unknown green-text orange-text red-text';
    const RUNTIME_ICON_CLASSES = `fa-play fa-pause fa-square fa-question-circle fa-refresh fa-spin fa-spinner fa-circle-o-notch ${RUNTIME_STATE_CLASSES}`;
    const TRANSIENT_ICON_SELECTOR = '.fa-refresh, .fa-spin, .fa-spinner, .fa-circle-o-notch';
    const HOST_ICON_CLASSES_ATTRIBUTE = 'data-fv-host-icon-classes';
    const LIFECYCLE_DIAGNOSTICS_STORAGE_KEY = 'fv.support.bundle.dashboard.lifecycle.v1';

    const getRuntimeStateMeta = (type, entry = {}) => {
        if (type === 'vm') return memberModel.vmRuntimeStateMeta(entry);
        const stateNode = entry?.info?.State || {};
        const kind = String(entry?.state || '').trim().toLowerCase();
        const pausedFlag = typeof stateNode.Paused === 'boolean'
            ? stateNode.Paused : entry?.paused === true || kind === 'paused';
        const running = typeof stateNode.Running === 'boolean'
            ? stateNode.Running : entry?.running === true || kind === 'running' || pausedFlag;
        const paused = running && pausedFlag;
        if (paused) return { state: 'paused', key: 'paused', icon: 'fa-pause', className: 'paused', colorClass: 'orange-text', active: true, paused: true };
        if (running) return { state: 'running', key: 'started', icon: 'fa-play', className: 'started', colorClass: 'green-text', active: true, paused: false };
        return { state: 'stopped', key: 'stopped', icon: 'fa-square', className: 'stopped', colorClass: 'red-text', active: false, paused: false };
    };

    const getDockerId = (entry) => String(entry?.fullContainerId || entry?.info?.Id || entry?.Id
        || entry?.id || entry?.shortId || '').replace(/^sha256:/i, '').trim().toLowerCase();

    const sameDockerRuntime = (entry, prior) => {
        const id = getDockerId(entry);
        const priorId = getDockerId(prior);
        const dockerId = /^(?:[a-f0-9]{12}|[a-f0-9]{64})$/;
        const sameId = dockerId.test(id) && dockerId.test(priorId)
            && (id === priorId || (id.length === 12 && priorId.startsWith(id)) || (priorId.length === 12 && id.startsWith(priorId)));
        return sameId && getRuntimeStateMeta('docker', entry).active === getRuntimeStateMeta('docker', prior).active;
    };

    const resolveDockerWebUi = (entry, prior) => {
        const state = entry.info?.State || {};
        if (typeof state.WebUi === 'string') {
            return { WebUi: state.WebUi, WebUiHydrationPending: state.WebUiHydrationPending === true };
        }
        const pending = entry.webuiHydrationPending === true || (!entry.WebUi && !!entry.TSWebUi);
        if (!pending && typeof entry.WebUi === 'string') {
            return { WebUi: entry.WebUi, WebUiHydrationPending: false };
        }
        // A resolved template URL belongs to the container and running state that supplied it.
        if (sameDockerRuntime(entry, prior) && typeof prior.info?.State?.WebUi === 'string') {
            return { WebUi: prior.info.State.WebUi, WebUiHydrationPending: prior.info.State.WebUiHydrationPending === true };
        }
        return { WebUi: '', WebUiHydrationPending: pending };
    };

    const needsDockerWebUiDetails = (runtime) => Object.values(runtime || {})
        .some((entry) => entry?.info?.State?.WebUiHydrationPending === true);

    const hydrateDockerWebUi = async (runtime, readDetails, isCurrent, syncRows) => {
        if (!needsDockerWebUiDetails(runtime)) return;
        const details = await readDetails().catch(() => null);
        if (!details || !isCurrent()) return;
        const changed = [];
        Object.entries(runtime).forEach(([name, entry]) => {
            const state = entry.info.State;
            const detail = details[name];
            const url = detail?.info?.State?.WebUi;
            if (!state.WebUiHydrationPending || typeof url !== 'string' || !sameDockerRuntime(entry, detail)) return;
            if (state.WebUi !== url) changed.push(name);
            Object.assign(state, { WebUi: url, WebUiHydrationPending: false });
        });
        if (changed.length) syncRows(changed);
    };

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const doc = deps.document || win.document || null;
        const jquery = deps.$ || win.jQuery || win.$ || null;
        const translate = typeof deps.translate === 'function'
            ? deps.translate
            : (key) => jquery?.i18n?.(key) || key;
        if (!doc || !jquery) throw new Error('FolderViewPlusDashboardRuntimeSurface requires document + jQuery.');

        const clearIconInlineState = ($icons) => {
            $icons.each((_, node) => {
                if (!node?.style) return;
                ['color', 'animation', 'animation-name', 'transform', 'opacity'].forEach((property) => node.style.removeProperty(property));
                if (!String(node.getAttribute?.('style') || '').trim()) node.removeAttribute?.('style');
            });
        };

        const getSurface = (containerId) => {
            const safeContainerId = String(containerId || '').trim();
            const control = safeContainerId ? doc.getElementById(safeContainerId) : null;
            return control ? jquery(control).parent('span.outer').first() : jquery();
        };

        const captureSurface = (request = {}) => {
            const $surface = getSurface(request?.container);
            if (!$surface.length) return false;
            $surface.find('i').each((_, node) => {
                if (!node.hasAttribute(HOST_ICON_CLASSES_ATTRIBUTE)) {
                    node.setAttribute(HOST_ICON_CLASSES_ATTRIBUTE, String(node.getAttribute('class') || ''));
                }
            });
            return true;
        };

        const restoreSurfaceIcons = ($surface) => {
            if (!$surface || !$surface.length) return false;
            const $capturedIcons = $surface.find(`i[${HOST_ICON_CLASSES_ATTRIBUTE}]`);
            $capturedIcons.each((_, node) => {
                node.setAttribute('class', String(node.getAttribute(HOST_ICON_CLASSES_ATTRIBUTE) || ''));
                node.removeAttribute(HOST_ICON_CLASSES_ATTRIBUTE);
                node.removeAttribute('aria-busy');
            });
            clearIconInlineState($capturedIcons);
            $surface.find(TRANSIENT_ICON_SELECTOR).each((_, node) => {
                const $node = jquery(node);
                const wasSpinning = $node.hasClass('fa-spin') || $node.hasClass('fa-spinner') || $node.hasClass('fa-circle-o-notch');
                $node.removeClass('fa-spin fa-spinner fa-circle-o-notch');
                if (wasSpinning) $node.removeClass('fa-refresh');
                node.removeAttribute('aria-busy');
            });
            return true;
        };

        const syncSurface = (type, $surface, entry = {}, { initial = false } = {}) => {
            if (!$surface || !$surface.length) return false;
            if (!initial) restoreSurfaceIcons($surface);
            const meta = getRuntimeStateMeta(type, entry);
            const $inner = $surface.children('span.inner').first();
            const $state = $inner.children('span.state').first();
            // Native actions can have their own icons even on a row without a status field.
            const $statusIcons = $state.length ? $state.prevAll('i.fa') : $inner.children('i[id^="load-"]');
            const $identifiedIcon = $statusIcons.filter('i[id^="load-"]').first();
            const $icon = $identifiedIcon.length ? $identifiedIcon : $statusIcons.first();
            $surface.add($surface.find('span.hand, span.inner')).removeClass(RUNTIME_STATE_CLASSES).addClass(meta.className);
            $surface.attr('data-fv-runtime-state', meta.state);
            if ($icon.length) {
                $icon
                    .removeClass(RUNTIME_ICON_CLASSES)
                    .addClass(`fa ${meta.icon} ${meta.className} ${meta.colorClass}`)
                    .removeAttr('aria-busy');
                clearIconInlineState($icon);
            }
            if ($state.length) {
                $state
                    .text(` ${translate(meta.key)}`)
                    .removeClass(RUNTIME_STATE_CLASSES)
                    .addClass(meta.className)
                    .removeAttr('aria-busy');
                clearIconInlineState($state);
            }
            const autostart = type === 'vm' ? entry?.autostart === true : entry?.info?.State?.Autostart === true;
            $surface.toggleClass('autostart', autostart);
            if (type === 'docker') {
                const updated = entry?.info?.State?.Updated;
                const pending = updated === false && entry?.isRebuildReady !== true;
                $inner.children('span').first().not('.state')
                    .toggleClass('blue-text', pending)
                    .toggleClass('orange-text', pending && $surface.is('[data-fv-preview-update]'));
            }
            return true;
        };

        const syncDockerWebUiAction = ($row, entry, sanitizeUrl) => {
            const url = sanitizeUrl(entry.info?.State?.WebUi);
            $row.find('.fv-dashboard-member-webui').attr('href', url || null).toggle(!!url);
        };

        const syncHostSummary = (type, runtime, startedOnly) => {
            const isVm = type === 'vm';
            const host = doc.getElementById(isVm ? 'vm_view' : 'docker_view');
            const section = isVm ? 'vms' : 'apps';
            const entries = Object.values(runtime || {});
            if (!host || (!entries.length && host.querySelector(`span.outer.${section}`))) return;
            const counts = { started: 0, stopped: 0, paused: 0, unknown: 0 };
            entries.forEach(entry => { counts[getRuntimeStateMeta(type, entry).key] += 1; });
            const summary = doc.querySelector(`span.${section}.switch`);
            const text = summary?.textContent || '';
            // The host has already localized the labels. Keep them and update its count fields.
            const fields = /(: )\d+(?=,|$)/g;
            if (summary && [...text.matchAll(fields)].length === 3) {
                const values = [counts.started, counts.stopped, counts.paused];
                const next = text.replace(fields, (_match, separator) => separator + values.shift());
                if (text !== next) summary.textContent = next;
            }
            const empty = host.querySelector(isVm ? '#no_vms' : '#no_apps');
            if (empty) jquery(empty).toggle(startedOnly ? counts.started + counts.paused === 0 : entries.length === 0);
        };

        const collectDiagnostics = (containerId = '') => {
            const safeContainerId = String(containerId || '').trim();
            const control = safeContainerId ? doc.getElementById(safeContainerId) : null;
            const $surface = control ? jquery(control).parent('span.outer').first() : jquery();
            const $icons = $surface.find('i');
            const $statusIcon = $surface.find('span.inner i[id^="load-"]').first();
            return {
                containerId: safeContainerId || null,
                controlFound: !!control,
                surfaceFound: $surface.length > 0,
                runtimeState: String($surface.attr('data-fv-runtime-state') || '').trim() || null,
                iconCount: $icons.length,
                capturedIconCount: $icons.filter(`[${HOST_ICON_CLASSES_ATTRIBUTE}]`).length,
                busyIconCount: $icons.filter(TRANSIENT_ICON_SELECTOR).length,
                statusIconClasses: String($statusIcon.attr('class') || '').trim() || null,
                iconClassSets: $icons.map((_, node) => String(node.getAttribute('class') || '').trim()).get().slice(0, 12)
            };
        };

        // Keep identifiers and arbitrary host icon classes out of persisted support data.
        const serializeDiagnostics = record => JSON.stringify(record, [
            'schemaVersion', 'strategy', 'capturedAt', 'latest', 'events', 'eventType',
            'action', 'attempts', 'attempt', 'delayMs', 'success', 'settled', 'reason',
            'observedState', 'state', 'active', 'paused', 'surface', 'controlFound',
            'surfaceFound', 'runtimeState', 'iconCount', 'capturedIconCount', 'busyIconCount'
        ]);
        const persistDiagnostics = (record = {}) => {
            try {
                win.localStorage?.setItem(LIFECYCLE_DIAGNOSTICS_STORAGE_KEY, serializeDiagnostics(record));
                return true;
            } catch (_error) {
                return false;
            }
        };
        // Upgrade an existing diagnostic record even if no lifecycle command is run this visit.
        try {
            const previous = win.localStorage?.getItem(LIFECYCLE_DIAGNOSTICS_STORAGE_KEY);
            if (previous) {
                const sanitized = serializeDiagnostics(JSON.parse(previous));
                if (previous !== sanitized) win.localStorage.setItem(LIFECYCLE_DIAGNOSTICS_STORAGE_KEY, sanitized);
            }
        } catch (_error) { /* Unavailable storage must not prevent the widget mounting. */ }

        return Object.freeze({
            getRuntimeStateMeta,
            getSurface,
            captureSurface,
            restoreSurfaceIcons,
            syncSurface,
            syncDockerWebUiAction,
            syncHostSummary,
            collectDiagnostics,
            persistDiagnostics
        });
    };

    return Object.freeze({
        RUNTIME_STATE_CLASSES,
        RUNTIME_ICON_CLASSES,
        TRANSIENT_ICON_SELECTOR,
        HOST_ICON_CLASSES_ATTRIBUTE,
        LIFECYCLE_DIAGNOSTICS_STORAGE_KEY,
        getRuntimeStateMeta,
        resolveDockerWebUi,
        needsDockerWebUiDetails,
        hydrateDockerWebUi,
        createApi
    });
}));
