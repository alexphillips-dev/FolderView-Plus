import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerEditorMemberLifecycleCases } from './editor-member-lifecycle.mjs';
import { registerEditorMemberRenderReadinessCases } from './editor-member-render-readiness.mjs';
import { registerEditorRegexReconciliationCases } from './editor-regex-reconciliation.mjs';
import { explicitMemberNamesSource } from '../helpers/folder-editor-settings-host.mjs';

const scripts = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts');
const source = fs.readFileSync(path.join(scripts, 'folder.js'), 'utf8');
const serializerStart = source.indexOf('const buildFolderPayloadFromForm =');
const serializer = source.slice(serializerStart, source.indexOf('const buildFolderSettingsSummaryHtml =', serializerStart));

export const registerEditorMemberRoundtripCases = ({ test }) => {
    registerEditorMemberLifecycleCases({ test });
    test('Folder editor retains unavailable explicit members and identity until deliberately removed', async ({ page }) => {
        await page.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Folder member fixture</title></head><body><table class="sortable"><tbody></tbody></table></body></html>');
        await page.addStyleTag({ path: path.join(scripts, '../styles/csp.utilities.css') });
        await page.addScriptTag({ path: path.resolve('node_modules/jquery/dist/jquery.js') });
        for (const name of ['folderviewplus.folder-contract', 'folderviewplus.membership-docker', 'folderviewplus.membership', 'folder.member-identity', 'folder.editor.shared', 'folder.editor.schema', 'folder.editor.member-list', 'folder.editor.regex-selection']) {
            await page.addScriptTag({ path: path.join(scripts, `${name}.js`) });
        }
        const results = await page.evaluate(({ serializer, explicitMemberNamesSource }) => {
            $.fn.switchButton = function () { return this; };
            return ['docker', 'vm'].map(type => {
                const identity = type === 'vm' ? { kind: 'vm', uuid: 'fixture-uuid' } : { kind: 'docker', containerId: 'a'.repeat(64), image: 'fixture-image' };
                const replacement = type === 'vm' ? { kind: 'vm', uuid: 'replacement-uuid' } : { kind: 'docker', containerId: 'b'.repeat(64), image: 'fixture-image' };
                const editor = FolderViewPlusFolderEditorShared.createApi({ asArray: value => Array.isArray(value) ? value : [] });
                const saved = editor.normalizeFolderRecordForEditor({
                    containers: ['present', 'unavailable'], memberIdentities: { unavailable: identity },
                    hiddenPreviewMembers: ['automatic', 'unavailable', 'temporarily-missing']
                });
                const choose = [{ Name: 'present' }, { Name: 'automatic', Identity: identity }, { Name: 'unavailable', Identity: replacement }];
                if (type === 'docker') choose.push({ Name: 'label-only', Label: 'Renamed' });
                const selected = FolderViewPlusMemberIdentity.selectEditorMembers(type, saved, choose, '/fixture-icon.png');
                const collections = { selected, choose, selectedRegex: [],
                    hiddenPreviewMembers: new Set(saved.hiddenPreviewMembers) };
                const list = FolderViewPlusFoundationModules.folderEditorMemberList.createApi({ window, $, getMemberCollections: () => collections });
                const regex = FolderViewPlusFoundationModules.folderEditorRegexSelection.createApi({
                    window, getFolderName: () => 'Renamed', getMemberCollections: () => collections,
                    setMemberCollections: next => Object.assign(collections, next), updateList: list.updateList
                });
                regex.evaluateRegexSelection({ value: '^(present|automatic)$' });
                const contract = FolderViewPlusFolderContract;
                const helpers = { ...contract, ...FolderViewPlusFolderEditorShared.createApi(), ...FolderViewPlusFolderEditorSchema,
                    $, type, getDropdownHoverColorOverride: FolderViewPlusFolderEditorShared.getDropdownHoverColorOverride,
                    hiddenPreviewMembers: collections.hiddenPreviewMembers, memberIdentityModule: null,
                    getMemberMapByName: () => new Map([...collections.selected, ...collections.choose, ...collections.selectedRegex].map(member => [member.Name, member])),
                    normalizeParentFolderId: value => value, getChildFolderOrderIds: () => [], getFolderWebuiProfilesApi: () => null,
                    normalizePreviewStatusMode: value => value, DEFAULT_BORDER_COLOR: contract.DEFAULT_PREVIEW_BORDER_COLOR };
                const serialize = new Function(...Object.keys(helpers), `${explicitMemberNamesSource}\n${serializer} return buildFolderPayloadFromForm;`)(...Object.values(helpers));
                const values = { name: 'Renamed', regex: '^(present|automatic)$' };
                const form = new Proxy({}, { get: (_, field) => ({ value: values[field] || '', checked: false }) });
                const before = serialize(form);
                const unavailable = collections.selected.find(member => member.Name === 'unavailable')?.Unavailable;
                const locked = $('input.container-switch:checked:disabled').map((_, input) => input.value).get();
                $('tr[data-name="unavailable"] input.container-switch').prop('checked', false).trigger('change');
                const removed = serialize(form);
                $('tr[data-name="automatic"] input.member-preview-switch').prop('checked', true).trigger('change');
                const revealed = serialize(form).hiddenPreviewMembers;
                list.dispose();
                return { type, before, removed, identity, locked, unavailable, revealed };
            });
        }, { serializer, explicitMemberNamesSource });
        for (const { type, before, removed, identity, locked, unavailable, revealed } of results) {
            assert.equal(unavailable, true, type);
            assert.deepEqual(locked, type === 'docker' ? ['label-only', 'automatic'] : ['automatic'], type);
            assert.deepEqual(before.containers, ['present', 'unavailable'], type);
            assert.deepEqual(before.memberIdentities, { unavailable: identity }, type);
            assert.deepEqual(before.hiddenPreviewMembers, ['automatic', 'unavailable', 'temporarily-missing'], type);
            assert.deepEqual(removed.containers, ['present'], type);
            assert.equal(removed.memberIdentities.unavailable, undefined, type);
            assert.deepEqual(removed.hiddenPreviewMembers, ['automatic', 'temporarily-missing'], type);
            assert.deepEqual(revealed, ['temporarily-missing'], type);
        }
    });

    registerEditorMemberRenderReadinessCases({ test });
    registerEditorRegexReconciliationCases({ test });
};
