import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());
const scriptsRoot = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts'
);
const dockerJs = fs.readFileSync(path.join(scriptsRoot, 'docker.js'), 'utf8');
const dockerColumnControllerJs = fs.readFileSync(path.join(scriptsRoot, 'docker.runtime.column-controller.js'), 'utf8');
const dockerCss = fs.readFileSync(
    path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/docker.css'),
    'utf8'
);

test('Aurora header suppression is active before the Docker dependency stack and runtime', () => {
    const page = fs.readFileSync(path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/folderview.plus.Docker.page'), 'utf8');
    const bootstrap = fs.readFileSync(path.join(scriptsRoot, 'folderviewplus.page-bootstrap.js'), 'utf8');
    const style = page.match(/<link[^>]*docker\.header\.css[^>]*>/)?.[0] || '';
    assert.ok(style, 'early header stylesheet is present');
    assert.doesNotMatch(style, /media="not all"|data-fvplus-docker-legacy-style/);
    const detector = page.indexOf('/scripts/folderviewplus.theme-integration.js');
    const bootstrapIndex = page.indexOf('/scripts/folderviewplus.page-bootstrap.js');
    assert.ok(page.indexOf('/styles/docker.header.css') < detector && detector < bootstrapIndex);
    assert.ok(bootstrapIndex < page.indexOf('/scripts/include/chart.min.js'));
    assert.equal(page.split('/scripts/folderviewplus.theme-integration.js').length - 1, 1, 'shared detector loads once');
    assert.match(bootstrap, /runtimeContext\.page === 'Docker'[\s\S]*doc\.documentElement\?\.classList\.toggle\('fvplus-docker-hide-aurora-heading'/);
});

test('Docker bootstrap reuses its coherent request bundle instead of issuing a second startup snapshot', () => {
    assert.match(dockerJs, /const ensureDockerFolderReqForHostRender = \(options = \{\}\) =>/);
    assert.match(dockerJs, /const hasReusableBundle = folderReq[\s\S]*folderReq\.render\.length >= 4/);
    assert.match(dockerJs, /const resolveDockerBootstrapPrefsFromRequestBundle = async \(requestBundle\) =>/);
    assert.match(dockerJs, /const prefsRequest = requestBundle\?\.render\?\.\[3\];/);
    assert.match(dockerJs, /const requestBundle = ensureDockerFolderReqForHostRender\(\{/);
    assert.match(dockerJs, /resolveDockerBootstrapPrefsFromRequestBundle\(requestBundle\)/);
    assert.doesNotMatch(dockerJs, /ensureDockerBootstrapPrefs\(\{ forceRefresh: true \}\)/);
    assert.doesNotMatch(dockerJs, /rebuildDockerFolderReqForHostRender/);
    assert.match(dockerJs, /wrapHostHook\?\.\('loadlist',[\s\S]*folderReq = ensureDockerFolderReqForHostRender\(\);/);
    assert.match(dockerJs, /\/\/ Prime requests for environments where loadlist isn't called first\.[\s\S]*folderReq = ensureDockerFolderReqForHostRender\(\);/);
});

test('full Docker runtime details begin only after the lightweight folder render', () => {
    assert.equal(dockerJs.match(/fullInfo: requestFullInfo\b/g)?.length, 2);
    assert.match(dockerJs, /requestDockerRuntimeDetails\(request\)[\s\S]*request\(buildDockerRuntimeInfoUrl\('full'\)/);
    assert.doesNotMatch(dockerJs, /runtimeSnapshotApi\.buildUrl\('docker', 'full'/);
    assert.match(dockerJs, /const suppliedRequest = typeof fullInfoSource === 'function'[\s\S]*fullInfoSource\(\)/);
    assert.match(dockerJs, /scheduleDockerPostRenderPolish\(Object\.keys\(globalFolders\)\);[\s\S]*queueDockerDeferredRuntimeInfoHydration/);
});

test('Docker folder construction suppresses intermediate width measurements and performs one stabilized pass', () => {
    assert.match(dockerJs, /const DOCKER_RUNTIME_WIDTH_BOOTSTRAP_SETTLE_MS = 280;/);
    assert.match(dockerJs, /const DOCKER_RUNTIME_WIDTH_MIN_APPLY_DELTA_PX = 3;/);
    assert.match(dockerColumnControllerJs, /const beginDockerRuntimeWidthBootstrap = \(\) =>/);
    assert.match(dockerColumnControllerJs, /const completeDockerRuntimeWidthBootstrap = \(generation, options = \{\}\) =>/);
    assert.match(dockerColumnControllerJs, /if \(isDockerRuntimeWidthBootstrapActive\(\)\) \{\s*dockerRuntimeWidthState\.deferredReason/);
    assert.match(dockerColumnControllerJs, /const disconnect = dockerHostAdapter\.observeRows\(\(\) => \{[\s\S]*isDockerRuntimeWidthBootstrapActive\(\)[\s\S]*resizerBindPending = true/);
    assert.match(dockerColumnControllerJs, /controllerState\.resizerObserver = \{ target, disconnect \};/);
    assert.match(dockerColumnControllerJs, /bindDockerRuntimeColumnResizers\(\{ scheduleReflow: false \}\);[\s\S]*runDockerRuntimeWidthReflow\('bootstrap-stable', \{[\s\S]*force: true,[\s\S]*minimumDelta: DOCKER_RUNTIME_WIDTH_MIN_APPLY_DELTA_PX/);
    assert.match(dockerJs, /const widthBootstrapGeneration = beginDockerRuntimeWidthBootstrap\(\);/);
    assert.match(dockerJs, /dockerRuntimeWidthState\.pendingRenderGeneration = widthBootstrapGeneration;/);
    assert.match(dockerJs, /const widthBootstrapGeneration = dockerRuntimeWidthState\.pendingRenderGeneration[\s\S]*\|\| beginDockerRuntimeWidthBootstrap\(\);/);
    assert.match(dockerJs, /completeDockerRuntimeWidthBootstrap\(widthBootstrapGeneration, \{[\s\S]*stabilize: foldersRenderedSuccessfully/);
});

test('Docker folder construction completes without yielding partial rows to the browser', () => {
    assert.doesNotMatch(dockerJs, /DOCKER_RENDER_TIME_BUDGET_MS/);
    assert.doesNotMatch(dockerJs, /yieldDockerRenderLoop/);
    assert.doesNotMatch(dockerJs, /readDockerRenderClock/);
    const renderStart = dockerJs.indexOf('// Draw the folders in the order');
    const renderEnd = dockerJs.indexOf("dockerPerf.end('createFolders.renderRemaining'", renderStart);
    assert.ok(renderStart >= 0 && renderEnd > renderStart);
    assert.doesNotMatch(dockerJs.slice(renderStart, renderEnd), /\bawait\b/);
});

test('Docker leaves Unraid native rows visible until one uninterrupted folder conversion', () => {
    assert.doesNotMatch(dockerJs, /DockerFolderRenderSnapshot|DockerFolderRenderCommit/);
    assert.doesNotMatch(dockerJs, /fvplus-docker-render-staging|fvplus-docker-render-snapshot/);
    assert.doesNotMatch(dockerCss, /fvplus-docker-render-staging|fvplus-docker-render-snapshot/);
    assert.match(dockerJs, /wrapHostHook\?\.\('loadlist',[\s\S]*folderReq = ensureDockerFolderReqForHostRender\(\);[\s\S]*invokeOriginal\(\);/);
    assert.match(dockerJs, /wrapHostHook\?\.\('listview',[\s\S]*invokeOriginal\(\);[\s\S]*queueDockerRuntimeRenderForPageViewMode\(\);/);
    assert.match(dockerJs, /const createFolders = async \(\) => \{[\s\S]*dockerPerf\.begin\('createFolders\.total'\);\s*const widthBootstrapGeneration/);
});

test('Docker cannot confirm a disable from incomplete state or a replacement container', async () => {
    const start = dockerJs.indexOf('const readDockerAutostartIdentity =');
    const end = dockerJs.indexOf('const advancedAutostart =', start);
    assert.ok(start > 0 && end > start);
    const id = 'a'.repeat(64);
    const target = { name: 'app', id, autostart: true };
    const good = { fullContainerId: id, manager: 'dockerman', autostart: false };
    for (const fresh of [null, { ...good, autostart: undefined }, { ...good, fullContainerId: 'b'.repeat(64) },
        { ...good, manager: 'compose' }, good]) {
        const warnings = [], switches = [], traces = [];
        const deps = {
            dockerRuntimePageDisposed: false, $: Object.assign(input => input, { i18n: key => key }),
            runtimeHostAdapters: { syncNativeSwitch: (_, checked) => switches.push(checked) },
            runDockerGuardedAction: async (_, act) => { await act(); return { ok: true }; },
            pluginRequestClient: { postJson: async () => ({ enabled: false }) },
            refreshDockerRuntimeStateInPlace: async opts => opts.acceptRuntime({ app: fresh }),
            getDockerRuntimeContainerInfo: () => ({ fullContainerId: id, info: { State: { manager: 'dockerman', Autostart: false } } }),
            appendDockerBulkUpdateTrace: (_, details) => traces.push(details.outcome),
            dockerT: (_, text) => text, window: { FolderViewPlusUI: { alert: info => warnings.push(info.tone) } },
            queueLoadlistRefresh() {}
        };
        const save = new Function(...Object.keys(deps), dockerJs.slice(start, end) + '\nreturn saveDockerRuntimeAutostart;')(...Object.values(deps));
        await save({ checked: false }, 'folder', 'f', [target], true);
        assert.deepEqual(warnings, fresh === good ? [] : ['warning']);
        assert.deepEqual(switches, fresh === good ? [true, false] : [true]);
        assert.deepEqual(traces, fresh === good ? ['confirmed'] : ['unavailable']);
    }
});
