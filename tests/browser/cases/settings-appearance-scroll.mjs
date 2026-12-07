import assert from 'node:assert/strict';

export const registerSettingsAppearanceScrollCase = ({ test, baseUrl, mount, chooseTab }) => {
    test('Appearance grows with its content and scrolls with the document', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 640 });
        await mount(page, baseUrl);
        await chooseTab(page, 'appearance');
        const panel = page.locator('#fv-theme-appearance-panel');
        const save = panel.getByRole('button', { name: 'Save customization layer', exact: true });

        for (const viewport of [{ width: 1440, height: 640 }, { width: 390, height: 740 }]) {
            await page.setViewportSize(viewport);
            await page.evaluate(() => window.scrollTo(0, 0));
            const layout = await panel.evaluate(node => ({
                overflow: getComputedStyle(node).overflowY,
                clippedHeight: node.scrollHeight - node.clientHeight,
                horizontalOverflow: document.documentElement.scrollWidth - innerWidth
            }));
            assert.ok(layout.overflow === 'visible' && layout.clippedHeight <= 1 && layout.horizontalOverflow <= 1,
                `${viewport.width}px Appearance clips its content: ${JSON.stringify(layout)}`);
            await save.scrollIntoViewIfNeeded();
            const scrolled = await save.evaluate(button => {
                const bounds = button.getBoundingClientRect();
                return document.scrollingElement.scrollTop > 0 && button.closest('#fv-theme-appearance-panel').scrollTop === 0
                    && bounds.top >= 0 && bounds.bottom <= innerHeight;
            });
            assert.ok(scrolled, `${viewport.width}px Appearance Save must be reachable by scrolling the document`);
        }
    });
};
