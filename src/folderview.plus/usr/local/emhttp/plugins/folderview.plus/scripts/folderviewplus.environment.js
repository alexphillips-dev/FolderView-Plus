(function(root, factory) {
    if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.environment = factory();
}(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const exportSnapshot = async ({ apiGetJson, setRecoveryEnvironmentSummary, downloadFile, buildEnvironmentSnapshotFileName, toPrettyJson, showToastMessage, showError, translate }) => {
        try {
            const response = await apiGetJson('/plugins/folderview.plus/server/environment_snapshot.php', {
                data: { action: 'export' }
            });
            const snapshot = response?.snapshot;
            if (snapshot?.kind !== 'environment_snapshot' || snapshot.schemaVersion !== 1
                || !snapshot.types?.docker?.folders || !snapshot.types?.docker?.prefs
                || !snapshot.types?.vm?.folders || !snapshot.types?.vm?.prefs || !snapshot.themeWorkspace
                || !response.summary?.exportedAt || !response.summary?.pluginVersion) {
                throw new Error(translate('settings.environment.invalid-export', 'The server returned an incomplete environment snapshot. No download was created.'));
            }
            const summary = setRecoveryEnvironmentSummary(response.summary, 'export');
            downloadFile(buildEnvironmentSnapshotFileName(summary), toPrettyJson(snapshot));
            showToastMessage({
                title: translate("legacy.surface.eae1fdd133376e8b", 'Environment exported'),
                message: translate('settings.environment.download-started', 'Environment download started. Check your browser downloads for the saved file.'),
                level: 'success',
                durationMs: 3600
            });
            return summary;
        } catch (error) {
            showError(translate("common.repair.environment-export-failed-d84f08", "Environment export failed"), error);
            throw error;
        }
    };
    const sortModeLabel = (mode, translate) => ({
        created: translate('legacy.surface.c4e26b4afea2668e', 'Created order'),
        created_newest: translate('legacy.surface.daaf6edca8ef1238', 'Created newest first'),
        created_oldest: translate('legacy.surface.ec1e2dc8cbaccadb', 'Created oldest first'),
        updated_newest: translate('legacy.surface.23f60fbe0d3b927a', 'Last updated newest first'),
        manual: translate('legacy.surface.363493371020cd48', 'Manual order'),
        alpha: translate('legacy.surface.c0079cc49f26de66', 'Name (A-Z)'),
        name_desc: translate('legacy.surface.96338842c4d3a262', 'Name (Z-A)')
    })[mode || 'created'] || String(mode);
    const buildImportReview = (response, translate, escapeHtml) => {
        const { digest, review, summary } = response || {};
        const invalid = () => { throw new Error(translate('settings.operations.preview-unavailable', 'Unable to preview this action.')); };
        const count = value => Number.isSafeInteger(value) && value >= 0;
        const flag = value => typeof value === 'boolean';
        if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest) || !review || !summary) invalid();
        const labels = {
            added: translate('legacy.surface.6b02e0d363a4af1c', 'Added'),
            changed: translate('legacy.surface.2a6141e43be0c212', 'Changed'),
            removed: translate('legacy.surface.4118fb4fed0ecec9', 'Removed'),
            unchanged: translate('legacy.surface.88b6f7429ce74e85', 'Unchanged')
        };
        const missing = n => n === null
            ? translate('settings.environment.inventory-unavailable', 'Missing references could not be checked.')
            : translate('diagnostics.orphans.count', 'Missing references: $1', n);
        const title = translate('settings.environment.comparison', 'Current setup → imported setup');
        const headings = {
            docker: translate('legacy.surface.f4185ed93100719d', 'Docker folders'),
            vm: translate('legacy.surface.50a1502d1a6beddb', 'VM folders')
        };
        const fields = {
            name: translate('legacy.surface.dcd1d5223f73b3a9', 'Name'),
            parentId: translate('legacy.surface.158f5a01ef8cfb1e', 'Parent folder'),
            icon: translate('legacy.surface.a35abcd6dac9a2e5', 'Icon'),
            settings: translate('legacy.surface.74a883a037bc227f', 'Settings'),
            actions: translate('legacy.surface.ff8059dc6752afdd', 'Actions'),
            containers: translate('legacy.surface.1044a4c056d0d685', 'Members'),
            other: translate('legacy.surface.d47d7cb0e4f8fd2b', 'More')
        };
        const text = [title], html = [`<strong>${escapeHtml(title)}</strong>`];
        const section = (heading, lines, details = []) => {
            text.push([heading, ...lines].join('\n'));
            const fold = details.length
                ? `<details><summary>${escapeHtml(translate('legacy.surface.45989de49fb7f66d', 'Details'))}</summary>${details.map(escapeHtml).join('<br>')}</details>` : '';
            html.push(`<div class="fv-recovery-callout"><strong>${escapeHtml(heading)}</strong><br>${lines.map(escapeHtml).join('<br>')}${fold}</div>`);
        };
        for (const [type, label] of Object.entries(headings)) {
            const item = review[type];
            if (!item || ![item.current, item.incoming, item.added, item.removed, item.changed, item.unchanged,
                item.changedPreferences, item.currentRules, item.incomingRules, item.detailCount].every(count)
                || ![item.rulesChanged, item.defaultsChanged, item.orderChanged, item.startOrderChanged].every(flag)
                || (item.missing !== null && !count(item.missing)) || !Array.isArray(item.details)
                || item.details.length !== Math.min(20, item.detailCount) || item.incoming !== summary[type]?.folderCount
                || item.current !== item.removed + item.changed + item.unchanged
                || item.incoming !== item.added + item.changed + item.unchanged) invalid();
            const details = item.details.map(row => {
                if (!row || ![row.ordinal, row.before, row.after, row.added, row.removed].every(count)
                    || !Array.isArray(row.fields) || row.fields.some(key => !Object.prototype.hasOwnProperty.call(fields, key))
                    || !Object.prototype.hasOwnProperty.call(labels, row.status) || (row.missing !== null && !count(row.missing))) invalid();
                return [
                    translate('diagnostics.orphans.folder', 'Folder $1', row.ordinal), labels[row.status],
                    row.fields.filter(key => key !== 'containers').map(key => fields[key]).join(', '),
                    `${fields.containers} ${row.before} → ${row.after} (+${row.added} / −${row.removed})`,
                    row.missing ? missing(row.missing) : ''
                ].filter(Boolean).join(' · ');
            });
            if (details.length < item.detailCount) details.push(translate('legacy.surface.df6f6c89e56b5772', 'Showing $1 of $2 folders.', details.length, item.detailCount));
            const changed = [
                item.defaultsChanged && translate('legacy.surface.49d13b9d958f69d0', 'Folder defaults'),
                item.orderChanged && translate('legacy.surface.540fc6ae338e8d28', 'Display order'),
                item.startOrderChanged && translate('settings.navigation.docker-start-order', 'Docker start order')
            ].filter(Boolean);
            section(`${label} ${item.current} → ${item.incoming}`, [
                Object.entries(labels).map(([key, name]) => `${name} ${item[key]}`).join(' · '),
                `${translate('legacy.surface.66962f72a0888373', 'Preferences')} (${labels.changed}) ${item.changedPreferences} · ${translate('settings.navigation.rules', 'Rules')} ${item.currentRules} → ${item.incomingRules}${item.rulesChanged ? ' (' + labels.changed + ')' : ''}`,
                ...(changed.length ? [`${labels.changed} · ${changed.join(', ')}`] : []), missing(item.missing)
            ], details);
        }
        const themes = review.themeWorkspace;
        if (!themes || ![themes.current, themes.incoming].every(count) || themes.incoming !== summary.themeWorkspace?.managedThemeCount
            || ![themes.changed, themes.activeChanged, themes.profilesChanged].every(flag)) invalid();
        section(`${translate('settings.theme.managed-themes', 'Managed themes')} ${themes.current} → ${themes.incoming}`, [
            [themes.changed ? labels.changed : labels.unchanged,
                themes.activeChanged && translate('settings.theme.active-theme', 'Active theme'),
                themes.profilesChanged && translate('legacy.surface.d696a35bdd1883da', 'Profile')].filter(Boolean).join(' · ')
        ]);
        return { html: html.join(''), text: text.join('\n\n'), digest };
    };
    return Object.freeze({ exportSnapshot, sortModeLabel, buildImportReview });
}));
