(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
        return;
    }
    const modules = root.FolderViewPlusFoundationModules ||= {};
    modules.dockerPreviewData = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    'use strict';

    const parseImageReference = (value) => {
        const reference = String(value ?? '').trim();
        const digestStart = reference.indexOf('@');
        const namedReference = digestStart < 0 ? reference : reference.slice(0, digestStart);
        const digest = digestStart < 0 ? '' : reference.slice(digestStart + 1);
        const tagStart = namedReference.lastIndexOf(':');
        const hasTag = tagStart > namedReference.lastIndexOf('/');
        const repository = hasTag ? namedReference.slice(0, tagStart) : namedReference;
        const tag = hasTag ? namedReference.slice(tagStart + 1) : '';
        return { repository, version: [tag, digest].filter(Boolean).join('@') };
    };

    const clampGraphMode = (value) => {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? Math.max(0, Math.min(4, Math.round(numeric))) : 1;
    };

    const clampGraphTimeMs = (value) => {
        const numeric = Number(value);
        const seconds = Number.isFinite(numeric) ? Math.max(5, Math.min(600, Math.round(numeric))) : 60;
        return seconds * 1000;
    };

    const resolveGraphColors = (styles) => {
        const readColor = (metric, fallback) => styles?.getPropertyValue(`--fvplus-graph-${metric}`).trim()
            || styles?.getPropertyValue(`--folder-view3-graph-${metric}`).trim() || fallback;
        return { cpu: readColor('cpu', '#2b8da3'), memory: readColor('mem', '#5d6db6') };
    };

    const createGraphHistory = (mode, duration) => {
        const cpu = [];
        const memory = [];
        const showCpu = mode === 1 || mode === 2 || mode === 3;
        const showMemory = mode === 1 || mode === 2 || mode === 4;
        let keepCpu = showCpu;
        let keepMemory = showMemory;
        const windowMs = duration + 1000; // Include the streaming chart's display delay.
        const maxSamples = Math.ceil(windowMs / 1000) * 4;
        const append = (series, value, now) => {
            series.push({ x: now, y: value });
            let removeCount = Math.max(0, series.length - maxSamples);
            while (removeCount < series.length && series[removeCount].x < now - windowMs) removeCount++;
            if (removeCount) series.splice(0, removeCount);
        };
        return {
            cpu,
            memory,
            keepMountedSeries(charts) {
                const datasets = charts.flatMap(chart => chart.data?.datasets || []);
                keepCpu = showCpu && datasets.some(dataset => dataset.data === cpu);
                keepMemory = showMemory && datasets.some(dataset => dataset.data === memory);
                if (!keepCpu) cpu.length = 0;
                if (!keepMemory) memory.length = 0;
            },
            record(sample, now = Date.now()) {
                if (keepCpu) append(cpu, sample.cpu, now);
                if (keepMemory) append(memory, sample.mem, now);
            },
            clear() { cpu.length = memory.length = 0; }
        };
    };

    return { parseImageReference, clampGraphMode, clampGraphTimeMs, resolveGraphColors, createGraphHistory };
}));
