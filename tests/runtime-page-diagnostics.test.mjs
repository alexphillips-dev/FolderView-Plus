import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const diagnostics = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/runtime.page-diagnostics.js');

const createStorage = () => {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) || null,
        setItem: (key, value) => values.set(key, String(value))
    };
};

const createFixture = () => {
    const storage = createStorage();
    const nodes = {
        'tr': [{}, {}],
        '.folder, .folder-showcase-outer': [{}],
        '.folder.fv-folder-hidden-revealed': [{}, {}],
        '.folder[expanded="true"], .folder-showcase-outer[expanded="true"]': [{}],
        '.folder-preview-wrapper, .folder-element-docker, .folder-element-vm': [{}, {}, {}],
        '.spinner, .fv-runtime-loading-row, [aria-busy="true"]': [],
        '.fa-spin, .fa-spinner, .fa-circle-o-notch': [{}],
        '.error, .invalid, [aria-invalid="true"]': []
    };
    const bodyAttributes = new Map([
        ['data-fvplus-docker-hidden-explicit', '2'],
        ['data-fvplus-docker-hidden-effective', '3'],
        ['data-fvplus-docker-hidden-reveal', 'true']
    ]);
    const host = {
        clientWidth: 100,
        scrollWidth: 120,
        querySelectorAll: (selector) => nodes[selector] || [],
        getAttribute: (name) => bodyAttributes.get(name) || null
    };
    const document = {
        body: host,
        documentElement: { clientWidth: 1200, scrollWidth: 1200 },
        querySelector: () => host
    };
    const window = {
        localStorage: storage,
        innerWidth: 1200,
        innerHeight: 800,
        navigator: { maxTouchPoints: 0 },
        document,
        getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
        matchMedia: (query) => ({ matches: query.includes('color-scheme: dark') })
    };
    return { storage, host, document, window };
};

test('runtime page diagnostics captures allowlisted aggregate state only', () => {
    const fixture = createFixture();
    const snapshot = diagnostics.capture({
        window: fixture.window,
        document: fixture.document,
        root: fixture.host,
        surface: 'docker',
        variant: 'folderview',
        trigger: 'manual',
        now: () => Date.UTC(2026, 7, 12, 12, 0, 0)
    });
    assert.equal(snapshot.state.visibleRows, 2);
    assert.equal(snapshot.state.spinningControls, 1);
    assert.equal(snapshot.state.hiddenFolderSelections, 2);
    assert.equal(snapshot.state.effectivelyHiddenFolders, 3);
    assert.equal(snapshot.state.revealedHiddenFolderRows, 2);
    assert.equal(snapshot.state.revealHiddenFolders, true);
    assert.equal(snapshot.state.horizontalOverflow, true);
    assert.equal(snapshot.viewport.widthBucket, '1025-1440');
    const serialized = JSON.stringify(snapshot);
    for (const forbidden of ['containerName', 'folderId', 'url', 'path', 'selector', 'css', 'graphql', 'variables']) {
        assert.doesNotMatch(serialized, new RegExp(forbidden, 'i'));
    }
});

test('runtime page diagnostics retains three fresh captures per surface and expires old captures', () => {
    const fixture = createFixture();
    const base = Date.UTC(2026, 7, 12, 12, 0, 0);
    for (let index = 0; index < 5; index += 1) {
        diagnostics.capture({
            window: fixture.window,
            document: fixture.document,
            root: fixture.host,
            surface: 'vm',
            now: () => base + index * 1000
        });
    }
    assert.equal(diagnostics.readRecord({ window: fixture.window, now: () => base + 5000 }).surfaces.vm.length, 3);
    assert.equal(diagnostics.readRecord({ window: fixture.window, now: () => base + diagnostics.TTL_MS + 6000 }).surfaces.vm.length, 0);
});

test('manual Docker and VM captures report unavailable when browser storage rejects writes', () => {
    const fixture = createFixture();
    const announcements = [];
    fixture.window.FolderViewPlusUI = { announce: (value) => announcements.push(value) };
    fixture.storage.setItem = () => { throw new Error('Quota exceeded'); };

    const controller = diagnostics.createController({ window: fixture.window, surface: 'docker' });
    assert.equal(controller.captureAndAnnounce(), null);
    assert.equal(diagnostics.captureAndAnnounce({ window: fixture.window, surface: 'vm' }), null);
    assert.deepEqual(announcements.map(({ title }) => title), ['Docker diagnostics unavailable', 'VM diagnostics unavailable']);
    assert.deepEqual(controller.read().surfaces, { docker: [], vm: [], dashboard: [] });
});

test('a failed diagnostic notification preserves an already saved capture', () => {
    const fixture = createFixture();
    fixture.window.CustomEvent = class {};
    fixture.window.dispatchEvent = () => { throw new Error('Notification unavailable'); };

    const snapshot = diagnostics.capture({ window: fixture.window, surface: 'vm' });
    assert.deepEqual(diagnostics.readRecord({ window: fixture.window }).surfaces.vm, [snapshot]);
});

test('normalization drops unknown fields and coerces untrusted counts', () => {
    const snapshot = diagnostics.normalizeSnapshot({
        surface: 'dashboard',
        capturedAt: '2026-08-12T12:00:00.000Z',
        url: 'http://private-host/',
        state: { visibleRows: 999999, rawDom: '<secret>' }
    });
    assert.equal(snapshot.state.visibleRows, 10000);
    assert.equal(Object.hasOwn(snapshot, 'url'), false);
    assert.equal(Object.hasOwn(snapshot.state, 'rawDom'), false);
});
