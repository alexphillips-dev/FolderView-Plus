(function(root, factory) {
    if (typeof module === 'object' && module.exports) { module.exports = factory(require('./folderviewplus.utils-foundation.js')); return; }
    const modules = root.FolderViewPlusFoundationModules = root.FolderViewPlusFoundationModules || {};
    modules.folderGroupsModel = factory(modules.utilityFoundation);
}(typeof globalThis !== 'undefined' ? globalThis : this, function(foundation) {
    'use strict';
    const { isPlainObject, sanitizeImageUrl } = foundation;
    const normalizePreferenceText = (value, maxBytes) => {
        // Use the same whitespace and UTF-8 boundaries as PHP.
        const trim = text => text.replace(/^[ \t\n\r\v\0]+|[ \t\n\r\v\0]+$/g, '');
        const bytes = new TextEncoder().encode(trim(String(value ?? '')));
        let end = Math.min(maxBytes, bytes.length);
        while ((bytes[end] & 0xc0) === 0x80) end--;
        return trim(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(0, end)));
    };
    const groupNamePattern = name => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'iu');
    const normalizeFolderGroups = (value) => {
        const groups = [], ids = new Set();
        const text = (value, max) => typeof value === 'string' ? normalizePreferenceText(value.trim(), max).trim() : '';
        for (const row of Array.isArray(value) ? value : []) {
            if (!isPlainObject(row)) continue;
            const id = text(row.id, 96), name = text(row.name, 64);
            if (!/^custom:[a-zA-Z0-9._-]{1,80}$/.test(id) || !name || ids.has(id)) continue;
            const folders = [];
            for (const folder of Array.isArray(row.folders) ? row.folders : []) {
                if (!isPlainObject(folder)) continue;
                const folderName = text(folder.name, 160);
                if (!folderName) continue;
                const pattern = groupNamePattern(folderName);
                if (folders.some(saved => pattern.test(saved.name))) continue;
                folders.push({ name: folderName, icon: sanitizeImageUrl(text(folder.icon, 2048), '/plugins/folderview.plus/images/folder-icon.png') });
                if (folders.length >= 50) break;
            }
            if (!folders.length) continue;
            ids.add(id);
            groups.push({ id, name, folders });
            if (groups.length >= 30) break;
        }
        return groups;
    };
    return Object.freeze({ normalizeFolderGroups, normalizePreferenceText, groupNamePattern });
}));
