import assert from 'node:assert/strict';

export const mockRuleOrder = (route, state, payload) => {
    const type = payload.get('type'), prefs = state.saved[type], currentOrder = prefs.autoRules.map(rule => rule.id);
    const order = JSON.parse(payload.get('order')), orderDigest = 'a'.repeat(64);
    assert.deepEqual([...order].sort(), [...currentOrder].sort());
    if (payload.get('action') === 'preview_order') {
        state.orderChecks.push(payload);
        assert.equal(payload.has('_fv_nonce'), false);
        return route.fulfill({ json: { ok: true, preview: { order, orderDigest, currentOrder,
            prefsRevision: state.revisions[type], rows: [{
                item: '<img src="unexpected">', result: 'blocked', matchedRule: { id: order[0] },
                previous: { ruleId: currentOrder[0], result: 'assigned', folderName: 'Before <script>' },
                orderChanged: order[0] !== currentOrder[0]
            }] } } });
    }
    assert.ok(payload.get('_fv_nonce'));
    assert.equal(payload.get('expectedRuleOrderDigest'), orderDigest);
    assert.equal(Number(payload.get('expectedRevision')), state.revisions[type]);
    state.writes.push({type, payload});
    prefs.autoRules = order.map(id => prefs.autoRules.find(rule => rule.id === id));
    return route.fulfill({json:{ok:true, prefs, metadata:{prefsRevision:++state.revisions[type]}, configChanged:true}});
};

export const verifyRuleHealth = async (page, state) => {
    const currentOrder = state.saved.docker.autoRules.map(rule => rule.id);
    const maintenance = currentOrder.map((ruleId, index) => ({
        ruleId, index, flags: [[], ['zero-matches'], ['redundant'], ['missing-target'], [], ['disabled']][index],
        matchCount: [5,0,3,0,2,0][index], winCount: [5,0,0,0,2,0][index],
        shadowedBy: index === 2 ? [0] : [], duplicateOf: index === 2 ? 0 : null
    }));
    await page.route('**/server/rule_preview.php?*', route => route.fulfill({ json: { ok: true, preview: {
        currentOrder, order: currentOrder, maintenance, prefsRevision: state.revisions.docker,
        rows: [], assignments: [], issues: [], digest: 'f'.repeat(64), ready: true
    } } }));
    await page.route('**/server/diagnostics.php*', route => route.fulfill({json:{ok:true}}));
    const panel = page.locator('.fv-rules-workspace[data-fv-rules-type="docker"]');
    const health = panel.locator('#docker-rules-maintenance');
    await panel.locator('.fv-rules-check').click();
    await health.locator('li').first().waitFor();
    const items = await health.locator('li').allTextContents();
    assert.match(items[1], /No current matches/);
    assert.match(items[2], /Always matched earlier.*#1.*Same condition as rule #1/);
    assert.match(items[3], /Missing folder/);
    assert.match(items[4], /Exclude.*2 first matches/);
    assert.match(items[5], /Disabled/);
    assert.equal(state.writes.length, 0);
    await page.setViewportSize({width:390, height:760});
    assert.ok(await health.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await page.setViewportSize({width:1180, height:900});
    await page.locator('#docker-rules-filter').fill('media');
    assert.equal(await health.locator('li').count(), 6);
    await panel.locator('[data-fv-rule-id="rule-1"] [data-rule-menu]').click();
    await page.locator('[data-rule-menu-action="toggle"]').click();
    await health.waitFor({ state:'hidden' });
    assert.equal(await health.locator('li').count(), 0);
};
