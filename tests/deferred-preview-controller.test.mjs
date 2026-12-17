import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import observers from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.runtime.state-observers.js';

class FakeElement {
    constructor(tagName = 'div') {
        this.tagName = tagName.toUpperCase();
        this.childNodes = [];
        this.parentNode = null;
        this.attributes = new Map();
        this.listeners = new Map();
        const classes = new Set();
        this.classList = {
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            contains: (name) => classes.has(name)
        };
    }
    get firstChild() { return this.childNodes[0] || null; }
    appendChild(node) {
        if (node?.isFragment) {
            [...node.childNodes].forEach((child) => this.appendChild(child));
            return node;
        }
        node?.remove?.();
        this.childNodes.push(node);
        node.parentNode = this;
        return node;
    }
    remove() {
        if (!this.parentNode) return;
        const index = this.parentNode.childNodes.indexOf(this);
        if (index >= 0) this.parentNode.childNodes.splice(index, 1);
        this.parentNode = null;
    }
    addEventListener(type, listener) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(listener);
    }
    removeEventListener(type, listener) { this.listeners.get(type)?.delete(listener); }
    dispatch(type) { [...(this.listeners.get(type) || [])].forEach((listener) => listener()); }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    getBoundingClientRect() { return { top: 5000, bottom: 5050 }; }
}

class FakeFragment {
    constructor() { this.isFragment = true; this.childNodes = []; }
    appendChild(node) {
        node?.remove?.();
        this.childNodes.push(node);
        node.parentNode = this;
        return node;
    }
}

class FakeIntersectionObserver {
    static latest = null;
    constructor(callback) {
        this.callback = callback;
        this.observed = new Set();
        this.disconnected = false;
        FakeIntersectionObserver.latest = this;
    }
    observe(target) { this.observed.add(target); }
    unobserve(target) { this.observed.delete(target); }
    disconnect() { this.observed.clear(); this.disconnected = true; }
}

const loadSharedRuntime = () => {
    const scriptsRoot = path.join(process.cwd(), 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts');
    const sources = [
        'runtime.shared-primitives.js',
        'runtime.shared-diagnostics.js',
        'runtime.shared-controls.js',
        'docker.runtime.shared.js'
    ].map((file) => fs.readFileSync(path.join(scriptsRoot, file), 'utf8'));
    const document = {
        documentElement: { clientHeight: 800 },
        createDocumentFragment: () => new FakeFragment(),
        createElement: (tagName) => new FakeElement(tagName)
    };
    const window = { document, innerHeight: 800, IntersectionObserver: FakeIntersectionObserver, setTimeout };
    window.window = window;
    const context = { window, document, Element: FakeElement, console, Map, Set, WeakMap, Object, Array, String, Number, Boolean, Date, Math, JSON, Promise, performance, setTimeout, clearTimeout };
    sources.forEach((source) => vm.runInNewContext(source, context));
    return window.FolderViewDockerRuntimeShared;
};

test('deferred preview controller hydrates on interaction and removes owned listeners', () => {
    const shared = loadSharedRuntime();
    const controller = shared.createDeferredPreviewController();
    const target = new FakeElement();
    target.appendChild(new FakeElement('img'));
    assert.equal(controller.defer(target), true);
    assert.equal(controller.snapshot().pending, 1);
    assert.equal(target.listeners.get('pointerenter').size, 1);
    target.dispatch('pointerenter');
    assert.equal(controller.snapshot().pending, 0);
    assert.equal(target.getAttribute('data-fv-preview-hydrated'), '1');
    assert.equal(target.listeners.get('pointerenter').size, 0);
});

test('render rollback discards detached previews without hydrating healthy previews', () => {
    const controller = loadSharedRuntime().createDeferredPreviewController();
    const detached = new FakeElement();
    const healthy = new FakeElement();
    Object.defineProperty(healthy, 'isConnected', { value: true });
    for (const target of [detached, healthy]) {
        target.appendChild(new FakeElement('img'));
        controller.defer(target);
    }
    controller.discardDisconnected();
    assert.equal(controller.snapshot().pending, 1);
    assert.equal(detached.listeners.get('pointerenter').size, 0);
    assert.equal(FakeIntersectionObserver.latest.observed.has(detached), false);
    healthy.dispatch('pointerenter');
    assert.equal(controller.snapshot().pending, 0);
});

test('deferred preview destroy restores content, disconnects observation, and disables deferral', () => {
    const shared = loadSharedRuntime();
    const controller = shared.createDeferredPreviewController();
    const target = new FakeElement();
    target.appendChild(new FakeElement('img'));
    assert.equal(controller.defer(target), true);
    controller.destroy();
    const snapshot = controller.snapshot();
    assert.equal(snapshot.active, false);
    assert.equal(snapshot.pending, 0);
    assert.equal(snapshot.rootMargin, '480px 0px');
    assert.equal(FakeIntersectionObserver.latest.disconnected, true);
    const nextTarget = new FakeElement();
    nextTarget.appendChild(new FakeElement('img'));
    assert.equal(controller.defer(nextTarget), false);
});

test('offscreen builders run once with current data and never run for cancelled or replaced rows', () => {
    const controller = loadSharedRuntime().createDeferredPreviewController();
    const target = new FakeElement(), row = new FakeElement('tr');
    const values = [];
    let state = 'running';
    const build = () => values.push(state);
    const options = { interactionTarget: row, build };
    assert.equal(controller.defer(target, options), true);
    assert.equal(controller.isPending(target), true);
    assert.deepEqual(values, []);
    state = 'paused';
    row.dispatch('focusin');
    row.dispatch('click');
    assert.deepEqual(values, ['paused']);
    assert.equal(controller.isPending(target), false);
    const enter = () => FakeIntersectionObserver.latest.callback([{ target, isIntersecting: true }]);
    controller.defer(target, options);
    target.firstChild.remove();
    enter();
    controller.defer(target, options);
    controller.cancelPending();
    enter();
    controller.defer(target, options);
    target.isConnected = false;
    enter();
    target.isConnected = true;
    controller.defer(target, options);
    controller.destroy();
    assert.equal(row.listeners.get('focusin').size, 0);
    assert.deepEqual(values, ['paused']);
    controller.start();
    controller.defer(target, options);
    enter();
    assert.deepEqual(values, ['paused', 'paused']);
    row.getBoundingClientRect = () => ({ top: 10, bottom: 90 });
    assert.equal(controller.defer(target, options), false);
});

test('a broken deferred preview cannot block another row in the same visibility batch', () => {
    const controller = loadSharedRuntime().createDeferredPreviewController();
    const bad = new FakeElement(), good = new FakeElement();
    controller.defer(bad, { build() { throw new Error('fixture'); } });
    controller.defer(good, { build: node => node.appendChild(new FakeElement('img')) });
    FakeIntersectionObserver.latest.callback([bad, good].map(target => ({ target, isIntersecting: true })));
    assert.equal(good.firstChild.tagName, 'IMG');
    assert.equal(bad.getAttribute('data-fv-preview-hydrated'), '0');
    assert.equal(controller.snapshot().pending, 0);
});

test('preview layouts ignore height changes, batch width changes and release old targets on rerender', () => {
    let resize, frame;
    const seen = new Set();
    const layoutObserver = observers.createPreviewLayoutObserver({
        ResizeObserver: class {
            constructor(callback) { resize = callback; }
            observe(node) { seen.add(node); }
            unobserve(node) { seen.delete(node); }
            disconnect() { seen.clear(); }
        },
        requestAnimationFrame(callback) { assert.equal(frame, undefined); frame = callback; return 1; },
        cancelAnimationFrame() { frame = undefined; }
    });
    const controller = loadSharedRuntime().createDeferredPreviewController({ layoutObserver });
    const targets = [new FakeElement(), new FakeElement()];
    const changed = [];
    const notify = (width, height) => resize(targets.map((target, index) => ({
        target, contentRect: { width: index ? 260 : width, height }
    })));
    for (const target of targets) {
        target.isConnected = true;
        controller.observeLayout(target, node => changed.push(node));
    }
    notify(100, 50);
    notify(100, 30);
    assert.equal(frame, undefined);
    notify(110, 30);
    notify(115, 30);
    frame();
    frame = undefined;
    assert.deepEqual(changed, [targets[0]]);
    notify(0, 0);
    assert.equal(frame, undefined);
    notify(140, 60);
    controller.cancelPending();
    assert.equal(frame, undefined);
    assert.equal(seen.size, 0);
});
