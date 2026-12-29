(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.ruleReview = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    const createApi = deps => {
        const { document, ui, translate, on, controller, saving } = deps;
        const actionLabel = (rule, folders) => {
            if (rule.effect === 'exclude') return translate('legacy.surface.5b76f62e1ba0401f', 'Exclude');
            const folder = folders[rule.folderId]?.name || translate('legacy.surface.f5fadcacb6cae1f1', 'Missing folder');
            return translate('legacy.surface.7285576bdacf86fe', 'Include') + ' · ' + folder;
        };
        const checks = new Map();
        const clearMaintenance = type => {
            const check = checks.get(type);
            if (!check) return;
            check.signature = null;
            check.details.hidden = true;
            check.details.replaceChildren();
        };
        const syncMaintenance = type => {
            const anchor = document.getElementById(`${type}-rules-issues`);
            if (!anchor) return;
            if (!checks.get(type)?.button.isConnected) {
                const button = document.createElement('button'), details = document.createElement('details');
                button.type = 'button';
                button.className = 'fv-rules-check';
                button.textContent = translate('settings.rules.check', 'Check rules');
                details.id = `${type}-rules-maintenance`;
                details.hidden = true;
                button.setAttribute('aria-controls', details.id);
                anchor.after(button, details);
                checks.set(type, { button, details, signature: null });
                on(button, 'click', async () => {
                    button.disabled = true;
                    try { await deps.onCheck(type); }
                    finally { button.disabled = false; }
                });
            }
            const check = checks.get(type);
            check.button.hidden = !deps.getRules(type).length;
            if (check.signature && check.signature !== deps.inputSignature(type)) clearMaintenance(type);
        };
        const setMaintenance = (type, preview, signature) => {
            clearMaintenance(type);
            const check = checks.get(type), rules = deps.getRules(type);
            if (!check || !rules.length || !signature || signature !== deps.inputSignature(type)
                || preview?.prefsRevision !== deps.getRevision(type)
                || !Array.isArray(preview?.maintenance) || preview.maintenance.length !== rules.length
                || preview.maintenance.some((row, index) => row?.ruleId !== rules[index].id || row.index !== index || !Array.isArray(row.flags))) return;
            const summary = document.createElement('summary'), list = document.createElement('ol');
            const folders = deps.getFolderMap(type);
            summary.textContent = translate('settings.rules.maintenance', 'Rule health');
            for (const row of preview.maintenance) {
                const rule = rules[row.index], item = document.createElement('li');
                const has = flag => row.flags.includes(flag);
                const parts = [actionLabel(rule, has('missing-target') ? {} : folders)];
                if (has('disabled')) parts.push(translate('settings.recovery.disabled', 'Disabled'));
                if (has('invalid-predicate')) parts.push(translate('settings.rules.invalid', 'Invalid condition'));
                if (!has('disabled') && !has('invalid-predicate') && !has('missing-target')) {
                    parts.push(has('zero-matches') ? translate('settings.rules.no-matches', 'No current matches')
                        : translate('settings.rules.matches', '$1 matches · $2 first matches', row.matchCount, row.winCount));
                    if (has('redundant')) parts.push(translate('settings.rules.shadowed', 'Always matched earlier'));
                    if (row.shadowedBy?.length) {
                        const earlier = row.shadowedBy.map(index => '#' + (index + 1) + (rules[index]?.effect === 'exclude'
                            ? ' ' + translate('legacy.surface.5b76f62e1ba0401f', 'Exclude') : ''));
                        parts.push(translate('settings.rules.priority', 'Earlier matches · $1', earlier.join(', ')));
                    }
                }
                if (Number.isInteger(row.duplicateOf)) parts.push(translate('settings.rules.duplicate', 'Same condition as rule #$1', row.duplicateOf + 1));
                item.textContent = parts.join(' · ');
                list.append(item);
            }
            check.signature = signature;
            check.details.replaceChildren(summary, list);
            check.details.hidden = false;
            if (check.button.disabled) {
                check.details.open = true;
                if (document.activeElement === document.body || document.activeElement === check.button) summary.focus({ preventScroll: true });
            }
        };
        let reviewing = false, orderModal = null;
        const reviewOrder = async (type, orderedRules, id) => {
            const original = deps.getRules(type).map(rule => rule.id);
            const order = orderedRules.map(rule => rule.id);
            const title = translate('settings.rules.order-title', 'Review rule priority');
            const stale = () => new Error(translate('common.server.rules-preview-changed', 'The preview changed. Run the preview again before applying.'));
            if (reviewing || saving.has(type) || controller.signal.aborted || JSON.stringify(order) === JSON.stringify(original)) return;
            if (!deps.canReorder(type, title)) return;
            let submitted = false;
            reviewing = true;
            try {
                const signature = deps.inputSignature(type);
                await deps.flushPreferences(type);
                const expectedRevision = deps.getRevision(type);
                const assertCurrent = () => {
                    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || expectedRevision !== deps.getRevision(type)
                        || signature !== deps.inputSignature(type)) throw stale();
                };
                if (controller.signal.aborted || !deps.canReorder(type, title)) return;
                assertCurrent();
                const endpoint = '/plugins/folderview.plus/server/rule_preview.php';
                const payload = { type, order: JSON.stringify(order) };
                const response = await deps.requestClient.request({
                    url: endpoint, method: 'POST', data: { action: 'preview_order', ...payload },
                    readOnlyPost: true, parseMutationJson: true, signal: controller.signal
                });
                if (controller.signal.aborted || !deps.canReorder(type, title)) return;
                assertCurrent();
                const preview = response?.preview;
                if (!response?.ok || !preview || preview.prefsRevision !== expectedRevision
                    || JSON.stringify(preview.currentOrder) !== JSON.stringify(original) || JSON.stringify(preview.order) !== payload.order
                    || typeof preview.orderDigest !== 'string' || !/^[a-f0-9]{64}$/.test(preview.orderDigest) || !Array.isArray(preview.rows)
                    || preview.rows.some(row => typeof row?.orderChanged !== 'boolean')) throw stale();
                const changes = preview.rows.filter(row => row.orderChanged);
                const priority = new Map(original.map((ruleId, index) => [ruleId, index + 1]));
                const folders = deps.getFolderMap(type);
                const priorities = orderedRules.map((rule, index) => {
                    const previous = priority.get(rule.id);
                    if (previous === index + 1) return '';
                    return `<li>#${previous} → #${index + 1} · ${ui.escapeHtml(actionLabel(rule, folders))}</li>`;
                }).join('');
                const outcome = (row, winner) => {
                    const rank = priority.get(winner);
                    if (!row || !rank || !['assigned', 'blocked'].includes(row.result)) throw stale();
                    return `#${rank} · ${row.result === 'blocked' ? translate('legacy.surface.5b76f62e1ba0401f', 'Exclude') : row.folderName}`;
                };
                const impact = translate('settings.rules.order-impact', 'Priority $1 → $2 · $3 items change their first match.',
                    original.indexOf(id) + 1, order.indexOf(id) + 1, changes.length);
                const help = translate('settings.rules.order-help', 'Rule numbers refer to the current list. Saving changes priority only. Manual assignments stay intact.');
                const rows = changes.map(row => {
                    const before = outcome(row.previous, row.previous?.ruleId), after = outcome(row, row.matchedRule?.id);
                    return `<li><strong>${ui.escapeHtml(row.item)}</strong> · ${ui.escapeHtml(before)} → ${ui.escapeHtml(after)}</li>`;
                }).join('');
                orderModal = ui.openModal({
                    title, className: 'fv-rule-order-review', initialFocus: '[data-fv-ui-action="order-cancel"]',
                    content: `<strong>${ui.escapeHtml(impact)}</strong><ul>${priorities}</ul><p>${ui.escapeHtml(help)}</p>${rows ? `<ul>${rows}</ul>` : ''}`,
                    actions: ui.button({ action: 'order-cancel', label: translate('common.cancel', 'Cancel') })
                        + ui.button({ action: 'order-save', tone: 'primary', label: translate('settings.rules.save-order', 'Save order') })
                });
                if (!orderModal) return;
                for (const action of ['cancel', 'save']) {
                    orderModal.footer.querySelector(`[data-fv-ui-action="order-${action}"]`).addEventListener('click', () => orderModal.close(action));
                }
                if ((await orderModal.closed) !== 'save' || controller.signal.aborted || !deps.canReorder(type, title)) return;
                await deps.flushPreferences(type);
                if (controller.signal.aborted || !deps.canReorder(type, title)) return;
                assertCurrent();
                submitted = true;
                const saved = await deps.apiPostJson(endpoint, { action: 'save_order', ...payload,
                    expectedRevision, expectedRuleOrderDigest: preview.orderDigest });
                if (controller.signal.aborted) return;
                if (!saved?.ok || !Number.isSafeInteger(saved.metadata?.prefsRevision) || saved.metadata.prefsRevision <= expectedRevision
                    || !Array.isArray(saved.prefs?.autoRules) || JSON.stringify(saved.prefs.autoRules.map(rule => rule.id)) !== payload.order) {
                    throw new Error(translate('legacy.surface.d23addee127033e3', 'Unable to refresh the current folder configuration.'));
                }
                clearMaintenance(type);
                return saved;
            } catch (error) {
                if (submitted && !controller.signal.aborted) {
                    try { await deps.reloadPreferences(type); } catch (_refreshError) { /* Preserve the original failure. */ }
                }
                if (!controller.signal.aborted) throw error;
            } finally {
                orderModal = null;
                reviewing = false;
            }
        };
        controller.signal.addEventListener('abort', () => {
            orderModal?.close('dispose');
            for (const { button, details } of checks.values()) { button.remove(); details.remove(); }
            checks.clear();
        });
        return { syncMaintenance, clearMaintenance, setMaintenance, reviewOrder };
    };
    return Object.freeze({ createApi });
}));
