import fs from 'node:fs';

// The fixture models Unraid's selector-to-DOM-ID round trip. An optional
// locally extracted copy of the real 7.4.1 implementation can run the same case.
// https://github.com/unraid/webgui/blob/6ed056248a1ffa5d99f1bf4339aab43d50bddd68/emhttp/plugins/dynamix/javascript/dynamix.js#L23-L24
export const installUnraidContextMenu = async (page) => {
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
    await page.evaluate(() => {
        window.eventURL = '/plugins/dynamix.docker.manager/include/Events.php';
        window.context.init({ fadeSpeed: 0 });
    });
    await page.addStyleTag({ content: '.dropdown-menu.dropdown-context{position:absolute;display:none;background:white;z-index:10000;min-width:140px}' });
};
