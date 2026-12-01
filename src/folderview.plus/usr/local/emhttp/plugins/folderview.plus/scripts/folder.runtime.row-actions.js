(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    const api = factory();
    if (root.FolderViewDockerRuntimeShared && 'object' === typeof root.FolderViewDockerRuntimeShared) {
        root.FolderViewDockerRuntimeShared.createFolderRowActionsController = api.createController;
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const createController = (deps = {}) => {
        const jq = deps.$;
        const doc = deps.document || (typeof document !== 'undefined' ? document : null);
        const namespace = String(deps.namespace || '').replace(/[^A-Za-z0-9]/g, '');
        const actionAttribute = String(deps.actionAttribute || '').trim();
        const handlers = deps.handlers && typeof deps.handlers === 'object' ? deps.handlers : {};
        if (!jq || !doc || !namespace || !/^data-fv-[a-z0-9-]+$/.test(actionAttribute)) {
            throw new Error('Folder row action controller dependencies are invalid.');
        }

        const selector = `[${actionAttribute}]`;
        const eventName = `click.${namespace}`;
        const win = doc.defaultView;
        const surface = deps.surface;
        let observationTimer = null;
        let observationGeneration = 0;
        // Unraid uses the selector text as a menu ID and then as a selector again.
        const contextTriggerId = (folderId) => `fv-${namespace}-menu-${String(folderId).replace(/[^A-Za-z0-9-]/g,
            character => `_${character.charCodeAt(0).toString(16).padStart(4, '0')}`)}`;
        const cancelContextObservation = () => {
            observationGeneration += 1;
            if (observationTimer === null) return;
            win.clearTimeout(observationTimer);
            observationTimer = null;
        };
        const prepareContextObservation = (target) => {
            const diagnostics = win?.FolderViewPlusFoundationModules?.runtimeMenuDiagnostics;
            if (typeof diagnostics?.recordMenuAction !== 'function' || !['docker', 'vm'].includes(surface)) return null;
            const generation = observationGeneration;
            const folderId = String(target.getAttribute('data-fv-folder-id') || '').trim();
            const triggerId = contextTriggerId(folderId);
            const triggerResolved = Boolean(folderId && doc.getElementById(triggerId) === target);
            const readMenu = () => {
                const menu = doc.getElementById('dropdown-' + triggerId);
                return menu?.matches('.dropdown-context:not(.dropdown-context-sub)') ? menu : null;
            };
            const previousMenu = readMenu();
            return () => {
                if (generation !== observationGeneration) return;
                const menu = readMenu();
                const menuCreated = Boolean(menu && menu !== previousMenu);
                const emit = (menuVisible, outcome) => {
                    try {
                        diagnostics.recordMenuAction({ surface, source: 'folder-row', triggerResolved, menuCreated, menuVisible, outcome });
                    } catch (_error) { /* Diagnostics must not interrupt the host menu. */ }
                };
                const sample = (final) => {
                    if (generation !== observationGeneration) return;
                    observationTimer = null;
                    if (!menuCreated) return emit(false, triggerResolved ? 'menu-missing' : 'trigger-missing');
                    if (readMenu() !== menu) return;
                    const style = win.getComputedStyle(menu);
                    const visible = style.display !== 'none' && !['hidden', 'collapse'].includes(style.visibility)
                        && Number(style.opacity) > 0 && menu.offsetWidth > 0 && menu.offsetHeight > 0;
                    if (visible || final) return emit(visible, !triggerResolved ? 'trigger-missing' : (visible ? 'visible' : 'menu-hidden'));
                    // ContextJS fades in by default. Recheck once after that animation.
                    observationTimer = win.setTimeout(() => sample(true), 150);
                };
                observationTimer = win.setTimeout(() => sample(false), 0);
            };
        };
        const decorateTarget = ($row, targetSelector, action, first = false) => {
            const $target = first ? $row.find(targetSelector).first() : $row.find(targetSelector);
            $target
                .removeAttr('data-fv-onclick')
                .attr({
                    [actionAttribute]: action,
                    'data-fv-folder-id': String($row.attr('data-fv-folder-id') || '')
                });
            return $target;
        };
        const decorate = ($row, folderId) => {
            if (!$row || !$row.length) {
                return;
            }
            const id = String(folderId || '').trim();
            if (!id) {
                return;
            }
            $row.attr('data-fv-folder-id', id);
            decorateTarget($row, '.folder-hand', 'context', true).attr('id', contextTriggerId(id));
            decorateTarget($row, '.folder-appname', 'edit', true);
            decorateTarget($row, '.folder-dropdown', 'toggle', true).attr('type', 'button');
        };
        const dispatch = (element, event, options = {}) => {
            const action = String(element?.getAttribute?.(actionAttribute) || '').trim();
            const id = String(element?.getAttribute?.('data-fv-folder-id') || '').trim();
            const handler = handlers[action];
            if (!action || !id || typeof handler !== 'function') {
                return false;
            }
            if (options.preventDefault !== false) {
                event?.preventDefault?.();
            }
            handler(id, event);
            return true;
        };
        const handleContextCapture = (event) => {
            cancelContextObservation();
            const target = event?.target?.closest?.(selector);
            if (String(target?.getAttribute?.(actionAttribute) || '') !== 'context') {
                return;
            }
            const observe = prepareContextObservation(target);
            try {
                dispatch(target, event, { preventDefault: false });
            } finally {
                observe?.();
            }
        };
        const bind = () => {
            doc.removeEventListener?.('click', handleContextCapture, true);
            doc.addEventListener?.('click', handleContextCapture, true);
            jq(doc)
                .off(eventName, selector)
                .on(eventName, selector, function(event) {
                    if (String(this?.getAttribute?.(actionAttribute) || '') === 'context') {
                        return;
                    }
                    dispatch(this, event);
                });
        };
        const destroy = () => {
            cancelContextObservation();
            doc.removeEventListener?.('click', handleContextCapture, true);
            jq(doc).off(eventName, selector);
        };

        return Object.freeze({
            bind,
            decorate,
            destroy,
            dispatch,
            contextTriggerId,
            actionAttribute,
            selector
        });
    };

    return Object.freeze({
        createController
    });
}));
