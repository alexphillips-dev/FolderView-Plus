// @ts-check
(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusFolderEditorState = factory();
    root.FolderViewPlusFolderEditorStateModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const surfaceT = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
    const fallbackWindow = typeof globalThis !== 'undefined'
        ? globalThis
        : (typeof window !== 'undefined' ? window : null);

    const createComparison = ({ window: win, $, getInitialSnapshot, computeFormSnapshot,
        sectionChangeLabels, sectionFieldNames, sectionMeta, onDiscard }) => {
        const document = win?.document;
        const parseSnapshotState = (raw) => {
            const empty = { fields: {}, members: [], hiddenPreviewMembers: [], childFolders: [], actions: [] };
            try {
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                if (!parsed || typeof parsed !== 'object') {
                    return empty;
                }
                return {
                    fields: parsed.fields && typeof parsed.fields === 'object' ? parsed.fields : {},
                    members: Array.isArray(parsed.members) ? parsed.members : [],
                    hiddenPreviewMembers: Array.isArray(parsed.hiddenPreviewMembers) ? parsed.hiddenPreviewMembers : [],
                    childFolders: Array.isArray(parsed.childFolders) ? parsed.childFolders : [],
                    actions: Array.isArray(parsed.actions) ? parsed.actions : []
                };
            } catch (_error) {
                return empty;
            }
        };

        const normalizeComparableValue = (value) => {
            if (Array.isArray(value)) {
                return value.map((entry) => normalizeComparableValue(entry));
            }
            if (value === undefined || value === null) {
                return '';
            }
            if (typeof value === 'boolean') {
                return value;
            }
            return String(value);
        };

        const areComparableValuesEqual = (left, right) => JSON.stringify(normalizeComparableValue(left)) === JSON.stringify(normalizeComparableValue(right));

        const getSectionChangeItems = (sectionKey, baselineSnapshot = parseSnapshotState(getInitialSnapshot()), currentSnapshot = parseSnapshotState(computeFormSnapshot())) => {
            if (sectionKey === 'members') {
                return areComparableValuesEqual(baselineSnapshot.members, currentSnapshot.members)
                    && areComparableValuesEqual(baselineSnapshot.hiddenPreviewMembers, currentSnapshot.hiddenPreviewMembers)
                    && areComparableValuesEqual(baselineSnapshot.childFolders, currentSnapshot.childFolders)
                    ? [] : ['Member assignment or ordering'];
            }
            if (sectionKey === 'actions') {
                return areComparableValuesEqual(baselineSnapshot.actions, currentSnapshot.actions) ? [] : ['Custom folder actions'];
            }
            const fieldNames = sectionFieldNames[sectionKey] || [];
            return fieldNames
                .filter((fieldName) => !areComparableValuesEqual(baselineSnapshot.fields[fieldName], currentSnapshot.fields[fieldName]))
                .map((fieldName) => sectionChangeLabels[fieldName] || fieldName);
        };

        const getAllChangedItems = (baselineSnapshot = parseSnapshotState(getInitialSnapshot()), currentSnapshot = parseSnapshotState(computeFormSnapshot())) => Object.keys(sectionMeta)
            .flatMap((sectionKey) => getSectionChangeItems(sectionKey, baselineSnapshot, currentSnapshot));

        const updateDraftComparison = () => {
            const differences = document.getElementById('fvDraftDifferences');
            if (!differences) return;
            const saved = parseSnapshotState(getInitialSnapshot()), draft = parseSnapshotState(computeFormSnapshot());
            const labels = getAllChangedItems(saved, draft);
            const fields = new Map(Object.entries(sectionChangeLabels).map(([key, label]) => [label, key]));
            differences.replaceChildren();
            for (const label of labels) {
                const item = document.createElement('li');
                const key = fields.get(label);
                let comparison = '';
                // Avoid repeating URLs, member identities, regexes or custom command contents.
                if (key && !['icon', 'folder_webui_url', 'webui_profiles', 'regex', 'parent_folder_id'].includes(key)) {
                    const display = value => typeof value === 'boolean' ? (value ? $.i18n('on') : $.i18n('off')) : String(value || '—');
                    comparison = ' · ' + display(saved.fields[key]) + ' → ' + display(draft.fields[key]);
                }
                item.textContent = label + comparison;
                differences.append(item);
            }
            if (!labels.length) differences.textContent = surfaceT('legacy.surface.069d00767c0d027b', 'No pending changes');
        };

        const showDraftReview = review => {
            const notice = document.createElement('section');
            notice.id = 'fvEditorDraftReview';
            notice.className = 'fv-folder-editor-bootstrap-banner';
            const title = document.createElement('strong');
            title.textContent = review.id
                ? surfaceT('editor.recovery.update', 'Compare your draft with the saved folder at revision $1. Submit to replace the saved folder after review.', review.revision)
                : surfaceT('editor.recovery.create', 'This draft would create a new folder at revision $1. Review it before submitting.', review.revision);
            notice.append(title);
            const differences = document.createElement('ul');
            differences.id = 'fvDraftDifferences';
            notice.append(differences);
            const keep = document.createElement('button');
            keep.type = 'button';
            keep.className = 'fv-section-tool';
            keep.textContent = review.id ? surfaceT('editor.recovery.keep', 'Keep saved version')
                : surfaceT('common.runtime.reset-unsaved-changes', 'Reset unsaved changes');
            keep.addEventListener('click', () => {
                if (!win.confirm(surfaceT('common.runtime.reset-unsaved-changes', 'Reset unsaved changes'))) return;
                if (!review.discard()) {
                    win.alert(surfaceT('editor.recovery.unavailable', 'This draft or its original folder is unavailable. Return to the tab to check the save. No changes were made.'));
                    return;
                }
                onDiscard();
            });
            notice.append(keep);
            document.getElementById('fvEditorChrome').before(notice);
            // Cross-folder actions would change the revision being compared.
            $('.folder-btn-copy, .folder-btn-apply-settings, .fv-member-bulk-row').hide();
        };

        return Object.freeze({ parseSnapshotState, getSectionChangeItems, getAllChangedItems, showDraftReview, updateDraftComparison });
    };

    const createApi = (deps = {}) => {
        const win = deps.window || fallbackWindow;
        const $ = deps.$ || win?.jQuery || win?.$;
        const getForm = typeof deps.getForm === 'function' ? deps.getForm : (() => null);
        const getInitialSnapshot = typeof deps.getInitialSnapshot === 'function' ? deps.getInitialSnapshot : (() => '');
        const setInitialSnapshot = typeof deps.setInitialSnapshot === 'function' ? deps.setInitialSnapshot : (() => {});
        const computeFormSnapshot = typeof deps.computeFormSnapshot === 'function' ? deps.computeFormSnapshot : (() => '');
        const getAllChangedItems = typeof deps.getAllChangedItems === 'function' ? deps.getAllChangedItems : (() => []);
        const getSectionChangeItems = typeof deps.getSectionChangeItems === 'function' ? deps.getSectionChangeItems : (() => []);
        const parseSnapshotState = typeof deps.parseSnapshotState === 'function'
            ? deps.parseSnapshotState
            : (() => ({ fields: {}, members: [], actions: [] }));
        const sectionMeta = deps.sectionMeta && typeof deps.sectionMeta === 'object' ? deps.sectionMeta : {};
        const sectionFieldNames = deps.sectionFieldNames && typeof deps.sectionFieldNames === 'object' ? deps.sectionFieldNames : {};
        const sectionDefaultValues = deps.sectionDefaultValues && typeof deps.sectionDefaultValues === 'object' ? deps.sectionDefaultValues : {};
        const inheritedFieldHints = deps.inheritedFieldHints && typeof deps.inheritedFieldHints === 'object' ? deps.inheritedFieldHints : {};
        const setFormControlValue = typeof deps.setFormControlValue === 'function' ? deps.setFormControlValue : (() => {});
        const reconcileAutomaticMembership = deps.reconcileAutomaticMembership || (() => {});
        const updateForm = typeof deps.updateForm === 'function' ? deps.updateForm : (() => {});
        const scheduleEditorRecalculation = typeof deps.scheduleEditorRecalculation === 'function' ? deps.scheduleEditorRecalculation : (() => {});
        const getPreviewVerticalBarsDefaultColor = typeof deps.getPreviewVerticalBarsDefaultColor === 'function'
            ? deps.getPreviewVerticalBarsDefaultColor
            : (() => '');
        const escapeHtml = typeof deps.escapeHtml === 'function' ? deps.escapeHtml : ((value) => String(value ?? ''));

        let attemptedUpdate = false, attemptedCreate = false;
        const prepareUpdate = (copy = false, intent = false) => {
            if (!getInitialSnapshot()) return;
            const target = deps.getUpdateTarget?.();
            if (!target) return;
            if (target.id && !copy) {
                if (attemptedUpdate && !intent) return;
                attemptedUpdate = true;
                void win?.FolderViewPlusRequest?.prepareFolderUpdate?.(target);
            } else if (!attemptedCreate || intent) {
                attemptedCreate = true;
                const { type, expectedRevision } = target;
                void win?.FolderViewPlusRequest?.prepareFolderCreate?.({ type, expectedRevision });
            }
        };
        const copyButton = getForm()?.querySelector?.('.folder-btn-copy');
        // Long editing sessions can outlive the speculative nonce. On explicit
        // intent the request client reuses a live preparation or replaces an expired one.
        const submitButton = getForm()?.querySelector?.('.folder-btn-submit');
        const prepareCopy = () => prepareUpdate(true, true);
        const prepareSubmit = () => {
            if (attemptedUpdate || attemptedCreate) prepareUpdate(false, true);
        };
        for (const event of ['pointerenter', 'focus', 'touchstart']) {
            copyButton?.addEventListener(event, prepareCopy, { passive: true });
            submitButton?.addEventListener(event, prepareSubmit, { passive: true });
        }

        const updateUnsavedIndicator = () => {
            if (!$) {
                return false;
            }
            const initialSnapshot = String(getInitialSnapshot() || '');
            const current = computeFormSnapshot();
            const dirty = Boolean(initialSnapshot) && current !== initialSnapshot;
            if (dirty) prepareUpdate();
            const changedCount = dirty ? getAllChangedItems().length : 0;
            $('#unsavedIndicator').toggle(dirty);
            $('#fvActionBarDirty')
                .toggleClass('is-dirty', dirty)
                .text(dirty ? surfaceT("common.runtime.unsaved-changes-1", "Unsaved changes: $1", changedCount || 1) : surfaceT("common.runtime.all-changes-saved", "All changes saved"));
            $('#fvActionBarHint')
                .toggleClass('is-dirty', dirty)
                .text(
                    dirty
                        ? surfaceT("common.runtime.save-or-copy-this-folder-when-you-are-ready", "Save or copy this folder when you are ready.")
                        : surfaceT("common.runtime.changes-apply-live-in-the-preview-while-saved-values-stay-in-sync-below", "Changes apply live in the preview while saved values stay in sync below.")
                );
            return dirty;
        };

        const updateSectionStateIndicators = () => {
            if (!$) {
                return;
            }
            const initialSnapshot = String(getInitialSnapshot() || '');
            if (!initialSnapshot) {
                Object.keys(sectionMeta).forEach((sectionKey) => {
                    const shell = $(`.fv-section-shell[data-section-shell="${sectionKey}"]`);
                    const badge = $(`#fvSectionState-${sectionKey}`);
                    const navButton = $(`.fv-section-nav > button[data-target="${sectionKey}"]`);
                    shell.removeClass('is-dirty').addClass('is-clean');
                    navButton.removeClass('is-dirty');
                    badge.removeClass('is-dirty').addClass('is-clean').text('Saved');
                    navButton.find('.fv-nav-count').text('').hide();
                });
                return;
            }

            const baselineSnapshot = parseSnapshotState(initialSnapshot);
            const currentSnapshot = parseSnapshotState(computeFormSnapshot());
            Object.keys(sectionMeta).forEach((sectionKey) => {
                const changes = getSectionChangeItems(sectionKey, baselineSnapshot, currentSnapshot);
                const changedCount = changes.length;
                const shell = $(`.fv-section-shell[data-section-shell="${sectionKey}"]`);
                const badge = $(`#fvSectionState-${sectionKey}`);
                const navButton = $(`.fv-section-nav > button[data-target="${sectionKey}"]`);
                const navBadge = navButton.find('.fv-nav-count');

                shell.toggleClass('is-dirty', changedCount > 0);
                shell.toggleClass('is-clean', changedCount === 0);
                navButton.toggleClass('is-dirty', changedCount > 0);

                if (badge.length) {
                    badge
                        .removeClass('is-dirty is-clean')
                        .addClass(changedCount > 0 ? 'is-dirty' : 'is-clean')
                        .text(changedCount > 0 ? surfaceT("common.runtime.changes-1", "Changes: $1", changedCount) : 'Saved');
                }

                if (navBadge.length) {
                    navBadge.text(changedCount > 0 ? String(changedCount) : '');
                    navBadge.toggle(changedCount > 0);
                }
            });
        };

        const updateChangeSummaryPanel = () => {
            if (!$) {
                return;
            }
            const initialSnapshot = String(getInitialSnapshot() || '');
            if (!initialSnapshot) {
                $('#fvChangeSummaryLabel').removeClass('is-dirty').text(surfaceT("legacy.surface.069d00767c0d027b", "No pending changes"));
                $('#fvChangeSummaryText').text(surfaceT("legacy.surface.f459c70b0c55b1e2", "This folder currently matches the saved values."));
                $('#fvChangeSummaryList').empty();
                $('#fvChangeSummaryOverflow').text('');
                return;
            }

            const changedItems = getAllChangedItems();
            const dirty = changedItems.length > 0;
            $('#fvChangeSummaryLabel')
                .toggleClass('is-dirty', dirty)
                .text(dirty ? surfaceT("common.runtime.unsaved-changes-1", "Unsaved changes: $1", changedItems.length) : surfaceT("legacy.surface.069d00767c0d027b", "No pending changes"));
            $('#fvChangeSummaryText').text(
                dirty
                    ? surfaceT("common.runtime.these-folder-settings-are-different-from-the-currently-saved-version", "These folder settings are different from the currently saved version.")
                    : surfaceT("legacy.surface.f459c70b0c55b1e2", "This folder currently matches the saved values.")
            );

            const list = $('#fvChangeSummaryList');
            if (!list.length) {
                return;
            }
            list.empty();
            changedItems.slice(0, 6).forEach((label) => {
                list.append(`<li>${escapeHtml(label)}</li>`);
            });
            $('#fvChangeSummaryOverflow').text(
                changedItems.length > 6
                    ? surfaceT("common.runtime.additional-changes-1", "Additional changes: $1", changedItems.length - 6)
                    : ''
            );
        };

        const updateInheritedFieldIndicators = () => {
            if (!$) {
                return;
            }
            const form = getForm();
            if (!form) {
                return;
            }
            let inheritedCount = 0;
            Object.entries(inheritedFieldHints).forEach(([fieldName, hint]) => {
                const field = form.elements?.[fieldName];
                const row = $(form).find(`.basic:has([name="${fieldName}"])`).first();
                if (!field || !row.length) {
                    return;
                }
                const isInherited = field.type === 'checkbox'
                    ? field.checked !== true
                    : String($(field).val() || '').trim() === '';
                row.toggleClass('fv-using-inherited', isInherited);
                if (isInherited) {
                    inheritedCount += 1;
                }
                let marker = row.find('.fv-inherited-badge').first();
                if (!marker.length) {
                    marker = $('<span class="fv-inherited-badge"></span>');
                    const dt = row.find('dt').first();
                    if (dt.length) {
                        dt.append(marker);
                    } else {
                        row.prepend(marker);
                    }
                }
                marker
                    .toggle(isInherited)
                    .text(isInherited ? surfaceT("common.runtime.inherits-global-default", "inherits global default") : '')
                    .attr('title', isInherited ? hint : '');
                const button = row.find(`.fv-inherit-btn[data-field="${fieldName}"]`).first();
                if (button.length) {
                    const actions = button.closest('.fv-field-inherit-tools');
                    if (actions.length) {
                        actions.prop('hidden', isInherited);
                    }
                    button.prop('disabled', false);
                    button.removeClass('is-inherited');
                    button.text('Use global');
                    button.attr('title', surfaceT("common.repair.clear-this-override-and-use-the-global-default-again-485a0d", "Clear this override and use the global default again."));
                }
            });
            $('#fvHeroDefaults').text(
                inheritedCount > 0
                    ? surfaceT("common.runtime.inherited-defaults-1", "Inherited defaults: $1", inheritedCount)
                    : surfaceT("common.runtime.all-key-fields-overridden-locally", "All key fields overridden locally")
            );
        };

        const restoreSectionSavedValues = (sectionKey) => {
            const initialSnapshot = String(getInitialSnapshot() || '');
            const baselineSnapshot = parseSnapshotState(initialSnapshot);
            const fieldNames = sectionFieldNames[sectionKey] || [];
            const previousRegex = getForm()?.regex?.value;
            fieldNames.forEach((fieldName) => {
                setFormControlValue(fieldName, baselineSnapshot.fields[fieldName]);
            });
            if (getForm()?.regex?.value !== previousRegex) reconcileAutomaticMembership();
            updateForm();
            scheduleEditorRecalculation(0);
        };

        const applySectionDefaults = (sectionKey) => {
            const defaults = sectionDefaultValues[sectionKey];
            if (!defaults) {
                return;
            }
            const previousRegex = getForm()?.regex?.value;
            Object.entries(defaults).forEach(([fieldName, value]) => {
                if (fieldName === 'preview_vertical_bars_color' && value === '') {
                    setFormControlValue(fieldName, getPreviewVerticalBarsDefaultColor());
                    return;
                }
                setFormControlValue(fieldName, value);
            });
            if (getForm()?.regex?.value !== previousRegex) reconcileAutomaticMembership();
            updateForm();
            scheduleEditorRecalculation(0);
        };

        const applyEditorPluginDefaults = () => {
            ['preview', 'chevron', 'status', 'rules', 'advanced'].forEach((sectionKey) => applySectionDefaults(sectionKey));
            updateForm();
            scheduleEditorRecalculation(0);
        };

        const markCleanState = () => {
            setInitialSnapshot(computeFormSnapshot());
            updateUnsavedIndicator();
            updateSectionStateIndicators();
            updateChangeSummaryPanel();
        };

        return Object.freeze({
            prepareUpdate,
            updateUnsavedIndicator,
            markCleanState,
            updateSectionStateIndicators,
            updateChangeSummaryPanel,
            updateInheritedFieldIndicators,
            restoreSectionSavedValues,
            applySectionDefaults,
            applyEditorPluginDefaults
        });
    };

    return Object.freeze({
        createApi,
        createComparison
    });
}));
