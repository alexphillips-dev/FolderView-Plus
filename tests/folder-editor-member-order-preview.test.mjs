import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(process.cwd());
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const folderJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.js');
const folderPreviewModelJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.preview-model.js');
const folderPreviewJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.preview.js');
const folderMembersJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.members.js');
const folderMemberListJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.member-list.js');
const folderCss = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/styles/folder.css');
const folderPage = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/Folder.page');
const folderChromeJs = read('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.chrome.js');
const loadEditorFunctions = (...names) => names.map(name => {
    const start = folderJs.indexOf(`const ${name} = `);
    assert.ok(start >= 0, name);
    const lineEnd = folderJs.indexOf('\n', start);
    const line = folderJs.slice(start, lineEnd).trimEnd();
    return line.endsWith('{') ? folderJs.slice(start, folderJs.indexOf('\n};', lineEnd) + 3) : line;
}).join('\n');

test('the VM editor filters by inventory state and never treats an unavailable member as running', () => {
    const require = createRequire(import.meta.url);
    const adapter = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.type-vm.js');
    const { mapRuntimeMember } = adapter.createApi();
    const classify = vm.runInNewContext(
        loadEditorFunctions('resolveMemberRuntimeStateKey', 'getMemberStateKey') + '\ngetMemberStateKey'
    );
    for (const [state, expected] of Object.entries({ running: 'running', paused: 'paused', pmsuspended: 'paused',
        stopped: 'stopped', shutoff: 'stopped', 'shut off': 'stopped', shutdown: 'stopped',
        'shut down': 'stopped', crashed: 'stopped', unknown: 'unknown' })) {
        assert.equal(classify(mapRuntimeMember({ name: 'vm-fixture', state })), expected, state);
    }
    assert.equal(classify({ Name: 'saved', Unavailable: true, state: 'running' }), 'unknown');
});

test('a child-only reorder is an unsaved Members section change', () => {
    const require = createRequire(import.meta.url);
    const state = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folder.editor.state.js');
    const { getSectionChangeItems: compare } = state.createComparison({});
    const before = { members: ['member'], hiddenPreviewMembers: [], childFolders: ['a', 'b'] };
    assert.equal(compare('members', before, before).length, 0);
    assert.equal(compare('members', before, { ...before, childFolders: ['b', 'a'] }).length, 1);
});

test('folder editor live preview renders members in current checked-table order', () => {
    assert.match(folderPreviewJs, /const memberNames = getIncludedMemberNames\(\);/);
    assert.match(folderPreviewJs, /const selectedMembers = memberNames\.map\(\(name\) => memberMap\.get\(name\)\)\.filter\(Boolean\);/);
});

test('folder editor live preview shows nested-folder sample when nested previews are hidden', () => {
    assert.match(folderPreviewJs, /const hideNestedPreviewItems = form\.preview_hide_nested_items\?\.checked === true;/);
    assert.match(folderPreviewJs, /const getNestedPreviewSample = typeof deps\.getNestedPreviewSample === 'function'/);
    assert.match(folderPreviewModelJs, /const createChildFolderPreviewModel = \(input = \{\}\) =>/);
    assert.match(folderPreviewJs, /const nestedPreviewSamples = getNestedPreviewSamples\(\);/);
    assert.match(folderPreviewJs, /samples\.forEach\(\(nestedPreviewSample\) => \{/);
    assert.match(folderPreviewJs, /const nestedPreviewModel = previewModelModule\.createChildFolderPreviewModel\(\{/);
    assert.match(folderPreviewJs, /const nestedPreviewName = escapeHtml\(nestedPreviewModel\.name \|\| 'Child folder'\);/);
    assert.match(folderPreviewJs, /const nestedPreviewIcon = escapeHtml\(nestedPreviewModel\.icon \|\| icon \|\| deps\.defaultFolderIconPath \|\| ''\);/);
    assert.match(folderPreviewJs, /const nestedPreviewChildId = escapeHtml\(nestedPreviewModel\.childId \|\| ''\);/);
    assert.match(folderPreviewJs, /const nestedPreviewSourceId = escapeHtml\(nestedPreviewModel\.sourceId \|\| ''\);/);
    assert.match(folderPreviewJs, /data-nested-preview-source="\$\{nestedPreviewSourceId\}" data-nested-preview-child="\$\{nestedPreviewChildId\}"/);
    assert.match(folderPreviewJs, /if \(hideNestedPreviewItems && previewMode !== 0\) \{/);
    assert.match(folderPreviewJs, /fv-live-member-child-folder/);
    assert.match(folderCss, /\.fv-live-member-child-folder \{/);
    assert.match(folderCss, /\.fv-live-member-child-folder \.fv-live-member-status \{/);
});

test('modern folder editor reordering resyncs member arrays and refreshes live preview', () => {
    assert.match(folderJs, /const getFolderEditorMembersApi = \(\) =>/);
    assert.match(folderJs, /const moveMemberRow = \(button, direction\) => \{\s*getFolderEditorMembersApi\(\)\?\.moveMemberRow\(button, direction\);\s*\};/);
    const moveBlockMatch = folderMembersJs.match(/const moveMemberRow = \(button, direction\) => \{([\s\S]*?)\n        \};/);
    assert.ok(moveBlockMatch, 'Expected extracted moveMemberRow block to exist.');
    const moveBlock = moveBlockMatch?.[1] || '';
    assert.match(moveBlock, /let moved = false;/);
    assert.match(moveBlock, /moved = true;/);
    assert.match(moveBlock, /if \(!moved\) \{\s*return;\s*\}/);
    assert.match(moveBlock, /commitMemberRowOrderChange\(\);/);
    assert.match(folderMembersJs, /const commitMemberRowOrderChange = \(\) => \{[\s\S]*syncMemberArraysFromTable\(\);[\s\S]*updateLiveSummary\(\);/);
});

test('modern folder editor exposes separate child-folder ordering above app members', () => {
    assert.match(folderPage, /id="fvFolderMembersSection"/);
    assert.match(folderPage, /class="fv-folder-members-table"/);
    assert.match(folderPage, /id="fvFolderMembersBody"/);
    assert.match(folderMemberListJs, /let childFolderOrder = \[\];/);
    assert.match(folderMemberListJs, /const renderFolderMembersSection = \(\) => \{/);
    assert.match(folderMemberListJs, /const bindChildFolderDragReorder = \(\) => \{/);
    assert.match(folderMemberListJs, /const syncChildFolderOrderFromTable = \(\) => \{/);
    assert.match(folderJs, /const getChildFolderOrderIds = \(\) => activeFolderEditorFolderId \? getFolderEditorMemberListApi\(\)\.getChildFolderOrder\(\) : \[\];/);
    assert.match(folderJs, /markSection\('#fvFolderMembersSection', 'members'\);/);
    assert.match(folderChromeJs, /form\.querySelector\('#fvFolderMembersSection'\)/);
    assert.match(folderChromeJs, /key:\s*'folder-members'/);
    assert.match(folderJs, /getFolderEditorMemberListApi\(\)\.setChildFolderOrder\(/);
    assert.match(folderMemberListJs, /renderFolderMembersSection\(\);/);
    assert.match(folderMemberListJs, /#fvFolderMembersBody > tr\[data-child-folder-id\]/);
    assert.match(folderMemberListJs, /\.folder-member-drag-handle/);
    assert.match(folderCss, /\.fv-folder-members-section\[hidden\]/);
    assert.match(folderCss, /\.fv-folder-members-table/);
    assert.match(folderCss, /\.folder-member-drag-handle\s*\{[\s\S]*cursor:\s*grab;/);
});

test('modern members tab uses the Settings six-dot grip for every drag handle', () => {
    const dragHandles = [...folderMemberListJs.matchAll(/<button type="button" class="(?:folder-member-drag-handle|member-drag-handle) fv-six-dot-drag-handle"[\s\S]*?<\/button>/g)]
        .map((match) => match[0]);
    assert.equal(dragHandles.length, 2);
    dragHandles.forEach((markup) => {
        assert.equal([...markup.matchAll(/<span class="fv-six-dot-drag-dot" aria-hidden="true"><\/span>/g)].length, 6);
        assert.doesNotMatch(markup, /fa-arrows-v/);
    });
    assert.match(folderPage, /<form id="fvFolderEditorForm" class="folder-editor-form/);
    assert.match(folderCss, /#fvFolderEditorForm \.order-buttons > button\.fv-six-dot-drag-handle\s*\{[\s\S]*width:\s*26px !important;[\s\S]*height:\s*34px !important;[\s\S]*grid-template-columns:\s*repeat\(2, 4px\);[\s\S]*grid-auto-rows:\s*4px;[\s\S]*gap:\s*3px;[\s\S]*border:\s*0 !important;[\s\S]*outline:\s*none !important;[\s\S]*background:\s*transparent !important;[\s\S]*box-shadow:\s*none !important;/);
    assert.match(folderCss, /#fvFolderEditorForm \.fv-six-dot-drag-handle > \.fv-six-dot-drag-dot\s*\{[\s\S]*display:\s*block !important;[\s\S]*min-width:\s*4px !important;[\s\S]*max-width:\s*4px !important;[\s\S]*min-height:\s*4px !important;[\s\S]*max-height:\s*4px !important;[\s\S]*background:\s*currentColor !important;/);
});
