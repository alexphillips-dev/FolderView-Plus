import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const plugin = '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/';
const {normalizeBuilderRule, describeCondition, reorderRules, createApi} = require(plugin + 'folderviewplus.rules-workspace.js');
const {ruleMatchesItem} = require(plugin + 'folderviewplus.utils-rules.js');
const draft = (kind, pattern, type = 'docker') => normalizeBuilderRule({type, folderId:'folder', effect:'include', kind, pattern});

test('editing a converted rule keeps its exact legacy regex until the predicate changes', () => {
    const editingRule = { kind: 'name_regex', pattern: ' ^..$ ', regexMode: 'legacy' };
    const description = describeCondition(editingRule);
    assert.equal(description.regex, true);
    assert.equal(description.value, editingRule.pattern);
    const input = { type: 'vm', folderId: 'folder', kind: 'name_regex', pattern: description.value, editingRule };
    assert.equal(normalizeBuilderRule(input).regexMode, 'legacy');
    assert.equal(normalizeBuilderRule(input).pattern, editingRule.pattern);
    assert.equal(normalizeBuilderRule({ ...input, pattern: '^..$' }).regexMode, undefined);
});

test('literal operators use the assignment matcher for every supported field and VM names', () => {
    const literal = 'app.[x]+$\\';
    for (const type of ['docker', 'vm']) for (const field of type === 'docker' ? ['name', 'image', 'compose_project'] : ['name']) {
        for (const operator of ['contains', 'starts_with', 'ends_with', 'exact']) {
            const rule = draft(`${field}_${operator}`, literal, type);
            const matches = input => {
                const infos = {sample:{Image:input, Labels:{'com.docker.compose.project':input}}};
                return ruleMatchesItem(rule, field === 'name' ? input : 'sample', infos, type);
            };
            assert.equal(matches(literal), true);
            assert.equal(matches('prefix-' + literal), ['contains', 'ends_with'].includes(operator));
            assert.equal(matches(literal + '-suffix'), ['contains', 'starts_with'].includes(operator));
            assert.equal(matches('app-x'), false);
            const description = describeCondition(rule);
            assert.deepEqual(description, {field, operator, value:literal, labelKey:'', regex:false});
            assert.equal(draft(`${field}_${operator}`, '', type).pattern, '', 'empty values must not compile into a valid anchored pattern');
        }
    }
});

test('existing raw regex and label rules retain their matching contracts when edited', () => {
    for (const pattern of ['^media-(arr|db)$', '.*', '[invalid', '^a\\$b$', '^abc\\\\$', 'a\\$']) {
        const rule = draft('name_regex', pattern);
        const decoded = describeCondition(rule);
        const restored = normalizeBuilderRule({type:'docker', folderId:'folder', effect:'include',
            kind:`name_${decoded.regex ? 'regex' : decoded.operator}`, pattern:decoded.value});
        assert.equal(restored.pattern, rule.pattern);
    }
    const infos = {sample:{Labels:{project:'Media-stack'}}};
    for (const [kind, labelValue, expected] of [['label','',true], ['label','Media-stack',true],
        ['label','media-stack',false], ['label_contains','STACK',true], ['label_starts_with','media',true], ['label_contains','',false]]) {
        const rule = normalizeBuilderRule({type:'docker', folderId:'folder', effect:'exclude', kind, labelKey:'project', labelValue});
        assert.equal(ruleMatchesItem(rule,'sample',infos,'docker'), expected);
        assert.equal(ruleMatchesItem(rule,'sample',infos,'vm'), false);
        const decoded = describeCondition(rule);
        const restored = normalizeBuilderRule({type:'docker', folderId:'folder', effect:'exclude', kind,
            labelKey:decoded.labelKey, labelValue:decoded.value});
        assert.deepEqual(restored, rule);
    }
});

test('rule reorder is immutable and supports both insertion sides without inventing IDs', () => {
    const rules = ['a','b','c','d'].map(id=>Object.freeze({id}));
    Object.freeze(rules);
    assert.deepEqual(reorderRules(rules,'a','c',true).map(rule=>rule.id), ['b','c','a','d']);
    assert.deepEqual(reorderRules(rules,'d','b').map(rule=>rule.id), ['a','d','b','c']);
    assert.equal(reorderRules(rules,'a','a'), null);
    assert.equal(reorderRules(rules,'missing','b'), null);
    assert.equal(reorderRules(rules,'a','missing'), null);
    assert.deepEqual(rules.map(rule=>rule.id), ['a','b','c','d']);
});

const orderHarness = () => {
    const rules = [{id:'a'}, {id:'b'}], proposed = [...rules].reverse();
    const preview = { orderDigest: 'a'.repeat(64), prefsRevision: 3, rows: [], currentOrder: ['a','b'], order: ['b','a'] };
    const calls = [], state = { revision: 3, signature: 'same', allowed: true };
    let answer;
    const dialog = new Promise(resolve => { answer = resolve; });
    const api = createApi({
        document: { getElementById: () => ({ addEventListener() {} }) }, getFolderMap: () => ({}),
        window: { AbortController, addEventListener() {} }, createPredicateValidator: () => ({clear() {}}),
        ui: {
            button: () => '', escapeHtml: String, openModal: () => {
                calls.push('dialog');
                return { closed: dialog, close: answer, footer: { querySelector: () => ({addEventListener() {}}) } };
            }
        },
        translate: (_key, fallback) => fallback,
        getRules: () => rules, getRevision: () => state.revision, canReorder: () => state.allowed,
        inputSignature: () => state.signature, flushPreferences: async () => calls.push('flush'),
        requestClient: { request: async request => {
            assert.equal(request.readOnlyPost, true);
            assert.deepEqual(request.data, {type:'vm', action:'preview_order', order:'["b","a"]'});
            calls.push('preview');
            return {ok:true, preview};
        } },
        reloadPreferences: async type => calls.push('refresh-' + type),
        apiPostJson: async (_url, data) => {
            calls.push('save');
            if (state.lost) throw new Error('Lost response');
            assert.deepEqual(data, {type:'vm', action:'save_order', expectedRevision:3,
                order:'["b","a"]', expectedRuleOrderDigest:preview.orderDigest});
            return {ok:true, prefs:{autoRules:proposed}, metadata:{prefsRevision:4}};
        }
    });
    return { api, calls, preview, state, answer, move: (next = proposed) => api.reviewOrder('vm', next, 'b') };
};

test('reviewed rule order guards no-op, repeat, cancel and teardown paths before committing only the confirmed order', async () => {
    const fixture = orderHarness();
    await fixture.move([{id:'a'}, {id:'b'}]);
    assert.deepEqual(fixture.calls, []);
    const saving = fixture.move();
    await fixture.move();
    fixture.answer('save');
    assert.equal((await saving).metadata.prefsRevision, 4);
    assert.deepEqual(fixture.calls, ['flush','preview','dialog','flush','save']);
    for (const reason of ['escape','cancel','dispose']) {
        const f = orderHarness(), pending = f.move();
        await new Promise(resolve => setImmediate(resolve));
        if (reason === 'dispose') f.api.dispose();
        else f.answer(reason);
        await pending;
        assert.deepEqual(f.calls, ['flush','preview','dialog']);
    }
});

test('an uncertain rule order save reloads the authoritative preference revision without replaying the write', async () => {
    const fixture = orderHarness();
    fixture.state.lost = true;
    fixture.answer('save');
    await assert.rejects(fixture.move(), /Lost response/);
    assert.deepEqual(fixture.calls, ['flush','preview','dialog','flush','save','refresh-vm']);
});

test('rule order refuses a mismatched server preview or a changed local source while confirmation is open', async () => {
    for (const patch of [{currentOrder:['b','a']}, {order:['a','b']}, {orderDigest:''}, {prefsRevision:5}, {rows:[{}]}]) {
        const f = orderHarness();
        Object.assign(f.preview, patch);
        await assert.rejects(f.move(), /preview changed/);
        assert.deepEqual(f.calls, ['flush','preview']);
    }
    for (const change of [{revision:4}, {signature:'changed'}, {allowed:false}]) {
        const f = orderHarness(), pending = f.move();
        await new Promise(resolve => setImmediate(resolve));
        Object.assign(f.state, change);
        f.answer('save');
        if (change.allowed === false) await pending;
        else await assert.rejects(pending, /preview changed/);
        assert.equal(f.calls.includes('save'), false);
    }
});

test('saving an open rule edit rejects a changed target but takes unrelated committed changes from the latest list', async () => {
    const nodes = new Map();
    const node = id => {
        if (!nodes.has(id)) nodes.set(id, {
            dataset: {}, value: '', addEventListener() {}, closest() { return this; },
            querySelector: () => null, querySelectorAll: () => [], scrollIntoView() {}, focus() {}
        });
        return nodes.get(id);
    };
    const document = { getElementById: node, querySelector: () => node('one-panel'), querySelectorAll: () => [] };
    const workspace = createApi({
        document, window: { AbortController, addEventListener() {} }, ui: {}, translate: (_key, fallback) => fallback, onDraftChange() {},
        createPredicateValidator: () => ({ check: () => ({ status: 'valid', done: Promise.resolve('valid') }), clear() {} })
    });
    const source = fs.readFileSync(new URL(plugin + 'folderviewplus.js', import.meta.url), 'utf8');
    const start = source.indexOf('const addAutoRule =');
    const end = source.indexOf('const toggleAutoRule =', start);
    const rule = { id: 'editing', enabled: true, folderId: 'alpha', effect: 'include', kind: 'name_regex', pattern: '^old' };
    const neighbor = { ...rule, id: 'neighbor', pattern: '^changed-elsewhere' };
    const prefsByType = { vm: { autoRules: [rule, neighbor], _metadata: { prefsRevision: 4 } } };
    const writes = [], errors = [];
    const addAutoRule = new Function('deps', `
        const { $, getRulesWorkspaceApi, normalizeRuleBuilderRuleInput, utils, surfaceT, prefsByType,
            postPrefs, showError, renderRulesTable } = deps;
        const RULE_SIMPLE_KINDS = ['name_starts_with'];
        const diagnosticsPrefsCoordinator = null;
        ${source.slice(start, end)}
        return addAutoRule;
    `)({
        $: selector => ({ val: () => node(selector.slice(1)).value }), getRulesWorkspaceApi: () => workspace,
        normalizeRuleBuilderRuleInput: normalizeBuilderRule, utils: { normalizePrefs: value => value }, prefsByType,
        surfaceT: (_key, fallback) => fallback, postPrefs: async (_type, prefs) => { writes.push(prefs); return prefs; },
        showError: (_title, error) => errors.push(error.message), renderRulesTable() {}
    });
    workspace.edit('vm', rule);
    node('vm-rule-pattern').value = 'draft';
    const otherTabRule = { ...rule, folderId: 'beta' };
    prefsByType.vm.autoRules = [otherTabRule, neighbor];
    await addAutoRule('vm');
    assert.deepEqual(writes, []);
    assert.match(errors[0], /This rule changed while you were editing/);
    assert.equal(node('vm-rule-pattern').value, 'draft');
    workspace.edit('vm', otherTabRule);
    node('vm-rule-pattern').value = 'revised';
    prefsByType.vm.autoRules = [neighbor, { ...otherTabRule, enabled: false }];
    await addAutoRule('vm');
    assert.deepEqual(writes[0].autoRules.map(({ id, folderId, pattern, enabled }) => ({ id, folderId, pattern, enabled })), [
        { id: 'neighbor', folderId: 'alpha', pattern: '^changed-elsewhere', enabled: true },
        { id: 'editing', folderId: 'beta', pattern: '^revised', enabled: false }
    ]);
});
