import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { installDashboardRowExpansion } from '../helpers/dashboard-row-expansion.mjs';
import { createDockerHideEmptyHost } from '../helpers/docker-hide-empty-host.mjs';
import { closeFilterViewHost, createFilterViewSettingsHost, mountFilterViewVmHost } from '../helpers/filter-view-settings-host.mjs';
import { installDashboardLoadingFixture } from './dashboard-tile-loading.mjs';
import { membershipSnapshot, nativeMarkupFor, loadReadyDashboardWidgets } from '../helpers/dashboard-membership-host.mjs';
const require = createRequire(import.meta.url);
const { PNG } = require(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'lib/utilsBundle.js'));
const animations = ['lift', 'bounce', 'pop', 'glow', 'flip', 'wiggle', 'slide', 'swing', 'jelly', 'orbit', 'heartbeat', 'nod'];

// Seek to a visible frame so slow test machines can verify actual movement.
const assertMotion = async (target, effect) => {
    const result = await target.evaluate((node, effect) => {
        const animation = node.getAnimations().find(item => item.animationName === 'fv-folder-hover-' + effect);
        if (!animation) return 'missing';
        if (node.matches('.folder-outer')) {
            const cell = node.closest('td.folder-name');
            if ([cell, node.parentElement].some(el => getComputedStyle(el).overflow !== 'visible')) return 'cropped';
            if (getComputedStyle(node).overflow !== 'hidden') return 'lost text clipping';
        }
        const bounds = () => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height];
        };
        animation.pause();
        animation.currentTime = 0;
        const from = bounds();
        const { duration, iterations } = animation.effect.getTiming();
        const displaced = () => bounds().some((value, index) => Math.abs(value - from[index]) > 0.1);
        animation.currentTime = duration * (effect === 'flip' ? 0.24 : 0.32);
        if (!displaced()) return 'stationary';
        animation.currentTime = duration;
        return iterations === 1 && !displaced() ? 'moved' : 'did not settle after one cycle';
    }, effect);
    assert.equal(result, 'moved', effect + ' should visibly animate the folder');
};

export const registerFolderHoverEffectCases = ({ test, baseUrl }) => {
    test('Dashboard folder effects move saved icons and names without moving the hover target', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const settings = [...animations, 'none'];
        const rows = Object.fromEntries(settings.map((key, i) => [key, 'abcdabcd' + String(i).padStart(4, '0')]));
        const fixture = await installDashboardLoadingFixture(page, baseUrl, {
            nativeMarkup: type => nativeMarkupFor(type, rows)
        });
        const snapshot = type => ({
            ...membershipSnapshot(type, rows),
            folders: Object.fromEntries(settings.map(key => [key, {
                id: key, name: key, containers: [key], settings: { preview_hover_animation: key }
            }])),
            order: [...settings.map(key => 'folder-' + key), ...settings],
            prefs: { dashboard: { layout: 'classic' } }
        });
        await loadReadyDashboardWidgets(fixture, snapshot('docker'), snapshot('vm'));
        await page.addStyleTag({ content: 'span.outer { transform: none !important }' });
        for (const type of ['docker', 'vm']) {
            for (const effect of settings) {
                const header = fixture.widget(type).locator('[data-fv-folder-id="' + effect + '"] > span.outer');
                await header.hover();
                if (effect !== 'none') {
                    await assertMotion(header.locator(':scope > .hand'), effect);
                    await assertMotion(header.locator(':scope > .inner'), effect);
                } else {
                    assert.equal(await header.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
                }
                assert.equal(await header.evaluate(node => getComputedStyle(node).animationName), 'none');
                await page.mouse.move(0, 0);
            }
        }
    });

    for (const type of ['docker', 'vm']) {
        test(`${type} Dashboard folder effects preserve accents and animate only the hovered header`, async ({ page }) => {
            await installDashboardRowExpansion(page, baseUrl, type);
            await page.addStyleTag({ url: `${baseUrl}/plugin/styles/runtime.shared.css` });
            await page.addStyleTag({ content: '.folder-showcase-outer > span.outer { padding: 0; } img.img { width:32px; height:32px; margin-right:10px; }' });
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.evaluate(() => {
                const card = document.querySelector('[data-fv-folder-id="row-1"]');
                card.style.setProperty('--fv-folder-accent-color', '#24b8d7');
                const header = card.querySelector(':scope > span.outer'); header.classList.add('solid');
                header.insertAdjacentHTML('afterbegin', '<span class="hand" style="flex:none"><img class="img" alt="" style="position:relative;z-index:2;display:block;background:#4779aa" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2232%22 height=%2232%22/%3E"></span>');
            });
            const header = page.locator('#header-row-1');
            const activeEffects = () => header.locator(':scope > .hand, :scope > .inner').evaluateAll(nodes =>
                nodes.map(node => getComputedStyle(node).animationName));
            for (const layout of ['classic', 'legacy', 'fullwidth', 'accordion', 'inset', 'compactmatrix', 'embossed']) {
                await page.evaluate(({ type, layout }) => {
                    const fixture = window.fixtureDashboardLayout;
                    fixture.state.layout = layout; fixture.controller.applyDashboardLayoutStateForType(type);
                }, { type, layout });
                for (const expanded of [false, true]) {
                    if (expanded) await header.click();
                    const before = await header.boundingBox();
                    const color = async enabled => {
                        await header.evaluate((node, enabled) => node.parentNode.classList.toggle('fv-folder-has-accent', enabled), enabled);
                        const image = PNG.sync.read(await page.screenshot());
                        const offset = (Math.floor(before.y + before.height / 2) * image.width + Math.floor(before.x + 2)) * 4;
                        return [...image.data.subarray(offset, offset + 3)];
                    };
                    assert.deepEqual(await color(false), [71, 121, 170], `${layout}: the opaque icon covers the unaccented edge`);
                    assert.deepEqual(await color(true), [36, 184, 215], `${layout}: accent remains visible beside the opaque icon`);
                    const icon = await header.locator('img.img').boundingBox();
                    assert.ok(icon.x - before.x >= 6, `${layout}: accent gutter must stay outside the icon`);
                    for (const animation of animations) {
                        await header.evaluate((node, animation) => {
                            node.parentNode.classList.remove(...[...node.parentNode.classList].filter(name => name.startsWith('fv-hover-animation-')));
                            node.parentNode.classList.add(`fv-hover-animation-${animation}`);
                        }, animation);
                        await header.hover();
                        assert.deepEqual(await activeEffects(), Array(2).fill(`fv-folder-hover-${animation}`));
                        await page.mouse.move(0, 0);
                    }
                    if (expanded) {
                        await page.locator('.folder-showcase-row-1 > span.outer').hover();
                        assert.deepEqual(await activeEffects(), ['none', 'none'], 'member hover must not animate its folder header');
                    }
                    await page.emulateMedia({ reducedMotion: 'reduce' }); await header.hover();
                    assert.deepEqual(await activeEffects(), ['none', 'none']);
                    await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.mouse.move(0, 0);
                    const after = await header.boundingBox();
                    assert.ok(Math.abs(before.y - after.y) <= 1 && Math.abs(before.height - after.height) <= 1, 'effects preserve header layout');
                    await header.evaluate(node => node.parentNode.classList.remove(...[...node.parentNode.classList].filter(name => name.startsWith('fv-hover-animation-'))));
                    if (expanded) await header.click();
                }
            }
            await header.evaluate(node => node.closest('tbody').dir = 'rtl');
            const bounds = await header.boundingBox(), icon = await header.locator('img.img').boundingBox();
            assert.ok(bounds.x + bounds.width - icon.x - icon.width >= 6, 'RTL reserves the accent gutter on the leading edge');
            assert.equal(await header.evaluate(node => getComputedStyle(node, '::before').right), '0px');
        }, { skipAccessibility: true }); // Synthetic headers omit native Unraid accessibility landmarks.
    }
    test('VM folder hover animations keep the name visible and the dropdown usable', async ({ page }) => {
        const host = await createFilterViewSettingsHost(page);
        try {
            host.folders['fixture-folder-0'].settings.preview_hover_animation = 'orbit';
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await mountFilterViewVmHost(page, host);
            const row = page.locator('tr.folder-id-fixture-folder-0');
            const outer = row.locator('.folder-outer');
            const toggle = row.locator('button.folder-dropdown');
            await toggle.hover();
            await assertMotion(outer, 'orbit');
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await toggle.hover();
            assert.equal(await outer.evaluate(node => getComputedStyle(node).animationName), 'none');
        } finally { await closeFilterViewHost(page, host); }
    }, { skipAccessibility: true }); // Synthetic VM host lacks native page landmarks.

    test('Docker folder hover animations remain visible within the native folder row', async ({ page }) => {
        const host = await createDockerHideEmptyHost(page, true, { members: animations.length + 2 });
        try {
            for (const [index, effect] of animations.entries()) {
                host.folders[effect] = { name: effect, containers: [Object.keys(host.runtime)[index + 2]],
                    settings: { preview: 1, preview_hover_animation: effect }, actions: [] };
            }
            Object.assign(host.folders.direct.settings, { preview_hover_animation: 'bounce', folder_accent_enabled: true, folder_accent_color: '#24b8d7' });
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.goto(host.url); await page.waitForLoadState('networkidle');
            const row = page.locator('tr.folder-id-direct'), outer = row.locator('.folder-outer');
            await row.waitFor(); const before = await row.boundingBox();
            await page.addStyleTag({ content: 'span.outer { transform: none !important }' });
            for (const effect of animations) {
                const row = page.locator('tr.folder-id-' + effect);
                const outer = row.locator('.folder-outer');
                await row.locator('td.folder-preview-cell').hover();
                assert.equal(await outer.evaluate(node => getComputedStyle(node).animationName), 'none');
                await row.locator('.folder-img').hover();
                await assertMotion(outer, effect);
                await row.locator('td.folder-preview-cell').hover();
                await row.locator('.folder-appname').hover();
                await assertMotion(outer, effect);
            }
            assert.equal(await row.locator('td.folder-name').evaluate(node => getComputedStyle(node, '::before').backgroundColor), 'rgb(36, 184, 215)');
            await page.emulateMedia({ reducedMotion: 'reduce' }); await row.locator('.folder-img').hover();
            assert.equal(await outer.evaluate(node => getComputedStyle(node).animationName), 'none');
            const after = await row.boundingBox(); assert.equal(after.height, before.height);
        } finally { await host.close(); }
    }, { skipAccessibility: true });
};
