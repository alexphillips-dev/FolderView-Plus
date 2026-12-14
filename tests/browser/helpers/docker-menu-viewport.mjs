import assert from 'node:assert/strict';

export const bounds = node => {
    const r = node.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: innerHeight, width: innerWidth };
};

export const contained = r => assert.ok(r.top >= 9.5 && r.bottom <= r.height - 9.5 && r.left >= 9.5 && r.right <= r.width - 9.5, JSON.stringify(r));

export const checkProfilePlacement = async (trigger, profile) => {
    const triggerBounds = await trigger.evaluate(bounds);
    const submenu = await trigger.locator('..').locator(':scope > ul').evaluate(bounds);
    const submenuWidth = submenu.right - submenu.left;
    const fitsRight = triggerBounds.right + submenuWidth <= triggerBounds.width - 10;
    const fitsLeft = triggerBounds.left - submenuWidth >= 10;
    contained(submenu);
    if (fitsRight || fitsLeft) {
        const profileBounds = await profile.evaluate(bounds);
        const offset = profileBounds.top - triggerBounds.top;
        assert.ok(Math.abs(offset) <= 1, `WebUI profile row offset is ${offset}px`);
        const sideOffset = fitsRight ? submenu.left - triggerBounds.right : triggerBounds.left - submenu.right;
        assert.ok(Math.abs(sideOffset) <= 1, `WebUI profile side offset is ${sideOffset}px`);
        return;
    }

    const spaceAbove = triggerBounds.top - 10;
    const spaceBelow = triggerBounds.height - triggerBounds.bottom - 10;
    const offset = spaceBelow >= spaceAbove ? submenu.top - triggerBounds.bottom : triggerBounds.top - submenu.bottom;
    assert.ok(Math.abs(offset) <= 1, `WebUI profile vertical fallback offset is ${offset}px`);
};
