import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const schemaPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.schema.js'
);
const folderPagePath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/Folder.page'
);
const folderJsPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.js'
);
const folderStateJsPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.state.js'
);
const folderPageBootstrapJsPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.page-bootstrap.js'
);

const schemaSource = fs.readFileSync(schemaPath, 'utf8');
const folderPage = fs.readFileSync(folderPagePath, 'utf8');
const folderJs = fs.readFileSync(folderJsPath, 'utf8');
const folderStateJs = fs.readFileSync(folderStateJsPath, 'utf8');
const folderPageBootstrapJs = fs.readFileSync(folderPageBootstrapJsPath, 'utf8');

const schemaContext = { window: {} };
vm.createContext(schemaContext);
vm.runInContext(schemaSource, schemaContext);

const modernSchema = schemaContext.window.FolderViewPlusFolderEditorSchema.createModernSchema({});
const schemaFieldsBySection = modernSchema.SECTION_FIELD_NAMES;
const schemaFields = Object.values(schemaFieldsBySection).flat();
const pageFieldNames = new Set(Array.from(folderPage.matchAll(/name="([^"]+)"/g)).map((match) => match[1]));
const buildFolderPayloadBlock = folderJs.match(/const buildFolderPayloadFromForm = \(e\) => \{([\s\S]*?)\n\};/)?.[1] || '';

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('the hydrated editor owns top buttons and confirms defaults exactly once', () => {
    const chrome = fs.readFileSync(path.join(path.dirname(folderJsPath), 'folder.editor.chrome.js'), 'utf8');
    assert.doesNotMatch(chrome, /resetUnsavedChanges|suggestDefaultsFromMembers|applyEditorPluginDefaults/);
    const runtime = folderJs.slice(folderJs.indexOf("$('#fvSuggestDefaults').off"), folderJs.indexOf("$('.fv-section-collapse').off"));
    const events = [], handlers = new Map();
    let approved = false;
    const bind = () => vm.runInNewContext(runtime, {
        $: selector => ({ off: () => ({ on: (_event, handler) => handlers.set(selector, handler) }) }),
        applyEditorPluginDefaults: () => events.push('apply'), surfaceT: (_key, text) => text,
        suggestDefaultsFromMembers: () => events.push('suggest'), resetUnsavedChanges: () => events.push('restore'),
        confirm: () => { events.push('confirm'); return approved; }
    });
    bind(); bind();
    handlers.get('#fvSuggestDefaults')();
    handlers.get('#fvRestoreSavedValues')();
    handlers.get('#fvApplyPluginDefaults')();
    assert.deepEqual(events, ['suggest', 'restore', 'confirm']);
    approved = true;
    handlers.get('#fvApplyPluginDefaults')();
    assert.deepEqual(events, ['suggest', 'restore', 'confirm', 'confirm', 'apply']);
});

test('opening a folder by name excludes its resolved key without suppressing genuine sibling conflicts', () => {
    const folders = { original: { name: 'By name' }, sibling: { name: 'Taken' } };
    const hierarchy = createRequire(import.meta.url)(path.join(path.dirname(folderJsPath), 'folder.editor.hierarchy.js'));
    const form = { name: { value: 'By name' }, parent_folder_id: { value: '' } };
    const errors = [];
    const source = folderJs.slice(folderJs.indexOf('const decodeFolderQueryValue ='), folderJs.indexOf('const readEditorNavigationPrefill ='))
        + 'const activeFolderEditorFolderId = resolveCurrentEditFolder(folders, folderId).id;\n'
        + folderJs.slice(folderJs.indexOf('const validateNameField ='), folderJs.indexOf('const validateRegexField ='));
    const validate = vm.runInNewContext(source + '\nvalidateNameField', {
        ...hierarchy.createApi({ getAllFolders: () => folders }), folderId: 'By name', folders,
        getForm: () => form, normalizeFolderRecordForEditor: value => value,
        INVALID_FOLDER_NAME_CHAR_REGEX: /\x00/, setFieldError: (_key, message) => errors.push(message)
    });
    assert.equal(validate(), true);
    form.name.value = 'TAKEN';
    assert.equal(validate(), false);
    assert.match(errors.at(-1), /TAKEN \(2\)/);
});

test('editor prevents adding action 201 and blocks oversized inherited lists until corrected', () => {
    const normalization = createRequire(import.meta.url)(path.join(path.dirname(folderJsPath), 'folderviewplus.utils-normalization.js'));
    const source = folderJs.slice(folderJs.indexOf('const validateForm ='), folderJs.indexOf('const getMemberStateKey ='));
    const validators = Object.fromEntries([...source.matchAll(/\b(validate[A-Z]\w+)\(\)/g)].map(([, name]) => [name, () => true]));
    let count, addDisabled;
    const validate = vm.runInNewContext(source + '\nvalidateForm', {
        ...validators, isFormInitialized: true, folderEditorMemberListApi: null, editingFolderDefaults: false,
        window: { FolderViewPlusFoundationModules: { utilityNormalization: normalization } },
        getFolderWebuiProfilesApi: () => null, surfaceT: (_key, fallback) => fallback, collectValidationWarnings: () => [],
        $: selector => ({
            length: selector.includes('custom_action') ? count : 0,
            prop(_key, value) { if (selector === 'button.custom-action') addDisabled = value; return this; },
            attr() {}
        })
    });
    for (count of [199, 200, 201, 250, 199]) {
        assert.equal(validate(), count <= 200);
        assert.equal(addDisabled, count >= 200);
    }
});

test('modern folder editor schema fields all exist in the page markup and metadata maps', () => {
    const missingPageFields = schemaFields.filter((fieldName) => !pageFieldNames.has(fieldName));
    assert.deepEqual(missingPageFields, []);

    const missingChangeLabels = schemaFields.filter(
        (fieldName) => !Object.prototype.hasOwnProperty.call(modernSchema.SECTION_CHANGE_LABELS, fieldName)
    );
    assert.deepEqual(missingChangeLabels, []);

    const inheritedFieldNames = Object.keys(modernSchema.INHERITED_FIELD_HINTS || {});
    const unknownInheritedFields = inheritedFieldNames.filter((fieldName) => !schemaFields.includes(fieldName));
    assert.deepEqual(unknownInheritedFields, []);

    const invalidDefaultFields = Object.entries(modernSchema.SECTION_DEFAULT_VALUES).flatMap(([sectionKey, defaults]) =>
        Object.keys(defaults || {}).filter((fieldName) => !(schemaFieldsBySection[sectionKey] || []).includes(fieldName))
    );
    assert.deepEqual(invalidDefaultFields, []);
});

test('modern folder editor load path covers every schema-backed field', () => {
    assert.match(folderJs, /populateParentFolderOptions\(/);

    const fieldsLoadedViaBinding = schemaFields.filter(
        (fieldName) => !['parent_folder_id', 'webui_profiles', 'dropdown_hover_color'].includes(fieldName)
    );
    fieldsLoadedViaBinding.forEach((fieldName) => {
        assert.match(
            folderJs,
            new RegExp(`setField(?:Value|Checked)\\('${escapeRegex(fieldName)}'`),
            `Expected modern folder editor loader to bind ${fieldName}.`
        );
    });
    assert.match(folderJs, /setDropdownHoverColor\(form, normalizedFolder\.settings\.dropdown_hover_color\)/);
    assert.match(folderJs, /getFolderWebuiProfilesApi\(\)\?\.hydrate\(normalizedFolder\.settings\.webui_profiles/);

    assert.match(folderJs, /const getFolderEditorStateApi = \(\) =>/);
    assert.match(folderJs, /const restoreSectionSavedValues = \(sectionKey\) => \{\s*getFolderEditorStateApi\(\)\?\.restoreSectionSavedValues\(sectionKey\);\s*\};/);
    assert.match(folderJs, /const applySectionDefaults = \(sectionKey\) => \{\s*getFolderEditorStateApi\(\)\?\.applySectionDefaults\(sectionKey\);\s*\};/);
    assert.match(folderStateJs, /const fieldNames = sectionFieldNames\[sectionKey\] \|\| \[\];[\s\S]*setFormControlValue\(fieldName,\s*baselineSnapshot\.fields\[fieldName\]\);/);
    assert.match(folderStateJs, /const defaults = sectionDefaultValues\[sectionKey\];[\s\S]*Object\.entries\(defaults\)\.forEach\(\(\[fieldName,\s*value\]\) =>/);
});

test('modern folder editor save path references every schema-backed field', () => {
    const submitJs = fs.readFileSync(path.join(path.dirname(folderJsPath), 'folder.editor.submit.js'), 'utf8');
    assert.match(folderJs, /folderEditorSubmit\.createSubmitHandler\(/);
    assert.match(submitJs, /const folder = buildFolderPayloadFromForm\(e\);/);
    assert.match(buildFolderPayloadBlock, /parentId:\s*normalizeParentFolderId\(e\.parent_folder_id\?\.value \|\| ''\)/);

    const fieldsSavedDirectly = schemaFields.filter((fieldName) => fieldName !== 'parent_folder_id');
    const missingSavedFields = fieldsSavedDirectly.filter((fieldName) => !buildFolderPayloadBlock.includes(fieldName));
    assert.deepEqual(missingSavedFields, []);
});

test('modern folder editor create mode receives server prefs and can apply saved folder defaults', () => {
    assert.match(folderPageBootstrapJs, /FolderViewPlusFolderEditorTypePrefs =/);
    assert.match(folderPage, /\[\$folderEditorTypePrefs, \$folderEditorBootstrapContext\] = withConfigMutationLock\([\s\S]*?\$prefs = readTypePrefs\(\$folderEditorPageType\);[\s\S]*?return \[\$prefs, \$context\];/);
    assert.match(folderJs, /const folderEditorTypePrefs = window\.FolderViewPlusFolderEditorTypePrefs/);
    assert.match(folderJs, /const getSavedFolderDefaultsProfile = \(\) => \{/);
    assert.match(folderJs, /const applySavedFolderDefaultsToNewFolder = \(foldersMap = \{\}\) => \{/);
    assert.match(folderJs, /hydrateCurrentEditFolder\(savedDefaults\.folder, '', foldersMap, \{ clearPrefill: false \}\);/);
    assert.match(folderJs, /const appliedSavedDefaults = applySavedFolderDefaultsToNewFolder\(folders\);/);
    assert.match(folderJs, /const appliedRequestedParent = await applyRequestedCreateParentToNewFolder\(folders\);/);
    assert.match(folderJs, /if \(!appliedRequestedParent && !appliedSavedDefaults\) \{/);
});
