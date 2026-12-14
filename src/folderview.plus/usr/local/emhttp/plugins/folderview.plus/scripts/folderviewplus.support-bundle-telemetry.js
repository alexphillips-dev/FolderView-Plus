(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(root, typeof require === 'function' ? require('./folderviewplus.theme-integration.js') : root?.FolderViewPlusFoundationModules?.themeIntegration);
        return;
    }
    root.FolderViewPlusSupportBundleTelemetry = factory(root, root.FolderViewPlusFoundationModules?.themeIntegration);
    root.FolderViewPlusSupportBundleTelemetryModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(root, themeIntegration) {
    const browserModule = root?.FolderViewPlusSupportBundleBrowser || null;
    const downloadDiagnosticsModule = root?.FolderViewPlusDownloadDiagnostics || null;
    const SUPPORT_BUNDLE_UI_ID_KEYS = Object.freeze(new Set([
        'id',
        'uuid',
        'containerId',
        'folderId',
        'launchId',
        'launchFolderId',
        'routeFolderId',
        'resolvedRouteId',
        'pageRequestedId',
        'pageResolvedId',
        'requestedId',
        'resolvedId',
        'queryId',
        'hashId',
        'seedId',
        'requestedRef',
        'requestedRefs',
        'effectiveFolderId',
        'navigationPrefillId',
        'bootstrapRouteId',
        'bootstrapEffectiveId',
        'incidentId',
        'traceId',
        'transactionId',
        'stateSignature'
    ]));

    const SUPPORT_BUNDLE_UI_NAME_KEYS = Object.freeze(new Set([
        'folderName',
        'containerName',
        'containerNames',
        'lastError',
        'title',
        'name'
    ]));

    const SUPPORT_BUNDLE_UI_SAFE_HOOK_NOTES = Object.freeze(new Set([
        'captured',
        'wrapped',
        'invoked',
        'update_container invoked'
    ]));

    const SUPPORT_BUNDLE_UI_URL_KEYS = Object.freeze(new Set([
        'currentPage',
        'currentUrl',
        'targetUrl',
        'pageUrl',
        'sourceUrl',
        'url',
        'href',
        'route'
    ]));

    const SUPPORT_BUNDLE_UI_DEBUG_TEXT_KEYS = Object.freeze(new Set([
        'debug',
        'message',
        'stack',
        'detail',
        'responseSnippet'
    ]));

    const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)';
    // Match complete private IPv4 tokens, never fragments of date-based versions.
    const PRIVATE_IPV4_PATTERN = new RegExp(
        `(^|[^\\w.])((?:10\\.${IPV4_OCTET}|172\\.(?:1[6-9]|2\\d|3[01])|192\\.168)(?:\\.${IPV4_OCTET}){2})(?!\\w|\\.\\d)`,
        'g'
    );
    const CLIENT_TRACE = /^fv-[a-z0-9]{6,12}-[a-f0-9]{1,8}$/;
    const RAW_CORRELATION = /\b(?:fv|tx)-(?:[a-z0-9]{6,12}-[a-f0-9]{1,8}|[a-f0-9]{16,32})\b/gi;
    const SECRET_TEXT = /(?:[?&](?:token|access_token|api[_-]?key|password|_fv_nonce)=\S+|\b(?:authorization:\s*bearer\s+|(?:set-)?cookie:\s*)\S+)/i;
    const PRIVATE_PATH = /(?:^|[\s"'(])(?:[A-Za-z]:[\\/]|\/(?:boot|mnt|home|root|Users)\/)/;
    const PRIVATE_FIELD = /^(?:password|authorization|cookie|requesttoken|accesstoken|hostname|useragent)$/i;
    const PUBLIC_URL = /^https:\/\/(?:raw\.githubusercontent\.com\/alexphillips-dev\/FolderView-Plus\/(?:main|dev|[a-f0-9]{40})\/(?:folderview\.plus\.plg|archive\/folderview\.plus-[0-9.]+\.txz|asset-packs\/folderview\.plus-icons-[0-9.]+\.txz)|github\.com\/alexphillips-dev\/FolderView-Plus(?:\/releases(?:\/tag\/v[0-9.]+)?|\/issues(?:\/[0-9]+)?)?)$/;
    const ABSOLUTE_URL = /(?:https?|ftp|file):\/\//i;
    const SAFE_PAGE_ROUTE = /^\/(?:Docker\/?|VMs\/?|Dashboard\/?|Plugins\/?|Settings(?:\/FolderViewPlus)?\/?)?$/;
    const SAFE_PLUGIN_ENDPOINT = /^\/plugins\/folderview\.plus\/server\/(?:apply_folder_settings|backup|batch|bulk_assign|bulk_folder_action|cpu|create|delete|diagnostics|docker_runtime_preview|docker_start_order|environment_snapshot|migrate_legacy_regex|prefs|read|read_info|read_order|read_unraid_order|reconcile_member_identities|reorder|rule_preview|runtime_snapshot|security|sync_order|templates|theme_workspace|third_party_icons|update|update_check|update_notes|upload_custom_icon|version)\.php$/;
    const EVENT_TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|\+00:00)$/;
    const INCIDENT_TIMELINE_LIMIT = 60;
    const MUTATION_OPERATIONS = Object.freeze({
        'docker_start_order.php': 'docker-startup-request',
        'sync_order.php': 'docker-startup-request',
        'bulk_folder_action.php': 'folder-action-request',
        'batch.php': 'folder-batch-request',
        'prefs.php': 'preferences-request',
        'environment_snapshot.php': 'environment-request'
    });

    const normalizePrivacyMode = (value) => (String(value || '').trim().toLowerCase() === 'full' ? 'full' : 'sanitized');

    const sanitizeThemeTelemetry = (value, privacy = 'sanitized') => normalizePrivacyMode(privacy) === 'full'
        ? value : themeIntegration?.sanitizeDiagnostics?.(value) || null;

    const hashValue = (value, saltSeed = '') => {
        const input = `${String(saltSeed || '')}|${String(value || '')}`;
        let hashA = 0x811c9dc5;
        let hashB = 0x9e3779b9;
        for (let index = 0; index < input.length; index++) {
            const code = input.charCodeAt(index);
            hashA ^= code;
            hashA = Math.imul(hashA, 0x01000193) >>> 0;
            hashB ^= (code + index + 1);
            hashB = Math.imul(hashB, 0x85ebca6b) >>> 0;
        }
        return `${hashA.toString(16).padStart(8, '0')}${hashB.toString(16).padStart(8, '0')}`;
    };

    const appendRedactionManifestField = (manifest, bucket, fieldPath) => {
        const safeBucket = String(bucket || '').trim();
        const safePath = String(fieldPath || '').trim();
        if (!manifest || typeof manifest !== 'object' || !safeBucket || !safePath) {
            return;
        }
        const list = Array.isArray(manifest[safeBucket]) ? manifest[safeBucket] : [];
        manifest[safeBucket] = list.includes(safePath) ? list : [...list, safePath];
    };

    const buildUiTelemetryPrivacySelfCheck = (uiTelemetry, privacy = 'sanitized') => {
        const mode = normalizePrivacyMode(privacy);
        if (mode === 'full') {
            return {
                status: 'not-applicable',
                scope: 'uiTelemetry',
                privacyMode: mode,
                checkedFieldCount: 0,
                violationCount: 0,
                rawIdentityViolations: 0,
                rawUrlViolations: 0,
                rawPrivateNetworkAddressViolations: 0,
                rawSensitivePathViolations: 0
            };
        }

        const counters = {
            checkedFieldCount: 0,
            rawIdentityViolations: 0,
            rawUrlViolations: 0,
            rawPrivateNetworkAddressViolations: 0,
            rawSensitivePathViolations: 0
        };
        const isRedactedIdentity = (value) => /^(?:ui|note)-[0-9a-f]{16}$/.test(String(value || ''));
        const isSafeHookNote = (value) => {
            const note = String(value || '').trim().toLowerCase();
            return SUPPORT_BUNDLE_UI_SAFE_HOOK_NOTES.has(note)
                || /^update_container(?: ui-[0-9a-f]{16}(?:\*ui-[0-9a-f]{16})*)?$/.test(note)
                || /^note-[0-9a-f]{16}$/.test(note);
        };
        const inspect = (value, key = '', path = []) => {
            if (Array.isArray(value)) {
                value.forEach((entry, index) => inspect(entry, key, [...path, index]));
                return;
            }
            if (value && typeof value === 'object') {
                Object.entries(value).forEach(([childKey, childValue]) => inspect(childValue, childKey, [...path, childKey]));
                return;
            }
            if (typeof value !== 'string' || value === '') {
                return;
            }
            counters.checkedFieldCount += 1;
            const isThemeMetadata = path[0] === 'theme' && ((key === 'name' && themeIntegration?.isDiagnosticCheckName?.(value))
                || (key === 'hostThemeName' && ['black','white','gray','azure'].includes(value)));
            if (!isThemeMetadata && (
                SUPPORT_BUNDLE_UI_ID_KEYS.has(key)
                || SUPPORT_BUNDLE_UI_NAME_KEYS.has(key)
                || /(?:^|[A-Z])(?:Id|Ref)$/.test(key)
                || /(?:Fingerprint|Signature)$/.test(key)
                || String(key || '').toLowerCase().endsWith('name')
            )) {
                if (!isRedactedIdentity(value)) {
                    counters.rawIdentityViolations += 1;
                }
            }
            if (key === 'notes' && !isSafeHookNote(value)) {
                counters.rawIdentityViolations += 1;
            }
            if (SUPPORT_BUNDLE_UI_URL_KEYS.has(key) && /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value)) {
                counters.rawUrlViolations += 1;
            }
            if (value.match(PRIVATE_IPV4_PATTERN)) {
                counters.rawPrivateNetworkAddressViolations += 1;
            }
            if (PRIVATE_PATH.test(value)) {
                counters.rawSensitivePathViolations += 1;
            }
        };
        inspect(uiTelemetry);
        const violationCount = counters.rawIdentityViolations
            + counters.rawUrlViolations
            + counters.rawPrivateNetworkAddressViolations
            + counters.rawSensitivePathViolations;
        return {
            status: violationCount === 0 ? 'passed' : 'failed',
            scope: 'uiTelemetry',
            privacyMode: mode,
            ...counters,
            violationCount
        };
    };

    const validateFinalBundlePrivacy = (bundle) => {
        const mode = normalizePrivacyMode(bundle.bundleMeta?.privacyMode);
        if (mode === 'full') return { scope: 'bundle', status: 'not-applicable', violationCount: 0 };
        let checkedFieldCount = 0;
        let violationCount = 0;
        const managerCodes = new Set(['dockerman', 'composeman', 'thirdParty']);
        const docker = bundle.runtimeState?.docker;
        for (const entry of docker?.entityDetails?.entries || []) {
            if (entry?.manager != null && !managerCodes.has(entry.manager)) violationCount += 1;
        }
        for (const manager of Object.keys(docker?.entityDetails?.managerCounts || {})) {
            if (manager !== 'unclassified' && !managerCodes.has(manager)) violationCount += 1;
        }
        for (const folder of docker?.folderHierarchySummary?.folders || []) {
            for (const manager of folder?.renderExpectations?.managerTypes || []) {
                if (!managerCodes.has(manager)) violationCount += 1;
            }
        }
        const visit = (value, key = '') => {
            if (typeof value === 'string') {
                checkedFieldCount += 1;
                if (value === '' || value === '[redacted]' || PUBLIC_URL.test(value)) return;
                if (value.match(RAW_CORRELATION) || value.match(PRIVATE_IPV4_PATTERN) || ABSOLUTE_URL.test(value)
                    || PRIVATE_PATH.test(value) || SECRET_TEXT.test(value) || PRIVATE_FIELD.test(key)) violationCount += 1;
            } else if (value && typeof value === 'object') {
                Object.entries(value).forEach(([entry, child]) => {
                    if (ABSOLUTE_URL.test(entry) || PRIVATE_PATH.test(entry) || SECRET_TEXT.test(entry)
                        || entry.match(RAW_CORRELATION) || entry.match(PRIVATE_IPV4_PATTERN)) violationCount += 1;
                    visit(child, entry);
                });
            }
        };
        visit(bundle);
        return { scope: 'bundle', status: violationCount === 0 ? 'passed' : 'failed', checkedFieldCount, violationCount };
    };

    const getTimelineTimestamp = (value) => typeof value === 'string' && EVENT_TIMESTAMP.test(value)
        && Number.isFinite(Date.parse(value)) ? value : null;

    // FIPS 180-4 SHA-256 for correlation on plain HTTP, where SubtleCrypto is unavailable.
    const sha256Prefix = (input) => {
        const constants = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
            0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
            0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
            0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
        ];
        const state = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
        const padded = new Uint8Array(Math.ceil((input.length + 9) / 64) * 64);
        padded.set(input);
        padded[input.length] = 0x80;
        const view = new DataView(padded.buffer);
        view.setUint32(padded.length - 4, input.length * 8);
        const words = new Uint32Array(64);
        const rotate = (word, bits) => (word >>> bits) | (word << (32 - bits));
        for (let offset = 0; offset < padded.length; offset += 64) {
            for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + 4 * i);
            for (let i = 16; i < 64; i++) {
                const x = words[i - 15];
                const y = words[i - 2];
                words[i] = words[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3))
                    + words[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10));
            }
            let [a, b, c, d, e, f, g, h] = state;
            for (let i = 0; i < 64; i++) {
                const first = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25))
                    + ((e & f) ^ (~e & g)) + constants[i] + words[i];
                const second = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
                [a, b, c, d, e, f, g, h] = [(first + second) >>> 0, a, b, c, (d + first) >>> 0, e, f, g];
            }
            [a, b, c, d, e, f, g, h].forEach((value, index) => { state[index] += value; });
        }
        return Array.from(state.slice(0, 4), word => word.toString(16).padStart(8, '0')).join('');
    };

    const correlationIdForTrace = async (trace, seed) => {
        if (!CLIENT_TRACE.test(trace || '')) return null;
        const input = Uint8Array.from('fvplus-support-v3:' + seed + ':' + trace, character => character.charCodeAt(0));
        if (root.crypto?.subtle) {
            try {
                const digest = await root.crypto.subtle.digest('SHA-256', input);
                return 'link-' + Array.from(new Uint8Array(digest, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
            } catch (_error) { /* Use the same digest on older browsers. */ }
        }
        return 'link-' + sha256Prefix(input);
    };

    const browserCaptureUnavailable = (bundle) => {
        bundle.captureStatus = { ...bundle.captureStatus,
            browser: { status: 'unavailable', capturedAt: null },
            browserRequests: { status: 'unavailable', capturedAt: null },
            dockerBulkTrace: { status: 'unavailable', capturedAt: null },
            dockerRequestTrace: { status: 'unavailable', capturedAt: null },
            dashboardDocker: { status: 'unavailable', capturedAt: null },
            dashboardVm: { status: 'unavailable', capturedAt: null }
        };
    };

    const boundBrowserEvidence = (bundle) => {
        const telemetry = bundle.uiTelemetry;
        const captures = [
            ['browserRequests', telemetry.requestActivity, 'uiTelemetry.requestActivity.entries', 30],
            ['dockerBulkTrace', telemetry.dockerDiagnostics?.bulkUpdateTrace, 'uiTelemetry.dockerDiagnostics.bulkUpdateTrace.entries', 24],
            ['dockerRequestTrace', telemetry.dockerDiagnostics?.requestBundleTrace, 'uiTelemetry.dockerDiagnostics.requestBundleTrace.entries', 24]
        ];
        for (const [key, record, field, limit] of captures) {
            const entries = record?.entries;
            if (!Array.isArray(entries)) {
                bundle.captureStatus[key] = { status: 'unavailable', capturedAt: null };
                continue;
            }
            const omittedCount = Math.max(0, entries.length - limit);
            if (omittedCount) {
                record.entries = entries.slice(-limit);
                appendRedactionManifestField(bundle.redactionManifest, 'truncatedFields', field);
            }
            bundle.captureStatus[key] = {
                status: omittedCount ? 'truncated' : (entries.length ? 'captured' : 'empty'),
                capturedAt: getTimelineTimestamp(record.updatedAt || entries.at(-1)?.at),
                omittedCount
            };
        }
    };

    const appendBrowserIncidentEvidence = async (bundle, requestActivity, dockerTrace) => {
        const telemetry = bundle.uiTelemetry;
        const serverTimeline = bundle.incidentTimeline;
        const events = serverTimeline.events.slice();
        const serverLinks = new Set(events.map(event => event.correlationId).filter(Boolean));
        const seed = /^[a-f0-9]{16}$/.test(bundle.bundleMeta.bundleSaltHash) ? bundle.bundleMeta.bundleSaltHash : '';
        for (const type of ['docker', 'vm']) {
            const capture = telemetry.dashboardVisual?.[type];
            const key = type === 'docker' ? 'dashboardDocker' : 'dashboardVm';
            bundle.captureStatus[key] = {
                status: capture?.available !== true ? 'unavailable' : (capture.freshness === 'fresh' ? 'captured' : 'stale'),
                capturedAt: getTimelineTimestamp(capture?.capturedAt)
            };
        }
        const endpointEvent = async (request) => {
            const timestamp = getTimelineTimestamp(request?.at);
            if (!timestamp || request.phase !== 'request') return null;
            const correlation = serverLinks.size ? await correlationIdForTrace(request.traceId, seed) : null;
            const endpoint = typeof request.endpoint === 'string' ? request.endpoint.split('/').pop() : '';
            const operation = Object.hasOwn(MUTATION_OPERATIONS, endpoint) ? MUTATION_OPERATIONS[endpoint] : 'request';
            const outcome = ['ok', 'error', 'rejected', 'unavailable', 'aborted'].includes(request.outcome) ? request.outcome : 'unknown';
            if (!serverLinks.has(correlation) && (operation === 'request' || !['error', 'rejected', 'unavailable'].includes(outcome))) return null;
            return { timestamp, source: 'browser', surface: operation === 'docker-startup-request' ? 'docker' : null,
                operation, outcome, ...(serverLinks.has(correlation) ? { correlationId: correlation } : {}) };
        };
        const dockerEvent = async (entry) => {
            const timestamp = getTimelineTimestamp(entry?.at);
            if (!timestamp) return null;
            const details = entry.details || {};
            if (entry.eventType === 'autostartUiVerification' && ['confirmed', 'mismatch', 'unavailable'].includes(details.outcome)) {
                const correlation = serverLinks.size ? await correlationIdForTrace(details.id, seed) : null;
                return { timestamp, source: 'browser', surface: 'docker', operation: 'autostart-ui-verification', outcome: details.outcome,
                    ...(serverLinks.has(correlation) ? { correlationId: correlation } : {}) };
            }
            if (entry.eventType !== 'lifecycleSurfaceFinalized') return null;
            const outcome = details.settled === true ? 'confirmed' : (details.success === true ? 'unsettled' : 'failed');
            return { timestamp, source: 'browser', surface: 'docker', operation: 'docker-lifecycle-refresh', outcome };
        };
        const requests = (Array.isArray(requestActivity?.entries) ? requestActivity.entries : []).slice(-100);
        const observations = (Array.isArray(dockerTrace?.entries) ? dockerTrace.entries : []).slice(-100);
        const browserEvents = await Promise.all([...requests.map(endpointEvent), ...observations.map(dockerEvent)]);
        events.push(...browserEvents.filter(Boolean));
        events.sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));
        const omittedCount = serverTimeline.omittedCount + Math.max(0, events.length - INCIDENT_TIMELINE_LIMIT);
        bundle.incidentTimeline = { events: events.slice(0, INCIDENT_TIMELINE_LIMIT), retainedCount: Math.min(events.length, INCIDENT_TIMELINE_LIMIT), omittedCount };
        bundle.captureStatus.timeline = {
            ...bundle.captureStatus.timeline, status: omittedCount ? 'truncated' : (events.length ? 'captured' : 'empty')
        };
    };

    // Explicit projection also protects exports from unexpected fields in persisted browser data.
    const sanitizeColumnMovement = (value) => {
        const object = input => input && typeof input === 'object' && !Array.isArray(input) ? input : {};
        const numeric = (input, limit = 100000) => typeof input === 'number' && Number.isFinite(input)
            ? Math.max(-limit, Math.min(limit, input)) : 0;
        const numbers = (input, keys, limit) => Object.fromEntries(keys.map(key => [key, numeric(input[key], limit)]));
        const flags = (input, keys) => Object.fromEntries(keys.map(key => [key, input[key] === true]));
        const choice = (input, allowed, fallback = 'unknown') => allowed.includes(input) ? input : fallback;
        const aurora = input => flags(object(input), ['detected', 'colors', 'enhancements', 'sidebar', 'enhancementScript',
            'enhancementsEnabled', 'sidebarEnabled', 'sidebarCollapsed', 'topbar', 'plusMarker', 'plusView', 'compactDockerTable']);
        const geometry = input => {
            if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
            return { ...numbers(input, ['tableLeft', 'tableWidth', 'viewportWidth', 'scrollbarWidth', 'scrollX', 'containerScrollX']),
                fixedListing: input.fixedListing === true, bodyAvailable: input.bodyAvailable === true,
                viewMode: choice(input.viewMode, ['basic', 'advanced']),
                columns: (Array.isArray(input.columns) ? input.columns : []).slice(0,16).map((entry, index) => {
                    const column = object(entry);
                    return { index, visible: column.visible === true, ...numbers(column, ['left', 'width']),
                        bodyLeft: column.bodyLeft === null ? null : numeric(column.bodyLeft),
                        bodyWidth: column.bodyWidth === null ? null : numeric(column.bodyWidth) };
                }) };
        };
        const trigger = input => {
            if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
            return { ...numbers(input, ['atMs', 'ageMs'], 604800000),
                kind: choice(input.kind, ['host-loadlist', 'host-listview', 'plugin-width', 'visibility', 'viewport']),
                reason: choice(input.reason, ['init', 'bootstrap-stable', 'pre-visible-folder-commit', 'table-bind', 'render-complete',
                    'font-ready', 'theme:observer', 'theme:viewport', 'theme:theme-event', 'theme:pageshow', 'viewport-change',
                    'prefs-change', 'folder-toggle', 'listview-mode-change', 'other'], 'other') };
        };
        const raw = object(value);
        return { schemaVersion: 1, available: raw.available === true,
            ...numbers(raw, ['sampleIntervalMs', 'startupDelayMs', 'snapshotMinimumIntervalMs', 'sampleCount', 'movementCount', 'reversalCount', 'lastSampleMs'], 604800000),
            ...numbers(raw, ['maximumColumnShiftPx', 'maximumTableShiftPx', 'maximumWidthChangePx', 'maximumHeaderBodyMismatchPx',
                'maximumBodyColumnShiftPx', 'maximumBodyWidthChangePx']),
            aurora: aurora(raw.aurora), initial: geometry(raw.initial), latest: geometry(raw.latest),
            triggers: (Array.isArray(raw.triggers) ? raw.triggers : []).slice(-16).map(trigger).filter(Boolean),
            events: (Array.isArray(raw.events) ? raw.events : []).slice(-24).map(input => {
                const event = object(input);
                return { atMs: numeric(event.atMs, 604800000),
                    ...numbers(event, ['tableShiftPx', 'columnShiftPx', 'widthChangePx', 'headerBodyMismatchPx', 'bodyColumnShiftPx', 'bodyWidthChangePx']),
                    ...flags(event, ['reversed', 'shapeChanged', 'viewportChanged', 'scrollChanged']),
                    nearbyTrigger: trigger(event.nearbyTrigger), geometry: geometry(event.geometry), aurora: aurora(event.aurora) };
            }) };
    };

    const createUiTelemetryRedactor = (bundle, privacy = 'sanitized') => {
        const mode = normalizePrivacyMode(privacy);
        const payload = bundle && typeof bundle === 'object' && !Array.isArray(bundle) ? bundle : {};
        const manifest = payload.redactionManifest && typeof payload.redactionManifest === 'object' && !Array.isArray(payload.redactionManifest)
            ? payload.redactionManifest
            : {};
        payload.redactionManifest = manifest;
        const stripMessages = payload.bundleMeta?.bundleVersion === 3;
        const saltSeed = String(payload.bundleMeta?.bundleSaltHash || manifest.saltHash || payload.bundleMeta?.generatedAt || Date.now()).trim();

        return {
            mode,
            redactId(fieldPath, value) {
                const raw = String(value || '').trim();
                if (mode === 'full' || !raw) {
                    return raw;
                }
                appendRedactionManifestField(manifest, 'hashedFields', fieldPath);
                return `ui-${hashValue(raw, saltSeed)}`;
            },
            redactName(fieldPath, value) {
                const raw = String(value || '').trim();
                if (mode === 'full') {
                    return raw;
                }
                if (!raw) {
                    return '';
                }
                appendRedactionManifestField(manifest, 'hashedFields', fieldPath);
                return `ui-${hashValue(raw, saltSeed)}`;
            },
            redactUrl(fieldPath, value) {
                const raw = String(value || '').trim();
                if (mode === 'full' || !raw) {
                    return raw;
                }
                appendRedactionManifestField(manifest, 'maskedFields', fieldPath);
                let route;
                try {
                    const parsed = new URL(raw, root?.location?.origin || 'http://fvplus.local');
                    route = parsed.pathname || '/';
                } catch (_error) {
                    route = raw.replace(/^https?:\/\/[^/?#]+/i, '').replace(/[?#].*$/, '') || '/';
                }
                if (!stripMessages || SAFE_PAGE_ROUTE.test(route) || SAFE_PLUGIN_ENDPOINT.test(route)) return route;
                appendRedactionManifestField(manifest, 'omittedFields', fieldPath);
                return '[route omitted]';
            },
            redactDebugText(fieldPath, value) {
                const raw = String(value || '');
                if (mode === 'full' || !raw) {
                    return raw;
                }
                if (stripMessages) {
                    appendRedactionManifestField(manifest, 'omittedFields', fieldPath);
                    return '[message omitted]';
                }
                appendRedactionManifestField(manifest, 'maskedFields', fieldPath);
                return raw
                    .replace(RAW_CORRELATION, '[request-id-redacted]')
                    .replace(/https?:\/\/[^\s"')]+/gi, (match) => {
                        try {
                            const parsed = new URL(match);
                            return parsed.pathname || '/';
                        } catch (_error) {
                            return match.replace(/^https?:\/\/[^/?#]+/i, '').replace(/[?#].*$/, '') || '/';
                        }
                    })
                    .replace(/((?:^|\n)[A-Za-z][A-Za-z0-9]*(?:Id|Ref|Requested|Resolved|Seed|Target)=)([^\n]+)/g, (_match, prefix, secret) => {
                        const safeSecret = String(secret || '').trim();
                        return safeSecret ? `${prefix}ui-${hashValue(safeSecret, saltSeed)}` : prefix;
                    })
                    .replace(/(?:[A-Za-z]:[\\/]|\/)[^\s"'<>)]*/g, (pathValue) => {
                        const basename = String(pathValue || '').split(/[\\/]/).filter(Boolean).pop() || '';
                        return basename ? `${basename}[path-hash:${hashValue(pathValue, saltSeed)}]` : '[path-redacted]';
                    })
                    .replace(PRIVATE_IPV4_PATTERN, (_match, prefix, ipValue) => {
                        appendRedactionManifestField(manifest, 'maskedFields', `${fieldPath}.ip`);
                        return `${prefix}${String(ipValue || '').split('.').slice(0, 2).join('.')}.x.x`;
                    });
            },
            redactHookNote(fieldPath, value) {
                const raw = String(value || '');
                if (mode === 'full' || !raw) {
                    return raw;
                }
                const updateMatch = raw.match(/^\s*(update_container)(?:\s+(.+))?\s*$/i);
                if (!updateMatch) {
                    const safeNote = raw.trim().toLowerCase();
                    if (SUPPORT_BUNDLE_UI_SAFE_HOOK_NOTES.has(safeNote)) {
                        return safeNote;
                    }
                    appendRedactionManifestField(manifest, 'hashedFields', fieldPath);
                    return `note-${hashValue(raw, saltSeed)}`;
                }
                const operation = String(updateMatch[1] || 'update_container').toLowerCase();
                const containerNames = String(updateMatch[2] || '')
                    .split('*')
                    .map((entry) => String(entry || '').trim())
                    .filter(Boolean);
                if (containerNames.length === 0) {
                    return operation;
                }
                appendRedactionManifestField(manifest, 'maskedFields', fieldPath);
                const redactedNames = containerNames.map((containerName, index) => (
                    this.redactName(`${fieldPath}.containerNames.${index}`, containerName)
                ));
                return `${operation} ${redactedNames.join('*')}`;
            },
            sanitizeValue(fieldPath, key, value) {
                if (mode !== 'full' && key === 'columnMovement') return sanitizeColumnMovement(value);
                if (Array.isArray(value)) {
                    return value.map((entry, index) => this.sanitizeValue(`${fieldPath}.${index}`, key, entry));
                }
                if (value && typeof value === 'object') {
                    const output = {};
                    for (const [childKey, childValue] of Object.entries(value)) {
                        output[childKey] = this.sanitizeValue(`${fieldPath}.${childKey}`, childKey, childValue);
                    }
                    return output;
                }
                if (typeof value !== 'string') {
                    return value;
                }
                if (SUPPORT_BUNDLE_UI_URL_KEYS.has(key) || (stripMessages && ['endpoint', 'pathname'].includes(key))) {
                    return this.redactUrl(fieldPath, value);
                }
                if (SUPPORT_BUNDLE_UI_ID_KEYS.has(key) || /(?:^|[A-Z])(?:Id|Ref)$/.test(key)) {
                    return this.redactId(fieldPath, value);
                }
                if (/(?:Fingerprint|Signature)$/.test(String(key || ''))) {
                    return this.redactId(fieldPath, value);
                }
                if (SUPPORT_BUNDLE_UI_NAME_KEYS.has(key) || String(key || '').toLowerCase().endsWith('name')) {
                    return this.redactName(fieldPath, value);
                }
                if (SUPPORT_BUNDLE_UI_DEBUG_TEXT_KEYS.has(key)) {
                    return this.redactDebugText(fieldPath, value);
                }
                if (key === 'notes') {
                    return this.redactHookNote(fieldPath, value);
                }
                return value.replace(RAW_CORRELATION, '[request-id-redacted]');
            }
        };
    };

    const createApi = (deps = {}) => {
        const normalizeSupportBundleV2Payload = typeof deps.normalizeSupportBundleV2Payload === 'function'
            ? deps.normalizeSupportBundleV2Payload
            : ((bundle) => (bundle && typeof bundle === 'object' ? { ...bundle } : {}));
        const collectClientPerformanceTelemetry = typeof deps.collectClientPerformanceTelemetry === 'function'
            ? deps.collectClientPerformanceTelemetry
            : (() => ({}));
        const getRequestErrorDiagnosticsSnapshot = typeof deps.getRequestErrorDiagnosticsSnapshot === 'function'
            ? deps.getRequestErrorDiagnosticsSnapshot
            : (() => ({ count: 0, last: null, samples: [] }));
        const getStandardRequestDiagnosticsSnapshot = typeof deps.getStandardRequestDiagnosticsSnapshot === 'function'
            ? deps.getStandardRequestDiagnosticsSnapshot
            : (() => ({ count: 0, failures: 0, retries: 0, entries: [] }));
        const collectFolderEditorDebugDiagnostics = typeof deps.collectFolderEditorDebugDiagnostics === 'function'
            ? deps.collectFolderEditorDebugDiagnostics
            : (() => null);
        const collectThemeTelemetrySnapshot = typeof deps.collectThemeTelemetrySnapshot === 'function'
            ? deps.collectThemeTelemetrySnapshot
            : (() => null);
        const getLocalizationDiagnosticsSnapshot = typeof deps.getLocalizationDiagnosticsSnapshot === 'function'
            ? deps.getLocalizationDiagnosticsSnapshot
            : (() => ({ requestedLocale: 'en', resolvedLocale: 'en', activeLocale: 'en', initialized: false }));
        const getDiagnosticsSummary = typeof deps.getDiagnosticsSummary === 'function'
            ? deps.getDiagnosticsSummary
            : (() => null);
        const readClientDiagnosticsStorageRecord = typeof deps.readClientDiagnosticsStorageRecord === 'function'
            ? deps.readClientDiagnosticsStorageRecord
            : (() => null);
        const storageKeys = deps.storageKeys && typeof deps.storageKeys === 'object' && !Array.isArray(deps.storageKeys)
            ? deps.storageKeys
            : {};

        const browserCollectors = (
            browserModule
            && typeof browserModule.createCollectors === 'function'
        ) ? browserModule.createCollectors({
            readClientDiagnosticsStorageRecord,
            storageKeys
        }) : null;
        const downloadCollectors = (
            downloadDiagnosticsModule
            && typeof downloadDiagnosticsModule.createCollectors === 'function'
        ) ? downloadDiagnosticsModule.createCollectors({
            readClientDiagnosticsStorageRecord,
            storageKeys
        }) : null;
        const collectBrowserCapabilities = browserCollectors?.collectBrowserCapabilities || (() => ({}));
        const collectClientStorageDiagnostics = browserCollectors?.collectClientStorageDiagnostics || (() => ({
            localStorageAvailable: false,
            sessionStorageAvailable: false,
            dockerListViewModeCookie: null,
            folderEditorDebug: {
                launchPresent: false,
                bootstrapPresent: false,
                surfacePresent: false
            }
        }));
        const collectCurrentPageTelemetry = browserCollectors?.collectCurrentPageTelemetry || ((uiRedactor) => {
            const href = String(root?.location?.href || '');
            return {
                path: String(root?.location?.pathname || ''),
                href: uiRedactor ? uiRedactor.redactUrl('uiTelemetry.currentPage.href', href) : href
            };
        });
        const collectLoadedAssetTelemetry = browserCollectors?.collectLoadedAssetTelemetry || (() => ({ count: 0, entries: [] }));
        const collectBrowserConsoleErrors = browserCollectors?.collectBrowserConsoleErrors || (() => ({
            storageKey: 'fv.support.bundle.consoleErrors.v1',
            maxEntries: 200,
            count: 0,
            entries: []
        }));
        const collectStartupIncident = browserCollectors?.collectStartupIncident || (() => ({
            available: false,
            schemaVersion: 1
        }));
        const collectDockerPageDiagnostics = browserCollectors?.collectDockerPageDiagnostics || (() => ({ available: false }));
        const collectDockerCompatibilityDiagnostics = browserCollectors?.collectDockerCompatibilityDiagnostics || (() => ({ available: false }));
        const collectDockerBulkUpdateTrace = browserCollectors?.collectDockerBulkUpdateTrace || (() => ({ available: false }));
        const collectDockerRequestBundleTrace = browserCollectors?.collectDockerRequestBundleTrace || (() => ({ available: false }));
        const collectDockerTraceHealth = browserCollectors?.collectDockerTraceHealth || (() => ({ available: false }));
        const collectDockerPreviewContextDiagnostics = (uiRedactor) => {
            const record = readClientDiagnosticsStorageRecord(storageKeys.dockerPreviewContext || '');
            const available = Boolean(record && typeof record === 'object' && !Array.isArray(record));
            return uiRedactor.sanitizeValue(
                'uiTelemetry.dockerDiagnostics.previewContextBridge',
                'previewContextBridge',
                available ? { available, ...record } : { available }
            );
        };
        const collectDashboardLayoutDiagnostics = browserCollectors?.collectDashboardLayoutDiagnostics || (() => ({
            docker: { available: false },
            vm: { available: false }
        }));
        const collectDashboardVisualDiagnostics = browserCollectors?.collectDashboardVisualDiagnostics || (() => ({
            schemaVersion: 1,
            docker: { available: false, freshness: 'unavailable' },
            vm: { available: false, freshness: 'unavailable' }
        }));
        const collectRuntimePageDiagnostics = browserCollectors?.collectRuntimePageDiagnostics || (() => ({ available: false, surfaces: {} }));
        const collectDashboardLifecycleDiagnostics = browserCollectors?.collectDashboardLifecycleDiagnostics || (() => ({ available: false }));
        const collectVmLifecycleDiagnostics = browserCollectors?.collectVmLifecycleDiagnostics || (() => ({ available: false }));
        const collectDownloadAttempts = downloadCollectors?.collectDownloadAttempts || (() => ({
            schemaVersion: 1,
            available: false,
            count: 0,
            confirmedFailureCount: 0,
            probableRestrictionCount: 0,
            indeterminateCount: 0,
            latestVerdict: null,
            attempts: []
        }));
        const collectRuntimePerformanceDiagnostics = (uiRedactor) => {
            const surfaces = Object.fromEntries(Object.entries(storageKeys.runtimePerformance || {}).map(([surface, key]) => {
                const record = readClientDiagnosticsStorageRecord(key);
                const available = Boolean(record && typeof record === 'object' && !Array.isArray(record));
                return [surface, available ? { available, ...record } : { available }];
            }));
            return uiRedactor.sanitizeValue('uiTelemetry.runtimePerformance', 'runtimePerformance', {
                schemaVersion: 1,
                available: Object.values(surfaces).some((surface) => surface.available),
                surfaces
            });
        };
        const buildDiagnosticDomains = (payload) => {
            const healthSummary = payload.healthAndHistory?.summary || {};
            const cards = Array.isArray(healthSummary.cards) ? healthSummary.cards : [];
            const cardByKey = Object.fromEntries(cards.map((card) => [String(card?.key || ''), card]));
            const visualTypes = ['docker', 'vm']
                .map((type) => payload.uiTelemetry?.dashboardVisual?.[type])
                .filter((entry) => entry?.available === true);
            const visualErrorCount = visualTypes.filter((entry) => entry.latest?.verdict?.status === 'error').length;
            const visualWarningCount = visualTypes.filter((entry) => (
                entry.latest?.verdict?.status === 'warning'
                || entry.captureQuality?.status === 'attention'
            )).length;
            const configurationCards = ['docker', 'vm'].map((key) => cardByKey[key]).filter(Boolean);
            const configurationIssueCount = configurationCards.reduce((total, card) => total + Math.max(0, Number(card?.count) || 0), 0);
            const configurationErrors = configurationCards.filter((card) => card?.status === 'error').length;
            const configurationWarnings = configurationCards.filter((card) => card?.status === 'warning').length;
            const requestFailures = Math.max(0, Number(payload.uiTelemetry?.requestActivity?.failures) || 0);
            const requestErrors = Math.max(0, Number(payload.uiTelemetry?.requestErrors?.count) || 0);
            const currentConsoleErrors = Math.max(0, Number(payload.uiTelemetry?.browserConsoleErrors?.currentSessionCount) || 0);
            const themeWarnings = Array.isArray(payload.uiTelemetry?.theme?.warnings)
                ? payload.uiTelemetry.theme.warnings.length
                : 0;
            const localizationLoadErrors = Array.isArray(payload.uiTelemetry?.localization?.loadErrors)
                ? payload.uiTelemetry.localization.loadErrors.length
                : 0;
            const localizationMissing = Math.max(0, Number(payload.uiTelemetry?.localization?.missingKeyCount) || 0);
            const statusForCount = (errorCount, warningCount = 0) => (
                errorCount > 0 ? 'error' : (warningCount > 0 ? 'warning' : 'healthy')
            );
            const storageCard = cardByKey.storage || null;
            const updateCard = cardByKey.update || null;
            const iconCard = cardByKey.custom_icons || null;
            return {
                schemaVersion: 1,
                domains: {
                    layoutRendering: {
                        status: visualTypes.length === 0
                            ? 'unavailable'
                            : statusForCount(visualErrorCount, visualWarningCount),
                        issueCount: visualErrorCount + visualWarningCount,
                        evidenceCount: visualTypes.length,
                        dockerFreshness: payload.uiTelemetry?.dashboardVisual?.docker?.freshness || 'unavailable',
                        vmFreshness: payload.uiTelemetry?.dashboardVisual?.vm?.freshness || 'unavailable'
                    },
                    configurationIntegrity: {
                        status: configurationCards.length === 0
                            ? 'unavailable'
                            : statusForCount(configurationErrors, configurationWarnings),
                        issueCount: configurationIssueCount
                    },
                    runtimeRequests: {
                        status: statusForCount(requestFailures + requestErrors + currentConsoleErrors),
                        issueCount: requestFailures + requestErrors + currentConsoleErrors,
                        requestFailures,
                        requestErrors,
                        currentConsoleErrors
                    },
                    storage: {
                        status: String(storageCard?.status || 'unavailable'),
                        issueCount: Math.max(0, Number(storageCard?.count) || 0)
                    },
                    customIcons: {
                        status: String(iconCard?.status || 'unavailable'),
                        issueCount: Math.max(0, Number(iconCard?.count) || 0)
                    },
                    theme: {
                        status: statusForCount(0, themeWarnings),
                        issueCount: themeWarnings
                    },
                    localization: {
                        status: statusForCount(localizationLoadErrors, localizationMissing),
                        issueCount: localizationLoadErrors + localizationMissing
                    },
                    update: {
                        status: String(updateCard?.status || 'unavailable'),
                        issueCount: Math.max(0, Number(updateCard?.count) || 0)
                    }
                }
            };
        };

        const collectSupportBundleUiTelemetry = (bundle) => {
            const payload = normalizeSupportBundleV2Payload(bundle, bundle?.bundleMeta?.privacyMode || 'sanitized');
            const privacyMode = normalizePrivacyMode(payload.bundleMeta?.privacyMode || 'sanitized');
            const uiRedactor = createUiTelemetryRedactor(payload, privacyMode);
            const existingUiTelemetry = (
                payload.uiTelemetry && typeof payload.uiTelemetry === 'object' && !Array.isArray(payload.uiTelemetry)
            ) ? { ...payload.uiTelemetry } : {};
            existingUiTelemetry.browserCapabilities = collectBrowserCapabilities();
            existingUiTelemetry.uiState = root.FolderViewPlusUiStateDiagnostics?.collect?.() || { available: false };
            existingUiTelemetry.clientStorage = uiRedactor.sanitizeValue(
                'uiTelemetry.clientStorage', 'clientStorage', collectClientStorageDiagnostics()
            );
            existingUiTelemetry.clientStorage.requestFailures = root?.FolderViewPlusRequest?.failureDiagnostics?.() || [];
            existingUiTelemetry.currentPage = collectCurrentPageTelemetry(uiRedactor);
            if (payload.bundleMeta?.bundleVersion === 3 && privacyMode === 'sanitized') {
                existingUiTelemetry.currentPage.path = uiRedactor.redactUrl('uiTelemetry.currentPage.path', existingUiTelemetry.currentPage.path);
            }
            existingUiTelemetry.loadedAssets = collectLoadedAssetTelemetry(uiRedactor, {
                pluginVersion: payload.bundleMeta?.pluginVersion || '',
                sanitizedV3: payload.bundleMeta?.bundleVersion === 3 && privacyMode === 'sanitized'
            });
            existingUiTelemetry.performance = uiRedactor.sanitizeValue(
                'uiTelemetry.performance',
                'performance',
                collectClientPerformanceTelemetry()
            );
            existingUiTelemetry.requestErrors = uiRedactor.sanitizeValue(
                'uiTelemetry.requestErrors',
                'requestErrors',
                getRequestErrorDiagnosticsSnapshot()
            );
            existingUiTelemetry.requestActivity = uiRedactor.sanitizeValue(
                'uiTelemetry.requestActivity',
                'requestActivity',
                getStandardRequestDiagnosticsSnapshot()
            );
            existingUiTelemetry.browserConsoleErrors = uiRedactor.sanitizeValue(
                'uiTelemetry.browserConsoleErrors',
                'browserConsoleErrors',
                collectBrowserConsoleErrors({
                    pluginVersion: payload.bundleMeta?.pluginVersion || ''
                })
            );
            existingUiTelemetry.startupIncident = collectStartupIncident(uiRedactor);
            existingUiTelemetry.dockerDiagnostics = {
                compatibility: collectDockerCompatibilityDiagnostics(uiRedactor),
                pageSnapshot: collectDockerPageDiagnostics(uiRedactor),
                bulkUpdateTrace: collectDockerBulkUpdateTrace(uiRedactor),
                requestBundleTrace: collectDockerRequestBundleTrace(uiRedactor),
                traceHealth: collectDockerTraceHealth(uiRedactor),
                refreshDiagnostics: browserCollectors?.collectDockerRefreshDiagnostics?.(uiRedactor) || { available: false },
                previewContextBridge: collectDockerPreviewContextDiagnostics(uiRedactor)
            };
            existingUiTelemetry.dashboardLayout = collectDashboardLayoutDiagnostics(uiRedactor);
            existingUiTelemetry.dashboardVisual = collectDashboardVisualDiagnostics(uiRedactor, {
                pluginVersion: payload.bundleMeta?.pluginVersion || ''
            });
            existingUiTelemetry.runtimePageDiagnostics = collectRuntimePageDiagnostics(uiRedactor);
            existingUiTelemetry.dashboardLifecycle = collectDashboardLifecycleDiagnostics(uiRedactor);
            existingUiTelemetry.vmLifecycle = collectVmLifecycleDiagnostics(uiRedactor);
            existingUiTelemetry.downloadAttempts = collectDownloadAttempts(uiRedactor);
            existingUiTelemetry.runtimePerformance = collectRuntimePerformanceDiagnostics(uiRedactor);
            existingUiTelemetry.folderEditorDebug = uiRedactor.sanitizeValue(
                'uiTelemetry.folderEditorDebug',
                'folderEditorDebug',
                collectFolderEditorDebugDiagnostics()
            );
            existingUiTelemetry.theme = sanitizeThemeTelemetry(collectThemeTelemetrySnapshot(), privacyMode);
            existingUiTelemetry.localization = uiRedactor.sanitizeValue(
                'uiTelemetry.localization',
                'localization',
                getLocalizationDiagnosticsSnapshot()
            );
            payload.uiTelemetry = existingUiTelemetry;
            payload.healthAndHistory = (
                payload.healthAndHistory && typeof payload.healthAndHistory === 'object' && !Array.isArray(payload.healthAndHistory)
            ) ? payload.healthAndHistory : {};
            const diagnosticsSummary = getDiagnosticsSummary();
            if (
                payload.bundleMeta?.previewOnly === true
                && diagnosticsSummary
                && typeof diagnosticsSummary === 'object'
                && !Array.isArray(diagnosticsSummary)
            ) {
                payload.healthAndHistory.summary = { ...diagnosticsSummary };
            }
            payload.healthAndHistory.diagnosticDomains = buildDiagnosticDomains(payload);
            payload.redactionManifest.privacySelfCheck = buildUiTelemetryPrivacySelfCheck(
                existingUiTelemetry,
                privacyMode
            );
            return payload;
        };

        const finalizeV3SupportBundle = async (payload, serverManifest) => {
            const sanitized = payload.bundleMeta.privacyMode === 'sanitized';
            const manifest = payload.redactionManifest;
            const serverCheck = manifest.serverPrivacySelfCheck;
            if (sanitized && (serverCheck?.scope !== 'server' || !['passed', 'redacted'].includes(serverCheck.status))) {
                throw new Error('Support bundle privacy validation failed.');
            }
            const originalTimeline = payload.incidentTimeline;
            const originalTimelineCapture = payload.captureStatus.timeline;
            const browserCheck = buildUiTelemetryPrivacySelfCheck(payload.uiTelemetry, payload.bundleMeta.privacyMode);
            const omitBrowser = () => {
                payload.uiTelemetry = {};
                payload.incidentTimeline = originalTimeline;
                payload.captureStatus.timeline = originalTimelineCapture;
                browserCaptureUnavailable(payload);
                payload.healthAndHistory.diagnosticDomains = buildDiagnosticDomains(payload);
                for (const domain of ['runtimeRequests', 'theme', 'localization']) {
                    payload.healthAndHistory.diagnosticDomains.domains[domain] = { status: 'unavailable' };
                }
                for (const key of ['hashedFields', 'maskedFields', 'omittedFields', 'truncatedFields']) {
                    manifest[key] = serverManifest?.[key] || [];
                }
                appendRedactionManifestField(manifest, 'omittedFields', 'uiTelemetry');
            };
            if (browserCheck.status === 'failed') {
                omitBrowser();
            } else {
                payload.captureStatus.browser = { status: 'captured', capturedAt: new Date().toISOString() };
                await appendBrowserIncidentEvidence(payload, getStandardRequestDiagnosticsSnapshot(),
                    readClientDiagnosticsStorageRecord(storageKeys.dockerBulkUpdateTrace || ''));
                if (sanitized) boundBrowserEvidence(payload);
            }
            let bundleCheck = validateFinalBundlePrivacy(payload);
            if (bundleCheck.status === 'failed' && payload.captureStatus.browser.status === 'captured') {
                omitBrowser();
                bundleCheck = validateFinalBundlePrivacy(payload);
            }
            if (bundleCheck.status === 'failed') throw new Error('Support bundle privacy validation failed.');
            manifest.browserPrivacySelfCheck = browserCheck;
            manifest.privacySelfCheck = { ...bundleCheck, browserStatus: payload.captureStatus.browser.status };
            return payload;
        };

        return Object.freeze({
            collectSupportBundleUiTelemetry,
            finalizeV3SupportBundle,
            collectBrowserCapabilities,
            collectClientStorageDiagnostics,
            collectCurrentPageTelemetry,
            collectLoadedAssetTelemetry,
            collectBrowserConsoleErrors,
            collectStartupIncident,
            createUiTelemetryRedactor
        });
    };

    return Object.freeze({
        createApi,
        createUiTelemetryRedactor,
        buildUiTelemetryPrivacySelfCheck,
        sanitizeThemeTelemetry,
        normalizePrivacyMode,
        hashValue,
        SUPPORT_BUNDLE_UI_ID_KEYS,
        SUPPORT_BUNDLE_UI_NAME_KEYS,
        SUPPORT_BUNDLE_UI_URL_KEYS
    });
}));
