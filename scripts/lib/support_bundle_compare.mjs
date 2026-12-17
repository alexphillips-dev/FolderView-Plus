const BUNDLE_TYPE = 'FolderViewPlusSupportBundle';
const RELEASE_VERSION = /^20\d{2}\.(?:0[1-9]|1[0-2])\.(?:0[1-9]|[12]\d|3[01])\.\d{2}$/;
const UNRAID_VERSION = /^\d{1,2}\.\d{1,2}\.\d{1,2}(?:-(?:beta|rc)\.?\d{1,3})?$/;
const PHP_VERSION = /^\d{1,2}\.\d{1,2}\.\d{1,3}$/;
const DASHBOARD_LAYOUTS = ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed'];
const HEALTH_STATUSES = ['healthy', 'degraded', 'info', 'warning', 'error', 'unavailable', 'unknown'];
const CAPTURE_STATUSES = ['captured', 'empty', 'missing', 'pending', 'stale', 'unavailable', 'truncated', 'version-mismatch'];
const RELOAD_SOURCES = [
    'initial-bootstrap', 'manual-host-refresh', 'plugin-config-revision', 'plugin-action-followup',
    'unraid-native-busy-poll', 'host-dialog-callback', 'unknown-host-caller'
];
const AUTOSTART_OPERATIONS = ['enable-folder', 'disable-folder', 'enable-container', 'disable-container', 'cleanup', 'order-sync'];
const AUTOSTART_OUTCOMES = [
    'verified', 'transaction-write-verified', 'no-change', 'rejected', 'unavailable', 'busy',
    'conflict', 'write-failed', 'unmanaged', 'queued'
];
const AUTOSTART_COUNTS = ['requestedCount', 'affectedCount', 'beforeEntryCount', 'afterEntryCount'];
const INCIDENT_OPERATIONS = [
    ...AUTOSTART_OPERATIONS, 'request', 'docker-startup-request', 'folder-action-request', 'folder-batch-request',
    'preferences-request', 'environment-request', 'docker-lifecycle-refresh', 'autostart-ui-verification',
    'folder_create', 'folder_update', 'folder_delete',
    'folder_batch_mutation', 'folder_batch_assignment', 'folder_settings_apply', 'runtime_bulk_action', 'prefs_update',
    'environment_import', 'environment_export', 'folderview3_preview', 'folderview3_migration', 'backup_create',
    'backup_restore', 'rollback_create', 'rollback_restore'
];

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined;

const projectBundle = (bundle) => {
    const output = new Map();
    // Prefixes and field names are declared here, so labels and paths from an input never become report keys.
    const add = (prefix, { numbers = [], flags = [], lists = [], labels = {} }) => {
        const record = prefix.split('.').reduce(own, bundle);
        for (const key of numbers) {
            const value = own(record, key);
            if (value === null || (Number.isFinite(value) && value >= 0)) output.set(`${prefix}.${key}`, value);
        }
        for (const key of flags) {
            const value = own(record, key);
            if (typeof value === 'boolean') output.set(`${prefix}.${key}`, value);
        }
        for (const key of lists) {
            const value = own(record, key);
            if (Array.isArray(value)) output.set(`${prefix}.${key}[]#count`, value.length);
        }
        for (const [key, allowed] of Object.entries(labels)) {
            const value = own(record, key);
            if (value === null || (typeof value === 'string' && (
                Array.isArray(allowed) ? allowed.includes(value) : allowed.test(value)
            ))) output.set(`${prefix}.${key}`, value);
        }
    };

    add('bundleMeta', {
        numbers: ['bundleVersion', 'schemaVersion', 'redactionPolicyVersion'],
        labels: { pluginVersion: RELEASE_VERSION, channel: ['dev', 'main'] }
    });
    add('system', { labels: { unraidVersion: UNRAID_VERSION, phpVersion: PHP_VERSION } });
    add('system.runtimeIntegrity', {
        labels: { status: [...HEALTH_STATUSES, 'verified', 'modified', 'missing', 'unexpected'] },
        numbers: ['checkedCount', 'expectedCount', 'missingCount', 'modifiedCount', 'unexpectedCount', 'modeChangedCount'],
        lists: ['findings']
    });
    add('pluginState', { numbers: ['folderCount'] });
    add('healthAndHistory.summary', {
        labels: { status: HEALTH_STATUSES }, numbers: ['errorCount', 'warningCount', 'totalIssues']
    });
    add('healthAndHistory.recentMutations', { numbers: ['retained', 'returned'], lists: ['events'] });
    add('healthAndHistory', { lists: ['recentActions', 'recentTimeline'] });
    for (const domain of ['layoutRendering', 'configurationIntegrity', 'runtimeRequests', 'storage', 'customIcons', 'theme', 'localization', 'update']) {
        add(`healthAndHistory.diagnosticDomains.domains.${domain}`, {
            labels: { status: HEALTH_STATUSES }, numbers: ['issueCount', 'evidenceCount']
        });
    }
    add('redactionManifest', {
        numbers: ['hashedCount'], lists: ['hashedFields', 'maskedFields', 'omittedFields', 'truncatedFields']
    });
    for (const check of ['privacySelfCheck', 'serverPrivacySelfCheck', 'browserPrivacySelfCheck']) {
        add(`redactionManifest.${check}`, {
            labels: { status: ['passed', 'redacted', 'failed', 'not-applicable'] }, numbers: ['violationCount']
        });
    }

    add('runtimeState.docker.autostart', {
        numbers: ['entryCount'], lists: ['recentOperations'],
        labels: { state: ['ready', 'empty', 'missing', 'unreadable'], historyStatus: ['captured', 'empty', 'unavailable'] }
    });
    add('runtimeState.docker.autostart.recentOperations.0', {
        numbers: AUTOSTART_COUNTS, labels: { operation: AUTOSTART_OPERATIONS, outcome: AUTOSTART_OUTCOMES }
    });
    for (const type of ['docker', 'vm']) {
        add(`pluginState.${type}.counts`, { numbers: ['folders', 'rules', 'manualOrder', 'pinnedFolders', 'templates', 'backups'] });
        add(`pluginState.${type}.configurationMetadata`, { numbers: ['folderRevision', 'prefsRevision', 'externalChangeCount'] });
        add(`pluginState.${type}.prefs`, {
            numbers: ['runtimePrefsSchema', 'liveRefreshSeconds', 'lazyPreviewThreshold'],
            flags: ['liveRefreshEnabled', 'performanceMode', 'lazyPreviewEnabled', 'hideEmptyFolders'],
            labels: { settingsMode: ['basic', 'advanced'], performanceProfile: ['standard', 'adaptive', 'maximum'] }
        });
        add(`pluginState.${type}.prefs.dashboard`, { labels: { layout: DASHBOARD_LAYOUTS }, flags: ['expandToggle', 'greyscale', 'folderLabel'] });
        add(`runtimeState.${type}`, {
            labels: { status: HEALTH_STATUSES }, numbers: ['renderedWidth'], flags: ['runtimeSnapshotAvailable']
        });
        add(`runtimeState.${type}.entitySummary`, { numbers: ['total', 'assigned', 'unassigned'] });
        add(`runtimeState.${type}.entitySummary.states`, { numbers: ['started', 'paused', 'stopped'] });
        add(`runtimeState.${type}.folderHierarchySummary`, { numbers: ['rootFolderCount', 'nestedFolderCount', 'maxDepth'], lists: ['folders'] });
        add(`runtimeState.${type}.entityDetails`, { numbers: ['total', 'maxEntries'], flags: ['truncated'], lists: ['entries'] });
        add(`runtimeState.${type}.updateStateSummary`, { numbers: ['available', 'upToDate', 'unknown', 'total'] });
        add(`runtimeState.${type}.preflight`, { flags: ['foldersExists', 'prefsExists'] });

        const dashboard = `uiTelemetry.dashboardVisual.${type}`;
        add(dashboard, {
            numbers: ['historyCount'], flags: ['available', 'capturedOnTouchCapableDevice'],
            labels: { freshness: ['fresh', 'stale', 'version-mismatch', 'unavailable'], capturedViewportClass: ['phone-size', 'tablet-size', 'desktop-size'] }
        });
        add(`${dashboard}.captureQuality`, { labels: { status: ['ready', 'missing', 'attention', 'error'] } });
        add(`${dashboard}.latest.verdict`, { labels: { status: HEALTH_STATUSES }, lists: ['codes'] });
        add(`${dashboard}.latest.layout`, { labels: { preference: DASHBOARD_LAYOUTS } });
        add(`${dashboard}.latest.layout.widget`, { numbers: ['borderBoxWidthPx', 'contentWidthPx', 'clientWidthPx', 'scrollWidthPx'] });
        for (const grid of ['folderGrid', 'memberGrid']) {
            add(`${dashboard}.latest.layout.${grid}`, { numbers: ['expectedColumns', 'appliedColumns', 'renderedColumns'] });
        }
        add(`${dashboard}.latest.content`, { numbers: ['folderCount', 'expandedFolderCount', 'visibleMemberCount'] });
        add(`${dashboard}.latest.overflow.labels`, { numbers: ['totalOverflowCount', 'unexpectedClipCount'] });
    }

    add('uiTelemetry.requestActivity', { numbers: ['count', 'requests', 'successes', 'failures', 'retries'] });
    const activity = 'uiTelemetry.requestActivity.';
    if (output.has(activity + 'requests')) {
        if (!output.has(activity + 'count')) output.set(activity + 'count', output.get(activity + 'requests'));
        output.delete(activity + 'requests');
    }
    add('uiTelemetry.requestErrors', { numbers: ['count'] });
    add('uiTelemetry.browserConsoleErrors', { numbers: ['count', 'currentSessionCount'] });
    add('uiTelemetry.browserCapabilities.viewport', { numbers: ['width', 'height', 'devicePixelRatio'] });
    add('uiTelemetry.loadedAssets', { numbers: ['count'] });
    const refresh = 'uiTelemetry.dockerDiagnostics.refreshDiagnostics';
    add(refresh, { numbers: ['completedSessionCount'], flags: ['available', 'storageTrimmed'], lists: ['completedSessions'] });
    add(`${refresh}.verdict`, {
        numbers: ['fullReloads', 'renders'], labels: { status: ['healthy', 'suspected', 'confirmed'], source: RELOAD_SOURCES }
    });
    add(`${refresh}.verdict.cadence`, { numbers: ['sampleCount', 'averageMs', 'minimumMs', 'maximumMs'] });
    add(`${refresh}.totals`, { numbers: ['loadlist', 'listview', 'renders', 'requests', 'busyPasses', 'foldersRestored'] });
    add(`${refresh}.reloadSources`, { numbers: RELOAD_SOURCES });
    add(`${refresh}.apiMismatch`, {
        numbers: ['observedCount', 'providerOnlyCount', 'runtimeOnlyCount'], flags: ['hostReloadRequested'],
        labels: { policy: ['native-structure-authoritative'] }
    });
    add(`${refresh}.nativeBusy`, {
        numbers: ['cycleCount', 'passCount', 'durationMs'], flags: ['cleared', 'foldersRestored', 'active']
    });
    add(`${refresh}.currentSession`, { numbers: ['durationMs', 'lastFolderCount'] });
    for (const name of ['docker', 'vm', 'dashboard', 'settings', 'folderEditor']) {
        const surface = `uiTelemetry.runtimePerformance.surfaces.${name}`;
        add(surface, { flags: ['available'] });
        add(`${surface}.workload.mutations`, { numbers: ['records', 'callbacks'] });
        add(`${surface}.workload.resources`, { numbers: ['transferBytes', 'encodedBytes', 'decodedBytes', 'count'] });
    }

    add('incidentSummary', {
        labels: { status: HEALTH_STATUSES, pluginVersion: RELEASE_VERSION, channel: ['dev', 'main'] },
        numbers: ['errorCount', 'warningCount', 'totalIssues']
    });
    add('incidentSummary.latestOperation', {
        numbers: AUTOSTART_COUNTS,
        labels: {
            source: ['autostart', 'server', 'browser'], surface: ['docker', 'vm', 'dashboard', 'settings'], operation: INCIDENT_OPERATIONS,
            outcome: [...AUTOSTART_OUTCOMES, 'ok', 'warn', 'warning', 'error', 'skipped', 'unknown', 'aborted',
                'confirmed', 'mismatch', 'unsettled', 'failed']
        }
    });
    add('incidentTimeline', { numbers: ['retainedCount', 'omittedCount'], lists: ['events'] });
    for (const capture of ['server', 'browser', 'autostartHistory', 'timeline', 'dashboardDocker', 'dashboardVm',
        'browserRequests', 'dockerBulkTrace', 'dockerRequestTrace']) {
        add(`captureStatus.${capture}`, { labels: { status: CAPTURE_STATUSES }, numbers: ['omittedCount'] });
    }
    return output;
};

const assertSanitizedBundle = (bundle, label) => {
    if (!isRecord(bundle)) {
        throw new Error(`${label} is not a support-bundle object.`);
    }
    const { bundleMeta, redactionManifest } = bundle;
    if (!isRecord(redactionManifest)) {
        throw new Error(`${label} does not include a redaction manifest.`);
    }
    const modes = [bundleMeta?.privacyMode, redactionManifest.mode].filter((mode) => mode !== undefined);
    if (modes.length === 0 || modes.some((mode) => typeof mode !== 'string' || mode.toLowerCase() !== 'sanitized')) {
        throw new Error(`${label} is not a sanitized support bundle.`);
    }
    // Sparse historical v2 files may omit the version or type. New exports carry both explicitly.
    const version = bundleMeta?.bundleVersion === undefined ? 2 : bundleMeta.bundleVersion;
    if (version !== 2 && version !== 3) throw new Error(`${label} uses an unsupported support-bundle version.`);
    if (bundleMeta?.bundleType !== undefined && bundleMeta.bundleType !== BUNDLE_TYPE) {
        throw new Error(`${label} has an unexpected support-bundle type.`);
    }
    if (bundleMeta?.previewOnly === true || redactionManifest.previewOnly === true) {
        throw new Error(`${label} is a preview. Compare downloaded support bundles.`);
    }
    if (version === 2) return;
    const v3Sections = ['system', 'pluginState', 'runtimeState', 'healthAndHistory', 'uiTelemetry', 'incidentSummary', 'incidentTimeline', 'captureStatus'];
    if (bundleMeta.bundleType !== BUNDLE_TYPE || modes.length !== 2
        || v3Sections.some((key) => !isRecord(own(bundle, key))) || !Array.isArray(bundle.incidentTimeline.events)) {
        throw new Error(`${label} has an incomplete v3 support-bundle envelope.`);
    }
    // A stale Settings tab can append v2 telemetry to a v3 server export without finalizing it.
    if (Object.keys(bundle.uiTelemetry).length === 0) return;
    const { browserPrivacySelfCheck, privacySelfCheck } = redactionManifest;
    if (bundle.captureStatus.browser?.status !== 'captured'
        || browserPrivacySelfCheck?.scope !== 'uiTelemetry' || browserPrivacySelfCheck.status !== 'passed'
        || browserPrivacySelfCheck.violationCount !== 0 || privacySelfCheck?.scope !== 'bundle'
        || privacySelfCheck.status !== 'passed' || privacySelfCheck.violationCount !== 0
        || privacySelfCheck.browserStatus !== 'captured') {
        throw new Error(`${label} contains browser telemetry without v3 privacy validation. Reload Settings and download a new bundle.`);
    }
};

export const compareSanitizedSupportBundles = (left, right) => {
    assertSanitizedBundle(left, 'Left input');
    assertSanitizedBundle(right, 'Right input');
    const leftValues = projectBundle(left);
    const rightValues = projectBundle(right);
    const paths = [...new Set([...leftValues.keys(), ...rightValues.keys()])].sort();
    const differences = [];
    for (const path of paths) {
        const leftValue = leftValues.has(path) ? leftValues.get(path) : '(missing)';
        const rightValue = rightValues.has(path) ? rightValues.get(path) : '(missing)';
        if (JSON.stringify(leftValue) === JSON.stringify(rightValue)) continue;
        differences.push({ path, left: leftValue, right: rightValue });
    }
    return {
        schemaVersion: 1,
        comparedFieldCount: paths.length,
        differenceCount: differences.length,
        differences
    };
};

const escapeCell = (value) => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');

export const renderSupportBundleComparisonMarkdown = (report) => {
    const lines = [
        '# FolderView Plus Support Bundle Comparison',
        '',
        `Compared ${report.comparedFieldCount} privacy-safe fields; found ${report.differenceCount} difference(s).`,
        ''
    ];
    if (report.differences.length === 0) {
        lines.push('No differences were found in the compared troubleshooting fields.', '');
        return `${lines.join('\n')}\n`;
    }
    lines.push('| Field | Left | Right |', '| --- | --- | --- |');
    for (const row of report.differences) {
        lines.push(`| ${escapeCell(row.path)} | ${escapeCell(row.left)} | ${escapeCell(row.right)} |`);
    }
    lines.push('');
    return `${lines.join('\n')}\n`;
};
