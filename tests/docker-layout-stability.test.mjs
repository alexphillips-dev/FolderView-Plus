import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
const pluginRoot = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus';
const dockerJs = read(`${pluginRoot}/scripts/docker.js`);
const previewActionsJs = read(`${pluginRoot}/scripts/docker.runtime.preview-actions.js`);
const runtimeInfoJs = read(`${pluginRoot}/scripts/docker.runtime.info.js`);
const diagnosticsJs = read(`${pluginRoot}/scripts/docker.runtime.diagnostics.js`);
const layoutDiagnosticsJs = read(`${pluginRoot}/scripts/docker.runtime.layout-diagnostics.js`);
const columnLayoutJs = read(`${pluginRoot}/scripts/runtime.column-layout.js`);
const dockerColumnControllerJs = read(`${pluginRoot}/scripts/docker.runtime.column-controller.js`);
const dockerPage = read(`${pluginRoot}/folderview.plus.Docker.page`);
const dockerLayoutBootstrap = read(`${pluginRoot}/scripts/docker.page-bootstrap.js`);
const dockerCss = read(`${pluginRoot}/styles/docker.css`);
const serverLib = `${read(`${pluginRoot}/server/lib.php`)}\n${read(`${pluginRoot}/server/lib.runtime-info.php`)}`;
const dockerRuntimeServerLib = read(`${pluginRoot}/server/lib.docker-runtime.php`);
const snapshotLib = read(`${pluginRoot}/server/lib.runtime-snapshot.php`);

test('lightweight Docker state exposes safe WebUI capability and hydration metadata', () => {
    assert.match(serverLib, /require_once\(__DIR__ \. '\/lib\.docker-runtime\.php'\)/);
    assert.match(dockerRuntimeServerLib, /function resolveDockerLightweightWebuiMetadata\(array \$labels,\s*string \$manager\): array/);
    assert.match(dockerRuntimeServerLib, /'webuiCapability'\s*=>\s*\$capability/);
    assert.match(dockerRuntimeServerLib, /'webuiHydrationPending'\s*=>\s*\$capability !== false/);
    assert.match(serverLib, /'WebUi'\s*=>\s*\$webuiMetadata\['WebUi'\]/);
    assert.match(serverLib, /'TSWebUi'\s*=>\s*\$webuiMetadata\['TSWebUi'\]/);
    assert.match(serverLib, /'Shell'\s*=>\s*\$webuiMetadata\['Shell'\]/);
    assert.match(serverLib, /WebUiCapability/);
    assert.match(serverLib, /WebUiHydrationPending/);
    assert.doesNotMatch(snapshotLib, /'webuiCapability'\s*=>/);
    assert.match(runtimeInfoJs, /WebUiCapability:\s*resolvedWebuiCapability/);
    assert.match(runtimeInfoJs, /WebUiHydrationPending:\s*sourceWebuiHydrationPending/);
    assert.match(runtimeInfoJs, /webuiCapability,/);
    assert.match(runtimeInfoJs, /webuiHydrating:/);
});

test('preview actions reserve fixed slots and reconcile hydration in place', () => {
    assert.match(previewActionsJs, /const ensureDockerPreviewActionSlot =/);
    assert.match(previewActionsJs, /const syncDockerPreviewWebuiSlot =/);
    assert.match(previewActionsJs, /const reconcileDockerPreviewActionButtons =/);
    assert.match(previewActionsJs, /data-fv-preview-action-slot/);
    assert.match(previewActionsJs, /is-ready is-pending is-unavailable/);
    assert.doesNotMatch(
        previewActionsJs,
        /children\('span\.folder-element-webui, span\.folder-element-console, span\.folder-element-logs/
    );
    assert.match(dockerCss, /\.folder-preview \.fv-preview-action-slot \{[\s\S]*width:\s*13px;[\s\S]*min-width:\s*13px;/);
    assert.match(dockerCss, /\.folder-preview \.fv-preview-action-slot\.is-pending,[\s\S]*visibility:\s*hidden;/);
});

test('content-aware width bootstrap rejects narrow-cache authority before first paint', () => {
    const bodyStyle = new Map();
    const context = {
        window: {},
        document: {
            body: {
                style: {
                    setProperty: (key, value) => bodyStyle.set(key, value),
                    removeProperty: (key) => bodyStyle.delete(key)
                }
            }
        }
    };
    context.window.document = context.document;
    vm.runInNewContext(columnLayoutJs, context, { filename: 'runtime.column-layout.js' });
    const engine = context.window.FolderViewPlusRuntimeColumnLayout.createColumnLayoutEngine({
        minWidth: 118,
        maxWidth: 1280,
        presetWidths: { compact: 128, standard: 142, wide: 188 },
        mobileScale: 1,
        mobileMin: 136
    });
    const width = engine.resolveBootstrapWidth({
        baseline: 142,
        cached: 142,
        estimated: 286,
        floor: 142
    });
    assert.equal(width, 286);
    engine.applyCssWidthVars(width);
    assert.equal(bodyStyle.get('--fvplus-docker-app-column-width'), '286px');
    const storage = {
        value: JSON.stringify({
            schemaVersion: 2,
            algorithmVersion: 'content-aware-v2',
            lastMode: 'standard',
            widths: {
                standard: {
                    width: 142,
                    contentSignature: 'stale-signature',
                    capturedAt: '2026-07-01T00:00:00.000Z'
                }
            }
        }),
        getItem() {
            return this.value;
        },
        setItem(_key, value) {
            this.value = value;
        }
    };
    const cacheEngine = context.window.FolderViewPlusRuntimeColumnLayout.createColumnLayoutEngine({
        minWidth: 118,
        maxWidth: 1280,
        cacheKey: 'layout-cache',
        cacheSchemaVersion: 2,
        algorithmVersion: 'content-aware-v2',
        storage
    });
    assert.equal(cacheEngine.readCachedWidth('standard', 'current-signature'), null);
    assert.equal(cacheEngine.readCachedWidth('standard'), 142);
    assert.equal(cacheEngine.writeCachedWidth('standard', 286, 'current-signature'), true);
    assert.equal(JSON.parse(storage.value).widths.standard.contentSignature, 'current-signature');
    assert.equal(JSON.parse(storage.value).widths.standard.width, 286);
    assert.match(dockerJs, /DOCKER_RUNTIME_APP_WIDTH_CACHE_KEY = 'fvplus\.runtime\.docker\.appWidth\.v2'/);
    assert.match(columnLayoutJs, /const hashInput =/);
    assert.match(columnLayoutJs, /const resolveFolderBootstrap =/);
    assert.match(dockerColumnControllerJs, /controllerState\.widthContentSignature = String\(bootstrap\.contentSignature/);
    assert.match(dockerJs, /runDockerRuntimeWidthReflow\('pre-visible-folder-commit'/);
    assert.match(dockerPage, /scripts\/docker\.page-bootstrap\.js/);
    assert.match(dockerLayoutBootstrap, /localStorage\?\.getItem\('fvplus\.runtime\.docker\.appWidth\.v2'\)/);
});

test('Docker activates cached widths and legacy styles only after host approval', () => {
    const bootstrap = dockerPage.indexOf('/scripts/docker.page-bootstrap.js');
    assert.ok(dockerPage.indexOf('/styles/custom.php') >= 0 && dockerPage.indexOf('/styles/custom.php') < bootstrap);
    assert.ok(bootstrap < dockerPage.indexOf('/scripts/custom.php'));
    for (const allowed of [false, true]) {
        for (const blocked of [false, true]) {
            let readCache = false;
            const link = { media: 'not all' };
            const styles = new Map();
            const window = {
                FolderViewPlusHostCompatibility: { getDefaultController: () => ({
                    evaluateDockerRuntime: () => ({ runtimeActivationAllowed: allowed })
                }) },
                document: {
                    querySelector: () => ({ content: '{"runtimeAssetUrl":"/docker.js"}' }),
                    querySelectorAll: () => [link],
                    body: { setAttribute() {}, style: { setProperty: (key, value) => styles.set(key, value) } }
                },
                localStorage: { getItem() {
                    readCache = true;
                    if (blocked) throw new Error('Storage blocked');
                    return JSON.stringify({ schemaVersion: 2, algorithmVersion: 'content-aware-v2',
                        lastMode: 'wide', widths: { wide: { width: 225 } } });
                } }
            };
            vm.runInNewContext(dockerLayoutBootstrap, { window });
            assert.equal(window.FolderViewPlusDockerRuntimeAssetUrl, '/docker.js');
            assert.equal(readCache, allowed);
            assert.equal(link.media, allowed ? 'all' : 'not all');
            assert.equal(styles.get('--fvplus-docker-app-column-width'), allowed && !blocked ? '225px' : undefined);
        }
    }
});

test('Docker preview labels use the localized runtime state and unknown fallback', () => {
    const source = dockerJs.slice(dockerJs.indexOf('const dockerStateLabel ='), dockerJs.indexOf('const normalizePreviewStatusMode'));
    const label = vm.runInNewContext(source + 'dockerStateLabel;', { $: { i18n: key => 'localized-' + key }, dockerT: key => key });
    for (const state of ['started', 'paused', 'stopped']) assert.equal(label(state), 'localized-' + state);
    assert.equal(label('unknown'), 'common.runtime.unknown');
});

test('Docker support snapshots include sanitized temporal layout telemetry', () => {
    assert.match(layoutDiagnosticsJs, /const createLayoutStabilityTracker =/);
    assert.match(layoutDiagnosticsJs, /const captureActionGeometry =/);
    assert.match(layoutDiagnosticsJs, /const compareActionGeometry =/);
    assert.match(layoutDiagnosticsJs, /relativeShiftedTargetCount/);
    assert.match(layoutDiagnosticsJs, /maximumRelativeShiftPx/);
    assert.match(layoutDiagnosticsJs, /maximumRowShiftPx/);
    assert.match(layoutDiagnosticsJs, /unavailableWebuiSlotCount/);
    assert.match(layoutDiagnosticsJs, /new win\.PerformanceObserver/);
    assert.match(dockerJs, /markDockerRuntimeLayoutPhase\('full-info-requested'/);
    assert.match(dockerJs, /markDockerRuntimeLayoutPhase\('full-info-ready'/);
    assert.doesNotMatch(dockerJs, /window\.getDockerRuntimeLayoutStabilitySnapshot/);
    assert.match(diagnosticsJs, /getLayoutStabilityDiagnostics/);
    assert.match(diagnosticsJs, /layoutStability:\s*cloneValue\(getLayoutStabilityDiagnostics\(\)\)/);
    assert.doesNotMatch(dockerJs, /previewActions:\s*\{[\s\S]{0,600}containerName/);
});
