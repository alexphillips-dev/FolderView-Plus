const icon = '/plugins/folderview.plus/images/folder-icon.png';
const runtimeData = (type, memberCount, folderCount, nestedCount) => {
    const folders = {}, runtime = {}, members = [];
    for (let index = 0; index < folderCount; index++) {
        const id = `fixture-${type}-folder-${index}`;
        folders[id] = { name: `Fixture ${type} folder ${index}`, icon, containers: [], actions: [],
            settings: { preview: 1, preview_hover: false, expand_tab: false, expand_dashboard: false } };
        if (index >= folderCount - nestedCount) folders[id].parentId = `fixture-${type}-folder-${folderCount - 1 - index}`;
    }
    const ids = Object.keys(folders);
    for (let index = 0; index < memberCount; index++) {
        const name = `fixture-${type}-${index}`;
        const folderId = ids[index % ids.length];
        const suffix = (index + 1).toString(16).padStart(12, '0');
        const identity = type === 'vm' ? '00000000-0000-4000-8000-' + suffix : suffix;
        const running = index % 3 !== 0;
        const state = running ? 'running' : type === 'vm' ? 'shutoff' : 'stopped';
        const autostart = index % 2 === 0;
        runtime[name] = type === 'vm'
            ? { name, Name: name, icon, uuid: identity, state, autostart, vcpus: 4, memoryKiB: 4194304 }
            : { name, Name: name, icon, id: identity.padEnd(64, '0'), state, running, paused: false, manager: 'dockerman',
                autostart, Updated: true, info: { Name: '/' + name, Config: { Labels: {} }, HostConfig: {},
                    State: { Running: running, Paused: false, Autostart: autostart, Updated: true } } };
        folders[folderId].containers.push(name);
        members.push({ name, folderId, identity });
    }
    const names = Object.keys(runtime);
    const snapshot = { ok: true, kind: 'runtime_snapshot', schemaVersion: 1, type, folders, runtime,
        order: ids.map(id => 'folder-' + id).concat(names), unraidOrder: names,
        prefs: { performanceProfile: 'standard', dashboard: { layout: 'fullwidth' }, autoRules: [], liveRefreshEnabled: false },
        metadata: { folderRevision: 1, prefsRevision: 1 }, revisions: { folder: 1, prefs: 1 },
        snapshotToken: 'a'.repeat(64), runtimeSignature: 'b'.repeat(64), runtimeIncluded: true, payloadIncluded: true };
    const expected = { type, members, ids, parents: Object.fromEntries(ids.map(id => [id, folders[id].parentId || ''])) };
    return { snapshot, expected };
};

const vmRows = ({ snapshot, expected }) => expected.members.map(({ name, identity }) => {
    const { state, autostart } = snapshot.runtime[name];
    const status = state === 'running' ? 'fa-play started' : 'fa-square stopped';
    return `<tr class="sortable" id="${identity}" data-fixture-name="${name}"><td class="vm-name"><span class="outer">
        <span class="hand" id="vm-${identity}"><img class="img" src="${icon}"></span><span class="inner"><a>${name}</a><br>
        <i class="fa ${status}"></i><span class="state">${state}</span></span></span></td>
        <td>Linux</td><td>4 vCPU</td><td>4 GB</td><td><input type="checkbox" class="autostart" uuid="${identity}" ${autostart ? 'checked' : ''}></td></tr>`;
}).join('');

const dashboardRows = ({ snapshot, expected }) => `<tr class="updated"><td>${expected.members.map(({ name, identity }) => {
    const vm = expected.type === 'vm';
    const running = snapshot.runtime[name].state === 'running';
    return `<span class="outer ${vm ? 'vms' : 'apps'} ${running ? 'started' : 'stopped'}" data-fixture-name="${name}">
        <span class="hand" id="${vm ? 'vm-' : ''}${identity}"><img class="img" src="${icon}"></span>
        <span class="inner"><span>${name}</span><br><i class="fa ${running ? 'fa-play started' : 'fa-square stopped'}"></i></span></span>`;
}).join('')}</td></tr>`;

// Dashboard totals describe the entire page, split between the two native widgets.
export const createRuntimeHost = (surface, scenario) => {
    const vm = surface === 'vm';
    const types = vm ? ['vm'] : ['docker', 'vm'];
    const widgets = types.map(type => {
        const share = value => vm ? value : type === 'docker' ? Math.ceil(value / 2) : Math.floor(value / 2);
        const count = share(scenario.folders);
        return runtimeData(type, share(scenario.members), count, Math.min(Math.floor(count / 2), share(scenario.nestedFolders || 0)));
    });
    const host = vm
        ? '<table id="kvm_table"><thead><tr><th>Name</th><th>OS</th><th>CPU</th><th>RAM</th><th>Autostart</th></tr></thead><tbody id="kvm_list"></tbody></table>'
        : types.map(type => `<section><table><tbody id="${type}_view"><tr><th>${type === 'vm' ? 'VMs' : 'Docker'}</th></tr></tbody></table></section>`).join('');
    return {
        host: '<div class="canvas"><div class="spinner fixed"></div>' + host + '</div>',
        expected: { surface, widgets: widgets.map(widget => widget.expected) },
        snapshot: type => widgets.find(widget => widget.snapshot.type === type)?.snapshot,
        nativeRows: () => vm ? vmRows(widgets[0]) : widgets.map(dashboardRows).join(String.fromCharCode(0))
    };
};

// These three functions are passed directly to Playwright and run in the page realm.
export const runtimeFixtureReady = ({ surface, widgets }) => {
    if (window.FolderViewPlusI18n?.snapshot().initialized !== true) return false;
    if (surface === 'vm') return typeof window.dropDownButton === 'function'
        && document.querySelectorAll('#kvm_list tr.folder').length === widgets[0].ids.length;
    const states = window.getFolderViewPlusDashboardHostSnapshot?.().widgetRenderStates;
    return widgets.every(({ type, ids }) => states?.[type] === 'ready'
        && document.querySelectorAll(`#${type}_view .folder-showcase-outer`).length === ids.length);
};

export const readRuntimeFixture = ({ surface, widgets }) => {
    const vm = surface === 'vm';
    const membership = [];
    let valid = true;
    for (const { type, ids, members, parents } of widgets) {
        const root = document.getElementById(vm ? 'kvm_list' : type + '_view');
        const folder = vm ? 'tr.folder' : '.folder-showcase-outer';
        const cards = Array.from(root.querySelectorAll(folder));
        const key = card => vm ? card?.getAttribute('parent-id') : card?.dataset.fvFolderId;
        const remaining = new Set(ids);
        for (const card of cards) {
            const id = key(card);
            if (!remaining.delete(id) || (!vm && (key(card.parentElement.closest(folder)) || '') !== parents[id])) valid = false;
        }
        if (remaining.size) valid = false;
        const expected = new Map(members.map(member => [member.name, member]));
        for (const node of root.querySelectorAll('[data-fixture-name]')) {
            const name = node.dataset.fixtureName;
            const folderId = key(node.closest(folder));
            const identity = vm ? node.id : node.querySelector(':scope > .hand')?.id.replace(/^vm-/, '');
            const item = expected.get(name);
            if (!item || item.identity !== identity || item.folderId !== folderId) valid = false;
            expected.delete(name);
            membership.push({ type, name, folderId });
        }
        if (expected.size) valid = false;
    }
    return { membership, valid };
};

// Exercise one root folder per widget without saving expansion preferences.
// After each frame the same native node must have moved and the control must agree.
export const exerciseRuntimeFixture = async ({ surface, widgets }) => {
    const vm = surface === 'vm';
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    for (const { type, members } of widgets) {
        const { name, folderId } = members[0];
        const root = document.getElementById(vm ? 'kvm_list' : type + '_view');
        const node = root.querySelector(`[data-fixture-name="${name}"]`);
        const storage = node?.parentElement;
        if (!storage?.classList.contains('folder-storage')) return false;
        const card = node.closest(vm ? 'tr.folder' : '.folder-showcase-outer');
        const button = card.querySelector(vm ? 'button.folder-dropdown' : ':scope > [data-fv-dashboard-folder-toggle]');
        const target = vm ? root : card.querySelector(':scope > .folder-showcase');
        const toggle = () => vm ? window.dropDownButton(folderId, false)
            : (type === 'docker' ? window.expandFolderDocker : window.expandFolderVM)(folderId, { persistExpandedState: false });
        toggle();
        await frame();
        const expanded = node.isConnected && node.parentElement === target && button?.getAttribute('aria-expanded') === 'true';
        toggle();
        await frame();
        if (!expanded || !node.isConnected || node.parentElement !== storage || button.getAttribute('aria-expanded') !== 'false') return false;
    }
    return true;
};
