import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const modulePath = path.resolve(
    process.cwd(),
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.runtime.row-actions.js'
);
const rowActions = require(modulePath);

const createTarget = () => {
    const attributes = new Map([['data-fv-onclick', 'legacyHandler()']]);
    const target = {
        length: 1,
        first: () => target,
        removeAttr(name) {
            attributes.delete(name);
            return target;
        },
        attr(nameOrValues, value) {
            if (typeof nameOrValues === 'string' && value === undefined) {
                return attributes.get(nameOrValues);
            }
            const values = typeof nameOrValues === 'string'
                ? { [nameOrValues]: value }
                : nameOrValues;
            Object.entries(values).forEach(([name, nextValue]) => attributes.set(name, String(nextValue)));
            return target;
        },
        attributes
    };
    return target;
};

test('folder row actions replace declarative handlers and dispatch each action once', () => {
    const nativeListeners = new Map();
    const document = {
        addEventListener(type, handler, capture) {
            nativeListeners.set(`${type}|${capture === true}`, handler);
        },
        removeEventListener(type, handler, capture) {
            const key = `${type}|${capture === true}`;
            if (nativeListeners.get(key) === handler) {
                nativeListeners.delete(key);
            }
        }
    };
    const delegated = new Map();
    const eventRoot = {
        off(eventName, selector) {
            delegated.delete(`${eventName}|${selector}`);
            return eventRoot;
        },
        on(eventName, selector, handler) {
            delegated.set(`${eventName}|${selector}`, handler);
            return eventRoot;
        }
    };
    const $ = (value) => {
        assert.equal(value, document);
        return eventRoot;
    };
    const targets = {
        '.folder-hand': createTarget(),
        '.folder-appname': createTarget(),
        '.folder-dropdown': createTarget()
    };
    const rowAttributes = new Map();
    const row = {
        length: 1,
        attr(name, value) {
            if (value === undefined) {
                return rowAttributes.get(name);
            }
            rowAttributes.set(name, String(value));
            return row;
        },
        find(selector) {
            return targets[selector];
        }
    };
    const calls = [];
    const controller = rowActions.createController({
        document,
        $,
        namespace: 'fvTestFolderRowAction',
        actionAttribute: 'data-fv-test-folder-action',
        handlers: {
            context: (id) => calls.push(`context:${id}`),
            edit: (id) => calls.push(`edit:${id}`),
            toggle: (id) => calls.push(`toggle:${id}`)
        }
    });

    controller.decorate(row, 'folder-1');
    for (const [selector, action] of Object.entries({
        '.folder-hand': 'context',
        '.folder-appname': 'edit',
        '.folder-dropdown': 'toggle'
    })) {
        assert.equal(targets[selector].attributes.has('data-fv-onclick'), false);
        assert.equal(targets[selector].attr('data-fv-test-folder-action'), action);
        assert.equal(targets[selector].attr('data-fv-folder-id'), 'folder-1');
    }
    assert.equal(targets['.folder-dropdown'].attr('type'), 'button');
    assert.equal(targets['.folder-hand'].attr('id'), controller.contextTriggerId('folder-1'));
    const punctuatedTrigger = controller.contextTriggerId('1same.name:child');
    assert.match(punctuatedTrigger, /^[A-Za-z][A-Za-z0-9_-]+$/);
    assert.notEqual(punctuatedTrigger, controller.contextTriggerId('1same_002ename_003achild'));
    assert.match(controller.contextTriggerId('1same-name-child'), /^fv-fvTestFolderRowAction-menu-/);

    controller.bind();
    controller.bind();
    const captureHandler = nativeListeners.get('click|true');
    const delegatedHandler = delegated.get('click.fvTestFolderRowAction|[data-fv-test-folder-action]');
    assert.equal(typeof captureHandler, 'function');
    assert.equal(typeof delegatedHandler, 'function');
    let prevented = 0;
    const contextElement = {
        getAttribute(name) {
            return targets['.folder-hand'].attr(name) || '';
        }
    };
    captureHandler({
        target: {
            closest(selector) {
                assert.equal(selector, '[data-fv-test-folder-action]');
                return contextElement;
            }
        },
        preventDefault() {
            prevented += 1;
        }
    });
    for (const selector of Object.keys(targets)) {
        delegatedHandler.call({
            getAttribute(name) {
                return targets[selector].attr(name) || '';
            }
        }, {
            preventDefault() {
                prevented += 1;
            }
        });
    }
    assert.deepEqual(calls, ['context:folder-1', 'edit:folder-1', 'toggle:folder-1']);
    assert.equal(prevented, 2);

    controller.destroy();
    assert.equal(nativeListeners.size, 0);
    assert.equal(delegated.size, 0);
});

test('folder menu diagnostics distinguish missing, hidden and visible menus without retaining identifiers', () => {
    for (const surface of ['docker', 'vm']) {
        const nodes = new Map(), timers = new Map(), records = [];
        let capture, nextTimer = 0, addMenu = true;
        const document = {
            defaultView: {
                FolderViewPlusFoundationModules: { runtimeMenuDiagnostics: { recordMenuAction: record => records.push(record) } },
                getComputedStyle: menu => menu.style,
                setTimeout(callback) { timers.set(++nextTimer, callback); return nextTimer; },
                clearTimeout(id) { timers.delete(id); }
            },
            getElementById: id => nodes.get(id),
            addEventListener(_type, listener) { capture = listener; },
            removeEventListener() {}
        };
        const $root = { off: () => $root, on: () => $root };
        const controller = rowActions.createController({
            document,
            $: () => $root,
            surface,
            namespace: 'fvTestMenu',
            actionAttribute: 'data-fv-test-folder-action',
            handlers: { context: id => {
                if (addMenu) nodes.set('dropdown-' + controller.contextTriggerId(id), {
                    matches: () => true,
                    offsetWidth: 140,
                    offsetHeight: 40,
                    style: { display: 'block', visibility: 'visible', opacity: '0' }
                });
            } }
        });
        controller.bind();
        const id = 'private.123:folder', triggerId = controller.contextTriggerId(id), menuId = 'dropdown-' + triggerId;
        const target = { getAttribute: name => name === 'data-fv-folder-id' ? id : 'context' };
        const click = () => capture({ target: { closest: () => target } });
        const fire = () => {
            const [id, callback] = timers.entries().next().value;
            timers.delete(id);
            callback();
        };
        const expectLatest = (triggerResolved, menuCreated, menuVisible, outcome) => {
            assert.deepEqual(records.at(-1), { surface, source: 'folder-row', triggerResolved, menuCreated, menuVisible, outcome });
        };

        click();
        fire();
        fire();
        expectLatest(false, true, false, 'trigger-missing');

        nodes.set(triggerId, target);
        addMenu = false;
        click();
        fire();
        expectLatest(true, false, false, 'menu-missing');

        addMenu = true;
        click();
        fire();
        fire();
        expectLatest(true, true, false, 'menu-hidden');

        click();
        fire();
        nodes.get(menuId).style.opacity = '1';
        fire();
        expectLatest(true, true, true, 'visible');

        click();
        fire();
        const recordCount = records.length;
        click();
        fire();
        nodes.set(menuId, { ...nodes.get(menuId) });
        fire();
        assert.equal(records.length, recordCount, 'superseded and replaced menus are not sampled');

        click();
        fire();
        controller.destroy();
        assert.equal(timers.size, 0);
    }
});
