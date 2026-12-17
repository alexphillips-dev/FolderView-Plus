import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createProductionPerfFixture } from '../scripts/lib/production-perf-fixture.mjs';

test('VM and Dashboard host fixtures load shipped scripts and keep each native inventory isolated', async (t) => {
    const fixture = createProductionPerfFixture(process.cwd(), { folders: 7, nestedFolders: 2, members: 15 }, 'de');
    await new Promise(resolve => fixture.server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => fixture.server.close(resolve)));
    const origin = `http://127.0.0.1:${fixture.server.address().port}`;
    const plugin = '/plugins/folderview.plus/';
    const snapshot = async (surface, type) => {
        const url = `${origin}${plugin}server/runtime_snapshot.php?type=${type}&mode=state`;
        return (await fetch(url, { headers: { referer: origin + '/' + surface } })).json();
    };
    for (const surface of ['vm', 'dashboard']) {
        const vm = surface === 'vm';
        const page = await fetch(origin + '/' + surface);
        assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
        const html = await page.text();
        assert.doesNotMatch(html, /<\?php/);
        assert.ok(html.includes(`"mode":"${vm ? 'vms' : 'dashboard'}"`));
        assert.match(html, /langs\/namespaces\/de\/common\.json/);
        assert.match(html, /\/production-runtime-host\.js/);
        const script = plugin + 'scripts/' + surface + '.js';
        assert.ok(html.includes(script));
        const response = await fetch(origin + script);
        assert.equal(await response.text(), fs.readFileSync('src/folderview.plus/usr/local/emhttp' + script, 'utf8'));

        const rows = await fetch(origin + (vm ? '/plugins/dynamix.vm.manager/include/VMMachines.php'
            : '/webGui/include/DashboardApps.php'), { method: vm ? 'GET' : 'POST' });
        const lists = (await rows.text()).split('\0');
        const { widgets } = fixture.expected[surface];
        assert.deepEqual(widgets.map(widget => widget.type), vm ? ['vm'] : ['docker', 'vm']);
        assert.equal(lists.length, widgets.length);
        assert.equal(widgets.flatMap(widget => widget.members).length, 15);
        assert.equal(widgets.flatMap(widget => widget.ids).length, 7);
        assert.equal(widgets.flatMap(widget => Object.values(widget.parents)).filter(Boolean).length, 2);
        for (const [index, { type, ids, members, parents }] of widgets.entries()) {
            const { folders, runtime } = await snapshot(surface, type);
            assert.deepEqual(Object.keys(folders), ids);
            assert.deepEqual(Object.keys(runtime), members.map(member => member.name));
            assert.equal(new Set(members.map(member => member.identity)).size, members.length);
            for (const id of ids) assert.equal(folders[id].parentId || '', parents[id]);
            for (const { name, identity, folderId } of members) {
                assert.ok(folders[folderId].containers.includes(name));
                assert.equal(type === 'vm' ? runtime[name].uuid : runtime[name].id.slice(0, 12), identity);
                assert.ok(lists[index].includes(`data-fixture-name="${name}"`));
                assert.ok(lists[index].includes(`id="${type === 'vm' ? 'vm-' : ''}${identity}"`));
            }
        }
    }
    assert.deepEqual(Object.keys((await snapshot('docker', 'docker')).runtime), fixture.names);
    assert.deepEqual(Object.keys((await snapshot('vm', 'vm')).runtime), fixture.expected.vm.widgets[0].members.map(member => member.name));
});
