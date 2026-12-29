(() => {
    const DEFAULT_TOKEN_STORAGE_KEY = 'fv.request.token';
    const DEFAULT_TIMEOUT_MS = 15000;
    const DEFAULT_GET_RETRIES = 1;
    const DEFAULT_MUTATION_RETRIES = 0;
    const DEFAULT_RETRY_DELAY_MS = 220;
    const MAX_DIAGNOSTICS = 100;
    const RETRYABLE_STATUS_CODES = new Set([0, 408, 425, 429, 500, 502, 503, 504]);
    const TRACE_HEADER_NAME = 'X-FV-Trace';
    const TRACE_PAYLOAD_KEY = '_fv_trace';
    const TRANSACTION_HEADER_NAME = 'X-FV-Transaction';
    const TRANSACTION_PAYLOAD_KEY = '_fv_transaction';
    const NONCE_HEADER_NAME = 'X-FV-Nonce';
    const NONCE_PAYLOAD_KEY = '_fv_nonce';
    const NONCE_ENDPOINT = '/plugins/folderview.plus/server/security.php';
    const FOLDER_UPDATE_ENDPOINT = '/plugins/folderview.plus/server/update.php';
    const FOLDER_CREATE_ENDPOINT = '/plugins/folderview.plus/server/create.php';
    const FOLDER_KEEPALIVE_BYTES = 60 * 1024;
    const requestDiagnostics = [];
    let securityPrefilterConfigured = false;
    const transport = window.FolderViewPlusFoundationModules.requestTransport.createApi({ window });
    const { toAjaxPromise } = transport;

    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
    const newTraceId = () => {
        const rand = Math.random().toString(16).slice(2, 10);
        return `fv-${Date.now().toString(36)}-${rand}`;
    };
    const transactionIdForTrace = (traceId) => `tx-${String(traceId || '').replace(/^fv-/, '').slice(0, 80)}`;
    const failureApi = window.FolderViewPlusFoundationModules.requestDiagnostics.createApi({ window, requestDiagnostics, extractServerErrorMessage: error => extractServerErrorMessage(error) });
    const { failureDiagnostics, classifyFailure, failureMessage, translate, formatAjaxError } = failureApi;

    const sanitizeDiagnosticUrl = (url) => {
        const raw = String(url || '').trim();
        if (!raw) {
            return '';
        }
        try {
            return new URL(raw, window.location?.origin || 'http://localhost').pathname;
        } catch (_error) {
            return raw.split(/[?#]/, 1)[0].slice(0, 240);
        }
    };

    const recordDiagnostic = (entry = {}) => {
        requestDiagnostics.push({
            at: new Date().toISOString(),
            method: String(entry.method || 'GET').toUpperCase(),
            endpoint: sanitizeDiagnosticUrl(entry.url),
            outcome: String(entry.outcome || 'unknown'),
            status: Math.max(0, Number(entry.status) || 0),
            durationMs: Math.max(0, Number(entry.durationMs) || 0),
            attempts: Math.max(1, Number(entry.attempts) || 1),
            traceId: String(entry.traceId || '').slice(0, 96),
            transactionId: String(entry.transactionId || '').slice(0, 96),
            phase: ['token', 'nonce', 'request'].includes(entry.phase) ? entry.phase : 'request',
            failureSource: ['folderview-plus', 'unraid', 'transport', 'client'].includes(entry.failureSource) ? entry.failureSource : '',
            reasonCode: failureApi.isKnownReason(entry.reasonCode) ? entry.reasonCode : ''
        });
        if (requestDiagnostics.length > MAX_DIAGNOSTICS) {
            requestDiagnostics.splice(0, requestDiagnostics.length - MAX_DIAGNOSTICS);
        }
        if (entry.reasonCode && entry.reasonCode !== 'aborted') {
            failureApi.persist();
        }
    };

    const getDiagnostics = () => requestDiagnostics.map((entry) => ({ ...entry }));
    const clearDiagnostics = () => {
        requestDiagnostics.splice(0, requestDiagnostics.length);
        failureApi.clear();
    };

    const buildUrl = (url, query = {}) => {
        const raw = String(url || '').trim();
        if (!raw) {
            throw new Error('Request URL is required.');
        }
        const hashIndex = raw.indexOf('#');
        const hash = hashIndex >= 0 ? raw.slice(hashIndex) : '';
        const withoutHash = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
        const separator = withoutHash.includes('?') ? '&' : '?';
        const params = new URLSearchParams();
        Object.entries(query && typeof query === 'object' ? query : {}).forEach(([key, value]) => {
            if (value === undefined || value === null || value === '') {
                return;
            }
            if (Array.isArray(value)) {
                value.forEach((item) => params.append(key, String(item)));
                return;
            }
            params.set(key, String(value));
        });
        const encoded = params.toString();
        return encoded ? `${withoutHash}${separator}${encoded}${hash}` : raw;
    };

    const isMetaTag = (node) => (
        node
        && typeof node === 'object'
        && typeof node.content === 'string'
    );

    const getOptionalRequestToken = (_tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY) => {
        const metaToken = document.querySelector('meta[name="fv-request-token"]');
        if (isMetaTag(metaToken)) {
            return String(metaToken.content || '').trim();
        }
        return '';
    };

    const buildHeaders = (
        extraHeaders = {},
        tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY,
        resolvedToken = '',
        traceId = '',
        nonce = ''
    ) => {
        const headers = {
            'X-FV-Request': '1',
            ...(extraHeaders || {})
        };
        const token = String(resolvedToken || getOptionalRequestToken(tokenStorageKey) || '').trim();
        if (token) {
            headers['X-FV-Token'] = token;
        }
        const trace = String(traceId || '').trim();
        if (trace) {
            headers[TRACE_HEADER_NAME] = trace;
            headers[TRANSACTION_HEADER_NAME] = transactionIdForTrace(trace);
        }
        const safeNonce = String(nonce || '').trim();
        if (safeNonce) {
            headers[NONCE_HEADER_NAME] = safeNonce;
        }
        return headers;
    };

    const isPlainObject = (value) => (
        value !== null
        && typeof value === 'object'
        && Object.prototype.toString.call(value) === '[object Object]'
    );

    const addMutationPayloadMarkers = (method, data, token, traceId = '', nonce = '') => {
        if (String(method || '').toUpperCase() !== 'POST') {
            return data;
        }
        const safeToken = String(token || '').trim();
        const safeTraceId = String(traceId || '').trim();
        const safeTransactionId = safeTraceId ? transactionIdForTrace(safeTraceId) : '';
        const safeNonce = String(nonce || '').trim();
        if (typeof FormData !== 'undefined' && data instanceof FormData) {
            if (!data.has('_fv_request')) {
                data.append('_fv_request', '1');
            }
            if (safeToken && !data.has('token')) {
                data.append('token', safeToken);
            }
            if (safeTraceId && !data.has(TRACE_PAYLOAD_KEY)) {
                data.append(TRACE_PAYLOAD_KEY, safeTraceId);
            }
            if (safeTransactionId && !data.has(TRANSACTION_PAYLOAD_KEY)) {
                data.append(TRANSACTION_PAYLOAD_KEY, safeTransactionId);
            }
            if (safeNonce && !data.has(NONCE_PAYLOAD_KEY)) {
                data.append(NONCE_PAYLOAD_KEY, safeNonce);
            }
            return data;
        }
        if (typeof URLSearchParams !== 'undefined' && data instanceof URLSearchParams) {
            if (!data.has('_fv_request')) {
                data.set('_fv_request', '1');
            }
            if (safeToken && !data.has('token')) {
                data.set('token', safeToken);
            }
            if (safeTraceId && !data.has(TRACE_PAYLOAD_KEY)) {
                data.set(TRACE_PAYLOAD_KEY, safeTraceId);
            }
            if (safeTransactionId && !data.has(TRANSACTION_PAYLOAD_KEY)) {
                data.set(TRANSACTION_PAYLOAD_KEY, safeTransactionId);
            }
            if (safeNonce && !data.has(NONCE_PAYLOAD_KEY)) {
                data.set(NONCE_PAYLOAD_KEY, safeNonce);
            }
            return data;
        }
        const payload = isPlainObject(data) ? { ...data } : {};
        if (!Object.prototype.hasOwnProperty.call(payload, '_fv_request')) {
            payload._fv_request = '1';
        }
        if (safeToken && !Object.prototype.hasOwnProperty.call(payload, 'token')) {
            payload.token = safeToken;
        }
        if (safeTraceId && !Object.prototype.hasOwnProperty.call(payload, TRACE_PAYLOAD_KEY)) {
            payload[TRACE_PAYLOAD_KEY] = safeTraceId;
        }
        if (safeTransactionId && !Object.prototype.hasOwnProperty.call(payload, TRANSACTION_PAYLOAD_KEY)) {
            payload[TRANSACTION_PAYLOAD_KEY] = safeTransactionId;
        }
        if (safeNonce && !Object.prototype.hasOwnProperty.call(payload, NONCE_PAYLOAD_KEY)) {
            payload[NONCE_PAYLOAD_KEY] = safeNonce;
        }
        return payload;
    };

    const configureSecurityHeaders = ({ tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY } = {}) => {
        if (securityPrefilterConfigured || !window.$ || typeof window.$.ajaxPrefilter !== 'function') {
            return;
        }
        securityPrefilterConfigured = true;
        window.$.ajaxPrefilter((options = {}) => {
            if (!transport.isPluginUrl(options.url)) {
                return;
            }
            options.headers = buildHeaders(options.headers || {}, tokenStorageKey);
        });
    };

    const requestValue = (data, name) => {
        if (typeof FormData !== 'undefined' && data instanceof FormData) {
            return data.get(name);
        }
        if (typeof URLSearchParams !== 'undefined' && data instanceof URLSearchParams) {
            return data.get(name);
        }
        if (isPlainObject(data)) {
            return data[name];
        }
        return null;
    };

    const resolveMutationTarget = (url, data) => {
        const parsed = new URL(String(url || ''), window.location?.origin || 'http://localhost');
        const segments = parsed.pathname.split('/').filter(Boolean);
        const endpoint = String(segments[segments.length - 1] || '').trim().toLowerCase();
        const action = String(requestValue(data, 'action') ?? parsed.searchParams.get('action') ?? '').trim().toLowerCase();
        return { endpoint, action };
    };

    const requestMutationNonce = async (url, data, token, signal, traceId, timeoutMs) => {
        const target = resolveMutationTarget(url, data);
        if (!target.endpoint.endsWith('.php')) {
            throw new Error('Mutation nonce target is invalid.');
        }
        const noncePayload = addMutationPayloadMarkers('POST', {
            action: 'issue_nonce',
            endpoint: target.endpoint,
            targetAction: target.action
        }, token, traceId);
        const response = await toAjaxPromise({
            url: NONCE_ENDPOINT,
            method: 'POST',
            data: noncePayload,
            timeout: timeoutMs,
            headers: transport.mutationHeaders(NONCE_ENDPOINT, buildHeaders({}, DEFAULT_TOKEN_STORAGE_KEY, token, traceId)),
            dataType: 'json'
        }, signal);
        const payload = response?.data;
        const nonce = String(payload?.nonce || payload?.data?.nonce || '').trim();
        if (!/^[a-f0-9]{64}$/.test(nonce)) {
            throw Object.assign(new Error('A valid one-time mutation nonce was not returned.'), {
                reasonCode: 'nonce-response-invalid', jqXHR: response?.jqXHR
            });
        }
        return { nonce, details: payload };
    };

    // A speculative nonce must never delay a submit, outlive its page or be reused.
    const preparedFolders = new Map();
    const prepareFolder = async (url, { id, type, expectedRevision } = {}) => {
        if (preparedFolders.has(url) || !['docker', 'vm'].includes(type)
            || (url === FOLDER_UPDATE_ENDPOINT ? typeof id !== 'string' || !id.trim() : id !== undefined)
            || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) return;
        const entry = { id, type, expectedRevision, started: Date.now() };
        entry.discard = () => {
            if (preparedFolders.get(url) !== entry) return;
            preparedFolders.delete(url);
            window.clearTimeout?.(entry.timer);
            window.removeEventListener?.('pagehide', entry.discard);
        };
        try {
            entry.token = getOptionalRequestToken();
            if (!entry.token) return;
            entry.csrf = transport.requireMutationContext(url);
            preparedFolders.set(url, entry);
            window.addEventListener?.('pagehide', entry.discard);
            const { nonce, details } = await requestMutationNonce(url, {}, entry.token, null, newTraceId(), DEFAULT_TIMEOUT_MS);
            if (preparedFolders.get(url) !== entry) return;
            // Cap lifetime locally even if the server clock is ahead. Leave headroom for dispatch.
            entry.expires = Math.min(Date.parse(details.expiresAt) - DEFAULT_TIMEOUT_MS, entry.started + 90000);
            if (details.ok !== true || details.endpoint !== url.split('/').pop() || details.action !== ''
                || !(entry.expires > Date.now())) return entry.discard();
            entry.nonce = nonce;
            entry.timer = window.setTimeout?.(entry.discard, entry.expires - Date.now());
        } catch (_error) {
            entry.discard();
        }
    };
    const takeFolderNonce = (url, data, token, csrf) => {
        const entry = preparedFolders.get(url);
        entry?.discard();
        const now = Date.now();
        return entry?.nonce && now >= entry.started && now < entry.expires
            && entry.token === token && entry.csrf === csrf && data.action === undefined
            && entry.id === data.id && entry.type === data.type && entry.expectedRevision === data.expectedRevision
            ? entry.nonce : '';
    };

    const shouldRetryError = (error) => {
        const textStatus = String(error?.textStatus || '').toLowerCase();
        const status = Number(error?.jqXHR?.status || 0);
        if (textStatus === 'abort' || textStatus === 'parsererror') {
            return false;
        }
        if (textStatus === 'timeout') {
            return true;
        }
        return RETRYABLE_STATUS_CODES.has(status);
    };

    const extractServerErrorMessage = (error) => {
        const responseJson = error?.jqXHR?.responseJSON;
        if (responseJson && typeof responseJson === 'object') {
            const jsonMessage = responseJson.error || responseJson.message || responseJson.detail || '';
            if (jsonMessage) {
                return String(jsonMessage).trim();
            }
        }

        const responseText = String(error?.jqXHR?.responseText || '').trim();
        if (!responseText) {
            return '';
        }

        try {
            const parsed = JSON.parse(responseText);
            if (parsed && typeof parsed === 'object') {
                const parsedMessage = parsed.error || parsed.message || parsed.detail || '';
                if (parsedMessage) {
                    return String(parsedMessage).trim();
                }
            }
        } catch (_ignored) {
            // Plain-text response; keep fallback below.
        }

        const firstLine = responseText.split(/\r?\n/).find((line) => String(line || '').trim() !== '');
        if (!firstLine) {
            return '';
        }
        const trimmed = String(firstLine).trim();
        return trimmed.length > 240 ? `${trimmed.slice(0, 237)}...` : trimmed;
    };



    const classifyUnexpectedResponseFailure = (error, failure) => {
        const { reasonCode } = failure;
        const xhr = error?.jqXHR;
        const status = Number(xhr?.status || 0);
        if (status < 200 || status >= 300
            || !['unexpected-response', 'nonce-response-invalid'].includes(reasonCode)) return failure;
        if (xhr.getResponseHeader?.('X-FV-API-Contract') || xhr.getResponseHeader?.('X-FV-Trace')) {
            return { failureSource: 'folderview-plus', reasonCode };
        }
        const body = String(error.responseBody ?? xhr.responseText ?? '').slice(0, 32768);
        // Require a host login form before attributing unexpected output to an expired session.
        if (/<form\b[^>]*\baction\s*=\s*["']\/login(?:\.php)?(?:[?"'])/i.test(body)
            && /<input\b[^>]*\btype\s*=\s*["']?password\b/i.test(body)) {
            return { failureSource: 'unraid', reasonCode: 'authentication-required' };
        }
        return { failureSource: 'client', reasonCode };
    };

    const reportFailure = (error, { method, url, traceId, transactionId, phase = 'request', startedAt, attempts = 1 }) => {
        const classified = classifyFailure(error);
        const failure = transport.isPluginUrl(url)
            ? classifyUnexpectedResponseFailure(error, classified)
            : classified;
        const formatted = formatAjaxError(error, url, traceId);
        Object.assign(formatted, failure, { phase, method, attempts, traceId, transactionId, retryable: failure.failureSource === 'transport' && shouldRetryError(error) });
        const message = failureMessage(failure.reasonCode);
        if (message) {
            formatted.message = `${message} ${translate('request.failure.support-code', 'Support code: $1', `FVPLUS/${phase}/${failure.reasonCode}`)}`;
        } else if (failure.reasonCode === 'unexpected-response') {
            const endpoint = sanitizeDiagnosticUrl(url);
            formatted.message = error.responseFormat === 'blob'
                ? `Unexpected binary response from ${endpoint}.`
                : `Invalid JSON response from ${endpoint}.`;
        }
        formatted.status = Number(error?.jqXHR?.status || formatted.status || 0);
        formatted.httpStatus = formatted.status;
        recordDiagnostic({
            method, url, phase, ...failure, traceId, transactionId, attempts,
            outcome: failure.reasonCode === 'aborted' ? 'aborted' : 'error',
            status: formatted.status, durationMs: Date.now() - startedAt
        });
        return formatted;
    };

    const request = async ({
        method = 'GET',
        url,
        data = undefined,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        retries = null,
        retryDelayMs = DEFAULT_RETRY_DELAY_MS,
        headers = {},
        tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY,
        cache = undefined,
        processData = undefined,
        contentType = undefined,
        dataType = undefined,
        xhr = undefined,
        xhrFields = undefined,
        signal = null,
        onRequest = null,
        onProgress = null,
        readOnlyPost = false,
        parseMutationJson = false,
        parseResponse = parseMutationJson ? parseResponseJson : null
    }) => {
        if (!url) {
            throw new Error('Request URL is required.');
        }
        const normalizedMethod = String(method || 'GET').toUpperCase();
        const defaultRetries = ['GET', 'HEAD'].includes(normalizedMethod)
            ? DEFAULT_GET_RETRIES
            : DEFAULT_MUTATION_RETRIES;
        const safeRetries = retries === null || retries === undefined
            ? defaultRetries
            : Math.max(0, Number(retries) || 0);
        const safeTimeoutMs = Math.max(1000, Number(timeoutMs) || DEFAULT_TIMEOUT_MS);
        const startedAt = Date.now();
        let lastError = null;
        let attempts = 0;
        const token = getOptionalRequestToken(tokenStorageKey);
        const traceId = newTraceId();
        const transactionId = transactionIdForTrace(traceId);
        let nonce = '';
        let phase = normalizedMethod === 'POST' ? 'token' : 'request';
        try {
            if (signal?.aborted === true) throw { textStatus: 'abort' };
            if (!transport.isSameOrigin(url)) throw Object.assign(new Error(), { reasonCode: 'origin-mismatch' });
            if (normalizedMethod === 'POST') {
                if (!token) throw Object.assign(new Error('A mutation request token is required.'), { reasonCode: 'plugin-token-missing' });
                const csrf = transport.requireMutationContext(url);
                if (!readOnlyPost) {
                    phase = 'nonce';
                    if (preparedFolders.has(url) && parseMutationJson && !safeRetries && isPlainObject(data)) {
                        nonce = takeFolderNonce(url, data, token, csrf);
                    }
                    if (!nonce) nonce = (await requestMutationNonce(url, data, token, signal, traceId, safeTimeoutMs)).nonce;
                }
            }
        } catch (error) {
            throw reportFailure(error, { method: normalizedMethod, url, traceId, transactionId, phase, startedAt });
        }
        const payload = addMutationPayloadMarkers(normalizedMethod, data, token, traceId, nonce);

        for (let attempt = 0; attempt <= safeRetries; attempt += 1) {
            attempts = attempt + 1;
            try {
                const ajaxOptions = {
                    url,
                    method: normalizedMethod,
                    data: payload instanceof URLSearchParams ? payload.toString() : payload,
                    timeout: safeTimeoutMs,
                    headers: normalizedMethod === 'POST'
                        ? transport.mutationHeaders(url, buildHeaders(headers, tokenStorageKey, token, traceId, nonce))
                        : buildHeaders(headers, tokenStorageKey, token, traceId, nonce)
                };
                if (typeof cache === 'boolean') ajaxOptions.cache = cache;
                if (typeof processData === 'boolean') ajaxOptions.processData = processData;
                if (contentType !== undefined) ajaxOptions.contentType = contentType;
                if (dataType !== undefined) ajaxOptions.dataType = dataType;
                if (typeof xhr === 'function') ajaxOptions.xhr = xhr;
                if (xhrFields && typeof xhrFields === 'object') ajaxOptions.xhrFields = { ...xhrFields };
                if (xhrFields?.responseType === 'blob') ajaxOptions.responseFields = { binary: 'response' };
                const multipart = typeof FormData !== 'undefined' && payload instanceof FormData;
                const response = multipart
                    ? await transport.toMultipartPromise(ajaxOptions, signal, onRequest, onProgress)
                    : await toAjaxPromise(ajaxOptions, signal, onRequest, onProgress);
                response.traceId = traceId;
                response.transactionId = transactionId;
                let result = response;
                if (typeof parseResponse === 'function') {
                    try {
                        result = await parseResponse(response, url);
                    } catch (error) {
                        throw Object.assign(new Error(), {
                            jqXHR: response.jqXHR,
                            responseBody: error?.responseBody ?? response.data,
                            responseFormat: dataType === 'binary' ? 'blob' : 'json',
                            textStatus: 'parsererror',
                            reasonCode: 'unexpected-response'
                        });
                    }
                }
                if (signal?.aborted === true) throw { textStatus: 'abort' };
                recordDiagnostic({
                    method: normalizedMethod,
                    url,
                    outcome: 'ok',
                    status: response?.jqXHR?.status,
                    durationMs: Date.now() - startedAt,
                    attempts,
                    traceId,
                    transactionId
                });
                return result;
            } catch (error) {
                lastError = error;
                const shouldRetry = attempt < safeRetries && shouldRetryError(error);
                if (!shouldRetry) {
                    throw reportFailure(error, { method: normalizedMethod, url, traceId, transactionId, startedAt, attempts });
                }
                await wait((attempt + 1) * retryDelayMs);
            }
        }

        const formatted = formatAjaxError(lastError, url, traceId);
        formatted.method = normalizedMethod;
        formatted.attempts = attempts;
        formatted.retryable = shouldRetryError(lastError);
        recordDiagnostic({
            method: normalizedMethod,
            url,
            outcome: 'error',
            status: lastError?.jqXHR?.status,
            durationMs: Date.now() - startedAt,
            attempts,
            traceId,
            transactionId
        });
        throw formatted;
    };

    const parseJsonStrict = (payload, url) => {
        if (typeof payload === 'string') {
            const trimmed = payload.replace(/^\uFEFF/, '').trim();
            if (!trimmed) {
                throw new Error(`JSON response from ${url} was empty.`);
            }
            try {
                return JSON.parse(trimmed);
            } catch (error) {
                throw new Error(`Invalid JSON response from ${url}: ${error?.message || error}`);
            }
        }
        if (payload && typeof payload === 'object') {
            return payload;
        }
        throw new Error(`Unexpected JSON response type from ${url}.`);
    };

    const parseResponseJson = (response, url) => {
        const parsed = parseJsonStrict(response?.data, url);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return parsed;
        }
        if (!parsed.traceId && response?.traceId) parsed.traceId = response.traceId;
        if (!parsed.transactionId && response?.transactionId) parsed.transactionId = response.transactionId;
        return parsed;
    };

    const parseResponseBlob = async (response, expectJsonAttachment) => {
        const blob = response?.data;
        if (typeof Blob === 'undefined' || !(blob instanceof Blob) || blob.size === 0) throw new Error();
        const mediaType = String(response.jqXHR?.getResponseHeader?.('Content-Type') || blob.type).split(';', 1)[0].trim().toLowerCase();
        const attachment = /^\s*attachment(?:\s*;|\s*$)/i.test(response.jqXHR?.getResponseHeader?.('Content-Disposition') || '');
        const html = mediaType === 'text/html' || mediaType === 'application/xhtml+xml';
        if ((!attachment && html) || (expectJsonAttachment && (!attachment || mediaType !== 'application/json'))) {
            const responseBody = await blob.slice(0, 32768).text();
            throw Object.assign(new Error(), { responseBody });
        }
        if (expectJsonAttachment) {
            const responseBody = await blob.text();
            try {
                const parsed = parseJsonStrict(responseBody, '');
                if (!parsed || typeof parsed !== 'object' || parsed.ok === false) throw new Error();
            } catch (_error) {
                throw Object.assign(new Error(), { responseBody: responseBody.slice(0, 32768) });
            }
        }
        return blob;
    };

    const get = (url, { data, timeoutMs, retries, retryDelayMs, headers, tokenStorageKey, cache, signal } = {}, json) =>
        request({ method: 'GET', url, data, timeoutMs, retries, retryDelayMs, headers, tokenStorageKey, cache, signal,
            ...(json ? { dataType: 'text', parseResponse: parseResponseJson } : {}) });

    const getText = async (url, options) => (await get(url, options, false)).data;
    const getJson = async (url, options) => get(url, options, true);

    const post = (url, data, { timeoutMs, retries, retryDelayMs, headers, tokenStorageKey, signal } = {}, parseMutationJson) =>
        request({ method: 'POST', url, data, timeoutMs, retries, retryDelayMs, headers, tokenStorageKey, signal, parseMutationJson });

    const postText = async (url, data = {}, options) => (await post(url, data, options, false)).data;
    const postJson = async (url, data = {}, options) => post(url, data, options, true);

    const postBlob = async (url, data = {}, {
        timeoutMs = DEFAULT_TIMEOUT_MS,
        headers = {},
        tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY,
        signal = null,
        expectJsonAttachment = false
    } = {}) => {
        return request({
            method: 'POST',
            url,
            data,
            timeoutMs,
            retries: 0,
            headers,
            tokenStorageKey,
            signal,
            dataType: 'binary',
            xhrFields: { responseType: 'blob' },
            parseResponse: (response) => parseResponseBlob(response, expectJsonAttachment)
        });
    };

    const uploadJson = async (url, data, {
        timeoutMs = 30000,
        headers = {},
        tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY,
        signal = null,
        onProgress = null,
        onRequest = null
    } = {}) => {
        const multipart = typeof FormData !== 'undefined' && data instanceof FormData;
        return request({
            method: 'POST',
            url,
            data,
            timeoutMs,
            retries: 0,
            headers,
            tokenStorageKey,
            cache: false,
            processData: !multipart,
            contentType: multipart ? false : 'application/x-www-form-urlencoded; charset=UTF-8',
            dataType: 'text',
            signal,
            onRequest,
            onProgress,
            parseMutationJson: true
        });
    };

    const sendKeepalive = (url, data = {}, {
        headers = {},
        tokenStorageKey = DEFAULT_TOKEN_STORAGE_KEY,
        maxEncodedBytes = 0,
        nonce = requestValue(data, NONCE_PAYLOAD_KEY) || ''
    } = {}) => {
        if (!url) {
            return false;
        }
        const startedAt = Date.now();
        const token = getOptionalRequestToken(tokenStorageKey);
        const traceId = newTraceId();
        const transactionId = transactionIdForTrace(traceId);
        try {
            if (!token) throw Object.assign(new Error(), { reasonCode: 'plugin-token-missing' });
            transport.requireMutationContext(url);
            // Synchronous keepalive callers must supply an already issued one-time nonce.
            if (!/^[a-f0-9]{64}$/.test(nonce)) throw Object.assign(new Error(), { reasonCode: 'nonce-invalid' });
        } catch (error) {
            reportFailure(error, { method: 'POST', url: transport.isPluginUrl(url) ? url : '', traceId, transactionId, phase: 'token', startedAt });
            return false;
        }
        const markedPayload = addMutationPayloadMarkers('POST', data, token, traceId, nonce);
        const body = (
            (typeof FormData !== 'undefined' && markedPayload instanceof FormData)
            || (typeof URLSearchParams !== 'undefined' && markedPayload instanceof URLSearchParams)
        ) ? markedPayload : new URLSearchParams(Object.entries(markedPayload || {}).map(([key, value]) => [key, String(value)]));
        if (maxEncodedBytes) {
            // URLSearchParams encodes the entire form as ASCII, including the host's CSRF field.
            body.set('csrf_token', transport.requireMutationContext(url));
            if (body.toString().length > maxEncodedBytes) return false;
        }
        return transport.queueKeepalive(url, body, buildHeaders(headers, tokenStorageKey, token, traceId, nonce), (outcome) => {
            try {
                recordDiagnostic({ method: 'POST', url, ...outcome,
                    durationMs: Date.now() - startedAt, attempts: 1, traceId, transactionId });
            } catch (_error) { /* An accepted beacon must never be repeated because diagnostics failed. */ }
        });
    };

    const sendPreparedFolderSave = (data) => {
        try {
            if (!isPlainObject(data)) return false;
            const payload = { ...data };
            const { id, content, editorOperationId, deferOrder } = payload;
            if (typeof editorOperationId !== 'string' || !/^[a-f0-9]{32}$/.test(editorOperationId)
                || typeof content !== 'string' || content.length > FOLDER_KEEPALIVE_BYTES || !isPlainObject(JSON.parse(content))
                || (deferOrder !== undefined && (deferOrder !== '1' || payload.type !== 'docker'))
                || Object.keys(payload).some(key => !['id', 'type', 'content', 'editorOperationId', 'expectedRevision', 'deferOrder'].includes(key))) return false;
            if (id === undefined) delete payload.id;
            if (deferOrder === undefined) delete payload.deferOrder;
            const url = id === undefined ? FOLDER_CREATE_ENDPOINT : FOLDER_UPDATE_ENDPOINT;
            const nonce = takeFolderNonce(url, payload, getOptionalRequestToken(), transport.requireMutationContext(url));
            return !!nonce && sendKeepalive(url, payload, { nonce, maxEncodedBytes: FOLDER_KEEPALIVE_BYTES });
        } catch (_error) {
            return false;
        }
    };

    const prepareKeepalive = async (url, data = {}, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) => {
        const token = getOptionalRequestToken();
        if (!token) throw Object.assign(new Error(), { reasonCode: 'plugin-token-missing' });
        transport.requireMutationContext(url);
        const { nonce } = await requestMutationNonce(url, data, token, null, newTraceId(), timeoutMs);
        let used = false;
        return () => {
            if (used) return false;
            used = true;
            return sendKeepalive(url, data, { nonce });
        };
    };

    window.FolderViewPlusRequest = Object.freeze({
        configureSecurityHeaders,
        newTraceId,
        buildUrl,
        request,
        getText, postText, getJson, postJson,
        postBlob, uploadJson,
        prepareFolderUpdate: target => prepareFolder(FOLDER_UPDATE_ENDPOINT, target),
        prepareFolderCreate: target => prepareFolder(FOLDER_CREATE_ENDPOINT, target),
        sendPreparedFolderSave,
        prepareKeepalive, sendKeepalive,
        diagnostics: getDiagnostics,
        failureDiagnostics,
        clearDiagnostics
    });

    configureSecurityHeaders();
})();
