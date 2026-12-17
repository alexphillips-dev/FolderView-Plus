// Extra Chromium instrumentation is opt-in. Keep it out of the standard startup lane.
export const profileViewports = {
    desktop: { width: 1440, height: 900 },
    phone: { width: 390, height: 844 }
};

// Injected before the page scripts. Never hold a strong reference to an observer,
// its callback or the observed nodes while measuring retained objects.
export function observePageLifetime() {
    const observers = [];
    for (const name of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) {
        const Original = window[name];
        if (!Original) continue;
        window[name] = class extends Original {
            constructor(...args) {
                super(...args);
                observers.push(new WeakRef(this));
            }
        };
    }
    const intervals = new Set();
    const start = window.setInterval;
    window.setInterval = function (...args) {
        const id = start.apply(window, args);
        intervals.add(id);
        return id;
    };
    for (const name of ['clearInterval', 'clearTimeout']) {
        const clear = window[name];
        window[name] = function (id) {
            intervals.delete(Number(id));
            return clear.call(window, id);
        };
    }
    window.readPageLifetime = () => ({
        liveObservers: observers.filter(ref => ref.deref()).length,
        activeIntervals: intervals.size
    });
}

export const idleCpuPercent = (start, end) => {
    const elapsed = end.Timestamp - start.Timestamp;
    const cpu = end.ThreadTime - start.ThreadTime;
    if (!Number.isFinite(elapsed) || !Number.isFinite(cpu) || elapsed <= 0 || cpu < 0) {
        throw new Error('Renderer thread CPU metrics unavailable');
    }
    return 100 * cpu / elapsed;
};

export const attachProfiler = async page => {
    const session = await page.context().newCDPSession(page);
    await session.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    return async () => {
        const start = await metrics();
        await page.waitForTimeout(1000);
        const end = await metrics();
        await session.send('HeapProfiler.collectGarbage');
        const { documents, nodes, jsEventListeners } = await session.send('Memory.getDOMCounters');
        const { JSHeapUsedSize } = await metrics();
        return {
            idleCpuPercent: idleCpuPercent(start, end), heapBytes: JSHeapUsedSize,
            documents, retainedNodes: nodes, listeners: jsEventListeners,
            ...await page.evaluate(() => window.readPageLifetime())
        };
    };
};

// Browser-side wall time covers applying and undoing the action, including the next paint.
export async function exerciseFolderPage(surface) {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const paint = async () => { await frame(); await frame(); };
    const start = performance.now();
    const id = 'fixture-folder-0';
    if (surface === 'settings') {
        const input = document.getElementById('docker-folder-filter');
        const rows = () => document.querySelectorAll('tbody#docker tr[data-folder-id]');
        const total = rows().length;
        const filter = async value => {
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await paint();
        };
        await filter('Fixture folder 0');
        if (total < 2 || rows().length !== 1 || rows()[0].dataset.folderId !== id) throw new Error('Settings search did not narrow the live table');
        await filter('');
        if (rows().length !== total) throw new Error('Settings search did not restore the table');
    } else if (surface === 'docker') {
        const button = document.querySelector('.dropDown-' + id);
        const original = document.querySelector('#docker_containers tr[data-name="fixture-app-0"]');
        for (const active of ['true', 'false']) {
            window.dropDownButton(id, false);
            await paint();
            if (button.getAttribute('active') !== active || !original?.isConnected) throw new Error('Docker folder interaction failed');
        }
    } else throw new Error('Unknown interaction');
    return performance.now() - start;
}

export const profileMetrics = ['interactionMs', 'idleCpuPercent', 'heapBytes', 'documents', 'retainedNodes',
    'listeners', 'liveObservers', 'activeIntervals', 'responseBytes'];

export function validateProfile(medians, limits) {
    if (!limits || Object.keys(limits).length === 0) throw new Error('Missing profile budgets');
    const failures = [];
    for (const [metric, limit] of Object.entries(limits)) {
        const value = medians[metric];
        if (!Number.isFinite(limit) || limit < 0 || !Number.isFinite(value) || value < 0) throw new Error('Invalid profile metric or limit: ' + metric);
        if (value > limit) failures.push(metric + ': ' + value + ' > ' + limit);
    }
    return failures;
}

export function profileTable(cases) {
    const columns = ['readyMs', 'requests', 'scriptRequests', 'transferBytes', 'domNodes', ...profileMetrics];
    return [
        '## Navigation and interaction medians',
        '',
        '| Case | ' + columns.join(' | ') + ' |',
        '|---|' + '---:|'.repeat(columns.length),
        ...Object.entries(cases).map(([name, entry]) =>
            '| ' + name + ' | ' + columns.map(key => entry.medians[key]).join(' | ') + ' |'),
        '',
        'CPU measures one second of renderer thread time after startup. Heap and DOM counters follow garbage collection.',
        'Each warm navigation reuses its cold page. Settings filters and restores the list. Other pages expand and collapse the first folder in each widget.',
        ''
    ].join('\n');
}
