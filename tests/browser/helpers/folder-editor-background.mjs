import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const api = '/plugins/folderview.plus/server/';
const nonce = 'a'.repeat(64);
// Keep styles readable by the accessibility scanner on each temporary origin.
const stylesheet = readFileSync(new URL('../../../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/editor-save.css', import.meta.url), 'utf8');
const scripts = ['folderviewplus.request-diagnostics', 'folderviewplus.request-transport',
    'folderviewplus.request', 'folder.editor.submit', 'folder.editor.save'];
const documentFor = (baseUrl, type, editing) => `<!doctype html><html lang="en"><title>Folder fixture</title>
    <link rel="icon" href="data:,"><style>${stylesheet}</style>
    <meta name="fv-request-token" content="fixture-token"><main><h1>Folders</h1>
    ${editing ? '<form><button>Save</button></form><div id="fvFolderSaveStatus"></div>'
        : `<div hidden id="fvplus-editor-save" data-type="${type}"></div>`}</main>
    <script>window.csrf_token = 'fixture-csrf';
    const panel = document.getElementById('fvplus-editor-save');
    if (panel) new MutationObserver(records => {
        if (records.some(record => record.oldValue === null)) document.body.dataset.saveFlash = 'true';
    }).observe(panel, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    </script><script src="${baseUrl}/vendor/jquery.js"></script>
    ${scripts.map(name => `<script src="${baseUrl}/plugin/scripts/${name}.js"></script>`).join('')}</html>`;

async function bindEditor(type) {
    const client = window.FolderViewPlusRequest;
    const id = type === 'docker' ? 'fixture' : '';
    const target = { type, expectedRevision: 7 };
    if (id) await client.prepareFolderUpdate({ ...target, id });
    else await client.prepareFolderCreate(target);
    const submit = window.FolderViewPlusFoundationModules.folderEditorSubmit.createSubmitHandler({
        window, getState: () => ({ type, activeFolderEditorFolderId: id, folderId: id, initialSnapshot: 'before',
            folderEditorExpectedFolderRevision: 7, allFoldersById: { fixture: { name: 'Original' } } }),
        validateForm: () => true, computeFormSnapshot: () => 'after', normalizeFolderRecordForEditor: value => value,
        buildFolderPayloadFromForm: () => ({ name: 'PrivateFolder', containers: ['PrivateMemberA', 'PrivateMemberB'] }),
        setSuppressUnloadPrompt() {}, securePost: client.postJson, extractAjaxErrorMessage: () => 'Unexpected fallback'
    });
    const form = document.querySelector('form');
    form.addEventListener('submit', event => { event.preventDefault(); void submit(form); });
}

export async function verifyFolderEditorBackground(page, baseUrl) {
    for (const [type, route, endpoint] of [['docker', '/Docker', 'update.php'], ['vm', '/VMs', 'create.php']]) {
        const writes = [], reads = [], issued = [];
        const posted = Promise.withResolvers(), checked = Promise.withResolvers();
        // Keep both responses open independently so navigation cannot depend on either.
        const server = createServer((req, res) => {
            const url = new URL(req.url, 'http://127.0.0.1');
            res.setHeader('Cache-Control', 'no-store');
            if (url.pathname === route || url.pathname === route + '/Folder') {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                return res.end(documentFor(baseUrl, type, url.pathname !== route));
            }
            res.setHeader('Content-Type', 'application/json');
            if (req.method === 'GET' && url.pathname === api + 'read.php') {
                reads.push(url.searchParams);
                return checked.resolve(res);
            }
            if (req.method !== 'POST') return res.writeHead(204).end();
            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', () => {
                const data = new URLSearchParams(body);
                if (url.pathname === api + 'security.php') {
                    issued.push([data.get('action'), data.get('endpoint')]);
                    return res.end(JSON.stringify({ ok: true, nonce, endpoint, action: '',
                        expiresAt: new Date(Date.now() + 120000).toISOString() }));
                }
                writes.push({ path: url.pathname, data, headers: req.headers });
                posted.resolve(res);
            });
        });
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        try {
            const destination = 'http://127.0.0.1:' + server.address().port + route;
            await page.goto(destination + '/Folder');
            await page.evaluate(bindEditor, type);
            await Promise.all([page.waitForURL(destination), page.getByRole('button', { name: 'Save' }).click()]);
            const [write, read] = await Promise.race([Promise.all([posted.promise, checked.promise]), delay(5000, [], { ref: false })]);
            assert.ok(write && read && !write.writableEnded && !read.writableEnded, 'Expected pending write and receipt check');
            const { path, data, headers } = writes[0];
            const editorOperationId = data.get('editorOperationId');
            assert.equal(path, api + endpoint);
            assert.equal(headers['x-fv-nonce'], undefined, 'Native beacon sends credentials in the body');
            assert.deepEqual(['type', 'id', 'expectedRevision', 'csrf_token', 'token', '_fv_nonce'].map(key => data.get(key)),
                [type, type === 'docker' ? 'fixture' : null, '7', 'fixture-csrf', 'fixture-token', nonce]);
            assert.match(editorOperationId, /^[a-f0-9]{32}$/);
            assert.deepEqual([reads[0].get('type'), reads[0].get('editorOperationId')], [type, editorOperationId]);
            const host = page.locator('#fvplus-editor-save');
            assert.equal(await host.isHidden(), true);
            assert.deepEqual(await host.locator('> *').allInnerTexts(), []);
            const draft = () => page.evaluate(type => sessionStorage.getItem('fv.editor.pending.v1.' + type), type);
            assert.doesNotMatch(await draft(), /fixture-csrf|fixture-token|a{64}/);
            write.end(JSON.stringify({ ok: true, editorOperationId, savedRevision: 8, metadata: { folderRevision: 8 } }));
            assert.equal(await host.isHidden(), true);
            read.end(JSON.stringify({ ok: true, editorOperationId, state: 'committed', savedRevision: 8, folderRevision: 8 }));
            await page.waitForFunction(type => !sessionStorage.getItem('fv.editor.pending.v1.' + type), type);
            await host.waitFor({ state: 'hidden' });
            assert.deepEqual([await draft(), await page.locator('body').getAttribute('data-save-flash')], [null, null]);
            await page.reload();
            assert.equal(await host.isVisible(), false);
            assert.deepEqual(issued, [['issue_nonce', endpoint]]);
            assert.deepEqual([writes.length, reads.length], [1, 1]);
        } finally {
            server.close(); server.closeAllConnections();
        }
    }
}
