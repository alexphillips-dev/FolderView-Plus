// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./folderviewplus.utils.js'));
        return;
    }
    root.FolderViewPlusDockerRuntimeHierarchy = factory(root.FolderViewPlusUtils || root.FolderViewPlusFoundationModules?.utilityHierarchy);
    root.FolderViewPlusDockerRuntimeHierarchyModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(sharedUtils) {
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const jq = deps.$ || win?.jQuery || win?.$;
        if (typeof sharedUtils?.buildFolderHierarchyModel !== 'function') {
            throw new Error('Shared folder hierarchy model is unavailable.');
        }
        const translate = (key, fallback, ...params) => win?.FolderViewPlusI18n?.t?.(key, fallback, ...params)
            || fallback.replace(/\$(\d+)/g, (token, number) => String(params[Number(number) - 1] ?? token));
        const expandedNestedPreviewIds = new Set();
        const COLLAPSED_PREVIEW_ITEM_LIMIT = 24;
        const COLLAPSED_PREVIEW_FOLDER_LIMIT = 12;
        const getGlobalFolders = typeof deps.getGlobalFolders === 'function' ? deps.getGlobalFolders : (() => ({}));
        const getDockerFolderHierarchy = typeof deps.getDockerFolderHierarchy === 'function'
            ? deps.getDockerFolderHierarchy
            : (() => ({ ids: [], parentById: {}, childrenById: {} }));
        const setDockerFolderHierarchy = typeof deps.setDockerFolderHierarchy === 'function'
            ? deps.setDockerFolderHierarchy
            : (() => {});
        const folderEvents = deps.folderEvents && typeof deps.folderEvents.dispatchEvent === 'function'
            ? deps.folderEvents
            : { dispatchEvent: () => {} };
        const getDirectMemberRowsForFolder = typeof deps.getDirectMemberRowsForFolder === 'function'
            ? deps.getDirectMemberRowsForFolder
            : (() => jq ? jq() : null);
        const forceCollapseFolderRow = typeof deps.forceCollapseFolderRow === 'function'
            ? deps.forceCollapseFolderRow
            : (() => {});
        const persistExpandedStateFromGlobal = typeof deps.persistExpandedStateFromGlobal === 'function'
            ? deps.persistExpandedStateFromGlobal
            : (() => {});
        const applyFocusedFolderState = typeof deps.applyFocusedFolderState === 'function'
            ? deps.applyFocusedFolderState
            : (() => {});
        const queueRuntimeResizerBind = typeof deps.queueRuntimeResizerBind === 'function'
            ? deps.queueRuntimeResizerBind
            : (() => {});
        const scheduleRuntimeWidthReflow = typeof deps.scheduleRuntimeWidthReflow === 'function'
            ? deps.scheduleRuntimeWidthReflow
            : (() => {});
        const buildRuntimeContainerMapForFolder = typeof deps.buildRuntimeContainerMapForFolder === 'function'
            ? deps.buildRuntimeContainerMapForFolder
            : (() => ({}));
        const syncDockerFolderMemberRows = typeof deps.syncDockerFolderMemberRows === 'function'
            ? deps.syncDockerFolderMemberRows
            : (() => {});
        const applyFolderStatusColorOverrides = typeof deps.applyFolderStatusColorOverrides === 'function'
            ? deps.applyFolderStatusColorOverrides
            : (() => {});
        const applyFolderAccentStyle = typeof deps.applyFolderAccentStyle === 'function'
            ? deps.applyFolderAccentStyle
            : (() => {});
        const applyFolderDropdownStyle = typeof deps.applyFolderDropdownStyle === 'function'
            ? deps.applyFolderDropdownStyle
            : (() => {});
        const applyPreviewBorderStyle = typeof deps.applyPreviewBorderStyle === 'function'
            ? deps.applyPreviewBorderStyle
            : (() => {});
        const applyFolderPreviewLayout = typeof deps.applyFolderPreviewLayout === 'function'
            ? deps.applyFolderPreviewLayout
            : (() => {});
        const layoutFolderPreviewRows = typeof deps.layoutFolderPreviewRows === 'function'
            ? deps.layoutFolderPreviewRows
            : (() => {});
        const buildDockerPreviewItem = typeof deps.buildDockerPreviewItem === 'function'
            ? deps.buildDockerPreviewItem
            : (() => ({ $item: jq ? jq() : null, $tooltipTrigger: jq ? jq() : null }));
        const previewModelModule = deps.previewModelModule
            && typeof deps.previewModelModule.createChildFolderPreviewModel === 'function'
            ? deps.previewModelModule
            : {
                createChildFolderPreviewModel: (input = {}) => Object.freeze({
                    id: String(input.childId || '').trim(),
                    childId: String(input.childId || '').trim(),
                    sourceId: String(input.sourceId || input.parentId || '').trim(),
                    rootId: String(input.rootId || input.parentId || '').trim(),
                    parentId: String(input.parentId || '').trim(),
                    name: String(input.childFolder?.name || 'Folder').trim() || 'Folder',
                    icon: String(input.childFolder?.icon || '').trim(),
                    memberCount: Number(input.memberCount) || 0,
                    startedCount: Number(input.startedCount) || 0,
                    depth: Number(input.depth) || 0,
                    breadcrumbText: Array.isArray(input.breadcrumb) && input.breadcrumb.length
                        ? input.breadcrumb.join(' / ')
                        : (String(input.childFolder?.name || 'Folder').trim() || 'Folder'),
                    runtimeCountLabel: Number(input.memberCount) > 0 ? `${Number(input.startedCount) || 0}/${Number(input.memberCount) || 0}` : 'Empty'
                })
            };
        const childFolderPreviewMenuModule = deps.childFolderPreviewMenuModule
            || win?.FolderViewPlusFoundationModules?.dockerChildFolderPreviewMenu
            || null;
        const appendDockerPreviewActionButtons = typeof deps.appendDockerPreviewActionButtons === 'function'
            ? deps.appendDockerPreviewActionButtons
            : (() => {});
        const decorateDockerPreviewMemberTriggers = typeof deps.decorateDockerPreviewMemberTriggers === 'function'
            ? deps.decorateDockerPreviewMemberTriggers
            : (() => {});
        const bindDockerNestedPreviewContext = typeof deps.bindDockerNestedPreviewContext === 'function'
            ? deps.bindDockerNestedPreviewContext
            : (() => false);
        const auditDockerPreviewContextBridges = typeof deps.auditDockerPreviewContextBridges === 'function'
            ? deps.auditDockerPreviewContextBridges
            : (() => null);
        const getSafeWebuiUrl = typeof deps.getSafeWebuiUrl === 'function' ? deps.getSafeWebuiUrl : ((value) => String(value || '').trim());
        const isCompactMultiRowPreview = typeof deps.isCompactMultiRowPreview === 'function' ? deps.isCompactMultiRowPreview : (() => false);
        const editFolder = typeof deps.editFolder === 'function' ? deps.editFolder : (() => {});
        const openFolderActions = typeof deps.openFolderActions === 'function' ? deps.openFolderActions : (() => {});
        const recordChildFolderPreviewRender = typeof deps.recordChildFolderPreviewRender === 'function'
            ? deps.recordChildFolderPreviewRender
            : (() => {});
        const recordChildFolderPreviewBinding = typeof deps.recordChildFolderPreviewBinding === 'function'
            ? deps.recordChildFolderPreviewBinding
            : (() => {});
        const recordChildFolderPreviewMenuOpen = typeof deps.recordChildFolderPreviewMenuOpen === 'function'
            ? deps.recordChildFolderPreviewMenuOpen
            : (() => {});
        const debugEnabled = deps.debugEnabled === true;
        const consoleRef = deps.console || win?.console || null;

        const debugLog = (...args) => {
            if (debugEnabled && consoleRef && typeof consoleRef.log === 'function') {
                consoleRef.log(...args);
            }
        };

        const buildFolderHierarchy = (folders) => sharedUtils.buildFolderHierarchyModel(folders, { includeDescendants: false });

        const normalizeChildFolderOrder = (value) => {
            const source = Array.isArray(value) ? value : [];
            const seen = new Set();
            const result = [];
            source.forEach((entry) => {
                const id = String(entry || '').trim();
                if (!id || seen.has(id)) {
                    return;
                }
                seen.add(id);
                result.push(id);
            });
            return result;
        };

        const sortFolderChildren = (parentId, childIds) => {
            const ids = Array.isArray(childIds) ? childIds.map((id) => String(id || '').trim()).filter(Boolean) : [];
            const sourceIndex = new Map(ids.map((id, index) => [id, index]));
            const parentSettings = getGlobalFolders()?.[parentId]?.settings || {};
            const orderIndex = new Map(normalizeChildFolderOrder(parentSettings.child_folder_order || parentSettings.childFolderOrder).map((id, index) => [id, index]));
            return ids.sort((left, right) => {
                const leftOrder = orderIndex.has(left) ? orderIndex.get(left) : Number.MAX_SAFE_INTEGER;
                const rightOrder = orderIndex.has(right) ? orderIndex.get(right) : Number.MAX_SAFE_INTEGER;
                if (leftOrder !== rightOrder) {
                    return leftOrder - rightOrder;
                }
                return (sourceIndex.get(left) || 0) - (sourceIndex.get(right) || 0);
            });
        };

        const getFolderChildren = (folderId) => {
            const map = getDockerFolderHierarchy()?.childrenById || {};
            return sortFolderChildren(folderId, Array.isArray(map[folderId]) ? map[folderId] : []);
        };

        const getFolderDescendants = (folderId) => {
            const result = [];
            const queue = [...getFolderChildren(folderId)];
            const seen = new Set();
            while (queue.length) {
                const current = queue.shift();
                if (!current || seen.has(current)) {
                    continue;
                }
                seen.add(current);
                result.push(current);
                queue.push(...getFolderChildren(current));
            }
            return result;
        };

        const getFolderAncestors = (folderId) => {
            const result = [];
            const parentById = getDockerFolderHierarchy()?.parentById || {};
            let current = String(folderId || '').trim();
            const seen = new Set();
            while (current && parentById[current] && !seen.has(parentById[current])) {
                const nextParent = String(parentById[current] || '').trim();
                if (!nextParent) {
                    break;
                }
                seen.add(nextParent);
                result.push(nextParent);
                current = nextParent;
            }
            return result;
        };

        const folderHasChildren = (folderId) => getFolderChildren(folderId).length > 0;

        const shouldHideNestedPreviewItems = (settings = {}) => settings?.preview_hide_nested_items === true
            || settings?.previewHideNestedItems === true;

        const normalizeChildFolderPreviewDepth = (settings = {}) => {
            const rawValue = settings?.preview_child_folder_depth ?? settings?.previewChildFolderDepth ?? 0;
            const normalized = String(rawValue ?? '').trim().toLowerCase();
            if (normalized === '0' || normalized === 'all' || normalized === 'unlimited' || normalized === '') {
                return 0;
            }
            const parsed = Number.parseInt(normalized, 10);
            return Number.isFinite(parsed) ? Math.max(1, Math.min(3, parsed)) : 0;
        };

        const getFolderBreadcrumb = (folderId) => {
            const folders = getGlobalFolders();
            return [...getFolderAncestors(folderId).reverse(), String(folderId || '').trim()]
                .map((id) => String(folders?.[id]?.name || id || '').trim())
                .filter(Boolean);
        };

        const getFolderPreviewDescendants = (folderId, maxDepth = 0) => {
            const result = [];
            const seen = new Set();
            const visit = (parentId, depth = 0) => {
                if (maxDepth > 0 && depth >= maxDepth) {
                    return;
                }
                for (const childId of getFolderChildren(parentId)) {
                    const safeChildId = String(childId || '').trim();
                    if (!safeChildId || seen.has(safeChildId)) {
                        continue;
                    }
                    seen.add(safeChildId);
                    result.push({ id: safeChildId, depth });
                    visit(safeChildId, depth + 1);
                }
            };
            visit(folderId, 0);
            return result;
        };

        const resolveFolderUpdateColumnState = (managerTypes, upToDate, managed, options = {}) => {
            const managerTypeSet = managerTypes instanceof Set
                ? managerTypes
                : new Set(Array.isArray(managerTypes) ? managerTypes : []);
            const showAdvanced = options?.advanced === true
                || (options?.advanced !== false && jq?.cookie('docker_listview_mode') == 'advanced');
            const hasDockerMan = managerTypeSet.has('dockerman');
            const hasCompose = managerTypeSet.has('composeman');
            const has3rdParty = [...managerTypeSet].some((type) => type !== 'dockerman' && type !== 'composeman');

            if (!hasDockerMan && hasCompose && has3rdParty) {
                return {
                    statusToken: 'composeAndThirdParty',
                    actionToken: 'other',
                    actionRequiresAdvancedView: false,
                    showAdvanced
                };
            }
            if (!hasDockerMan && hasCompose) {
                return {
                    statusToken: 'compose',
                    actionToken: 'other',
                    actionRequiresAdvancedView: false,
                    showAdvanced
                };
            }
            if (!hasDockerMan) {
                return {
                    statusToken: 'thirdParty',
                    actionToken: 'other',
                    actionRequiresAdvancedView: false,
                    showAdvanced
                };
            }
            if (!upToDate) {
                return {
                    statusToken: 'updateReady',
                    actionToken: 'applyUpdate',
                    actionRequiresAdvancedView: false,
                    showAdvanced
                };
            }
            if (options.needsRebuild === true) {
                return { statusToken: 'rebuildReady', actionToken: 'other', actionRequiresAdvancedView: false, showAdvanced };
            }
            return {
                statusToken: 'upToDate',
                actionToken: managed > 0 && showAdvanced ? 'forceUpdate' : 'upToDate',
                actionRequiresAdvancedView: managed > 0,
                showAdvanced
            };
        };

        const renderFolderUpdateColumn = (id, $updateColumn, managerTypes, upToDate, managed, needsRebuild = false) => {
            if (!$updateColumn?.length || !jq) return;
            // Keep focus and avoid a table mutation when the available actions did not change.
            const cell = $updateColumn[0];
            const next = cell.cloneNode(false);
            populateUpdateColumn(id, jq(next), managerTypes, upToDate, managed, needsRebuild);
            if (!cell.isEqualNode(next)) $updateColumn.empty().append(jq(next).contents());
        };
        const populateUpdateColumn = (id, $updateColumn, managerTypes, upToDate, managed, needsRebuild) => {
            const state = resolveFolderUpdateColumnState(managerTypes, upToDate, managed, { needsRebuild });
            if (needsRebuild) {
                $updateColumn.append(jq('<div class="orange-text folder-update-text"><i class="fa fa-recycle fa-fw"></i></div>')
                    .append(jq('<span>').text(translate("docker.update.rebuild-ready", "Rebuild ready"))));
                if (state.statusToken === 'rebuildReady') return;
            }

            const managerLabels = {
                composeAndThirdParty: ['compose', 'third-party'],
                compose: ['compose'],
                thirdParty: ['third-party']
            }[state.statusToken];
            if (managerLabels) {
                const html = managerLabels.map(key => `<span class="folder-update-text" data-fvplus-style="fv-u-6oi7h7"><i class="fa fa-docker fa-fw"></i> ${jq.i18n(key)}</span>`);
                $updateColumn.append(jq(html.join('<br>')));
                return;
            }
            if (state.statusToken === 'updateReady') {
                $updateColumn.append(
                    jq(`<div class="advanced${state.showAdvanced ? ' fv-advanced-visible' : ''}"><span class="orange-text folder-update-text" data-fvplus-style="fv-u-6oi7h7"><i class="fa fa-flash fa-fw"></i> ${jq.i18n('update-ready')}</span></div>`)
                );
                $updateColumn.append(
                    jq(`<a class="exec" data-fv-update-token="applyUpdate" data-fv-onclick="updateFolder('${id}');"><span data-fvplus-style="fv-u-6oi7h7"><i class="fa fa-cloud-download fa-fw"></i> ${jq.i18n('apply-update')}</span></a>`)
                );
                return;
            }

            $updateColumn.append(
                jq(`<span class="green-text folder-update-text" data-fv-update-token="upToDate"><i class="fa fa-check fa-fw"></i> ${jq.i18n('up-to-date')}</span>`)
            );
            if (state.actionToken === 'forceUpdate') {
                $updateColumn.append(
                    jq(`<div class="advanced${state.showAdvanced ? ' fv-advanced-visible' : ''}"><a class="exec" data-fv-update-token="forceUpdate" data-fv-onclick="forceUpdateFolder('${id}');"><span data-fvplus-style="fv-u-6oi7h7"><i class="fa fa-cloud-download fa-fw"></i> ${jq.i18n('force-update')}</span></a></div>`)
                );
            }
        };

        const updateFolderRowStatusFromContainers = (id, folder, runtimeContainers) => {
            if (!folder || typeof folder !== 'object' || !jq) {
                return;
            }
            const containerEntries = Object.values(runtimeContainers || {});
            let upToDate = true;
            let needsRebuild = false;
            let started = 0;
            let paused = 0;
            let stopped = 0;
            let autostart = 0;
            let autostartStarted = 0;
            let managed = 0;
            const managerTypes = new Set();

            for (const entry of containerEntries) {
                const state = entry?.state === true;
                const isPaused = entry?.pause === true;
                const isManaged = entry?.managed === true;
                const hasUpdate = entry?.update === true && entry?.isRebuildReady !== true;
                const manager = String(entry?.manager || '').trim();
                const isAutostart = entry?.autostart === true;

                upToDate = upToDate && !hasUpdate;
                needsRebuild ||= isManaged && entry?.isRebuildReady === true;
                if (state) {
                    if (isPaused) {
                        paused += 1;
                    } else {
                        started += 1;
                    }
                } else {
                    stopped += 1;
                }
                if (isAutostart) {
                    autostart += 1;
                    if (state) {
                        autostartStarted += 1;
                    }
                }
                if (isManaged) {
                    managed += 1;
                }
                if (manager) {
                    managerTypes.add(manager);
                }
            }

            const total = containerEntries.length;
            const $folderRow = jq(`tr[class~="folder-id-${id}"]`);
            applyFolderStatusColorOverrides($folderRow, folder.settings);
            applyFolderAccentStyle($folderRow, folder.settings);
            applyFolderDropdownStyle($folderRow, folder.settings);
            const $updateColumn = $folderRow.children('td.updatecolumn');
            const $folderIcon = $folderRow.find(`i[id="load-folder-${id}"]`);
            const $folderState = $folderRow.children('td.folder-name').find('span.folder-state');
            $folderState.removeClass('fv-folder-state-started fv-folder-state-paused fv-folder-state-stopped');
            const key = started > 0 ? 'started' : paused > 0 ? 'paused' : 'stopped';
            const icon = started > 0 ? 'play' : paused > 0 ? 'pause' : 'square';
            const label = `${started || paused || stopped}/${total} ${jq.i18n(key)}`;
            $folderIcon.attr('class', `fa fa-${icon} ${key} folder-load-status`);
            if ($folderState[0]?.textContent !== label) $folderState.text(label);
            $folderState.addClass(`fv-folder-state-${key}`);
            deps.applyFolderStatusBadgeVisibility?.($folderIcon);

            if ($updateColumn.length && folder?.settings?.update_column !== true) {
                renderFolderUpdateColumn(id, $updateColumn, managerTypes, upToDate, managed, needsRebuild);
            }

            const expanded = folder?.status?.expanded === true;
            folder.status = { upToDate, needsRebuild, started, paused, stopped, autostart, autostartStarted, managed, managerTypes: Array.from(managerTypes), expanded };
            win.FolderViewPlusDockerFolderFeedback?.getApi?.(win)?.decorateStatus(id, folder, runtimeContainers, folderHasChildren(id));
        };

        const expandFolderPathToChild = (rootId, childId) => {
            const safeRootId = String(rootId || '').trim();
            const safeChildId = String(childId || '').trim();
            if (!safeRootId || !safeChildId || !jq) {
                return;
            }
            const ancestors = getFolderAncestors(safeChildId).reverse();
            const rootIndex = ancestors.indexOf(safeRootId);
            const pathIds = rootIndex >= 0
                ? ancestors.slice(rootIndex)
                : [safeRootId];
            for (const pathId of pathIds) {
                const button = jq(`[class~="dropDown-${pathId}"]`);
                if (button.length && button.attr('active') !== 'true') {
                    dropDownButton(pathId, false);
                }
            }
            persistExpandedStateFromGlobal();
        };

        const scrollFolderRowIntoView = (folderId) => {
            if (!jq) {
                return;
            }
            const $folderRow = jq(`tr[class~="folder-id-${folderId}"]`);
            if ($folderRow.length && typeof $folderRow.get(0)?.scrollIntoView === 'function') {
                $folderRow.get(0).scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
        };

        const childFolderPreviewMenuApi = childFolderPreviewMenuModule
            && typeof childFolderPreviewMenuModule.createApi === 'function'
            ? childFolderPreviewMenuModule.createApi({
                window: win,
                $: jq,
                expandFolderPathToChild,
                scrollFolderRowIntoView,
                editFolder,
                openFolderActions,
                recordMenuOpen: recordChildFolderPreviewMenuOpen
            })
            : null;

        const buildChildFolderPreviewItem = (parentId, childId, childFolder, options = {}) => {
            const $item = jq('<span class="outer fv-docker-preview-card fv-docker-preview-mode-1 fv-folder-preview-child" role="button" tabindex="0" aria-haspopup="menu"></span>');
            const $inner = jq('<span class="inner"></span>');
            const $hand = jq('<span class="hand fv-folder-preview-child-trigger"></span>');
            const runtimeContainers = buildRuntimeContainerMapForFolder(childId, true);
            const total = Object.keys(runtimeContainers || {}).length;
            const started = Object.values(runtimeContainers || {}).filter((entry) => entry?.state === true).length;
            const model = previewModelModule.createChildFolderPreviewModel({
                rootId: parentId,
                parentId,
                sourceId: parentId,
                childId,
                childFolder,
                memberCount: total,
                startedCount: started,
                depth: options?.depth || 0,
                breadcrumb: getFolderBreadcrumb(childId),
                hasChildren: folderHasChildren(childId)
            });

            $item.attr('data-folder-preview-root', parentId);
            $item.attr('data-folder-preview-parent', parentId);
            $item.attr('data-folder-preview-child', model.childId);
            $item.attr('data-folder-preview-depth', String(model.depth));
            $item.attr('title', `${model.breadcrumbText}\n${model.runtimeCountLabel}`);
            $item.attr('aria-label', `${model.breadcrumbText}, ${model.runtimeCountLabel}`);
            if (model.icon) {
                $hand.append(jq('<img class="img folder-img fv-folder-preview-child-icon" alt="">').attr('src', model.icon));
            } else {
                $hand.append(jq('<i class="fa fa-folder fv-folder-preview-child-icon" aria-hidden="true"></i>'));
            }
            $inner.append($hand);
            $inner.append(jq('<span class="appname fv-folder-preview-child-name"></span>').text(model.name));
            $inner.append(jq('<span class="fv-folder-preview-child-count"></span>').text(model.runtimeCountLabel));
            $item.append($inner);
            recordChildFolderPreviewRender();
            const openChildFolderPreviewMenu = (event) => {
                if (event.originalEvent?.fvplusChildContextReplay || (event.type === 'keydown' && !['Enter', ' '].includes(event.key))) {
                    return;
                }
                event.preventDefault();
                event.stopImmediatePropagation();
                childFolderPreviewMenuApi?.show?.({
                    event,
                    rootId: parentId,
                    childId,
                    childName: model.name,
                    $item
                });
            };
            $item
                .on('click.fvChildFolderPreviewMenu keydown.fvChildFolderPreviewMenu', openChildFolderPreviewMenu)
                .on('contextmenu.fvChildFolderPreviewMenu', openChildFolderPreviewMenu);
            recordChildFolderPreviewBinding();
            return $item;
        };

        const renderNestedAggregatePreview = (id, folder, runtimeContainers, options = {}) => {
            if (!jq) return;
            const $preview = jq(`tr[class~="folder-id-${id}"] div.folder-preview`);
            if (!$preview.length) {
                return;
            }
            // Parent aggregates replace direct previews, including after a hierarchy move.
            deps.deferredPreviewController?.cancel?.($preview.get(0));
            const previewMode = Number(folder?.settings?.preview || 0);
            if (previewMode <= 0) {
                $preview.empty();
                return;
            }
            const includeChildFolders = options?.includeChildFolders === true;
            const entries = Object.values(includeChildFolders
                ? buildRuntimeContainerMapForFolder(id, false)
                : (runtimeContainers || {}));
            const isLimited = options?.collapsed === true && !expandedNestedPreviewIds.has(String(id));
            const visibleEntries = isLimited ? entries.slice(0, COLLAPSED_PREVIEW_ITEM_LIMIT) : entries;
            const quickActionPrefs = folder?.settings || {};
            const allowWebuiQuickAction = quickActionPrefs.preview_webui === true;
            const allowConsoleQuickAction = quickActionPrefs.preview_console === true;
            const allowLogsQuickAction = quickActionPrefs.preview_logs === true;
            $preview.empty();
            for (const entry of visibleEntries) {
                const { $item: item, $tooltipTrigger } = buildDockerPreviewItem({
                    entry,
                    settings: folder?.settings || {},
                    autostart: entry?.autostart === true
                });
                item.addClass('fv-nested-preview-item');
                const compactMultiRowPreview = isCompactMultiRowPreview(folder?.settings || {});
                const $inner = item.children('span.inner').last();
                const $actionsTarget = compactMultiRowPreview
                    ? item.find('.fv-preview-actions-compact').first()
                    : $inner;
                const containerName = String(entry?.name || '');
                const shellValue = String(entry?.shell || '/bin/sh');
                const webuiUrl = getSafeWebuiUrl(entry?.webui);
                appendDockerPreviewActionButtons($actionsTarget, {
                    preview_webui: allowWebuiQuickAction,
                    preview_console: allowConsoleQuickAction,
                    preview_logs: allowLogsQuickAction
                }, containerName, shellValue, webuiUrl);
                decorateDockerPreviewMemberTriggers(
                    item.find('span.hand, span.inner > span.appname, span.inner > span.appname > a, span.inner > i.fa, span.inner > span.state'),
                    id,
                    containerName
                );
                $preview.append(item);
                bindDockerNestedPreviewContext(item, $tooltipTrigger, entry, folder, id);
            }
            let descendantCount = 0;
            let visibleDescendantCount = 0;
            if (includeChildFolders) {
                const folders = getGlobalFolders();
                const depthLimit = normalizeChildFolderPreviewDepth(folder?.settings || {});
                const descendants = getFolderPreviewDescendants(id, depthLimit);
                descendantCount = descendants.length;
                const visibleDescendants = isLimited ? descendants.slice(0, COLLAPSED_PREVIEW_FOLDER_LIMIT) : descendants;
                visibleDescendantCount = visibleDescendants.length;
                for (const descendant of visibleDescendants) {
                    const childId = String(descendant?.id || '').trim();
                    const childFolder = folders?.[childId];
                    if (!childFolder || typeof childFolder !== 'object') {
                        continue;
                    }
                    $preview.append(buildChildFolderPreviewItem(id, childId, childFolder, { depth: descendant.depth }));
                }
            }
            $preview.children('span').wrap('<div class="folder-preview-wrapper"></div>');
            applyFolderPreviewLayout($preview, folder?.settings || {});
            layoutFolderPreviewRows($preview, folder?.settings || {});
            auditDockerPreviewContextBridges($preview, folder?.settings || {});
            $preview.find('span.inner > span.appname').css('width', folder?.settings?.preview_text_width || '');
            const omittedCount = (entries.length - visibleEntries.length) + (descendantCount - visibleDescendantCount);
            if (omittedCount > 0) {
                const label = translate('common.repair.preview-show-more', 'Show more ($1)', omittedCount);
                jq('<button type="button" class="fv-preview-show-more"></button>')
                    .text(label)
                    .on('click', (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        expandedNestedPreviewIds.add(String(id));
                        renderNestedAggregatePreview(id, folder, runtimeContainers, options);
                    })
                    .appendTo($preview);
            }
        };

        const syncParentFolderVisualState = (id, expanded) => {
            if (!folderHasChildren(id) || !jq) {
                return;
            }
            const folder = getGlobalFolders()?.[id];
            if (!folder || typeof folder !== 'object') {
                return;
            }
            const $row = jq(`tr[class~="folder-id-${id}"]`);
            $row.toggleClass('fv-parent-collapsed', !expanded);
            $row.toggleClass('fv-parent-expanded', !!expanded);

            if (expanded) {
                // When expanded, keep parent-level containers visible but avoid duplicating descendants.
                const directRuntimeContainers = buildRuntimeContainerMapForFolder(id, false);
                renderNestedAggregatePreview(id, folder, directRuntimeContainers);
            } else {
                const runtimeContainers = folder?.runtimeContainers || {};
                renderNestedAggregatePreview(id, folder, runtimeContainers, {
                    includeChildFolders: shouldHideNestedPreviewItems(folder?.settings || {}),
                    collapsed: true
                });
            }
            const previewNode = $row.find('div.folder-preview').get(0);
            applyPreviewBorderStyle(previewNode, folder?.settings || {});
        };

        const hideNestedDescendants = (id) => {
            if (!jq) {
                return;
            }
            for (const descendantId of getFolderDescendants(id)) {
                forceCollapseFolderRow(descendantId, true);
                jq(`tr[class~="folder-id-${descendantId}"]`).addClass('fv-nested-hidden').hide();
            }
        };

        const showDirectNestedChildren = (id, anchor = null) => {
            if (!jq) {
                return;
            }
            let $insertAfter = anchor && anchor.length ? anchor : jq(`tr[class~="folder-id-${id}"]`);
            for (const childId of getFolderChildren(id)) {
                forceCollapseFolderRow(childId, false);
                const $childRow = jq(`tr[class~="folder-id-${childId}"]`);
                if ($insertAfter.length && $childRow.length) {
                    $insertAfter.after($childRow);
                    $insertAfter = $childRow;
                }
                $childRow.removeClass('fv-nested-hidden').show();
            }
        };

        const applyNestedFolderHierarchy = (expandedIds = null) => {
            if (!jq) {
                return;
            }
            const folders = getGlobalFolders();
            const reconcilingMove = Array.isArray(expandedIds);
            const previousParents = new Set(); // Menu reordering may already have replaced the hierarchy.
            if (reconcilingMove) Object.keys(folders).forEach(id => forceCollapseFolderRow(id, true));
            setDockerFolderHierarchy(buildFolderHierarchy(folders));
            const hierarchy = getDockerFolderHierarchy();
            const allIds = hierarchy?.ids || [];
            const parentById = hierarchy?.parentById || {};
            for (const id of allIds) {
                const parentId = parentById[id] || '';
                const $row = jq(`tr[class~="folder-id-${id}"]`);
                if (reconcilingMove && $row.hasClass('fv-folder-has-children')) previousParents.add(id);
                $row.attr('data-folder-parent', parentId);
                $row.toggleClass('fv-folder-is-child', !!parentId);
                $row.toggleClass('fv-folder-has-children', folderHasChildren(id));
                if (reconcilingMove) {
                    const depth = Math.min(8, getFolderAncestors(id).length);
                    $row.attr('data-folder-depth', String(depth)).find('.folder-name-sub').css('padding-left', `${depth * 20}px`);
                }
                if (parentId) {
                    forceCollapseFolderRow(id, false);
                    $row.addClass('fv-nested-hidden').hide();
                } else {
                    $row.removeClass('fv-nested-hidden').show();
                }
            }

            for (const id of allIds) {
                if (!folderHasChildren(id)) {
                    if (folders[id]) {
                        delete folders[id].runtimeContainers;
                        if (previousParents.has(id)) {
                            const direct = buildRuntimeContainerMapForFolder(id, false);
                            updateFolderRowStatusFromContainers(id, folders[id], direct);
                            renderNestedAggregatePreview(id, folders[id], direct);
                            jq(`tr[class~="folder-id-${id}"]`).removeClass('fv-parent-collapsed fv-parent-expanded');
                        }
                    }
                    continue;
                }
                const runtimeContainers = buildRuntimeContainerMapForFolder(id, true);
                if (folders[id]) {
                    folders[id].runtimeContainers = runtimeContainers;
                    updateFolderRowStatusFromContainers(id, folders[id], runtimeContainers);
                    syncParentFolderVisualState(id, folders[id]?.status?.expanded === true);
                }
            }
            if (reconcilingMove) {
                [...expandedIds].sort((a, b) => getFolderAncestors(a).length - getFolderAncestors(b).length).forEach(id => {
                    if (jq(`tr[class~="folder-id-${id}"]`).length && getFolderAncestors(id).every(parent => jq(`[class~="dropDown-${parent}"]`).attr('active') === 'true')) dropDownButton(id, false);
                });
                applyFocusedFolderState();
                queueRuntimeResizerBind();
                scheduleRuntimeWidthReflow('folder-hierarchy-move', 24);
            }
        };

        const dropDownButton = (id, persistState = true) => {
            if (!jq) {
                return;
            }
            debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Entry.`);
            debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Dispatching docker-pre-folder-expansion event.`);
            folderEvents.dispatchEvent(new CustomEvent('docker-pre-folder-expansion', {detail: { id }}));
            const element = jq(`[class~="dropDown-${id}"]`);
            const state = element.attr('active') === 'true';
            const hasChildren = folderHasChildren(id);
            debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Current state (active attribute): ${state}.`);
            if (state) {
                element.children().removeClass('fa-chevron-up').addClass('fa-chevron-down');
                if (hasChildren) {
                    hideNestedDescendants(id);
                }
                jq(`tr[class~="folder-id-${id}"]`).addClass('sortable');
                const $directRows = getDirectMemberRowsForFolder(id);
                const $fallbackRows = jq(`[class~="folder-${id}-element"]`);
                const $rowsToMove = $directRows.length ? $directRows : $fallbackRows;
                jq(`tr[class~="folder-id-${id}"] .folder-storage`).append($rowsToMove);
                $rowsToMove.addClass('fv-nested-hidden').hide();
                if (hasChildren) {
                    syncParentFolderVisualState(id, false);
                }
                element.attr('active', 'false').attr('aria-expanded', 'false');
                debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Collapsed folder. Moved elements to storage.`);
            } else {
                element.children().removeClass('fa-chevron-down').addClass('fa-chevron-up');
                jq(`tr[class~="folder-id-${id}"]`).removeClass('sortable').removeClass('ui-sortable-handle').off().css('cursor', '');
                if (hasChildren) {
                    const $folderRow = jq(`tr[class~="folder-id-${id}"]`);
                    const $directMemberRows = getDirectMemberRowsForFolder(id);
                    const directRuntimeContainers = buildRuntimeContainerMapForFolder(id, false);
                    let $childAnchor = $folderRow;
                    if ($directMemberRows.length) {
                        $folderRow.after($directMemberRows);
                        $directMemberRows.removeClass('fv-nested-hidden').show();
                        jq(`[class~="folder-${id}-element"] > td > i.fa-arrows-v`).remove();
                        syncDockerFolderMemberRows(id, directRuntimeContainers);
                        $childAnchor = $directMemberRows.last();
                    } else {
                        $folderRow.find('.folder-storage').append($directMemberRows);
                        $directMemberRows.addClass('fv-nested-hidden').hide();
                    }
                    showDirectNestedChildren(id, $childAnchor);
                    syncParentFolderVisualState(id, true);
                    debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Expanded parent folder. Showing direct members, then nested children.`);
                } else {
                    const $directMemberRows = getDirectMemberRowsForFolder(id);
                    const $fallbackRows = jq(`[class~="folder-${id}-element"]`);
                    const $rowsToShow = $directMemberRows.length ? $directMemberRows : $fallbackRows;
                    const directRuntimeContainers = buildRuntimeContainerMapForFolder(id, false);
                    jq(`tr[class~="folder-id-${id}"]`).after($rowsToShow);
                    $rowsToShow.removeClass('fv-nested-hidden').show();
                    $rowsToShow.children('td').children('i.fa-arrows-v').remove();
                    syncDockerFolderMemberRows(id, directRuntimeContainers);
                    debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Expanded leaf folder. Moved elements after folder row.`);
                }
                element.attr('active', 'true').attr('aria-expanded', 'true');
            }
            const globalFolders = getGlobalFolders();
            if (globalFolders[id]) {
                globalFolders[id].status.expanded = !state;
                debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Updated globalFolders[${id}].status.expanded to ${!state}.`);
            }
            if (persistState) {
                persistExpandedStateFromGlobal();
            }
            applyFocusedFolderState();
            queueRuntimeResizerBind();
            scheduleRuntimeWidthReflow('folder-toggle', 24);
            debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Dispatching docker-post-folder-expansion event.`);
            folderEvents.dispatchEvent(new CustomEvent('docker-post-folder-expansion', {detail: { id }}));
            debugLog(`[FV3_DEBUG] dropDownButton (id: ${id}): Exit.`);
        };

        const expandFolderBranch = (folderId) => {
            const id = String(folderId || '').trim();
            if (!id) {
                return;
            }
            const expandNode = (nodeId) => {
                const button = jq ? jq(`[class~="dropDown-${nodeId}"]`) : null;
                if (button && button.length && button.attr('active') !== 'true') {
                    dropDownButton(nodeId, false);
                }
                for (const childId of getFolderChildren(nodeId)) {
                    expandNode(childId);
                }
            };
            expandNode(id);
            persistExpandedStateFromGlobal();
            queueRuntimeResizerBind();
            scheduleRuntimeWidthReflow('folder-branch-expand', 24);
        };

        const collapseFolderBranch = (folderId) => {
            const id = String(folderId || '').trim();
            if (!id || !jq) {
                return;
            }
            const descendants = getFolderDescendants(id).reverse();
            for (const descendantId of descendants) {
                forceCollapseFolderRow(descendantId, true);
                jq(`tr[class~="folder-id-${descendantId}"]`).addClass('fv-nested-hidden').hide();
            }
            const button = jq(`[class~="dropDown-${id}"]`);
            if (button.length && button.attr('active') === 'true') {
                dropDownButton(id, false);
            } else {
                forceCollapseFolderRow(id, true);
                hideNestedDescendants(id);
                if (folderHasChildren(id)) {
                    syncParentFolderVisualState(id, false);
                }
            }
            persistExpandedStateFromGlobal();
            queueRuntimeResizerBind();
            scheduleRuntimeWidthReflow('folder-branch-collapse', 24);
        };

        return Object.freeze({
            buildFolderHierarchy,
            getFolderChildren,
            getFolderDescendants,
            getFolderAncestors,
            folderHasChildren,
            resolveFolderUpdateColumnState,
            renderFolderUpdateColumn,
            updateFolderRowStatusFromContainers,
            renderNestedAggregatePreview,
            syncParentFolderVisualState,
            hideNestedDescendants,
            showDirectNestedChildren,
            applyNestedFolderHierarchy,
            dropDownButton,
            expandFolderBranch,
            collapseFolderBranch
        });
    };

    return Object.freeze({
        createApi
    });
}));
