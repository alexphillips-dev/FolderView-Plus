(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    root.FolderViewPlusDiagnosticsViewModel = factory();
    root.FolderViewPlusDiagnosticsViewModelModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const DEFAULT_STALE_AFTER_MS = 15*60*1000;
    const VALID_STATUSES = new Set(['healthy', 'info', 'warning', 'error']);
    const fallbackTranslate = (_key, fallback = '', ...params) => fallback.replace(/\$(\d+)/g,
        (token, index) => String(params[Number(index) - 1] ?? token));
    const trimText = (value) => String(value || '').trim();
    const asArray = (value) => Array.isArray(value) ? value : [];
    const textList = (value) => asArray(value).map(trimText).filter(Boolean);
    const normalizeStatus = (value, fallback = 'info') => {
        const normalized = trimText(value).toLowerCase();
        return VALID_STATUSES.has(normalized) ? normalized : fallback;
    };
    const normalizeCard = (card, checkedAtLabel = '', translate = fallbackTranslate) => {
        if (!card || typeof card !== 'object') return null;
        const key = trimText(card.key) || 'status';
        return Object.freeze({
            ...card,
            key,
            label: String(card.label || key).trim() || key,
            status: normalizeStatus(card.status),
            headline: String(card.headline || translate('diagnostics.cards.no-summary', 'No summary available.')).trim(),
            detail: trimText(card.detail),
            badgeLabel: trimText(card.badgeLabel),
            meta: trimText(card.meta),
            freshness: trimText(card.freshness) || (checkedAtLabel ? translate('diagnostics.cards.checked', 'Checked $1', checkedAtLabel) : ''),
            technicalDetails: Object.freeze(textList(card.technicalDetails)),
            actions: Object.freeze(
                asArray(card.actions)
                    .map((action) => {
                        const actionName = trimText(action?.action);
                        if (!/^[a-z][a-z0-9_]{0,63}$/.test(actionName)) return null;
                        return Object.freeze({
                            action: actionName,
                            ...(['docker', 'vm'].includes(action.type) ? { type: action.type } : {}),
                            label: String(action?.label || 'Run recommended repair').trim(),
                            reason: trimText(action?.reason)
                        });
                    })
                    .filter(Boolean)
            )
        });
    };
    const countByStatus = (cards, statuses) => cards.filter((card) => statuses.includes(card.status)).length;

    const buildThemeCard = (snapshot, { t: translate = fallbackTranslate, appliedMode = '', checkedAtLabel = '' } = {}) => {
        const warnings = textList(snapshot?.warnings);
        return {
            key: 'theme',
            label: translate('diagnostics.cards.theme', 'Theme'),
            status: warnings.length ? 'warning' : 'healthy',
            headline: warnings.length ? translate('diagnostics.cards.theme-warning', 'Theme compatibility needs attention.')
                : translate('diagnostics.cards.theme-healthy', 'Theme diagnostics look healthy.'),
            detail: appliedMode ? translate('diagnostics.cards.theme-mode', 'Effective mode: $1.', appliedMode)
                : translate('diagnostics.cards.theme-clear', 'Theme compatibility checks did not report any warnings.'),
            count: warnings.length,
            freshness: translate('diagnostics.cards.checked', 'Checked $1', checkedAtLabel),
            technicalDetails: [...warnings, ...textList(snapshot?.adjustments)]
        };
    };

    const localizeSummaryCard = (card, diagnostics, translate) => {
        const typeData = diagnostics?.types?.[card.key];
        const count = Math.max(0, Number(card.count || typeData?.integrityChecks?.issuesCount || 0));
        const review = () => translate('diagnostics.cards.review-details', 'Review the findings in Technical details.');
        let localized = {};
        if (['docker', 'vm'].includes(card.key)) {
            localized = {
                label: card.key === 'docker' ? translate('diagnostics.cards.docker', 'Docker configuration') : translate('diagnostics.cards.vm', 'VM configuration'),
                headline: typeData?.configurationAvailable === false
                    ? translate('diagnostics.cards.configuration-unavailable', 'Unable to refresh the current folder configuration.')
                    : (count > 0 ? translate('diagnostics.cards.issue-count', 'Issues requiring attention: $1', count)
                        : translate('diagnostics.cards.no-issues', 'No issues detected.')),
                detail: count > 0 ? review() : (typeData ? translate('diagnostics.cards.config-counts', 'Folders: $1. Rules: $2. Backups: $3.',
                    typeData.folderCount || 0, typeData.ruleCount || 0, typeData.backupCount || 0) : card.detail)
            };
        } else if (card.key === 'backup_readiness') {
            const describe = (type) => {
                const entry = card.states?.[type] || {};
                if (entry.state === 'ready') return entry.unchanged === true ? translate('diagnostics.cards.backup-unchanged', 'Last check found no changes. Backup age: $1 h.', Math.max(0, Number(entry.ageHours || 0))) : translate('diagnostics.cards.backup-last-hours', 'Last backup: $1 h ago', Math.max(0, Number(entry.ageHours || 0)));
                if (entry.state === 'missing') return translate('diagnostics.cards.backup-missing', 'No backup found');
                if (entry.state === 'invalid') return translate('diagnostics.cards.backup-invalid', 'Latest backup needs review');
                if (entry.state === 'overdue') return translate('diagnostics.cards.backup-overdue', 'Scheduled backup is overdue');
                if (entry.state === 'unknown') return translate('diagnostics.cards.backup-unknown', 'Backup coverage could not be verified.');
                return translate('diagnostics.cards.backup-empty', 'No folders to back up');
            };
            localized = {
                label: translate('diagnostics.cards.backup-readiness', 'Backup readiness'),
                headline: card.status === 'warning' ? translate('diagnostics.cards.backup-warning', 'Backups need attention.')
                    : (card.status === 'healthy' ? translate('diagnostics.cards.backup-healthy', 'Backup snapshots are available.')
                        : (Object.values(card.states || {}).some((entry) => entry.state === 'unknown')
                            ? translate('diagnostics.cards.backup-unknown', 'Backup coverage could not be verified.')
                            : translate('diagnostics.cards.backup-none', 'No folders to back up.'))),
                detail: `Docker: ${describe('docker')} · VMs: ${describe('vm')}`
            };
        } else if (card.key === 'runtime_connectivity') {
            const describe = (type) => {
                const state = card.states?.[type];
                if (state === 'ready') return translate('diagnostics.cards.runtime-ready', 'Connected');
                if (state === 'disabled') return translate('diagnostics.cards.runtime-disabled', 'Disabled in Unraid');
                if (state === 'unavailable') return translate('diagnostics.cards.runtime-unavailable', 'Connection failed');
                return translate('diagnostics.cards.runtime-unknown', 'Not checked');
            };
            localized = {
                label: translate('diagnostics.cards.runtime-connectivity', 'Live runtime connectivity'),
                headline: card.status === 'warning' ? translate('diagnostics.cards.runtime-warning', 'A runtime is unavailable.')
                    : (card.status === 'healthy' ? translate('diagnostics.cards.runtime-healthy', 'Runtime connection succeeded.')
                        : translate('diagnostics.cards.runtime-info', 'Review Docker and VM runtime status.')),
                detail: `Docker: ${describe('docker')} · VMs: ${describe('vm')}`
            };
        } else if (card.key === 'storage') {
            localized = {
                label: translate('diagnostics.cards.storage', 'Storage and paths'),
                headline: card.status === 'healthy' ? translate('diagnostics.cards.paths-healthy', 'Paths look healthy.')
                    : translate('diagnostics.cards.paths-issues', 'Storage or permission issues: $1', count),
                detail: card.status !== 'healthy' ? review() : (diagnostics?.runtimeIntegrity?.status === 'healthy'
                    ? translate('diagnostics.cards.storage-verified', 'Folder maps, preferences, backups, and installed runtime files passed integrity checks.')
                    : translate('diagnostics.cards.storage-readable', 'Folder maps, preferences, and backups are readable and writable.'))
            };
        } else if (card.key === 'custom_icons') {
            localized = {
                label: translate('diagnostics.cards.icons', 'Custom icons'),
                headline: card.status === 'info' ? translate('diagnostics.cards.icons-unverified', 'Icon references could not be verified.')
                    : (card.status === 'error' ? translate('diagnostics.cards.icons-issues', 'Custom icon storage issues: $1', count)
                        : (card.status === 'warning' ? translate('diagnostics.cards.icons-unused', 'Unused custom icons: $1', count)
                            : translate('diagnostics.cards.icons-healthy', 'Custom icon storage looks healthy.'))),
                detail: card.status === 'error' ? review() : (card.status === 'warning'
                    ? translate('diagnostics.cards.icons-cleanup', 'Unused custom icons can be cleaned up later if needed.')
                    : translate('diagnostics.cards.icons-count', 'Icon files tracked: $1', diagnostics?.customIcons?.fileCount || 0))
            };
        } else if (card.key === 'update') {
            const update = diagnostics?.update || {};
            const available = update.updateAvailable === true;
            const unknown = translate('diagnostics.value.unknown', 'Unknown');
            localized = {
                label: translate('diagnostics.cards.update', 'Update check'),
                updateAvailable: available,
                headline: update.ok === false ? translate('diagnostics.cards.update-failed', 'Update check failed.')
                    : (available ? translate('diagnostics.cards.update-available', 'Update available: $1', update.remoteVersion || unknown)
                        : translate('diagnostics.cards.update-current', 'Plugin is up to date.')),
                detail: update.ok === false ? review() : (available
                    ? translate('diagnostics.cards.update-versions', 'Current version: $1. Available version: $2.', update.currentVersion || unknown, update.remoteVersion || unknown)
                    : translate('diagnostics.cards.update-version', 'Current version: $1.', update.currentVersion || diagnostics?.pluginVersion || unknown))
            };
        }
        // Keep source evidence in technical details; only display text is localized.
        const orphanCount = Number(typeData?.integrityChecks?.orphanedMembers?.count || 0);
        const retainEvidence = Object.keys(localized).length > 0 && card.status !== 'healthy' && card.detail
            && (card.key === 'storage' || (card.key === 'custom_icons' && card.status === 'error')
                || (card.key === 'update' && diagnostics?.update?.ok === false)
                || (typeData && count > orphanCount));
        return { ...card, ...localized, technicalDetails: [
            ...(retainEvidence ? [card.detail] : []),
            ...asArray(card.technicalDetails)
        ] };
    };

    const decorateIntegrityCard = (card, diagnostics, translate) => {
        card = localizeSummaryCard(card, diagnostics, translate);
        const typeData = diagnostics?.types?.[card.key];
        const orphans = typeData?.integrityChecks?.orphanedMembers;
        const rows = asArray(orphans?.folders);
        const missingCount = Math.max(0, Number(orphans?.count || 0));
        const issueCount = Math.max(missingCount, Number(typeData?.integrityChecks?.issuesCount || 0));
        const orphanDetails = rows.map((row, index) => {
            const full = diagnostics.privacyMode === 'full';
            const folderName = full ? typeData?.stateSnapshot?.folders?.[row.folderId]?.folderName : '';
            const folderLabel = folderName || translate('diagnostics.orphans.folder', 'Folder $1', index + 1);
            const count = Math.max(0, Number(row.count || 0));
            const items = full ? asArray(row.items).map(String) : [];
            const detail = translate('diagnostics.orphans.folder-count', '$1: $2 missing references.', folderLabel, count);
            if (!full) return `${detail} ${translate('diagnostics.orphans.hidden', 'Names are hidden in this sanitized snapshot. Run a health check to view affected items on this page.')}`;
            const remaining = Math.max(0, count - items.length);
            return [
                detail,
                items.length ? translate('diagnostics.orphans.members', 'Missing items: $1', items.join(', ')) : '',
                remaining ? translate('diagnostics.orphans.more', '$1 more references are not listed.', remaining) : ''
            ].filter(Boolean).join(' ');
        });
        return {
            ...card,
            ...(card.key === 'docker' ? { label: translate('diagnostics.cards.docker', 'Docker configuration') } : {}),
            ...(card.key === 'vm' ? { label: translate('diagnostics.cards.vm', 'VM configuration') } : {}),
            ...(missingCount > 0 ? {
                orphanDetails: true,
                headline: translate('diagnostics.cards.issue-count', 'Issues requiring attention: $1', issueCount),
                detail: translate('diagnostics.orphans.count', 'Missing references: $1', missingCount)
                    + '. ' + translate('diagnostics.orphans.folders', 'Affected folders: $1. Review the saved references below.', rows.length)
            } : {}),
            technicalDetails: Array.from(new Set([
                ...orphanDetails,
                ...asArray(card.technicalDetails)
            ]))
        };
    };

    const derivePriorityFindings = (coreCards, advisoryCards) => (
        [...coreCards, ...advisoryCards]
            .filter((card) => ['error', 'warning'].includes(card.status))
            .sort((left, right) => {
                const rank = { error: 0, warning: 1 };
                return rank[left.status] - rank[right.status];
            })
            .map((card) => Object.freeze({
                key: card.key,
                status: card.status,
                label: card.label,
                headline: card.headline,
                detail: card.detail
            }))
    );

    const deriveUpdateLabel = (coreCards, translate) => {
        const update = coreCards.find((card) => card.key === 'update');
        if (!update) return translate('diagnostics.state.not-checked', 'Not checked');
        if (update.status === 'healthy') return translate('diagnostics.update.current', 'Up to date');
        if (update.updateAvailable === true || (typeof update.updateAvailable !== 'boolean' && /available/i.test(update.headline))) {
            return translate('diagnostics.update.available', 'Update available');
        }
        return translate('diagnostics.update.follow-up', 'Check needs follow-up');
    };

    const buildOverallStatus = (status, label, headline, detail) => Object.freeze({ status, label, headline, detail });

    const deriveOverall = (coreCards, advisoryCards, translate) => {
        if (countByStatus(coreCards, ['error']) > 0) {
            return buildOverallStatus('error',
                translate('diagnostics.cards.needs-attention', 'Needs attention'),
                translate('diagnostics.overall.error', 'Core plugin health needs attention.'),
                translate('diagnostics.overall.error-detail', 'Review the priority findings and affected system checks below.'));
        }
        if (countByStatus(coreCards, ['warning']) > 0) {
            return buildOverallStatus('warning',
                translate('diagnostics.status.follow-up', 'Follow up'),
                translate('diagnostics.overall.warning', 'Core plugin health needs follow-up.'),
                translate('diagnostics.overall.warning-detail', 'The plugin is running, but one or more core checks need review.'));
        }
        if (countByStatus(advisoryCards, ['error', 'warning']) > 0) {
            return buildOverallStatus('warning',
                translate('diagnostics.status.advisories', 'Healthy with advisories'),
                translate('diagnostics.overall.advisories', 'Core plugin health is good.'),
                translate('diagnostics.overall.advisories-detail', 'An advisory needs follow-up, but core operation is healthy.'));
        }
        if (countByStatus(coreCards, ['info']) > 0) {
            return buildOverallStatus('info',
                translate('diagnostics.status.notice', 'Notice'),
                translate('diagnostics.overall.informational', 'Some results are informational.'),
                translate('diagnostics.overall.informational-detail', 'Review the cards below for empty folders, disabled services, or unavailable runtime data.'));
        }
        return buildOverallStatus('healthy',
            translate('diagnostics.status.healthy', 'Healthy'),
            translate('diagnostics.overall.healthy', 'All systems operational.'),
            translate('diagnostics.overall.healthy-detail', 'No actionable configuration, storage, update, icon, or theme issue was detected.'));
    };

    const buildDiagnosticsViewModel = (input = {}) => {
        const translate = typeof input.t === 'function' ? input.t : fallbackTranslate;
        const checkedAt = trimText(input.checkedAt);
        const checkedAtMs = Date.parse(checkedAt);
        const now = Number.isFinite(Number(input.now)) ? Number(input.now) : Date.now();
        const staleAfterMs = Number.isFinite(Number(input.staleAfterMs))
            ? Math.max(0, Number(input.staleAfterMs))
            : DEFAULT_STALE_AFTER_MS;
        const isRunning = input.running === true;
        const checkedAtLabel = trimText(input.checkedAtLabel);
        const normalizeCards = (cards) => Object.freeze(asArray(cards)
            .map((card) => normalizeCard(card, checkedAtLabel, translate)).filter(Boolean));
        const coreCards = normalizeCards(input.coreCards);
        const hasResults = input.hasResults === true && coreCards.length > 0;
        const advisoryCards = normalizeCards(input.advisoryCards);
        const additionalCards = normalizeCards(input.additionalCards);
        const errorMessage = trimText(input.errorMessage);
        const isStale = hasResults
            && Number.isFinite(checkedAtMs)
            && staleAfterMs > 0
            && now - checkedAtMs >= staleAfterMs;

        const unknown = () => translate('diagnostics.value.unknown', 'Unknown');
        const notChecked = () => translate('diagnostics.state.not-checked', 'Not checked');
        const overall = isRunning ? buildOverallStatus('info', notChecked(),
            translate('diagnostics.state.running-title', 'Health check in progress'),
            translate('diagnostics.state.running-detail', 'The latest complete results will remain visible while checks refresh.'))
            : hasResults && !errorMessage ? deriveOverall(coreCards, advisoryCards, translate) : buildOverallStatus(
            errorMessage ? 'error' : 'unchecked',
            errorMessage ? translate('diagnostics.status.failed', 'Check failed') : notChecked(),
            errorMessage ? translate('diagnostics.overall.failed', 'Health check could not finish.')
                : translate('diagnostics.summary.empty-title', 'Run health check to inspect the plugin state.'),
            errorMessage || translate('diagnostics.summary.empty-description', 'Docker, VM, storage, custom icons, updates, and theme will be checked together.'));
        return Object.freeze({
            state: isRunning ? 'running' : (errorMessage ? 'error' : (hasResults ? 'results' : 'unchecked')),
            running: isRunning,
            errorMessage,
            stale: isStale,
            staleAfterMs,
            overall,
            metrics: Object.freeze({
                coreHealthy: hasResults ? countByStatus(coreCards, ['healthy']) : 0,
                coreTotal: hasResults ? coreCards.length : 0,
                optionalCount: hasResults ? countByStatus(additionalCards, ['info']) : 0,
                checkedAtLabel: hasResults ? checkedAtLabel || unknown() : notChecked(),
                pluginVersion: String(input.pluginVersion || unknown()),
                updateLabel: hasResults ? deriveUpdateLabel(coreCards, translate) : notChecked()
            }),
            findings: Object.freeze(hasResults ? derivePriorityFindings(coreCards, advisoryCards) : []),
            coreCards,
            advisoryCards,
            additionalCards
        });
    };

    return Object.freeze({
        DEFAULT_STALE_AFTER_MS,
        normalizeStatus,
        normalizeCard,
        buildDiagnosticsViewModel,
        buildThemeCard,
        decorateIntegrityCard
    });
}));
