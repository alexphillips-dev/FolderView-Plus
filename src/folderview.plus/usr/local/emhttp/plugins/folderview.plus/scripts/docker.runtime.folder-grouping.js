// @ts-check
(function dockerRuntimeFolderGroupingModule(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    root.FolderViewPlusFoundationModules.dockerFolderGrouping = factory();
}(typeof window !== 'undefined' ? window : {}, function dockerRuntimeFolderGroupingFactory() {
    'use strict';

    const ENTRY_LIMIT = 64;
    const normalizeToken = (value) => String(value || '').trim().replace(/^\/+/, '');
    const isSavedFolderToken = (value, containersInfo) =>
        typeof value === 'string' && value.startsWith('folder-') && !Object.hasOwn(containersInfo || {}, value);
    // A colliding folder has no unambiguous saved slot. The colon is reserved for its in-memory anchor.
    const folderSlotToken = (id, containersInfo) => Object.hasOwn(containersInfo || {}, `folder-${id}`)
        ? `folder-slot:${id}` : `folder-${id}`;
    const readOrderFolderId = (value, containersInfo) => {
        if (typeof value !== 'string') return '';
        if (value.startsWith('folder-slot:')) return value.slice(12);
        return isSavedFolderToken(value, containersInfo) ? value.slice(7) : '';
    };
    const asObject = (value) => (
        value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    );
    const asArray = (value) => (Array.isArray(value) ? value : []);
    const addUnique = (target, value) => {
        const normalized = normalizeToken(value);
        if (normalized && !target.includes(normalized)) target.push(normalized);
    };
    const identityVariants = (value) => {
        const normalized = normalizeToken(value);
        if (!normalized) return [];
        const variants = [normalized];
        const unprefixed = normalized.split(':').pop() || '';
        addUnique(variants, unprefixed);
        if (/^[a-f0-9]{16,}$/i.test(unprefixed)) {
            addUnique(variants, unprefixed.slice(0, 12));
        }
        return variants;
    };
    const buildIdentityIndex = (containersInfo = {}) => {
        const index = new Map();
        const idIndex = new Map();
        const canonicalNames = new Set();
        const register = (target, token, canonicalName) => {
            identityVariants(token).forEach((variant) => {
                const existing = target.get(variant);
                target.set(variant, target.has(variant) && existing !== canonicalName ? null : canonicalName);
            });
        };
        Object.entries(asObject(containersInfo)).forEach(([rawName, rawEntry]) => {
            const canonicalName = normalizeToken(rawName);
            if (!canonicalName) return;
            canonicalNames.add(canonicalName);
            const entry = asObject(rawEntry);
            const info = asObject(entry.info);
            [rawName, entry.name, entry.id, entry.shortId, info.Name, info.Id]
                .forEach((token) => register(index, token, canonicalName));
            [entry.id, entry.shortId, info.Id].forEach(token => register(idIndex, token, canonicalName));
            asArray(entry.names).forEach((token) => register(index, token, canonicalName));
            asArray(info.Names).forEach((token) => register(index, token, canonicalName));
        });
        const resolve = (value) => {
            const normalized = normalizeToken(value);
            if (!normalized) return '';
            if (canonicalNames.has(normalized)) return normalized;
            for (const variant of identityVariants(normalized)) {
                if (index.has(variant)) return index.get(variant) || '';
            }
            if (/^[a-f0-9]{8,}$/i.test(normalized)) {
                const matches = [...canonicalNames].filter((name) => {
                    const entry = asObject(containersInfo[name]);
                    const info = asObject(entry.info);
                    const id = normalizeToken(entry.id || info.Id).split(':').pop() || '';
                    return id.startsWith(normalized);
                });
                if (matches.length === 1) return matches[0];
            }
            return '';
        };
        const resolveId = (value) => {
            for (const variant of identityVariants(value)) {
                if (idIndex.has(variant)) return idIndex.get(variant);
            }
            return undefined;
        };
        return Object.freeze({ resolve, resolveId });
    };
    const readRowEvidence = (row) => {
        const names = [];
        const ids = [];
        const authoritativeIds = new Set();
        const addId = (value) => {
            const id = normalizeToken(value);
            if (!id) return;
            addUnique(ids, id);
            authoritativeIds.add(id);
        };
        const dataset = asObject(row?.dataset);
        ['containerName', 'name', 'container'].forEach(key => addUnique(names, dataset[key]));
        addId(dataset.containerId);
        addUnique(ids, dataset.id);
        ['[data-container-name]', '[data-container-id]', 'td.ct-name .appname a', 'td.ct-name .appname']
            .forEach((selector) => {
                const node = row?.querySelector?.(selector);
                addUnique(names, node?.dataset?.containerName);
                addId(node?.dataset?.containerId);
                if (!selector.startsWith('[')) addUnique(names, node?.textContent);
            });
        const rawId = String(row?.id || '').trim();
        addUnique(ids, rawId.startsWith('ct-') ? rawId.slice(3) : rawId);
        return { names, ids, authoritativeIds };
    };
    const readRowCandidates = (row) => {
        const { names, ids } = readRowEvidence(row);
        return [...new Set([...names, ...ids])];
    };
    const readResolvedRowEvidence = (row, identityIndex) => {
        const { names, ids, authoritativeIds } = readRowEvidence(row);
        const resolvedNames = names.map(identityIndex.resolve).filter(Boolean);
        let rejectedIdentity = false;
        for (const id of ids) {
            // Stock row IDs contain a short container ID. Older rows may use the container name.
            const resolvedId = identityIndex.resolveId(id);
            if (resolvedId) resolvedNames.push(resolvedId);
            else if (resolvedId === null || authoritativeIds.has(id) || /^(?:sha256:)?[a-f0-9]{12,64}$/i.test(id)) {
                rejectedIdentity = true;
            }
            else if (resolvedId === undefined && !resolvedNames.length) {
                const fallback = identityIndex.resolve(id);
                if (fallback) resolvedNames.push(fallback);
            }
        }
        return { resolvedNames: rejectedIdentity ? [] : [...new Set(resolvedNames)],
            fallbackName: rejectedIdentity ? '' : names[0] || ids[0] || '' };
    };
    // Action targets must have one unambiguous identity in the accepted inventory.
    // Grouping retains its existing first-row/first-folder ownership policy below.
    const resolveRowName = (row, identityIndex) => {
        const { resolvedNames: names } = readResolvedRowEvidence(row, identityIndex);
        return names.length === 1 ? names[0] : '';
    };
    const createNativeRowIndex = (options = {}) => {
        const doc = options.document || null;
        const identityIndex = buildIdentityIndex(options.containersInfo);
        const byName = new Map();
        const selector = String(options.rowSelector || '#docker_list > tr.sortable:not(.folder), #docker_view > tr.sortable:not(.folder), tr.folder-element, div.folder-storage > tr');
        const readRows = () => {
            byName.clear();
            Array.from(doc?.querySelectorAll?.(selector) || []).forEach((row) => {
                if (row?.isConnected === false || row?.classList?.contains?.('folder')) return;
                const name = resolveRowName(row, identityIndex);
                if (!name) return;
                // Do not choose an arbitrary duplicate host row for a native action.
                byName.set(name, byName.has(name) ? null : row);
            });
        };
        readRows();
        return Object.freeze({
            resolveRowName: (row) => resolveRowName(row, identityIndex),
            find: (value) => {
                const name = identityIndex.resolve(value);
                let row = byName.get(name);
                // Host refresh can replace native nodes without changing the accepted inventory.
                if (row && (row.isConnected === false || resolveRowName(row, identityIndex) !== name)) {
                    readRows();
                    row = byName.get(name);
                }
                return row && row.isConnected !== false ? row : null;
            }
        });
    };
    const candidateCount = (matchCacheEntry, key) => asArray(matchCacheEntry?.[key]).length;
    const clone = (value) => JSON.parse(JSON.stringify(value));

    const createSession = (options = {}) => {
        const doc = options.document || null;
        const listRoot = options.listRoot || doc?.getElementById?.('docker_list') || null;
        const selector = String(options.rowSelector || '#docker_list > tr.sortable:not(.folder), #docker_list tr.folder-element');
        const identityIndex = buildIdentityIndex(options.containersInfo);
        const rowRecords = [];
        const rowByCanonicalName = new Map();
        const claimedNames = new Map();
        const folderEntries = new Map();
        let resolvedRowCount = 0;
        let unresolvedRowCount = 0;
        let conflictingCandidateRowCount = 0;
        let duplicateCanonicalRowCount = 0;

        Array.from(doc?.querySelectorAll?.(selector) || []).forEach((row) => {
            if (row?.classList?.contains?.('folder')) return;
            const { resolvedNames: distinctResolved, fallbackName } = readResolvedRowEvidence(row, identityIndex);
            const canonicalName = distinctResolved[0] || '';
            if (distinctResolved.length > 1) conflictingCandidateRowCount++;
            if (canonicalName) {
                resolvedRowCount++;
                if (rowByCanonicalName.has(canonicalName)) duplicateCanonicalRowCount++;
                else rowByCanonicalName.set(canonicalName, row);
            } else {
                unresolvedRowCount++;
            }
            rowRecords.push({ row, canonicalName, fallbackName });
        });

        const beginFolder = (folderId, matchCacheEntry = {}, combinedCandidateCount = 0) => {
            const key = String(folderId || '');
            if (!key || folderEntries.has(key)) return;
            folderEntries.set(key, {
                folderOrdinal: folderEntries.size,
                explicitCandidateCount: candidateCount(matchCacheEntry, 'explicit'),
                regexCandidateCount: candidateCount(matchCacheEntry, 'regex'),
                labelCandidateCount: candidateCount(matchCacheEntry, 'label'),
                ruleCandidateCount: candidateCount(matchCacheEntry, 'rules'),
                combinedCandidateCount: Math.max(0, Number(combinedCandidateCount) || 0),
                claimedRowCount: 0,
                missingRowCount: 0,
                renderedMemberCount: 0,
                shellInserted: false,
                shellInsertionStrategy: 'none',
                removedByHideEmpty: false
            });
        };
        const isDirectListRow = (row) => !!listRoot && !!row && (
            row.parentElement === listRoot || row.parentNode === listRoot
        );
        const resolveOrderRow = (identity) => {
            const token = normalizeToken(identity);
            if (!token || !listRoot) return null;
            const folderId = readOrderFolderId(token, options.containersInfo);
            if (folderId) {
                return Array.from(listRoot.children || []).find((row) => (
                    normalizeToken(row?.dataset?.fvFolderId) === folderId
                )) || null;
            }
            const canonicalName = identityIndex.resolve(token) || token;
            return rowByCanonicalName.get(canonicalName) || null;
        };
        const insertFolderRow = (folderId, folderRow, position, liveOrder = []) => {
            const entry = folderEntries.get(String(folderId || ''));
            const order = asArray(liveOrder);
            const resolvedPosition = Math.max(0, Math.min(order.length, Math.floor(Number(position) || 0)));
            let strategy = 'failed';
            if (listRoot && folderRow && typeof listRoot.insertBefore === 'function') {
                for (let index = resolvedPosition + 1; index < order.length; index++) {
                    const anchor = resolveOrderRow(order[index]);
                    if (!isDirectListRow(anchor) || anchor === folderRow) continue;
                    listRoot.insertBefore(folderRow, anchor);
                    strategy = 'before-next';
                    break;
                }
                for (let index = resolvedPosition - 1; strategy === 'failed' && index >= 0; index--) {
                    const anchor = resolveOrderRow(order[index]);
                    if (!isDirectListRow(anchor) || anchor === folderRow) continue;
                    listRoot.insertBefore(folderRow, anchor.nextSibling || null);
                    strategy = 'after-previous';
                }
                if (strategy === 'failed' && typeof listRoot.appendChild === 'function') {
                    listRoot.appendChild(folderRow);
                    strategy = 'append';
                }
            }
            const inserted = isDirectListRow(folderRow);
            if (entry) {
                entry.shellInserted = inserted;
                entry.shellInsertionStrategy = inserted ? strategy : 'failed';
            }
            return Object.freeze({ inserted, strategy: inserted ? strategy : 'failed' });
        };
        const claim = (folderId, requestedIdentity) => {
            const canonicalName = identityIndex.resolve(requestedIdentity) || normalizeToken(requestedIdentity);
            const entry = folderEntries.get(String(folderId || ''));
            const row = rowByCanonicalName.get(canonicalName) || null;
            const available = row && !claimedNames.has(canonicalName) && row.isConnected !== false;
            if (available) {
                claimedNames.set(canonicalName, String(folderId));
                if (entry) entry.claimedRowCount++;
                return row;
            }
            if (entry) entry.missingRowCount++;
            return null;
        };
        const rollbackFolder = (folderId) => {
            const key = String(folderId);
            const released = [];
            for (const [name, owner] of claimedNames) {
                if (owner !== key) continue;
                claimedNames.delete(name);
                released.push(name);
            }
            const entry = folderEntries.get(key);
            if (entry) Object.assign(entry, { renderFailed: true, shellInserted: false, claimedRowCount: 0, renderedMemberCount: 0 });
            return released;
        };
        const finishFolder = (folderId, details = {}) => {
            const entry = folderEntries.get(String(folderId || ''));
            if (!entry) return;
            entry.renderedMemberCount = Math.max(0, Number(details.renderedMemberCount) || 0);
            entry.removedByHideEmpty = details.removedByHideEmpty === true;
        };
        const filterEmptyFolders = (folders, removeFolderRow) => {
            // Parent runtime membership is resolved after every native row is claimed.
            // Preserve the definitions so showing empty folders can render them again.
            for (const [id, folder] of Object.entries(folders || {})) {
                const removedByHideEmpty = Object.keys(folder.runtimeContainers || folder.containers || {}).length === 0;
                finishFolder(id, { renderedMemberCount: Object.keys(folder.containers || {}).length, removedByHideEmpty });
                if (removedByHideEmpty) removeFolderRow(id);
            }
        };
        const placeStandaloneRowsLast = (order = []) => {
            const remainingRows = new Set();
            for (const { row, canonicalName } of rowRecords) {
                if (claimedNames.has(canonicalName) || !isDirectListRow(row)) continue;
                remainingRows.add(row);
            }
            for (const entry of asArray(order)) {
                if (readOrderFolderId(entry, options.containersInfo)) continue;
                const token = normalizeToken(entry);
                const row = rowByCanonicalName.get(identityIndex.resolve(token) || token);
                if (remainingRows.delete(row)) listRoot.appendChild(row);
            }
            for (const row of remainingRows) listRoot.appendChild(row);
        };
        const snapshot = () => {
            const entries = [...folderEntries.values()];
            const totals = entries.reduce((result, entry) => ({
                combinedCandidateCount: result.combinedCandidateCount + entry.combinedCandidateCount,
                claimedRowCount: result.claimedRowCount + entry.claimedRowCount,
                missingRowCount: result.missingRowCount + entry.missingRowCount,
                renderedMemberCount: result.renderedMemberCount + entry.renderedMemberCount,
                insertedShellCount: result.insertedShellCount + (entry.shellInserted ? 1 : 0),
                failedShellCount: result.failedShellCount + (entry.shellInserted ? 0 : 1),
                fallbackShellCount: result.fallbackShellCount + (
                    entry.shellInserted && entry.shellInsertionStrategy !== 'before-next' ? 1 : 0
                ),
                removedByHideEmptyCount: result.removedByHideEmptyCount + (entry.removedByHideEmpty ? 1 : 0)
            }), {
                combinedCandidateCount: 0,
                claimedRowCount: 0,
                missingRowCount: 0,
                renderedMemberCount: 0,
                insertedShellCount: 0,
                failedShellCount: 0,
                fallbackShellCount: 0,
                removedByHideEmptyCount: 0
            });
            return clone({
                schemaVersion: 1,
                hostRows: {
                    total: rowRecords.length,
                    resolved: resolvedRowCount,
                    unresolved: unresolvedRowCount,
                    conflictingCandidates: conflictingCandidateRowCount,
                    duplicateCanonical: duplicateCanonicalRowCount
                },
                folders: {
                    total: entries.length,
                    truncated: entries.length > ENTRY_LIMIT,
                    ...totals,
                    entries: entries.slice(0, ENTRY_LIMIT)
                }
            });
        };
        return Object.freeze({
            readOrder: () => rowRecords.map((entry) => entry.canonicalName || entry.fallbackName).filter(Boolean),
            beginFolder,
            insertFolderRow,
            claim,
            finishFolder,
            filterEmptyFolders,
            rollbackFolder,
            placeStandaloneRowsLast,
            snapshot
        });
    };

    return Object.freeze({
        normalizeToken, isSavedFolderToken, folderSlotToken, readOrderFolderId,
        buildIdentityIndex, readRowCandidates, resolveRowName, createNativeRowIndex, createSession
    });
}));
