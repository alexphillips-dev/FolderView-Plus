// @ts-check
(function(root) {
    'use strict';
    const vmRuntimeStateKind = value => {
        const state = String(value || '').trim().toLowerCase();
        if (state === 'running' || state === 'started') return 'started';
        if (state === 'paused' || state === 'pmsuspended') return 'paused';
        return ['stopped', 'shutoff', 'shut off', 'crashed'].includes(state) ? 'stopped' : 'unknown';
    };
    const vmRuntimeStateMeta = (entry = {}) => {
        const raw = String(entry?.state || entry?.State || '').trim().toLowerCase();
        const key = vmRuntimeStateKind(raw);
        if (key === 'started') return { state: raw, key, icon: 'fa-play', className: key, colorClass: 'green-text', active: true, paused: false };
        if (key === 'paused') return { state: raw, key, icon: 'fa-pause', className: key, colorClass: 'orange-text', active: true, paused: true };
        if (key === 'stopped') return { state: raw, key, icon: 'fa-square', className: key, colorClass: 'red-text', active: false, paused: false };
        return { state: 'unknown', key, icon: 'fa-question-circle', className: key, colorClass: '', active: false, paused: false };
    };
    const dockerRuntimeStateMeta = (entry) => {
        const source = entry || {}, nested = source.info?.State || source.State || {};
        const status = String(nested.Status || '').trim().toLowerCase();
        const paused = (nested.Paused ?? source.pause ?? source.paused) === true;
        const explicit = typeof nested.Running === 'boolean' ? nested.Running : source.state;
        const raw = (typeof explicit === 'string' ? explicit : status).trim().toLowerCase();
        let state = 'unknown';
        const unavailable = ['restarting', 'removing', 'unknown', 'dead'];
        if (!nested.Restarting && !nested.Dead && !unavailable.includes(status) && !unavailable.includes(String(source.state).trim().toLowerCase())) {
            if (typeof explicit === 'boolean') state = explicit ? (paused ? 'paused' : 'running') : 'stopped';
            else if (['', 'running', 'started', 'paused', 'stopped', 'exited', 'created'].includes(raw)) {
                if (paused || raw === 'paused') state = 'paused';
                else if (typeof source.running === 'boolean') state = source.running ? 'running' : 'stopped';
                else if (raw) state = ['running', 'started'].includes(raw) ? 'running' : 'stopped';
            }
        }
        const manager = nested.manager ?? source.manager;
        const managed = manager == null ? source.managed === true : manager === 'dockerman';
        const isRebuildReady = source.isRebuildReady === true;
        const updated = 'Updated' in Object(nested) ? nested.Updated : source.Updated;
        const update = managed && !isRebuildReady && (updated === undefined ? source.update === true : updated === false);
        return { ...vmRuntimeStateMeta({ state }), managed, isRebuildReady, update, autostart: (nested.Autostart ?? source.autostart) === true };
    };
    const aggregateFolderState = counts => {
        const key = ['started', 'paused', 'unknown'].find(key => counts[key] > 0) || 'stopped';
        return { ...vmRuntimeStateMeta({ state: key }), count: counts[key] };
    };
    const api = Object.freeze({ vmRuntimeStateKind, vmRuntimeStateMeta, dockerRuntimeStateMeta, aggregateFolderState });
    if (typeof module === 'object' && module.exports) module.exports = api;
    else (root.FolderViewPlusFoundationModules ||= {}).runtimeState = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
