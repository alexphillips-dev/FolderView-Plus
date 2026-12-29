import assert from 'node:assert/strict';
import { installTooltipsterFixture } from './tooltipster-fixture.mjs';

export function registerDashboardPreviewRendering({ test, baseUrl }) {
    test('Dashboard preview masks known fields, fits a phone, and clears graphs and late stats on stop', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 700 });
        await page.goto(`${baseUrl}/dashboard-layout`);
        await page.evaluate(installTooltipsterFixture);
        for (const file of ['include/chart.min.js', 'include/moment.min.js', 'include/chartjs-adapter-moment.min.js',
            'include/chartjs-plugin-streaming.min.js', 'folderviewplus.runtime-state.js', 'folderviewplus.membership.js',
            'docker.runtime.preview-data.js', 'runtime.privacy.js', 'dashboard.advanced-preview.js']) {
            await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${file}` });
        }
        const result = await page.evaluate(async () => {
            const origin = document.body.appendChild(document.createElement('button'));
            const api = window.FolderViewPlusDashboardAdvancedPreview.createApi({ window, document, $: window.jQuery });
            const ct = { shortId: 'aaaaaaaabbbb', Labels: { 'net.unraid.docker.icon': '/plugin/images/folder-icon.png' },
                info: { Name: 'fixture', State: { Running: true }, Config: {
                    DigestReference: 'registry.example:5000/team/example:latest@sha256:' + 'a'.repeat(64)
                } }, Mounts: [{ Type: 'bind', Source: '/opt/sample', Destination: '/config' }] };
            const privacy = window.FolderViewPlusRuntimePrivacy;
            const query = selector => document.querySelector('.fv-dashboard-advanced-preview ' + selector);
            const masks = () => ['.fv-dashboard-preview-volume', '.fv-dashboard-preview-repository']
                .map(selector => getComputedStyle(query(selector)).filter.startsWith('blur('));
            window.dockerload = new EventTarget();
            let push;
            window.FolderViewPlusDockerProviders = { getDefault: () => ({
                supports: key => key === 'subscription.dockerContainerStats', subscribeStats: sub => { push = sub.onData; }
            }) };
            const send = () => window.dockerload.dispatchEvent(new MessageEvent('message', { data: ct.shortId + ';140%;1MiB / 4MiB' }));
            const stats = () => [query('.cpu-' + ct.shortId).textContent, query('.mem-' + ct.shortId).textContent,
                query('#cpu-' + ct.shortId).style.width];
            const readings = [], graphs = [];
            for (const mode of [0, 2, 3, 4, 1]) {
                privacy.apply('docker', true);
                api.attachAdvancedPreview({ triggerEl: origin, ct, settings: { previewGraph: mode } });
                origin.click();
                const canvases = [...document.querySelectorAll('.fv-dashboard-advanced-preview-graphs canvas')];
                graphs.push(canvases.map(node => window.Chart.getChart(node).data.datasets.map(d => d.label)));
                if (mode !== 1) api.detachAll();
            }
            const filters = [masks()];
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            filters.push(masks());
            privacy.apply('docker', true, { privacyMaskVolumePaths: false });
            filters.push(masks());
            privacy.apply('docker', false);
            filters.push(masks());
            const version = query('.fv-dashboard-advanced-preview-value');
            const fits = version.scrollWidth <= version.clientWidth + 1
                && version.closest('.fv-dashboard-advanced-preview').getBoundingClientRect().right <= innerWidth;
            send();
            await Promise.resolve();
            readings.push(stats());
            const sample = { dockerContainerStats: { id: ct.shortId, cpuPercent: 25, memPercent: 50, memUsage: '2MiB / 4MiB' } };
            push(sample);
            readings.push(stats());
            ct.info.State.Running = false;
            api.refreshAdvancedPreview(origin);
            push(sample);
            send();
            readings.push(stats());
            const cleared = window.Chart.getChart(query('canvas')).data.datasets.every(d => d.data.length === 0);
            ct.info.State.Running = true;
            api.refreshAdvancedPreview(origin);
            send();
            readings.push(stats());
            api.detachAll();
            return { graphs, filters, fits, readings, cleared };
        });
        assert.deepEqual(result.graphs, [[], [['CPU'], ['MEM']], [['CPU']], [['MEM']], [['CPU', 'MEM']]]);
        assert.deepEqual(result.filters, [[true, true], [true, true], [false, true], [false, false]]);
        assert.ok(result.fits && result.cleared);
        const native = ['140.0%', '1MiB / 4MiB', '100%'];
        assert.deepEqual(result.readings, [native, ['25.0%', '2MiB / 4MiB', '25%'], ['0%', '0 / 0', '0%'], native]);
    }, { skipAccessibility: true });

    test('Dashboard diagnostics compare all Classic rows and honor vertical scroll without hiding clipping', async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 740 });
        await page.goto(`${baseUrl}/dashboard-layout`);
        const checks = await page.evaluate(() => {
            const { state, controller, resize, captureVisual } = window.fixtureDashboardLayout;
            state.layout = 'classic';
            resize(610);
            controller.applyDashboardLayoutStateForType('docker');
            const panel = document.querySelector('#fixture-stopped-folder .folder-showcase');
            panel.parentElement.dataset.fvDashboardOverflow = 'scroll';
            panel.replaceChildren(...Array.from({ length: 21 }, () => {
                const tile = document.createElement('span');
                tile.className = 'outer apps folder-element-docker';
                return tile;
            }));
            const overflow = () => captureVisual().overflow.tileBoundaryOverflowCount;
            panel.style.width = '521.7px';
            const fractional = captureVisual().verdict.columnsAgree;
            panel.style.removeProperty('width');
            const top = overflow();
            panel.scrollTop = panel.scrollHeight;
            const bottom = overflow();
            panel.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
            const { layout, verdict } = captureVisual();
            panel.firstElementChild.style.transform = 'translateX(-50px)';
            return { top, bottom, fractional, scrolled: panel.scrollTop > 0, clipped: overflow(), grid: layout.memberGrid, codes: verdict.codes };
        });
        assert.ok(checks.scrolled && checks.clipped > 0);
        assert.equal(checks.fractional, true);
        assert.deepEqual([checks.top, checks.bottom], [0, 0]);
        assert.deepEqual([checks.grid.expectedColumns, checks.grid.renderedColumns], [3, 2]);
        assert.ok(checks.codes.includes('member-column-mismatch'));
    }, { skipAccessibility: true });
}
