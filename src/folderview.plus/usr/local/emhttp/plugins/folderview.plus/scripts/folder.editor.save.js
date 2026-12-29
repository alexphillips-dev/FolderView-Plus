(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
        return;
    }
    const modules = root.FolderViewPlusFoundationModules ||= {};
    modules.editorSave ||= api.createApi(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const server = '/plugins/folderview.plus/server/';
    const lifetime = 30 * 60 * 1000;
    const key = type => 'fv.editor.pending.v1.' + type;
    const validType = type => type === 'docker' || type === 'vm';
    const validRevision = value => Number.isSafeInteger(value) && value >= 0;
    const validId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);

    // The stored envelope contains only the submitted folder and its revision fence.
    // Credentials and server URLs are always resolved afresh, never read from storage.
    const decode = (raw, type) => {
        if (!raw || raw.length > 131072) return null;
        try {
            const { created, data } = JSON.parse(raw);
            const age = Date.now() - created;
            if (!Number.isSafeInteger(created) || age < 0 || age >= lifetime
                || !validType(type) || data.type !== type || !validId(data.editorOperationId)
                || !validRevision(data.expectedRevision) || typeof data.content !== 'string'
                || (data.id !== undefined && (typeof data.id !== 'string' || !data.id.trim()))) return null;
            const folder = JSON.parse(data.content);
            if (typeof folder.name !== 'string' || !folder.name.trim() || !Array.isArray(folder.containers)) return null;
            const payload = { type, content: data.content, expectedRevision: data.expectedRevision,
                editorOperationId: data.editorOperationId, ...(data.id ? { id: data.id } : {}),
                ...(type === 'docker' ? { deferOrder: '1' } : {}) };
            return { created, folder, payload, raw };
        } catch (_error) { return null; }
    };

    const createApi = win => {
        const client = win.FolderViewPlusRequest;
        const doc = win.document;
        const surfaceT = (name, fallback) => win.FolderViewPlusI18n?.t?.(name, fallback) || fallback;
        const load = type => {
            const raw = win.sessionStorage.getItem(key(type));
            const draft = decode(raw, type);
            if (raw && !draft) win.sessionStorage.removeItem(key(type));
            return draft;
        };
        const remove = (type, raw) => {
            try {
                if (win.sessionStorage.getItem(key(type)) === raw) win.sessionStorage.removeItem(key(type));
            } catch (_error) { /* Storage may have been disabled after dispatch. */ }
        };
        const dispatch = data => {
            const { type } = data;
            if (!validType(type)) return false;
            let raw;
            try {
                const previous = load(type);
                if (previous) {
                    // Back/forward history can restore a create form before confirmation.
                    // Never overwrite the original or repeat the same operation.
                    if (previous.payload.id !== data.id) return false;
                    return previous.payload.content === data.content ? true : 'blocked';
                }
                if (win.location.pathname !== (type === 'docker' ? '/Docker/Folder' : '/VMs/Folder')
                    || !client?.sendPreparedFolderSave || !client.getJson || !win.crypto?.getRandomValues) return false;
                const bytes = win.crypto.getRandomValues(new Uint8Array(16));
                const editorOperationId = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
                const { content, expectedRevision, id } = data;
                raw = JSON.stringify({ created: Date.now(), data: { type, content, expectedRevision, id, editorOperationId } });
                const draft = decode(raw, type);
                if (!draft) return false;
                win.sessionStorage.setItem(key(type), raw);
                if (win.sessionStorage.getItem(key(type)) !== raw) {
                    remove(type, raw);
                    return false;
                }
                if (client.sendPreparedFolderSave(draft.payload) === true) return true;
            } catch (_error) { /* No usable draft or transport. Keep the editor open for the normal POST. */ }
            if (raw) remove(type, raw);
            return false;
        };

        const host = doc.getElementById('fvplus-editor-save');
        const type = host?.dataset.type;
        let draft;
        try { if (validType(type)) draft = load(type); } catch (_error) { /* No accessible draft. */ }
        // A foreground save has no pending draft. Use the same-origin editor route
        // only as a presentation hint, never as evidence of a successful write.
        const editorPath = type === 'docker' ? '/Docker/Folder' : '/VMs/Folder';
        let returning = !!draft || (validType(type) && doc.referrer?.split(/[?#]/, 1)[0] === win.location.origin + editorPath);
        const consumeEditorReturn = () => {
            const firstRender = returning;
            returning = false;
            return firstRender;
        };
        if (!draft) return Object.freeze({ dispatch, ready: null, consumeEditorReturn });
        const { payload, raw, folder, created } = draft;
        const { editorOperationId, expectedRevision } = payload;
        let active = true;
        let expiration;
        const current = () => {
            try { return active && Date.now() < created + lifetime && win.sessionStorage.getItem(key(type)) === raw; }
            catch (_error) { return false; }
        };
        const dispose = () => {
            active = false;
            win.clearTimeout(expiration);
            host.hidden = true;
            host.replaceChildren();
        };
        const clear = () => {
            remove(type, raw);
            dispose();
        };
        const element = (tag, text) => {
            const node = doc.createElement(tag);
            node.textContent = text;
            return node;
        };
        const button = (label, action) => {
            const node = element('button', label);
            node.type = 'button';
            node.addEventListener('click', action);
            return node;
        };
        const renderRecovery = (state) => {
            const title = state === 'conflict' ? surfaceT('legacy.surface.3a580cdc4b8de001', 'Folder state changed.')
                : surfaceT('docker.native-order.unconfirmed-title', 'The save could not be confirmed');
            const message = element('strong', title);
            message.setAttribute('role', 'alert');
            host.dataset.state = state;
            host.hidden = false;
            host.replaceChildren(message);
            // Runtime masking preferences may still be loading. Keep all names, links,
            // actions and other draft content out of the DOM and native controls.
            host.append(element('span', surfaceT('legacy.surface.1044a4c056d0d685', 'Members') + ' · ' + folder.containers.length));
            host.append(button(surfaceT('legacy.surface.0e91610117029a62', 'Refresh'), () => verify(false, true)));
            if (state === 'unknown') {
                host.append(button(surfaceT('diagnostics.actions.retry', 'Retry'), () => verify(true, true)));
            }
            host.append(button(surfaceT('common.repair.download-this-folder-configuration-4c9266', 'Download this folder configuration.'), () => {
                if (!current()) return;
                const link = element('a', '');
                link.download = 'folder-draft.json';
                link.href = win.URL.createObjectURL(new win.Blob([payload.content], { type: 'application/json' }));
                link.click();
                win.setTimeout(() => win.URL.revokeObjectURL(link.href), 30000);
            }));
            host.append(button(surfaceT('common.runtime.reset-unsaved-changes', 'Reset unsaved changes'), () => {
                if (current() && win.confirm(surfaceT('common.runtime.reset-unsaved-changes', 'Reset unsaved changes'))) clear();
            }));
        };
        const confirmation = (saved, revision) => {
            if (!validRevision(saved) || !validRevision(revision) || saved < expectedRevision
                || saved > expectedRevision + 1 || saved > revision) return 'offline';
            return saved === revision ? 'committed' : 'conflict';
        };
        const status = async () => {
            const result = await client.getJson(server + 'read.php', {
                data: { type, editorOperationId }, cache: false, retries: 0, timeoutMs: 2000
            });
            if (result?.ok !== true || result.editorOperationId !== editorOperationId
                || !validRevision(result.folderRevision) || !['committed', 'unknown'].includes(result.state)) return 'offline';
            if (result.state === 'committed') return confirmation(result.savedRevision, result.folderRevision);
            return result.folderRevision === expectedRevision ? 'unknown' : 'conflict';
        };
        let busy = false;
        const verify = async (retry = false, manual = false) => {
            if (busy || !current()) return;
            busy = true;
            let state = 'offline';
            try {
                // The tab can load while the write settles. Only recovery needs a visible panel.
                if (manual) host.hidden = true;
                // A fast redirect can beat the original POST to the lock. Poll reads only.
                const started = Date.now();
                state = await status();
                for (const delay of [150, 450, 900]) {
                    if (manual || state !== 'unknown' || !current() || Date.now() - started > 1800) break;
                    await new Promise(resolve => win.setTimeout(resolve, delay));
                    if (!current()) return;
                    state = await status();
                }
                if (retry && current() && state === 'unknown') {
                    // This is the only recovery write. Require explicit intent, a fresh
                    // receipt check, the original revision and a new one-time nonce.
                    const response = await client.postJson(server + (payload.id ? 'update.php' : 'create.php'), payload, { retries: 0 });
                    state = response?.ok === true && response.editorOperationId === editorOperationId
                        ? confirmation(response.savedRevision, response.metadata?.folderRevision) : 'offline';
                }
            } catch (_error) {
                // No transport error is proof that a write failed.
                state = 'offline';
            } finally {
                busy = false;
            }
            if (!current()) return;
            if (state === 'committed') {
                clear();
                // A manual recovery can complete after an older snapshot was rendered.
                if (manual) win.location.reload();
            } else renderRecovery(state);
        };
        expiration = win.setTimeout(clear, Math.max(0, created + lifetime - Date.now()));
        win.addEventListener('pagehide', event => {
            dispose();
            if (event.persisted) win.addEventListener('pageshow', () => win.location.reload(), { once: true });
        }, { once: true });
        return Object.freeze({ dispatch, ready: verify().catch(() => {}), consumeEditorReturn });
    };
    return Object.freeze({ createApi });
}));
