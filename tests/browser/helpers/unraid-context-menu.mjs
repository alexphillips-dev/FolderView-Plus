import assert from 'node:assert/strict';
import fs from 'node:fs';

// The fixture models Unraid's selector-to-DOM-ID round trip. An optional
// locally extracted copy of the real 7.4.1 implementation can run the same case.
// https://github.com/unraid/webgui/blob/6ed056248a1ffa5d99f1bf4339aab43d50bddd68/emhttp/plugins/dynamix/javascript/dynamix.js#L23-L24
export const installUnraidContextMenu = async (page, { fadeSpeed = 0 } = {}) => {
    const upstream = process.env.FVPLUS_CONTEXTJS_FIXTURE;
    if (upstream) await page.addScriptTag({ content: 'window.context = undefined;\n' + fs.readFileSync(upstream, 'utf8') });
    else await page.evaluate(() => {
        const jq = window.jQuery;
        window.context = {
            init() {
                jq(document).on('click.fixtureContextClose', 'html', () => jq('.dropdown-context').hide());
            },
            settings() {},
            attach(selector, items) {
                const menuId = 'dropdown-' + selector.slice(1);
                document.getElementById(menuId)?.remove();
                const menu = jq('<ul class="dropdown-menu dropdown-context">').attr('id', menuId).appendTo(document.body);
                for (const item of items.filter(item => item.text)) {
                    const link = jq('<a href="#">').text(item.text).on('click', item.action);
                    menu.append(jq('<li>').append(link));
                }
                jq(document).off('click.fixtureContextOpen', selector).on('click.fixtureContextOpen', selector, event => {
                    event.preventDefault();
                    event.stopPropagation();
                    jq('.dropdown-context').hide();
                    jq('#' + menuId).show();
                });
            }
        };
    });
    await page.evaluate((fadeSpeed) => {
        window.eventURL = '/plugins/dynamix.docker.manager/include/Events.php';
        window.context.init({ fadeSpeed });
    }, fadeSpeed);
    await page.addStyleTag({ content: '.dropdown-menu.dropdown-context{position:absolute;display:none;background:white;z-index:10000;min-width:140px}' });
};

export const checkUnraidFolderMenuDiagnostics = async (page, trigger, surface) => {
    const expectEvidence = async (menuVisible) => {
        const outcome = menuVisible ? 'visible' : 'menu-hidden';
        const observation = await page.waitForFunction(
            ({ surface, outcome }) => window.FolderViewPlusFoundationModules?.runtimeMenuDiagnostics?.read()
                .find(record => record.surface === surface && record.source === 'folder-row' && record.outcome === outcome),
            { surface, outcome }
        );
        const { capturedAt, ...evidence } = await observation.jsonValue();
        assert.equal(Number.isFinite(Date.parse(capturedAt)), true);
        assert.deepEqual(evidence, { surface, source: 'folder-row', triggerResolved: true, menuCreated: true, menuVisible, outcome });
    };
    await expectEvidence(true);
    await page.locator('body').dispatchEvent('click');
    const style = await page.addStyleTag({ content: '.dropdown-context:not(.dropdown-context-sub){visibility:hidden!important}' });
    try {
        await trigger.click();
        await expectEvidence(false);
    } finally {
        await style.evaluate(node => node.remove());
    }
};
