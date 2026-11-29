export function installTooltipsterFixture() {
    const $ = window.jQuery;
    $.fn.tabs ??= function () { return this; };
    if (typeof $.fn.tooltipster === 'function') return;
    const instances = new Map();
    $.fn.tooltipster = function (options) {
        if (typeof options === 'string') {
            const instance = instances.get(this[0]);
            return options === 'instance' ? instance : (instance?.[options]?.(), this);
        }
        return this.each(function () {
            const origin = this;
            let tooltip;
            let state = 'closed';
            let content = options.content;
            const listeners = new Set();
            const setState = next => {
                state = next;
                listeners.forEach(listener => listener({ state }));
            };
            const instance = {
                status: () => ({ state, open: state === 'stable' }),
                elementTooltip: () => tooltip?.[0] || null,
                on: (_event, listener) => listeners.add(listener),
                off: (_event, listener) => listeners.delete(listener),
                content(next) {
                    content = next;
                    tooltip?.find('.tooltipster-content').empty().append(next);
                },
                open() {
                    if (state !== 'closed' || options.functionBefore?.(instance, { origin }) === false) return;
                    setState('appearing');
                    tooltip = $('<div class="tooltipster-docker-folder"><div class="tooltipster-box"><div class="tooltipster-content"></div></div></div>').appendTo(document.body);
                    tooltip.find('.tooltipster-content').append(content);
                    options.functionReady?.(instance, { origin, tooltip: tooltip[0] });
                    setState('stable');
                },
                close() {
                    if (state === 'closed') return;
                    const node = tooltip[0];
                    setState('disappearing');
                    tooltip.find('.tooltipster-content').children().detach();
                    tooltip.remove();
                    tooltip = null;
                    setState('closed');
                    options.functionAfter?.(instance, { origin, tooltip: node });
                },
                destroy() {
                    instance.close();
                    instances.delete(origin);
                    $(origin).removeClass('tooltipstered').off('.fixtureTooltip');
                }
            };
            instances.set(origin, instance);
            $(origin).addClass('tooltipstered').on('click.fixtureTooltip', () => instance.open());
        });
    };
    $.tooltipster = { instances: () => [...instances.values()] };
}
