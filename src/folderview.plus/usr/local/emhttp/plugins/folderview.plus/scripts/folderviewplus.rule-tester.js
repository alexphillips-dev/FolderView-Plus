(function(root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else (root.FolderViewPlusFoundationModules ||= {}).ruleTester = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';
    const render = (root, rows, rules, translate, describe) => {
        const element = (tag, text, className) => {
            const node = root.ownerDocument.createElement(tag);
            if (text != null) node.textContent = text;
            if (className) node.className = className;
            return node;
        };
        const empty = () => element('div', translate('settings.rules.empty-preview', 'No items to show.'), 'fv-rule-preview-empty');
        if (!rows.length) return root.replaceChildren(empty());
        const labels = {
            all: translate('settings.rules.all-items', 'All items'),
            changes: translate('settings.rules.changes', 'Changes'),
            new: translate('settings.rules.new', 'New'),
            move: translate('settings.rules.move', 'Move'),
            unchanged: translate('settings.rules.unchanged', 'Unchanged'),
            blocked: translate('settings.rules.blocked', 'Blocked'),
            conflict: translate('settings.rules.conflict', 'Conflict'),
            unmatched: translate('settings.rules.unmatched', 'Unmatched')
        };
        const sources = {
            manual: translate('settings.rules.manual', 'Manual assignment'),
            label: translate('settings.rules.folder-label', 'Folder label'),
            regex: translate('settings.rules.folder-pattern', 'Folder regex'),
            rule: translate('settings.rules.auto-rule', 'Automatic rule'),
            legacy: translate('settings.rules.legacy-owner', 'FolderView3 ownership')
        };
        const reasons = {
            winner: translate('settings.rules.winning', 'First match'),
            excluded: translate('settings.rules.excluded', 'Excluded by first match'),
            'lower-priority': translate('settings.rules.lower', 'Lower priority')
        };
        const why = translate('settings.rules.why', 'Why is this here?');
        const none = translate('settings.rules.no-folder', 'No folder');
        const names = owners => owners?.map(owner => owner.folderName).join(', ') || none;
        const explain = row => {
            const list = element('ul');
            const add = text => list.append(element('li', text));
            for (const owner of row.effectiveOwners || []) {
                const path = [...(owner.ancestors || []), owner].map(part => part.folderName).join(' › ');
                add(path + ' · ' + owner.sources.map(key => sources[key] || key).join(', '));
            }
            if (!row.effectiveOwners?.length) add(translate('settings.rules.no-live', 'No live folder membership.'));
            for (const match of row.matches || []) {
                const rule = rules[match.index];
                const parts = ['#' + (match.index + 1), reasons[match.reason]];
                if (rule && rule.id === match.ruleId) parts.push(describe(rule));
                if (match.folderName) parts.push(match.folderName);
                add(parts.join(' · '));
            }
            if (!row.matches?.length) add(row.matchedRule ? describe(row.matchedRule) : translate('settings.rules.none-matched', 'No enabled rule matched.'));
            return list;
        };
        const filter = element('select'), summary = element('label', translate('settings.rules.filter-results', 'Show results'), 'fv-rule-preview-summary');
        summary.append(filter);
        const table = element('div', null, 'fv-rule-preview-table');
        const counts = Object.fromEntries(Object.keys(labels).map(key => [key, 0]));
        const entries = rows.map(row => {
            const change = row.change || (row.result === 'assigned' ? (row.apply ? 'new' : 'unchanged') : row.result === 'blocked' ? 'blocked' : 'unmatched');
            const tags = ['all', change];
            if (row.apply) tags.push('changes');
            if (row.conflict) tags.push('conflict');
            tags.forEach(key => counts[key]++);
            const article = element('article', null, 'fv-rule-preview-row is-' + row.result);
            const badge = element('span', labels[change], 'fv-rule-preview-result');
            const destination = names(row.proposedOwners || (row.folderName ? [row] : []));
            const placement = element('span', names(row.currentOwners) + ' → ' + destination);
            const details = element('details'), prompt = element('summary', why);
            prompt.setAttribute('aria-label', why + ' ' + row.item);
            details.append(prompt);
            details.addEventListener('toggle', () => {
                if (details.open && !details.querySelector('ul')) details.append(explain(row));
            });
            article.append(badge, element('strong', row.item), placement, details);
            if (row.conflict) badge.append(' · ' + labels.conflict);
            table.append(article);
            return { article, tags };
        });
        for (const [key, label] of Object.entries(labels)) {
            const option = element('option', label + ' (' + counts[key] + ')');
            option.value = key;
            filter.append(option);
        }
        const noResults = empty();
        noResults.hidden = true;
        filter.addEventListener('change', () => {
            for (const { article, tags } of entries) article.hidden = !tags.includes(filter.value);
            noResults.hidden = counts[filter.value] > 0;
            table.scrollTop = 0;
        });
        const help = translate('settings.rules.preview-help', 'Current → proposed manual folders. Apply includes changes hidden by filters. Total changes: $1.', counts.changes);
        root.replaceChildren(summary, element('small', help), table, noResults);
    };
    return Object.freeze({ render });
}));
