import assert from 'node:assert/strict';
import { closeFilterViewHost, createFilterViewSettingsHost } from '../helpers/filter-view-settings-host.mjs';

const touch = (target, event) => target.evaluate((node, name) =>
    node.dispatchEvent(new Event(name, { bubbles: true, cancelable: true })), event);

// Synthetic DOM events exercise the timer on every engine. Chromium also supports
// driving the browser's native scroll gesture from the same row.
const swipeFromRow = async (page, cell) => {
    const session = await page.context().newCDPSession(page);
    try {
        await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
        const { x, y, before } = await cell.evaluate(element => {
            element.scrollIntoView({ block: 'end', behavior: 'instant' });
            const rect = element.getBoundingClientRect();
            const x = Math.round(rect.left + rect.width / 2);
            const y = Math.round(rect.top + rect.height / 2);
            if (!element.contains(document.elementFromPoint(x, y))) throw new Error('Folder name is obscured');
            return { x, y, before: window.scrollY };
        });
        const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [{ x, y }]);
        for (const offset of [25, 60, 100, 140]) await send('touchMove', [{ x, y: y - offset }]);
        await send('touchEnd', []);
        await page.waitForFunction(start => window.scrollY > start, before);
    } finally { await session.detach(); }
};

export const registerSettingsRowTouchCase = ({ test, openSettings }) => {
    test('Filters and view settings allow row swipes and reserve quick actions for a held touch', async ({ page, browserName }) => {
        const host = await createFilterViewSettingsHost(page);
        const sheet = page.locator('#fv-folder-action-sheet-backdrop');
        try {
            await page.clock.install();
            await openSettings(page, host);
            for (const [type, id] of [['docker', 'docker'], ['vm', 'vms']]) {
                const row = page.locator(`tbody#${id} tr[data-folder-id="fixture-folder-0"]`);
                const cell = row.locator('.name-cell');
                for (const end of ['touchmove', 'touchcancel', 'touchend']) {
                    assert.equal(await touch(cell, 'touchstart'), true, 'the row allows native scrolling');
                    assert.equal(await page.locator('#fvplus-fatal-banner').count(), 0);
                    assert.equal(await row.evaluate(el => el.classList.contains('is-long-press-active')), true);
                    assert.equal(await touch(cell, end), true, 'ordinary gestures keep their default behavior');
                    await page.clock.fastForward(700);
                    assert.equal(await row.evaluate(el => el.classList.contains('is-long-press-active')), false);
                    assert.equal(await sheet.count(), 0, end);
                }

                const more = row.locator('.folder-overflow-btn i');
                await touch(more, 'touchstart');
                await page.clock.fastForward(700);
                assert.equal(await sheet.count(), 0, 'a nested button does not arm the row timer');
                await touch(more, 'touchend');
                assert.equal(await sheet.isVisible(), true, 'More still opens quick actions');
                await page.keyboard.press('Escape');

                await touch(cell, 'touchstart');
                await page.evaluate(type => renderTable(type), type);
                await page.clock.fastForward(700);
                assert.equal(await sheet.count(), 0, 'a replaced row cannot open stale actions');

                if (browserName === 'chromium') {
                    await swipeFromRow(page, cell);
                    await page.clock.fastForward(700);
                    assert.equal(await sheet.count(), 0);
                }

                // Some browsers send contextmenu before the hold timer expires.
                await touch(cell, 'touchstart');
                await cell.dispatchEvent('contextmenu');
                assert.equal(await sheet.isVisible(), true);
                await page.keyboard.press('Escape');
                await page.clock.fastForward(700);
                assert.equal(await sheet.count(), 0, 'the timer must not reopen a dismissed menu');
                assert.equal(await touch(cell, 'touchend'), false);

                await touch(cell, 'touchstart');
                await page.clock.fastForward(700);
                assert.equal(await touch(cell, 'touchend'), false, 'release must not click through to a menu action');
                assert.equal(await sheet.isVisible(), true);
                assert.equal(await sheet.locator('h2').textContent(), host.folders['fixture-folder-0'].name);
                assert.equal(await sheet.locator('.fv-folder-action-sheet-eyebrow').textContent(), type === 'docker' ? 'Docker folder' : 'VM folder');
                await page.keyboard.press('Escape');
                assert.equal(await sheet.count(), 0);
                assert.equal(await page.evaluate(() => window.FolderViewPlusSettingsBootstrapState.ready), true);
                assert.equal(await page.locator(`#${type}-view-settings`).isVisible(), true);
                assert.equal(host.prefs(type)._metadata.prefsRevision, 1);
            }
        } finally { await closeFilterViewHost(page, host); }
    }, { skipAccessibility: true });
};
