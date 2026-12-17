(function folderViewPlusSettingsManifestBootstrap(root) {
    'use strict';
    const meta = root.document?.querySelector?.('meta[name="fvplus-settings-loader-manifest"]');
    if (!meta) return;
    try {
        const payload = JSON.parse(String(meta.content || '{}'));
        const foundation = Array.isArray(payload?.foundation) ? payload.foundation.map(String) : [];
        // Keep the page's ordered, versioned asset list as the sole URL source.
        const optional = {
            wizard: ['wizard-review', 'wizard-smart-detect', 'wizard'],
            migration: ['folderview3-report', 'folderview3-apply', 'folderview3-model'],
            bulk: ['bulk-assignment.shared', 'bulk-assignment.view', 'bulk-assignment']
        };
        const featureByFile = new Map();
        const features = {};
        for (const [key, files] of Object.entries(optional)) {
            features[key] = [];
            for (const file of files) featureByFile.set(`folderviewplus.${file}.js`, key);
        }
        const workspace = [];
        for (const url of Array.isArray(payload?.workspace) ? payload.workspace.map(String) : []) {
            const key = featureByFile.get(url.split(/[?#]/)[0].split('/').pop());
            if (key) features[key].push(url);
            else workspace.push(url);
        }
        for (const files of Object.values(features)) Object.freeze(files);
        root.FolderViewPlusSettingsLoaderManifest = Object.freeze({
            moduleTimeoutMs: Math.max(1000, Number(payload?.moduleTimeoutMs) || 12000),
            foundation: Object.freeze(foundation),
            features: Object.freeze(features),
            workspace: Object.freeze(workspace)
        });
    } catch (_error) {
        root.FolderViewPlusSettingsLoaderManifest = null;
    }
}(typeof window !== 'undefined' ? window : globalThis));
