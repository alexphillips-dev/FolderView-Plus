import assert from 'node:assert/strict';

export const verifyTemplateReview = async (page, baseUrl) => {
    for (const name of ['folderviewplus.rule-templates', 'folder.editor.rule-template-workspace', 'folder.editor.rules']) {
        await page.addScriptTag({ url: `${baseUrl}/plugin/scripts/${name}.js` });
    }
    await page.evaluate(async () => {
        window.FolderViewPlusRequest = { getJson: async () => ({ prefs: {} }), postJson: () => { throw Error('Unexpected save'); } };
        await FolderViewPlusFolderEditorRules.createApi({ getActiveFolderId: () => 'fixture' }).refresh();
        settingsFixture.transitions = [];
        document.addEventListener('fvplus:editor-section-change', event => settingsFixture.transitions.push(event.detail));
        FolderViewPlusRefreshModernEditorChromeLayout({ section: 'status', onSectionChange: settingsFixture.switchSection });
    });
    await page.locator('.fv-section-nav > button[data-target="rules"] span').click();
    assert.deepEqual(await page.evaluate(() => settingsFixture.transitions), [{ previousSection: 'status', section: 'rules' }]);
    const value = page.locator('#fvFolderRuleTemplateValue');
    const preview = page.locator('.fv-folder-rule-template-preview');
    await value.fill('fixture');
    for (const change of ['value', 'effect', 'template']) {
        await page.locator('[data-fv-folder-rule-action="preview-template"]').click();
        assert.equal(await preview.isVisible(), true);
        if (change === 'value') {
            await value.fill('edited');
            assert.equal(await value.evaluate(node => document.activeElement === node), true);
        } else if (change === 'effect') await page.locator('#fvFolderRuleTemplateEffect').selectOption('exclude');
        else await page.locator('#fvFolderRuleTemplate').selectOption('name-contains');
        assert.equal(await preview.count(), 0);
        assert.equal(await page.locator('.fv-folder-auto-rules-status').count(), 0);
        assert.equal(await value.inputValue(), 'edited');
    }
};
