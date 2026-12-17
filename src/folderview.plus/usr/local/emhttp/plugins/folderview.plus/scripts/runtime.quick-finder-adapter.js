// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./runtime.quick-finder.js'), require('./folderviewplus.membership.js').runtimeMemberModel);
        return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.runtimeQuickFinderAdapter = factory(modules.runtimeQuickFinder, modules.runtimeMemberModel);
}(typeof globalThis !== 'undefined' ? globalThis : this, function(finder, memberModel) {
    'use strict';
    const findViewToggleAnchor = (doc, table) => {
        if (!table) return null;
        const scopes = [table.parentElement, table.parentElement?.parentElement, doc.body].filter(Boolean);
        for (const scope of scopes) {
            const switches = Array.from(scope.querySelectorAll('input[type="checkbox"], .switch-button, .switch-button-background'));
            for (const toggle of switches) {
                const candidates = [toggle.closest('label'), toggle.closest('span'), toggle.closest('div'), toggle.parentElement, toggle.parentElement?.parentElement].filter(Boolean);
                for (const candidate of candidates) {
                    if (String(candidate.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase().includes('basic view')) return candidate;
                }
            }
        }
        return null;
    };
    const getVmRowName = (row) => String(row.getAttribute('data-name')
        || row.querySelector(':scope > td.vm-name span.outer span.inner a')?.textContent || '').trim();
    const getVmRowUuid = (row) => String(row.querySelector(':scope > td input.autostart[uuid]')?.getAttribute('uuid')
        || row.querySelector(':scope > td.vm-name .hand[id^="vm-"]')?.id.slice(3) || '').trim();
    const matchesVmRow = (row, name, uuid, readName = getVmRowName) => {
        if (row.classList.contains('folder')) return false;
        const rowUuid = getVmRowUuid(row);
        return uuid && rowUuid ? rowUuid === uuid : Boolean(name) && readName(row) === name;
    };
    const findVmRows = (doc, name, uuid = '') => {
        const safeName = String(name || '').trim();
        const safeUuid = String(uuid || '').trim();
        if (!safeName && !safeUuid) return [];
        return Array.from(doc.querySelectorAll('#kvm_list tr')).filter((row) => matchesVmRow(row, safeName, safeUuid));
    };
    // One index per grouping or update pass. A row lacking a UUID can still
    // match by name, in its original position relative to UUID matches.
    const indexVmRows = (rows) => {
        const byUuid = new Map(), byName = new Map(), positions = new Map();
        const add = (map, key, row) => {
            if (!key) return;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(row);
        };
        for (const row of rows) {
            if (row.classList.contains('folder')) continue;
            positions.set(row, positions.size);
            add(byUuid, getVmRowUuid(row), row);
            add(byName, getVmRowName(row), row);
        }
        return (name, uuid) => {
            const named = byName.get(name) || [];
            if (!uuid) return named;
            const identified = byUuid.get(uuid) || [];
            const fallback = named.filter(row => !getVmRowUuid(row));
            return fallback.length ? identified.concat(fallback).sort((a, b) => positions.get(a) - positions.get(b)) : identified;
        };
    };
    const resolveMount = (doc, table, type) => {
        if (!table) return null;
        const host = doc.querySelector('.ToggleViewMode');
        if (host) return { host, anchor: Array.from(host.children).find((node) => !node.classList.contains('fv-quickfinder')) || null };
        const id = `fvplus-${type}-quick-finder-fallback`;
        let fallback = doc.getElementById(id);
        if (!fallback) {
            fallback = doc.createElement('div'); fallback.id = id; fallback.className = 'fv-quickfinder-fallback';
            table.parentElement.insertBefore(fallback, table);
        }
        return { host: fallback };
    };
    const createApi = (deps = {}) => {
        const { window: win, document: doc } = deps;
        const type = deps.type === 'vm' ? 'vm' : 'docker';
        let active = true;
        const getFolders = deps.getFolders;
        const table = () => deps.hostAdapter.getTable();
        const folderRow = (id) => Array.from(table()?.querySelectorAll('tr.folder') || []).find((row) => row.classList.contains(`folder-id-${id}`)) || null;
        const itemRow = ({ id: name, entry }) => Array.from(table()?.querySelectorAll('tr') || []).find((row) => {
            if (type === 'vm') return matchesVmRow(row, name, String(entry.uuid || entry.id || '').trim(), deps.readRowName);
            if (row.classList.contains('folder')) return false;
            if (row.id === `ct-${name}`) return true;
            const label = deps.readRowName ? deps.readRowName(row) : String(row.getAttribute('data-name')
                || row.querySelector('td.ct-name .appname')?.textContent || '').trim();
            return label === name;
        }) || null;
        const findItemRow = (item) => type === 'docker' && typeof deps.findNativeRow === 'function'
            ? deps.findNativeRow(item.id) : itemRow(item);
        const findRow = (item) => item.kind === 'folder' ? folderRow(item.id) : findItemRow(item);
        const getIcon = (item) => {
            const sanitize = win.FolderViewPlusFoundationModules?.utilityFoundation?.sanitizeImageUrl;
            if (!sanitize) return '';
            const configured = sanitize(item.entry.icon, '');
            if (configured) return configured;
            const selector = item.kind === 'folder' ? '.folder-name img.folder-img' : type === 'vm' ? 'td.vm-name img' : 'td.ct-name img';
            return sanitize(findRow(item)?.querySelector(selector)?.getAttribute('src'), '');
        };
        const getState = (item) => {
            const entry = item.entry;
            if (type === 'docker') return entry.state === true ? (entry.pause === true ? 'paused' : 'running') : 'stopped';
            const kind = memberModel.vmRuntimeStateKind(deps.getVmState?.(entry) ?? entry.state);
            return kind === 'started' ? 'running' : kind;
        };
        const nativeTrigger = (item) => findRow(item)?.querySelector(item.kind === 'folder' ? '.folder-hand, .folder-name .hand' : type === 'vm'
            ? '.vm-name .hand, .vm-name [onclick*="addVMContext"], .vm-name [data-fv-onclick*="addVMContext"]'
            : '.ct-name .hand');
        const getActions = (item) => {
            if (item.kind === 'folder') return [...(folderRow(item.id) ? ['reveal', 'focus'] : []), 'edit', ...(nativeTrigger(item) ? ['actions'] : [])];
            const actions = findRow(item) ? ['reveal'] : [];
            if (type === 'docker') {
                actions.push('webui', 'console', 'logs');
                if (nativeTrigger(item)) actions.push('actions');
            } else {
                if (item.entry.logs && typeof win.openTerminal === 'function') actions.push('logs');
                if (nativeTrigger(item)) actions.push('actions');
            }
            return actions;
        };
        const isActionEnabled = (item, action) => {
            if (type !== 'docker' || item.kind !== 'item') return true;
            if (action === 'webui') return getState(item) === 'running' && Boolean(deps.safeWebui(item.entry.webui));
            if (action === 'console') return getState(item) === 'running' && typeof win.openTerminal === 'function';
            if (action === 'logs') return typeof win.openTerminal === 'function';
            return true;
        };
        const decorateResult = (item, { row, title, path, actions }) => {
            if (type !== 'docker' || item.kind !== 'item') return;
            const preview = deps.createMemberPreview?.({ ...item.entry, name: item.name });
            const hand = preview?.querySelector('.hand');
            const inner = preview?.querySelector('.inner');
            const appname = inner?.querySelector('.appname');
            const nativeState = inner?.querySelector('.state');
            if (!hand || !appname || !nativeState) return;
            // Reuse the folder renderer's structure, but keep interactions in the finder controller.
            for (const node of [preview, ...preview.querySelectorAll('*')]) {
                for (const attr of Array.from(node.attributes)) {
                    if (attr.name === 'id' || attr.name.startsWith('on') || attr.name.startsWith('data-fv-on')) node.removeAttribute(attr.name);
                }
            }
            const state = row.querySelector('.fv-quickfinder-status');
            state.classList.add('state');
            const stateIcon = nativeState.previousElementSibling;
            if (stateIcon?.matches('i.fa')) stateIcon.remove();
            hand.replaceChildren(title.querySelector('.fv-quickfinder-icon'));
            hand.dataset.finderIcon = '';
            const nameLink = doc.createElement('a'); nameLink.href = '#';
            nameLink.className = 'exec fv-quickfinder-result-title'; nameLink.dataset.finderSelect = '';
            nameLink.append(title.querySelector('.fv-quickfinder-name'));
            appname.replaceChildren(nameLink);
            nativeState.replaceWith(state);
            actions.querySelectorAll('button').forEach(control => {
                const link = doc.createElement('a'); link.href = '#';
                link.dataset.finderAction = control.dataset.finderAction;
                link.setAttribute('aria-label', control.getAttribute('aria-label')); link.title = control.title;
                if (control.disabled) link.setAttribute('aria-disabled', 'true');
                link.append(control.querySelector('svg')); control.replaceWith(link);
            });
            inner.append(actions);
            row.classList.add('fv-quickfinder-container-result');
            row.replaceChildren(preview, path);
        };
        const prepareReveal = async (item, isCurrent = () => true) => {
            const generation = deps.getRenderGeneration?.();
            const changed = await deps.prepareView?.();
            if (changed) {
                const deadline = Date.now() + 10000;
                while (active && isCurrent() && (deps.getRenderGeneration?.() === generation || deps.isViewReady?.() !== true)) {
                    if (Date.now() >= deadline) throw new Error('view-unavailable');
                    await new Promise(resolve => win.setTimeout(resolve, 50));
                }
            }
            if (!active || !isCurrent()) return;
            deps.clearFocus();
            deps.clearFilters?.();
            deps.revealHidden?.(item);
            const folders = getFolders();
            const ids = [...item.ancestors, ...(item.kind === 'folder' ? [item.id] : [])];
            ids.forEach((id) => {
                if (folderRow(id) && folders[id]?.status?.expanded !== true) deps.expand(id);
            });
        };
        const runAction = async (item, action, isCurrent = () => true) => {
            if (action === 'edit') return deps.edit(item.id);
            if (action === 'focus') { await prepareReveal(item, isCurrent); if (active && isCurrent()) return deps.focus(item.id); return; }
            if (action === 'webui') return deps.openWebui(deps.safeWebui(item.entry.webui));
            if (action === 'console') return win.openTerminal('docker', item.id, item.entry.shell || '/bin/sh');
            if (action === 'logs') return win.openTerminal(type === 'vm' ? 'log' : 'docker', item.id, type === 'vm' ? item.entry.logs : '.log');
            if (action === 'actions') {
                await prepareReveal(item, isCurrent);
                if (!active || !isCurrent()) return;
                const trigger = nativeTrigger(item);
                trigger?.scrollIntoView({ block: 'nearest' });
                trigger?.click();
            }
        };
        const api = finder.createApi({
            window: win, document: doc, type,
            resolveMount: () => resolveMount(doc, table(), type),
            getEntries: () => finder.buildIndex(getFolders(), deps.getRuntime(), deps.getMembers),
            getActions, isActionEnabled, getState, getIcon, findRow, prepareReveal, runAction, decorateResult,
            onError: deps.onError, onDispose: () => { active = false; }
        });
        return Object.freeze({ ...api, dispose: () => { active = false; api.dispose(); } });
    };
    return Object.freeze({ createApi, resolveMount, findViewToggleAnchor, getVmRowName, getVmRowUuid, matchesVmRow, findVmRows, indexVmRows });
}));
