import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js', 'utf8');
const start = source.indexOf('const folderAutostart =');
const end = source.indexOf('const dropDownButton =', start);
assert.ok(start >= 0 && end > start);

test('VM detail adoption uses the first owner and follows replacement anchors on the next batch', () => {
    class Row { isConnected = true; }
    class Anchor {
        constructor(id, row) { this.id = id; this.row = row; }
        getAttribute() { return "toggle_id('" + this.id + "')"; }
        closest() { return this.row; }
    }
    const before = new Row(), replacement = new Row(), second = new Row();
    const anchors = [new Anchor('name-a', before), new Anchor('name-a', replacement), new Anchor('name-b', second)];
    const owners = [];
    const extract = (from, until) => source.slice(source.indexOf('const ' + from + ' ='), source.indexOf('const ' + until + ' ='));
    const adopt = new Function('document', 'Element', 'HTMLTableRowElement', 'placeVmNativeDetailRowForOwner', `
        const VM_NATIVE_TOGGLE_SELECTOR = 'a', vmLastNativeDetailRequest = { row: null };
        const isVmNativeDetailRow = row => Boolean(row.id), getVmNativeDetailRowId = row => row.id;
        const scheduleVmZebraRefresh = () => {};
        ${extract('extractVmNativeToggleDetailId', 'clearVmFolderElementOwnership')}
        ${extract('indexVmNativeToggleAnchors', 'collectExistingVmDetailRowsForVmRow')}
        ${extract('adoptVmNativeDetailRows', 'ensureVmNativeDetailRowObserver')}
        return adoptVmNativeDetailRows;
    `)({ querySelectorAll: () => anchors }, Anchor, Row, (_, owner) => owners.push(owner));
    adopt([{ id: 'name-a' }, { id: 'name-b' }]);
    anchors.shift();
    adopt([{ id: 'name-a' }]);
    assert.equal(owners[0], before);
    assert.equal(owners[1], second);
    assert.equal(owners[2], replacement);
});

for (const desired of [true, false]) {
    for (const withDetail of [false, true]) {
        test(`VM folder autostart ${desired ? 'enables' : 'disables'} members ${withDetail ? 'around native detail rows' : 'without detail rows'}`, () => {
            const first = { input: { checked: !desired }, clicks: 0 };
            const unchanged = { input: { checked: desired }, clicks: 0 };
            const last = { input: { checked: !desired }, clicks: 0 };
            const rows = withDetail ? [first, {}, unchanged, {}, last] : [first, unchanged, last];
            const jquery = value => {
                if (typeof value === 'string') {
                    assert.equal(value, 'tr[class~="folder-123-element"]');
                    return rows;
                }
                return { children: () => ({ last: () => ({ children: selector => {
                    if (selector === '.autostart') return value.input ? [value.input] : [];
                    assert.equal(selector, '.switch-button-background');
                    return { click: () => { value.clicks++; value.input.checked = !value.input.checked; } };
                } }) }) };
            };
            const folderAutostart = new Function('$', source.slice(start, end) + ';return folderAutostart;')(jquery);
            folderAutostart({ target: { checked: desired, id: 'folder-123-auto' } });
            assert.deepEqual([first, unchanged, last].map(row => row.input.checked), [desired, desired, desired]);
            assert.deepEqual([first, unchanged, last].map(row => row.clicks), [1, 0, 1]);
        });
    }
}
