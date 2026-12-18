import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import runtimeShared from '../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.shared.js';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const folderJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.js');
const folderPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/Folder.page');
const folderCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/folder.css');
const dockerJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.js');
const vmJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/vm.js');
const dashboardJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/dashboard.js');
const sharedRuntimeJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/docker.runtime.shared.js');
const folderContractJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.folder-contract.js');
const folderEditorSharedJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.shared.js');
const folderEditorPreviewJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.preview.js');
const folderEditorSchemaJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.schema.js');
const folderEditorChromeJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.chrome.js');
const runtimeSharedCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/runtime.shared.css');
const dockerCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/docker.css');
const vmCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/vm.css');
const serverLibPhp = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php');

test('folder editor persists preview border directly from checkbox state', () => {
    assert.match(folderJs, /preview_border:\s*e\.preview_border\.checked/);
    assert.match(folderJs, /preview_border_glow:\s*e\.preview_border_glow\.checked/);
    assert.match(folderJs, /previewBorderGlow:\s*e\.preview_border_glow\.checked/);
    assert.doesNotMatch(folderJs, /preview_border:\s*e\.preview_border\.checked\s*\|\|/);
});

test('folder editor keeps border and chevron reset controls grouped with their fields', () => {
    assert.match(folderPage, /<div class="fv-inline-control-row">[\s\S]*name="preview_border_color"[\s\S]*name="preview_border_width"[\s\S]*resetPreviewBorderDefaults\(\)/);
    assert.match(folderPage, /name="preview_border_glow"[\s\S]*Adds a soft glow around the preview border using the selected border color\./);
    assert.match(folderPage, /<div class="fv-inline-control-row">[\s\S]*name="dropdown_color"[\s\S]*name="dropdown_hover_color"[\s\S]*resetDropdownColorDefaults\(\)/);
    assert.match(folderCss, /\.fv-inline-control-row\s*\{[\s\S]*display:\s*inline-flex !important;[\s\S]*align-items:\s*center !important;[\s\S]*max-width:\s*max-content;/);
    assert.match(folderCss, /\.fv-inline-control-row > input,[\s\S]*margin-right:\s*0 !important;[\s\S]*flex:\s*0 0 auto;/);
    assert.match(folderCss, /\.fv-inline-reset-btn/);
    assert.match(folderCss, /:is\([\s\S]*\.fv-inline-reset-btn,[\s\S]*background:\s*var\(--fv-editor-button-quiet-top\) !important;/);
    assert.match(folderCss, /\.fv-modern-field-row\.is-toggle-row > dl > dd \.switch-button\s*\{[\s\S]*display:\s*inline-flex !important;/);
    assert.match(folderCss, /\.fv-modern-field-row\.is-toggle-row > dl > dd\s*\{[\s\S]*display:\s*inline-flex;[\s\S]*width:\s*auto;/);
    assert.match(folderJs, /const folderEditorResetHelpers = typeof folderEditorShared\?\.createResetHelpers === 'function'/);
    assert.match(folderJs, /const resetPreviewBorderDefaults = typeof folderEditorResetHelpers\?\.resetPreviewBorderDefaults === 'function'/);
    assert.match(folderJs, /form\.preview_border_color\.value = DEFAULT_BORDER_COLOR;/);
    assert.match(folderJs, /form\.preview_border_width\.value = String\(DEFAULT_PREVIEW_BORDER_WIDTH\);/);
    assert.match(folderJs, /getForm\(\)\.preview_border_glow\.checked = false;/);
    assert.match(folderJs, /scheduleEditorRecalculation\(0\);/);
    assert.match(folderJs, /updateLiveSummary\(\);/);
    assert.match(folderJs, /const scheduleEditorPreviewRender = \(\) =>/);
    assert.match(folderJs, /const isLivePreviewColorField = fieldName === 'dropdown_color'/);
    assert.match(folderJs, /if \(event\.type === 'input' && isLivePreviewColorField\) \{[\s\S]*scheduleEditorPreviewRender\(\);[\s\S]*markUnsavedIndicatorDirty\(\);/);
    assert.doesNotMatch(folderJs, /const modernToggleRow = Boolean\(modernFieldRow && modernFieldRow\.classList\.contains\('is-toggle-row'\)\);/);
    assert.match(folderJs, /const resetDropdownColorDefaults = typeof folderEditorResetHelpers\?\.resetDropdownColorDefaults === 'function'/);
    assert.match(folderJs, /form\.dropdown_color\.value = DEFAULT_DROPDOWN_COLOR;/);
    assert.match(folderJs, /setDropdownHoverColor\(form\);/);
});

test('folder editor normalizes legacy preview border values when loading existing folders', () => {
    assert.match(folderContractJs, /const extractDropdownStyleValue = \(value,\s*fallbackSource = null\) =>/);
    assert.match(folderContractJs, /source\.dropdown_style\s*\?\?\s*source\.dropdownStyle\s*\?\?\s*source\.chevron_style\s*\?\?\s*source\.chevronStyle/);
    assert.match(folderContractJs, /const extractPreviewRowLimitValue = \(value,\s*fallbackSource = null\) =>/);
    assert.match(folderContractJs, /source\.preview_rows\s*\?\?\s*source\.previewRows/);
    assert.match(folderContractJs, /const isPreviewBorderEnabled = \(settings\) =>/);
    assert.match(folderJs, /const SUPPORTED_DROPDOWN_STYLES = folderContract\?\.SUPPORTED_DROPDOWN_STYLES \|\| Object\.freeze\(\['minimal', 'boxed', 'ghost', 'pill', 'filled'\]\);/);
    assert.match(folderJs, /setFieldChecked\('preview_border',\s*isLegacyPreviewBorderEnabled\(normalizedFolder\.settings \|\| \{\}\)\);/);
    assert.match(folderJs, /setFieldChecked\('preview_border_glow',\s*normalizedFolder\.settings\.preview_border_glow === true \|\| normalizedFolder\.settings\.previewBorderGlow === true\);/);
    assert.match(folderEditorSharedJs, /preview_border_width:\s*typeof deps\.normalizePositiveInt === 'function'/);
    assert.match(folderEditorSharedJs, /preview_border_glow:\s*settings\.preview_border_glow === true \|\| settings\.previewBorderGlow === true/);
    assert.match(folderEditorSharedJs, /preview_vertical_bars_width:\s*typeof deps\.normalizePositiveInt === 'function'/);
    assert.match(folderEditorSharedJs, /preview_rows:\s*normalizePreviewRowLimit\(settings,\s*source\)/);
    assert.match(folderEditorSharedJs, /dropdown_style:\s*typeof deps\.normalizeDropdownStyle === 'function'/);
    assert.match(folderEditorSharedJs, /dropdown_color:\s*typeof deps\.normalizeHexColor === 'function'/);
    assert.match(folderEditorSharedJs, /dropdown_hover_color:\s*typeof deps\.normalizeHexColor === 'function'/);
    assert.match(folderJs, /setFieldValue\('preview_rows',\s*String\(normalizePreviewRowLimit\(normalizedFolder\.settings,\s*normalizedFolder\)\)\);/);
    assert.match(folderJs, /setFieldValue\('dropdown_style',\s*normalizeDropdownStyle\(normalizedFolder\.settings,\s*normalizedFolder\)\);/);
    assert.match(folderJs, /fieldName === 'dropdown_style' \|\| fieldName === 'dropdown_color' \|\| fieldName === 'dropdown_hover_color'/);
    assert.match(folderJs, /preview_rows:\s*normalizedPreviewRows,/);
    assert.match(folderJs, /previewRows:\s*normalizedPreviewRows,/);
    assert.match(folderJs, /dropdown_style:\s*normalizedDropdownStyle,/);
    assert.match(folderJs, /dropdownStyle:\s*normalizedDropdownStyle,/);
    assert.match(folderJs, /chevron_style:\s*normalizedDropdownStyle,/);
    assert.match(folderJs, /chevronStyle:\s*normalizedDropdownStyle,/);
});

test('docker preview renderer respects preview border toggle', () => {
    assert.match(sharedRuntimeJs, /const explicitOff = raw === '0' \|\| raw === 'false' \|\| raw === 'off' \|\| raw === 'no';/);
    assert.match(sharedRuntimeJs, /const extractDropdownStyleValue = typeof folderContract\?\.extractDropdownStyleValue === 'function'/);
    assert.match(sharedRuntimeJs, /const SUPPORTED_DROPDOWN_STYLES = folderContract\?\.SUPPORTED_DROPDOWN_STYLES \|\| Object\.freeze\(\['minimal', 'boxed', 'ghost', 'pill', 'filled'\]\);/);
    assert.match(sharedRuntimeJs, /const applyPreviewBorderStyle = \(previewNode, settings\) =>/);
    assert.match(sharedRuntimeJs, /previewNode\.style\.setProperty\('--fvplus-preview-border-width', `\$\{previewBorderWidth\}px`\)/);
    assert.match(sharedRuntimeJs, /previewNode\.style\.setProperty\('--fvplus-preview-divider-width', `\$\{previewBarsWidth\}px`\)/);
    assert.match(sharedRuntimeJs, /previewNode\.style\.setProperty\('border', enabled \? `\$\{previewBorderWidth\}px solid \$\{previewColor\}` : 'none', 'important'\)/);
    assert.match(sharedRuntimeJs, /const glowEnabled = enabled && \(source\.preview_border_glow === true \|\| source\.previewBorderGlow === true\);/);
    assert.match(sharedRuntimeJs, /previewNode\.style\.setProperty\('box-shadow', glowEnabled \? previewBorderGlowShadow\(previewColor\) : 'none', 'important'\)/);
    assert.match(sharedRuntimeJs, /const dropdownStyle = normalizeDropdownStyle\(source\);/);
    assert.match(sharedRuntimeJs, /const applyFolderDropdownStyle = \(\$folderRow, settings\) =>/);
    assert.match(sharedRuntimeJs, /const getDropdownStyleTokens = typeof folderContract\?\.getDropdownStyleTokens === 'function'/);
    assert.match(sharedRuntimeJs, /case 'ghost':/);
    assert.match(sharedRuntimeJs, /case 'pill':/);
    assert.match(sharedRuntimeJs, /case 'filled':/);
    assert.match(dockerJs, /const applyPreviewBorderStyle = typeof dockerRuntimeShared\.applyPreviewBorderStyle === 'function'/);
    assert.match(dockerJs, /const applyFolderDropdownStyle = typeof dockerRuntimeShared\.applyFolderDropdownStyle === 'function'/);
    assert.match(dockerJs, /applyPreviewBorderStyle\(previewElement,\s*folder\.settings\)/);
    assert.match(dockerJs, /applyFolderDropdownStyle\(\$folderRow,\s*folder\.settings\)/);
});

const localizedHoverEffects = ['slide', 'swing', 'jelly', 'orbit', 'heartbeat', 'nod'];
const hoverEffects = ['lift', 'bounce', 'pop', 'glow', 'flip', 'wiggle', ...localizedHoverEffects];
const hoverOptions = ['none', ...hoverEffects];

test('folder hover choices agree across the editor, runtime fallbacks and PHP storage', () => {
    const select = folderPage.match(/<select name="preview_hover_animation">([\s\S]*?)<\/select>/)[1];
    const options = [...select.matchAll(/<option\b[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g)];
    assert.deepEqual(options.map(([, value]) => value), hoverOptions);
    assert.deepEqual(options.filter(([tag]) => /\bselected\b/.test(tag)).map(([, value]) => value), ['none']);
    for (const [tag, value, label] of options) {
        assert.equal(label, value[0].toUpperCase() + value.slice(1));
        if (localizedHoverEffects.includes(value)) assert.ok(tag.includes('data-i18n="editor.hover-animation.' + value + '"'), value);
    }

    const values = list => Array.from(list.matchAll(/'([^']+)'/g), match => match[1]);
    assert.deepEqual(values(serverLibPhp.match(/\$allowedAnimations\s*=\s*\[([^\]]+)\]/)[1]), hoverOptions, 'PHP storage');
    const sources = { folderJs, folderEditorSharedJs, folderEditorPreviewJs, sharedRuntimeJs, dockerJs, vmJs, dashboardJs };
    for (const [name, source] of Object.entries(sources)) {
        const list = source.match(/\[\s*((?:'none',\s*)?'lift',[^\]]+)\]\.includes\(/);
        const expected = ['folderJs', 'folderEditorSharedJs'].includes(name) ? hoverOptions : hoverEffects;
        assert.deepEqual(values(list?.[1] || ''), expected, name);
    }
    const sharedCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/ui.primitives.css');
    const frames = [...sharedCss.matchAll(/@keyframes fv-folder-hover-([\w-]+)/g)].map(match => match[1]);
    const bindings = [...sharedCss.matchAll(/\.fv-hover-animation-([\w-]+)\s*\{\s*--fv-folder-motion:\s*fv-folder-hover-([\w-]+) (\d+)ms/g)];
    assert.deepEqual(frames, hoverEffects);
    assert.deepEqual(bindings.map(match => match[1]), hoverEffects);
    for (const [, effect, name, duration] of bindings) {
        assert.equal(name, effect);
        assert.ok(Number(duration) > 0);
    }
    for (const css of [folderCss, runtimeSharedCss]) {
        assert.doesNotMatch(css, /@keyframes fv-folder-hover-/);
        assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*\{[^{}]*\{\s*animation: var\(--fv-folder-motion, none\)/);
    }
});

test('folder editor and runtime normalize saved hover effects and legacy aliases', () => {
    const window = {};
    vm.runInNewContext(folderEditorSharedJs, { window });
    const editor = window.FolderViewPlusFolderEditorShared.createApi();
    const cases = hoverOptions.map(value => [value, value]);
    cases.push(['grow', 'pop'], ['pulse', 'glow'], ['spin', 'flip'], [' BOUNCE ', 'bounce'], ['invalid', 'none']);
    for (const [input, expected] of cases) {
        for (const key of ['preview_hover_animation', 'previewHoverAnimation']) {
            const settings = { [key]: input };
            const normalized = editor.normalizeFolderRecordForEditor({ settings }).settings;
            assert.equal(normalized.preview_hover_animation, expected, key + '=' + input);
            assert.equal(normalized.previewHoverAnimation, expected, key + '=' + input);
            assert.equal(runtimeShared.getPreviewHoverAnimationClass(settings), expected === 'none' ? '' : 'fv-hover-animation-' + expected);
        }
    }
});

test('folder hover animations are configurable and runtime-safe', () => {
    assert.match(folderEditorSchemaJs, /'preview_hover_animation'/);
    assert.match(folderEditorSchemaJs, /preview_hover_animation:\s*'none'/);
    assert.match(folderEditorSchemaJs, /preview_hover_animation:\s*'Hover animation'/);
    assert.match(folderEditorChromeJs, /findBasicByFieldName\(form, 'preview_hover_animation'\)/);
    assert.match(folderJs, /const normalizePreviewHoverAnimation = \(value\) =>/);
    assert.match(folderJs, /const aliases = \{ grow: 'pop', pulse: 'glow', spin: 'flip' \};/);
    assert.match(folderJs, /setFieldValue\('preview_hover_animation', normalizePreviewHoverAnimation\(normalizedFolder\.settings\.preview_hover_animation \|\| normalizedFolder\.settings\.previewHoverAnimation\)\);/);
    assert.match(folderJs, /preview_hover_animation:\s*normalizePreviewHoverAnimation\(e\.preview_hover_animation\?\.value\)/);
    assert.match(folderJs, /previewHoverAnimation:\s*normalizePreviewHoverAnimation\(e\.preview_hover_animation\?\.value\)/);
    assert.match(folderEditorPreviewJs, /const hoverAnimation = String\(form\.preview_hover_animation\?\.value \|\| 'none'\)/);
    assert.match(folderEditorPreviewJs, /fv-hover-animation-\$\{safeHoverAnimation\}/);
    assert.match(sharedRuntimeJs, /const normalizePreviewHoverAnimation = \(settings = \{\}\) =>/);
    assert.match(sharedRuntimeJs, /const getPreviewHoverAnimationClass = \(settings = \{\}\) =>/);
    assert.match(dockerJs, /const getPreviewHoverAnimationClass = typeof dockerRuntimeShared\.getPreviewHoverAnimationClass === 'function'/);
    assert.match(dockerJs, /const hoverAnimationClass = getPreviewHoverAnimationClass\(folder\.settings\);/);
    assert.match(dockerJs, /class="sortable folder-id-\$\{id\} \$\{hoverClass\} \$\{lockedClass\} \$\{pinnedClass\} \$\{focusedClass\} \$\{hoverAnimationClass\} folder"/);
    assert.match(vmJs, /const getPreviewHoverAnimationClass = typeof runtimeShared\.getPreviewHoverAnimationClass === 'function'/);
    assert.match(vmJs, /const hoverAnimationClass = getPreviewHoverAnimationClass\(folder\.settings\);/);
    assert.match(vmJs, /class="sortable folder-id-\$\{id\} \$\{hoverClass\} \$\{lockedClass\} \$\{pinnedClass\} \$\{focusedClass\} \$\{hoverAnimationClass\} folder"/);
    assert.match(dashboardJs, /const getPreviewHoverAnimationClass = \(settings = \{\}\) =>/);
    assert.match(dashboardJs, /folder-showcase-outer \$\{hoverAnimationClass\}/);
    assert.doesNotMatch(dockerJs, /preview_hover_animation:\s*'none'/);
    assert.doesNotMatch(vmJs, /preview_hover_animation:\s*'none'/);
    assert.doesNotMatch(dashboardJs, /preview_hover_animation:\s*'none'/);
    assert.ok(runtimeSharedCss.includes('tr.folder[class*="fv-hover-animation-"] > td.ct-name.folder-name:hover .folder-outer'));
    assert.ok(runtimeSharedCss.includes('tr.folder[class*="fv-hover-animation-"]:hover > td.vm-name.folder-name .folder-outer'));
    assert.ok(folderCss.includes('.fv-live-preview-row[class*="fv-hover-animation-"]:hover .fv-live-folder-anchor'));
    assert.match(serverLibPhp, /\$rawPreviewHoverAnimation = \$normalized\['settings'\]\['preview_hover_animation'\]/);
    assert.match(serverLibPhp, /\$animationAliases = \['grow' => 'pop', 'pulse' => 'glow', 'spin' => 'flip'\];/);
});

test('vm preview renderer honors explicit preview border OFF values', () => {
    assert.match(sharedRuntimeJs, /const isPreviewBorderEnabled = typeof folderContract\?\.isPreviewBorderEnabled === 'function'/);
    assert.match(sharedRuntimeJs, /const explicitOff = raw === '0' \|\| raw === 'false' \|\| raw === 'off' \|\| raw === 'no';/);
    assert.match(sharedRuntimeJs, /return !explicitOff;/);
    assert.match(sharedRuntimeJs, /const applyPreviewBorderStyle = \(previewNode, settings\) =>/);
    assert.match(sharedRuntimeJs, /const normalizeFolderPreviewRowLimit = \(settings = \{\}\) =>/);
    assert.match(sharedRuntimeJs, /const applyFolderPreviewLayout = \(\$preview,\s*settings = \{\}\) =>/);
    assert.match(sharedRuntimeJs, /const restoreLinearPreviewLayout = \(\$preview,\s*settings = \{\}\) =>/);
    assert.match(sharedRuntimeJs, /const finalizePreviewRows = \(\$preview,\s*rowSlices = \[\],\s*settings = \{\}\) =>/);
    assert.match(vmJs, /const applyPreviewBorderStyle = typeof runtimeShared\.applyPreviewBorderStyle === 'function'/);
    assert.match(vmJs, /const applyFolderDropdownStyle = typeof runtimeShared\.applyFolderDropdownStyle === 'function'/);
    assert.match(vmJs, /const layoutFolderPreviewRows = \(\$preview, settings = \{\}\) =>/);
    assert.match(vmJs, /const normalizeFolderPreviewRowLimit = typeof runtimeShared\.normalizeFolderPreviewRowLimit === 'function'/);
    assert.match(vmJs, /const applyFolderPreviewLayout = typeof runtimeShared\.applyFolderPreviewLayout === 'function'/);
    assert.match(vmJs, /const restoreLinearPreviewLayout = typeof runtimeShared\.restoreLinearPreviewLayout === 'function'/);
    assert.match(vmJs, /const finalizePreviewRows = typeof runtimeShared\.finalizePreviewRows === 'function'/);
    assert.match(vmJs, /\$preview\.children\(\)\.detach\(\);/);
    assert.doesNotMatch(vmJs, /\$preview\.empty\(\);/);
    assert.match(vmJs, /applyPreviewBorderStyle\(previewElement,\s*folder\.settings\);/);
    assert.match(vmJs, /applyFolderPreviewLayout\(\$preview,\s*folder\.settings\);/);
    assert.match(vmJs, /layoutFolderPreviewRows\(\$preview,\s*folder\.settings\);/);
    assert.match(vmJs, /applyFolderDropdownStyle\(\$folderRow,\s*folder\.settings\);/);
    assert.match(vmJs, /restoreLinearPreviewLayout\(\$preview,\s*settings\);/);
    assert.match(vmJs, /const wrappers = flattenPreviewWrappers\(\$preview\);/);
    assert.match(vmJs, /finalizePreviewRows\(\$preview,\s*visibleRows,\s*settings\);/);
    assert.match(vmCss, /tr\.folder\.fv-parent-collapsed div\.folder-preview,\s*[\s\S]*tr\.folder\.fv-folder-is-child div\.folder-preview\s*\{/);
    assert.match(vmCss, /\.folder-preview-row\s*\{/);
    assert.match(vmCss, /\.folder-preview\.fv-preview-multirow\s*\{/);
    assert.match(vmCss, /\.folder-preview\.fv-preview-multirow \.folder-preview-row\s*\{/);
});

test('server normalizes legacy chevron aliases into dropdown_style', () => {
    assert.match(serverLibPhp, /\$rawPreviewRows = \$normalized\['settings'\]\['preview_rows'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['previewRows'\]/);
    assert.match(serverLibPhp, /\$normalized\['preview_rows'\]/);
    assert.match(serverLibPhp, /\$normalized\['previewRows'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['preview_rows'\] = is_numeric\(\$rawPreviewRows\)/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['previewRows'\] = \$normalized\['settings'\]\['preview_rows'\];/);
    assert.match(serverLibPhp, /\$rawDropdownStyle = \$normalized\['settings'\]\['dropdown_style'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['dropdownStyle'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['chevron_style'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['chevronStyle'\]/);
    assert.match(serverLibPhp, /\$normalized\['dropdown_style'\]/);
    assert.match(serverLibPhp, /\$normalized\['dropdownStyle'\]/);
    assert.match(serverLibPhp, /\$normalized\['chevron_style'\]/);
    assert.match(serverLibPhp, /\$normalized\['chevronStyle'\]/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['dropdown_style'\] = truncateUtf8String\(trim\(\(string\)\$rawDropdownStyle\), 32\);/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['dropdownStyle'\] = \$normalized\['settings'\]\['dropdown_style'\];/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['chevron_style'\] = \$normalized\['settings'\]\['dropdown_style'\];/);
    assert.match(serverLibPhp, /\$normalized\['settings'\]\['chevronStyle'\] = \$normalized\['settings'\]\['dropdown_style'\];/);
});

test('single-row Docker and VM previews stay vertically centered', () => {
    assert.match(runtimeSharedCss, /\.folder-preview\s*\{[\s\S]*width:\s*100%;[\s\S]*box-sizing:\s*border-box;[\s\S]*align-items:\s*center;/);
    assert.match(runtimeSharedCss, /\.folder-preview-wrapper\s*\{[\s\S]*margin-top:\s*var\(--fvplus-preview-wrapper-margin-top,\s*6px\);[\s\S]*align-items:\s*center;/);
    assert.match(runtimeSharedCss, /\.folder-preview-wrapper > span\.outer\s*\{[\s\S]*display:\s*inline-flex;[\s\S]*align-items:\s*center;/);
    assert.match(dockerCss, /--fvplus-preview-wrapper-margin-top:\s*6px/);
    assert.match(dockerCss, /td\.ct-name\.folder-name > \.folder-name-sub > \.folder-outer\s*\{[\s\S]*margin-bottom:\s*0 !important/);
    assert.match(vmCss, /--fvplus-preview-wrapper-margin-top:\s*6px/);
    assert.match(vmCss, /td\.vm-name\.folder-name > \.folder-name-sub > \.folder-outer\s*\{[\s\S]*margin-bottom:\s*0 !important/);
});
