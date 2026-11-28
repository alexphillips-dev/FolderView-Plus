'use strict';

const settingsRuntimePaths = Object.freeze([
    'scripts/folderviewplus.utils-hierarchy.js',
    'scripts/folderviewplus.folder-groups-model.js',
    'scripts/folderviewplus.runtime-parity.js',
    'scripts/folderviewplus.settings-sections.js',
    'scripts/folderviewplus.setup-assistant.js',
    'scripts/folderviewplus.smart-detect-config.js',
    'scripts/folderviewplus.starter-templates.js',
    'scripts/folderviewplus.folder-groups.js',
    'scripts/folderviewplus.support-bundle-preview.js',
    'scripts/folderviewplus.download-diagnostics.js',
    'scripts/folderviewplus.support-bundle-browser.js',
    'scripts/folderviewplus.support-bundle-telemetry.js',
    'scripts/folderviewplus.activity-diagnostics.js',
    'scripts/folderviewplus.settings-tree.js',
    'scripts/folderviewplus.tree-integrity.js',
    'scripts/folderviewplus.mobile-reorder.js',
    'scripts/folderviewplus.folder-editor.js',
    'scripts/folderviewplus.settings-health.js',
    'scripts/folderviewplus.settings-workspaces.js',
    'scripts/folderviewplus.bulk-assignment.shared.js',
    'scripts/folderviewplus.bulk-assignment.js',
    'scripts/folderviewplus.runtime-actions.js',
    'scripts/folderviewplus.js',
    'scripts/folderviewplus.wizard.js',
    'scripts/folderviewplus.import.js'
]);

const measureSettingsRuntimeAssets = (metricsByPath) => {
    const totals = { bytes: 0, gzipBytes: 0, missing: [] };
    for (const assetPath of settingsRuntimePaths) {
        const metric = metricsByPath[assetPath];
        if (!metric) {
            totals.missing.push(assetPath);
            continue;
        }
        totals.bytes += metric.bytes;
        totals.gzipBytes += metric.gzipBytes;
    }
    return totals;
};

module.exports = { settingsRuntimePaths, measureSettingsRuntimeAssets };
