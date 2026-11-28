(function(root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./folderviewplus.theme-profiles.js'), require('./folderviewplus.theme-integration.js'));
        return;
    }
    root.FolderViewPlusThemeWorkspace = factory(root.FolderViewPlusFoundationModules?.themeProfiles, root.FolderViewPlusFoundationModules?.themeIntegration);
    root.FolderViewPlusThemeWorkspaceModuleLoaded = true;
}(typeof globalThis !== 'undefined' ? globalThis : this, function(themeProfiles, integration) {
    if (!themeProfiles || typeof themeProfiles.normalizeState !== 'function') {
        throw new Error('FolderView Plus theme profiles are unavailable.');
    }
    const PRESET_TOKENS = Object.freeze(['--fvplus-theme-accent', '--fvplus-graph-cpu', '--fvplus-graph-mem']);
    const PRESETS = Object.freeze({
        inherited: Object.freeze([]),
        orange: Object.freeze(['#f97316', '#f97316', '#eab308']),
        blue: Object.freeze(['#3b82f6', '#60a5fa', '#8b5cf6']),
        green: Object.freeze(['#22c55e', '#4ade80', '#06b6d4']),
        muted: Object.freeze(['#9ca3af', '#6b7280', '#9ca3af'])
    });
    const applyPresetToLayer = (layer, presetId) => {
        if (!Object.prototype.hasOwnProperty.call(PRESETS, presetId)) throw new Error('Unknown appearance preset.');
        const normalized = themeProfiles.normalizeLayer(layer);
        const variables = { ...normalized.variables };
        PRESET_TOKENS.forEach((token, index) => {
            if (PRESETS[presetId][index]) variables[token] = PRESETS[presetId][index];
            else delete variables[token];
        });
        return { ...normalized, variables };
    };
    const TOKEN_DEFINITIONS = Object.freeze([
        Object.freeze({ token: '--fvplus-theme-accent', label: 'Accent', fallback: '#f0a030' }),
        Object.freeze({ token: '--fvplus-theme-surface-panel', label: 'Surface panel', fallback: '#1b1d20' }),
        Object.freeze({ token: '--fvplus-theme-border-subtle', label: 'Border subtle', fallback: '#444444' }),
        Object.freeze({ token: '--fvplus-status-started', label: 'Running status', fallback: '#ffffff' }),
        Object.freeze({ token: '--fvplus-status-paused', label: 'Status paused', fallback: '#b8860b' }),
        Object.freeze({ token: '--fvplus-status-stopped', label: 'Status stopped', fallback: '#ff4d4d' }),
        Object.freeze({ token: '--fvplus-graph-cpu', label: 'Graph CPU', fallback: '#5aa4ff' }),
        Object.freeze({ token: '--fvplus-graph-mem', label: 'Graph memory', fallback: '#6bd676' })
    ]);
    const surfaceT = (key, fallback, ...params) => globalThis.FolderViewPlusI18n?.t?.(key, fallback, ...params) || fallback.replace(/\$(\d+)/g, (token, n) => String(params[Number(n) - 1] ?? token));
    const MAX_CUSTOM_CSS_BYTES = 65536;
    const measureCssBytes = (css) => new TextEncoder().encode(css).byteLength;
    const getTokenOpacity = (value) => {
        const hex = String(value || '').match(/^#(?:[a-f0-9]{3}([a-f0-9])|[a-f0-9]{6}([a-f0-9]{2}))$/i);
        if (hex) return parseInt(hex[2] || hex[1].repeat(2), 16) / 255;
        const functional = String(value || '').match(/^(?:rgba?|hsla?)\([^,]+,[^,]+,[^,]+,\s*(\d*\.?\d+)\s*\)$/i);
        return functional ? Number(functional[1]) : 1;
    };

    const normalizeNativeTokenColor = (color, documentRef, previousOpacity, supportsAlpha) => {
        const formatColor = (channels, nativeOpacity = 1) => {
            if (channels.length !== 3 || ![...channels, nativeOpacity].every(Number.isFinite)) return '';
            // An 8-bit native picker can round opacity even when the user edits only RGB.
            const previousNativeOpacity = Math.round(previousOpacity * 255) / 255;
            const opacity = !supportsAlpha || Math.abs(nativeOpacity - previousNativeOpacity) <= 0.000001
                ? previousOpacity : nativeOpacity;
            if (opacity >= 1) return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
            return `rgba(${channels.join(', ')}, ${opacity.toLocaleString('en-US', { maximumFractionDigits: 20 })})`;
        };
        const hex = color.match(/^#([a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i);
        if (hex) {
            const channels = hex[1].length <= 4 ? Array.from(hex[1], digit => digit.repeat(2)) : hex[1].match(/../g);
            return formatColor(channels.slice(0, 3).map(channel => parseInt(channel, 16)), getTokenOpacity(color));
        }
        const style = documentRef.createElement('span').style;
        style.color = color;
        const rgb = style.color.match(/^rgba?\(([^)]+)\)$/i);
        if (rgb && rgb[1].includes(',')) return formatColor(rgb[1].split(',').slice(0, 3).map(Number), getTokenOpacity(style.color));
        const srgb = style.color.match(/^color\(srgb ([^/]+?)(?:\s*\/\s*([^)]+))?\)$/i);
        if (!srgb) return '';
        const clamp = number => Math.max(0, Math.min(1, number));
        const channels = srgb[1].trim().split(/\s+/).map(channel => Math.round(clamp(Number(channel)) * 255));
        return formatColor(channels, clamp(Number(srgb[2] ?? 1)));
    };
    const normalizeWorkspace = (value) => {
        const source = value && typeof value === 'object' ? value : {};
        const rawThemes = Array.isArray(source.themes) ? source.themes : [];
        const themes = rawThemes
            .filter((theme) => theme && typeof theme === 'object')
            .map((theme) => ({
                id: String(theme.id || '').trim(),
                name: String(theme.name || '').trim(),
                importedAt: String(theme.importedAt || '').trim(),
                lastCheckedAt: String(theme.lastCheckedAt || '').trim(),
                updateAvailable: theme.updateAvailable === true,
                warnings: Array.isArray(theme.warnings) ? theme.warnings.map((entry) => String(entry || '').trim()).filter(Boolean) : [],
                source: theme.source && typeof theme.source === 'object' ? { ...theme.source } : {},
                files: Array.isArray(theme.files) ? theme.files : []
            }))
            .filter((theme) => theme.id);
        const profileState = themeProfiles.normalizeState(source);
        const activeProfile = themeProfiles.getActiveProfile(profileState);
        const globalLayer = themeProfiles.normalizeLayer(activeProfile.layers.global);
        return {
            schemaVersion: Number(source.schemaVersion || 2),
            activeThemeId: String(source.activeThemeId || '').trim(),
            themes,
            ...profileState,
            variables: globalLayer.variables,
            customCss: globalLayer.customCss,
            lastCheckedAt: String(source.lastCheckedAt || '').trim()
        };
    };

    const createApi = (deps = {}) => {
        const documentRef = deps.document || null;
        const $ = deps.$ || null;
        const escapeHtml = typeof deps.escapeHtml === 'function' ? deps.escapeHtml : ((value) => String(value || ''));
        const apiGetJson = typeof deps.apiGetJson === 'function' ? deps.apiGetJson : (async () => ({}));
        const apiPostJson = typeof deps.apiPostJson === 'function' ? deps.apiPostJson : (async () => ({}));
        const showError = typeof deps.showError === 'function' ? deps.showError : (() => {});
        const translate = deps.translate || ((key, fallback, ...params) => globalThis?.FolderViewPlusI18n?.t?.(key, fallback, ...params) || String(fallback || key).replace(/\$(\d+)/g, (match, index) => String(params[Number(index) - 1] ?? match)));

        let workspace = normalizeWorkspace({});
        let workspaceLoaded = false;
        let workspaceRevision = 0;
        let publishedWorkspaceRevision = 0;
        let themeCheckRevision = 0;
        const draftLayersByProfile = new Map();
        let pendingScan = null;
        let scanRevision = 0;
        let importingTheme = false;
        let workspaceMutation = null;
        let activeScope = 'global';

        const getActiveProfile = () => themeProfiles.getActiveProfile(workspace);
        const getEditingLayer = () => themeProfiles.normalizeLayer(getActiveProfile().layers?.[activeScope]);
        const getEditingDraft = () => draftLayersByProfile.get(workspace.activeProfileId)?.[activeScope];
        const syncEditingAliases = () => {
            const layer = getEditingLayer();
            workspace = { ...workspace, variables: layer.variables, customCss: layer.customCss };
            return layer;
        };
        const updateEditingLayer = (patch = {}, draftOptions = {}) => {
            workspaceRevision += 1;
            const profileId = workspace.activeProfileId;
            const draft = getEditingDraft();
            const base = draft?.base || { layer: getEditingLayer() };
            workspace = {
                ...workspace,
                profiles: workspace.profiles.map((profile) => profile.id !== profileId ? profile : {
                    ...profile,
                    layers: { ...profile.layers, [activeScope]: { ...themeProfiles.normalizeLayer(profile.layers?.[activeScope]), ...patch } }
                })
            };
            const layer = syncEditingAliases();
            draftLayersByProfile.set(profileId, { ...draftLayersByProfile.get(profileId),
                [activeScope]: { ...draft, ...draftOptions, layer, base } });
            return layer;
        };

        const updateInitialWorkspaceUi = (failed = false) => {
            const status = documentRef?.getElementById('fv-theme-appearance-loading');
            if (status) {
                status.hidden = workspaceLoaded;
                if (failed) status.removeAttribute?.('data-i18n');
                else status.setAttribute?.('data-i18n', 'common.loading');
                status.textContent = failed
                    ? translate('legacy.surface.2517b2dd9baadf0e', '$1 failed', translate('settings.navigation.appearance', 'Appearance'))
                    : translate('common.loading', 'Loading…');
            }
            const retry = documentRef?.getElementById('fv-theme-appearance-retry');
            if (retry) retry.hidden = workspaceLoaded || !failed;
            documentRef?.querySelectorAll?.('[data-fv-theme-requires-workspace]').forEach(control => {
                control.disabled = !workspaceLoaded;
            });
        };

        const setStatus = (message) => {
            if (!documentRef) {
                return;
            }
            for (const id of ['fv-theme-workspace-status', 'fv-theme-profile-plan']) {
                const node = documentRef.getElementById(id);
                if (node) node.textContent = String(message || '').trim() || 'Theme workspace idle.';
            }
        };

        const applyPreviewCss = () => {
            if (!documentRef) {
                return;
            }
            const node = documentRef.getElementById('fv-theme-preview-sample');
            if (!node) {
                return;
            }
            const resolvedLayer = themeProfiles.resolveLayer(workspace, activeScope);
            TOKEN_DEFINITIONS.forEach((definition) => {
                const token = definition.token;
                const value = String(
                    Object.prototype.hasOwnProperty.call(resolvedLayer.variables || {}, token)
                        ? resolvedLayer.variables[token]
                        : ''
                ).trim();
                if (value) {
                    node.style.setProperty(token, value);
                } else {
                    node.style.removeProperty(token);
                }
            });
        };

        const formatBytes = (value) => {
            const bytes = Math.max(0, Number(value) || 0);
            if (bytes >= 1024) {
                return `${Math.round(bytes / 102.4) / 10} KB`;
            }
            return translate("settings.theme.bytes", "$1 bytes", bytes);
        };

        const formatDateShort = (value) => {
            const raw = String(value || '').trim();
            if (!raw) {
                return translate("settings.theme.never", "Never");
            }
            const date = new Date(raw);
            if (Number.isNaN(date.getTime())) {
                return raw;
            }
            return date.toLocaleString(globalThis.FolderViewPlusI18n?.snapshot?.().resolvedLocale || 'en', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
        };

        const profileLabel = (profile) => profile.id === 'default' && profile.name === 'Default profile'
            ? translate("settings.theme.default-profile", "Default profile") : profile.name;
        const scopeLabel = (scope) => scope === 'global' ? translate("settings.theme.scope-global", "Global")
            : ({ docker: 'Docker', vm: 'VMs', dashboard: 'Dashboard' }[scope] || scope);
        const getActiveTheme = () => workspace.themes.find((theme) => theme.id === workspace.activeThemeId) || null;
        const getHostIdentity = () => integration?.readHostIdentity(documentRef, deps.window || documentRef?.defaultView) || { name:'', source:'unknown' };
        const getHostThemeName = () => getHostIdentity().name || translate('settings.theme.host-unidentified', 'Unidentified host theme');
        const getAdaptationLabel = () => {
            const snapshot = deps.getThemeSnapshot?.() || (deps.window || documentRef?.defaultView)?.FolderViewPlusThemeResolver?.buildResolvedThemeSnapshot();
            const state = snapshot?.hostIntegration;
            if (state?.paletteSource === 'system') return translate('settings.theme.adaptation-system', 'System forced colors');
            if (state?.paletteSource === 'variables') return translate('settings.theme.adaptation-variables', 'Host CSS variables');
            if (state?.paletteSource === 'computed') return translate('settings.theme.adaptation-computed', 'Native computed styles');
            if (state?.reason === 'contrast-recovery') return translate('settings.theme.adaptation-contrast', 'Recovery palette: host contrast');
            if (state?.reason === 'requested-recovery') return translate('settings.theme.adaptation-requested', 'Recovery palette: selected mode');
            return translate('settings.theme.adaptation-fallback', 'Plugin palette: host inputs unavailable');
        };

        const renderProfileControls = () => {
            if (!documentRef) return;
            const toolbar = documentRef.getElementById('fv-theme-profile-toolbar');
            if (toolbar && !documentRef.getElementById('fv-theme-profile-select')) {
                toolbar.innerHTML = `<label><span>Profile</span><select id="fv-theme-profile-select"></select></label><label><span>Scope</span><select id="fv-theme-profile-scope"><option value="global">${escapeHtml(translate('settings.theme.scope-all-pages', 'All pages'))}</option><option value="docker">Docker</option><option value="vm">VMs</option><option value="dashboard">Dashboard</option></select></label><label><span>${escapeHtml(translate('settings.theme.new-profile-name', 'New profile name'))}</span><input id="fv-theme-profile-name" type="text" maxlength="96" placeholder="${escapeHtml(translate('settings.theme.new-profile-placeholder', 'Example: OLED dark'))}"></label><button id="fv-theme-profile-create" type="button"><i class="fa fa-plus"></i> Add profile</button><button id="fv-theme-profile-delete" type="button"><i class="fa fa-trash"></i> Delete profile</button><span id="fv-theme-profile-plan" class="rules-help" aria-live="polite"></span>`;
            }
            const profileSelect = documentRef.getElementById('fv-theme-profile-select');
            const scopeSelect = documentRef.getElementById('fv-theme-profile-scope');
            if (profileSelect) {
                profileSelect.innerHTML = workspace.profiles.map((profile) => `<option value="${escapeHtml(profile.id)}" ${profile.id === workspace.activeProfileId ? 'selected' : ''} ${profile.id === 'default' && profile.name === 'Default profile' ? '' : 'data-fvplus-user-content'}>${escapeHtml(profileLabel(profile))}</option>`).join('');
            }
            if (scopeSelect) scopeSelect.value = activeScope;
        };

        const renderSummary = () => {
            if (!documentRef || deps.shouldRenderSummary?.() === false) {
                return;
            }
            const host = documentRef.getElementById('fv-theme-workspace-summary');
            if (!host) {
                return;
            }
            const activeTheme = getActiveTheme();
            const customCssBytes = measureCssBytes(String(workspace.customCss || ''));
            const overrideCount = Object.keys(workspace.variables || {}).length;
            const activeFiles = Array.isArray(activeTheme?.files) ? activeTheme.files : [];
            const targets = ['docker', 'vm', 'dashboard'].filter((target) => activeFiles.some((file) => Array.isArray(file.tabs) && file.tabs.includes(target)));
            host.innerHTML = [
                [translate("settings.theme.active-theme", "Active theme"), getHostThemeName(), true],
                [translate('settings.theme.managed-layer', 'Active managed theme'), activeTheme ? (activeTheme.name || activeTheme.id) : translate("settings.theme.none", "None"), Boolean(activeTheme)],
                [translate('settings.theme.identity-source', 'Host identity source'), ({
                    declared: translate('settings.theme.identity-declared', 'Declared by theme'),
                    recognized: translate('settings.theme.identity-recognized', 'Recognized stylesheet'),
                    'native-base': translate('settings.theme.identity-native', 'Unraid base theme'),
                    unknown: translate('settings.theme.host-unidentified', 'Unidentified host theme')
                })[getHostIdentity().source]],
                [translate('settings.theme.adaptation', 'Theme adaptation'), getAdaptationLabel()],
                [translate('settings.theme.native-controls', 'Control sizing'), documentRef.documentElement?.getAttribute('data-fv-host-controls') === 'host'
                    ? translate('settings.theme.controls-host', 'Following host controls') : translate('settings.theme.controls-default', 'Plugin defaults')],
                [translate("settings.theme.profile-scope", "Profile / scope"), `${profileLabel(getActiveProfile())} / ${scopeLabel(activeScope)}`, getActiveProfile().id !== 'default' || getActiveProfile().name !== 'Default profile'],
                [translate("settings.theme.managed-themes", "Managed themes"), String(workspace.themes.length)],
                [translate("settings.theme.last-checked", "Last checked"), formatDateShort(workspace.lastCheckedAt)],
                [translate("settings.theme.customization", "Customization"), translate("settings.theme.customization-count", "Tokens: $1; CSS: $2", overrideCount, formatBytes(customCssBytes))],
                [translate("settings.theme.output-targets", "Output targets"), targets.length ? targets.join(', ') : translate("settings.theme.custom-layer-only", "Token/custom layer only")]
            ].map(([label, value, userContent]) => `
                <div class="fv-theme-summary-card">
                    ${escapeHtml(label)}
                    <strong ${userContent ? 'data-fvplus-user-content' : ''} title="${escapeHtml(value)}">${escapeHtml(value)}</strong>
                </div>
            `).join('');
        };

        const renderPresetControls = () => {
            const panel = documentRef?.getElementById('fv-theme-presets');
            if (panel && !panel.firstElementChild) panel.innerHTML = `
                <div class="fv-theme-preset-panel">
                <strong data-i18n="settings.theme.presets-title">Color presets</strong>
                <p data-i18n="settings.theme.presets-help">Preview accent and graph colors for the selected scope. Other customizations are preserved. Save when ready.</p>
                <div id="fv-theme-preset-controls" class="fv-theme-preset-controls" role="group" aria-label="Color presets" data-i18n="[aria-label]settings.theme.presets-title"></div>
                <div class="fv-theme-preset-actions">
                <button type="button" id="fv-theme-preset-undo" disabled data-i18n="settings.theme.undo-preset">Undo preset preview</button>
                <button type="button" id="fv-theme-save-as-profile" data-i18n="settings.theme.save-as-profile">Save as new profile</button>
                </div>
                </div>
            `;
            const host = documentRef?.getElementById('fv-theme-preset-controls');
            if (!host) return;
            globalThis?.FolderViewPlusI18n?.translate?.(panel);
            // Keep buttons connected while previewing, including keyboard focus.
            if (!host.querySelector('[data-fv-theme-preset]')) {
                const labels = {
                    inherited: translate('settings.theme.preset-inherited', 'Inherited'),
                    orange: translate('settings.theme.preset-orange', 'Orange'),
                    blue: translate('settings.theme.preset-blue', 'Blue'),
                    green: translate('settings.theme.preset-green', 'Green'),
                    muted: translate('settings.theme.preset-muted', 'Muted')
                };
                host.innerHTML = Object.keys(PRESETS).map((id) => `<button type="button" data-fv-theme-preset="${id}" aria-pressed="false"><span aria-hidden="true" class="fv-theme-preset-swatch"></span>${escapeHtml(labels[id])}</button>`).join('');
            }
            const draft = getEditingDraft();
            host.querySelectorAll('[data-fv-theme-preset]').forEach((button) => {
                button.setAttribute('aria-pressed', String(button.getAttribute('data-fv-theme-preset') === draft?.selectedPreset));
            });
            const undo = documentRef.getElementById('fv-theme-preset-undo');
            if (undo) undo.disabled = !draft?.presetBeforeLayer;
        };

        const renderScanResult = (scanResult = null) => {
            if (!documentRef) {
                return;
            }
            const importButton = documentRef.getElementById('fv-theme-github-import');
            if (importButton) importButton.disabled = importingTheme || !scanResult?.theme;
            const picker = documentRef.getElementById('fv-theme-github-directory');
            const directories = scanResult?.directories || [];
            if (picker) {
                picker.hidden = !directories.length;
                if (directories.length && JSON.stringify(directories) !== picker.dataset.paths) {
                    const option = (value, label) => {
                        const node = documentRef.createElement('option');
                        node.value = value;
                        node.textContent = label;
                        return node;
                    };
                    const placeholder = option('', translate('settings.theme.github-directory', 'Choose a CSS directory'));
                    placeholder.disabled = true;
                    picker.replaceChildren(placeholder, ...directories.map((path, index) => option(String(index), path || '/')));
                    picker.dataset.paths = JSON.stringify(directories);
                }
                if (directories.length) picker.selectedIndex = directories.indexOf(scanResult.directory) + 1;
            }
            const host = documentRef.getElementById('fv-theme-scan-result');
            if (!host) {
                return;
            }
            if (!scanResult || !scanResult.theme) {
                host.hidden = true;
                host.innerHTML = '';
                host.classList.remove('is-warning');
                return;
            }
            const theme = scanResult.theme;
            const files = Array.isArray(theme.files) ? theme.files : [];
            const warnings = Array.isArray(scanResult.warnings) ? scanResult.warnings : [];
            host.hidden = false;
            host.classList.toggle('is-warning', warnings.length > 0 || scanResult.exists === true);
            host.innerHTML = `
                <div class="fv-theme-scan-title">
                    <span>${escapeHtml(theme.name || theme.id || 'Scanned theme')}</span>
                    <span class="fv-rules-status-chip ${scanResult.exists ? 'is-warning' : 'is-healthy'}">${escapeHtml(scanResult.exists ? 'Will replace existing' : 'Ready to import')}</span>
                </div>
                <div class="fv-theme-scan-meta">${escapeHtml(surfaceT("common.repair.compatible-css-files-found-1-46fe06", "Compatible CSS files found: $1", files.length))}</div>
                ${warnings.map((warning) => `<div class="fv-theme-workspace-entry-warning">${escapeHtml(warning)}</div>`).join('')}
                <ul class="fv-theme-file-list">
                    ${files.map((file) => {
                        const tabs = Array.isArray(file.tabs) ? file.tabs.join(', ') : '';
                        return `
                            <li>
                                <strong>${escapeHtml(file.path || file.name || 'theme.css')}</strong>
                                <span class="fv-theme-file-meta">${escapeHtml(tabs ? `Targets: ${tabs}` : 'No target tabs detected')}</span>
                            </li>
                        `;
                    }).join('')}
                </ul>
            `;
        };

        const syncVariableControl = (input, resolvedVariables = themeProfiles.resolveLayer(workspace, activeScope).variables) => {
            const token = input.getAttribute('data-fv-theme-token');
            const hasOverride = Object.prototype.hasOwnProperty.call(workspace.variables || {}, token);
            const inherited = !hasOverride && Object.hasOwn(resolvedVariables, token);
            const value = resolvedVariables[token] || input.getAttribute('data-fv-theme-fallback');
            if (input.value !== value) input.value = value;
            const row = input.closest('.fv-theme-variable-row');
            if (row) {
                row.classList.toggle('has-override', hasOverride);
                const suffix = hasOverride ? translate('settings.theme.override-suffix', ' · customized')
                    : inherited ? ` · ${translate('settings.theme.preset-inherited', 'Inherited')}`
                        : translate('settings.theme.default-suffix', ' · default');
                row.querySelector('code').textContent = token + suffix + (getTokenOpacity(value) < 1 ? ` · ${value}` : '');
            }
        };

        const renderVariableGrid = () => {
            if (!documentRef) {
                return;
            }
            const host = documentRef.getElementById('fv-theme-variable-grid');
            if (!host) {
                return;
            }
            if (!host.firstElementChild) {
                host.innerHTML = TOKEN_DEFINITIONS.map((definition) => `
                    <label class="fv-theme-variable-row">
                        <span class="fv-theme-variable-copy">
                            <span>${escapeHtml(definition.label)}</span>
                            <code></code>
                        </span>
                        <input type="color" alpha data-fv-theme-token="${escapeHtml(definition.token)}" data-fv-theme-fallback="${escapeHtml(definition.fallback)}">
                        <button type="button" class="fv-theme-token-reset" data-fv-theme-token-reset="${escapeHtml(definition.token)}" title="${escapeHtml(translate("settings.theme.reset-token", "Reset $1", definition.label))}"><i class="fa fa-undo"></i></button>
                    </label>
                `).join('');
            }
            const { variables } = themeProfiles.resolveLayer(workspace, activeScope);
            host.querySelectorAll('[data-fv-theme-token]').forEach(input => syncVariableControl(input, variables));
        };

        const renderThemeList = () => {
            if (!documentRef) {
                return;
            }
            const host = documentRef.getElementById('fv-theme-workspace-list');
            if (!host) {
                return;
            }
            if (!workspace.themes.length) {
                host.innerHTML = `
                    <div class="fv-theme-empty-state">
                        <strong>No managed themes imported yet.</strong>
                        <span>Scan a GitHub CSS theme first, then import it after reviewing the detected files.</span>
                    </div>
                `;
                return;
            }
            host.innerHTML = workspace.themes.map((theme) => {
                const isActive = theme.id === workspace.activeThemeId;
                const filesSummary = surfaceT("common.repair.files-1-1b815e", "Files: $1", theme.files.length);
                const sourceSummary = String(theme.source?.owner || '').trim() && String(theme.source?.repo || '').trim()
                    ? `${theme.source.owner}/${theme.source.repo}${theme.source.branch ? ` @ ${theme.source.branch}` : ''}`
                    : (theme.source?.input || 'Imported theme');
                return `
                    <div class="fv-theme-workspace-entry${isActive ? ' is-active' : ''}">
                        <div class="fv-theme-workspace-entry-head">
                            <div>
                                <div class="fv-theme-workspace-entry-title" data-fvplus-user-content>${escapeHtml(theme.name || theme.id)}</div>
                                <div class="fv-theme-workspace-entry-meta">${escapeHtml(sourceSummary)} · ${escapeHtml(filesSummary)}${theme.updateAvailable ? ' · update available' : ''}</div>
                            </div>
                            <span class="fv-rules-status-chip ${isActive ? 'is-healthy' : 'is-idle'}">${escapeHtml(isActive ? 'Active' : 'Inactive')}</span>
                        </div>
                        ${theme.warnings.map((warning) => `<div class="fv-theme-workspace-entry-warning">${escapeHtml(warning)}</div>`).join('')}
                        <div class="fv-theme-workspace-entry-actions">
                            <button type="button" data-fv-onclick="activateThemeWorkspaceTheme('${escapeHtml(theme.id)}')"><i class="fa fa-paint-brush"></i> Activate</button>
                            <button type="button" data-fv-onclick="updateThemeWorkspaceTheme('${escapeHtml(theme.id)}')"><i class="fa fa-refresh"></i> Update</button>
                            <button type="button" data-fv-onclick="deleteThemeWorkspaceTheme('${escapeHtml(theme.id)}')"><i class="fa fa-trash"></i> Delete</button>
                        </div>
                    </div>
                `;
            }).join('');
        };

        const syncCustomCssField = () => {
            if (!documentRef) {
                return;
            }
            const cssField = documentRef.getElementById('fv-theme-custom-css');
            if (cssField && cssField.value !== String(workspace.customCss || '')) {
                cssField.value = String(workspace.customCss || '');
            }
        };

        const renderWorkspace = () => {
            syncEditingAliases();
            renderProfileControls();
            renderPresetControls();
            renderSummary();
            renderThemeList();
            renderVariableGrid();
            syncCustomCssField();
            applyPreviewCss();
            const updateButton = documentRef?.getElementById('fv-theme-update-available');
            if (updateButton) {
                updateButton.disabled = !workspace.themes.some((theme) => theme.updateAvailable);
                updateButton.title = updateButton.disabled
                    ? translate('settings.theme.no-updates', 'No managed theme updates are available.') : '';
            }
            const disableButton = documentRef?.getElementById('fv-theme-disable-managed');
            if (disableButton) disableButton.disabled = !getActiveTheme();
            const activeTheme = getActiveTheme();
            const hostStatus = translate('settings.theme.host-status', 'Host theme: $1. Installed host themes are managed in Unraid.', getHostThemeName());
            setStatus(`${hostStatus} ${activeTheme
                ? translate("settings.theme.active-status", "Managed theme active: $1.", activeTheme.name || activeTheme.id)
                : translate("settings.theme.no-active-theme", "No managed theme is currently active.")}`);
        };

        const setWorkspace = (nextWorkspace, { preserveDrafts = false } = {}) => {
            workspaceRevision += 1;
            publishedWorkspaceRevision += 1;
            workspace = normalizeWorkspace(nextWorkspace);
            workspaceLoaded = true;
            if (!preserveDrafts) draftLayersByProfile.clear();
            if (draftLayersByProfile.size) {
                const profileIds = new Set(workspace.profiles.map(profile => profile.id));
                for (const id of draftLayersByProfile.keys()) if (!profileIds.has(id)) draftLayersByProfile.delete(id);
                workspace.profiles = workspace.profiles.map((profile) => {
                    const drafts = draftLayersByProfile.get(profile.id);
                    const draftLayers = Object.fromEntries(Object.entries(drafts || {}).map(([scope, draft]) => [scope, draft.layer]));
                    return drafts ? { ...profile, layers: { ...profile.layers, ...draftLayers } } : profile;
                });
            }
            renderWorkspace();
            updateInitialWorkspaceUi();
            return workspace;
        };

        const readWorkspace = async () => {
            const revision = ++workspaceRevision;
            if (!workspaceLoaded) updateInitialWorkspaceUi();
            try {
                const response = await apiGetJson('/plugins/folderview.plus/server/theme_workspace.php', {
                    data: { action: 'read' }
                });
                return revision === workspaceRevision ? setWorkspace(response.workspace || {}, { preserveDrafts: true }) : workspace;
            } catch (error) {
                if (!workspaceLoaded && revision === workspaceRevision) updateInitialWorkspaceUi(true);
                throw error;
            }
        };
        const readWorkspaceWithStatus = () => safeAction('Theme workspace load', readWorkspace, '');

        // A mutation returns the whole workspace. Apply writes and their replies in the same order.
        const queueWorkspaceMutation = (mutate) => {
            const result = workspaceMutation ? workspaceMutation.catch(() => {}).then(mutate) : mutate();
            workspaceMutation = result;
            return result.finally(() => {
                if (workspaceMutation === result) workspaceMutation = null;
            });
        };

        const importGithub = async (source) => {
            const reviewed = pendingScan;
            if (importingTheme || !reviewed?.theme || reviewed.source !== String(source || '').trim()) return null;
            const { input, commitSha } = reviewed.theme.source || {};
            if (!input || !commitSha) return null;
            importingTheme = true;
            renderScanResult(reviewed);
            try {
                return await queueWorkspaceMutation(async () => {
                    const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                        action: 'import_github', source: input, commitSha
                    });
                    if (pendingScan === reviewed) pendingScan = null;
                    return setWorkspace(response.workspace || {}, { preserveDrafts: true });
                });
            } finally {
                importingTheme = false;
                renderScanResult(pendingScan);
            }
        };

        const scanGithub = async (source, selection = null) => {
            const revision = ++scanRevision;
            source = String(source || '').trim();
            pendingScan = selection ? { ...selection, source } : null;
            renderScanResult(pendingScan);
            let response;
            try {
                response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                    action: 'scan_github',
                    source,
                    ...(selection ? { directory: selection.directory, commitSha: selection.commitSha } : { discover: '1' })
                });
            } catch (error) {
                if (revision !== scanRevision) return null;
                throw error;
            }
            if (revision !== scanRevision) return null;
            pendingScan = { ...selection, ...response, source };
            renderScanResult(pendingScan);
            setStatus(pendingScan.theme
                ? surfaceT("common.audit.theme-scan", "Theme scan complete. Review the detected files, then import when ready.")
                : translate('settings.theme.github-directory', 'Choose a CSS directory'));
            return pendingScan;
        };

        const activateTheme = (themeId) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                action: 'activate',
                themeId
            });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const deactivateTheme = () => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                action: 'deactivate'
            });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const deleteTheme = (themeId) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                action: 'delete',
                themeId
            });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const collectVariablesFromUi = () => {
            return { ...(workspace.variables || {}) };
        };

        const readCustomCssForSave = () => {
            const css = String(documentRef?.getElementById('fv-theme-custom-css')?.value ?? getEditingLayer().customCss);
            if (measureCssBytes(css) > MAX_CUSTOM_CSS_BYTES) {
                const message = translate('common.server.request-payload-is-too-large-b65633', 'Request payload is too large.');
                const limit = translate('legacy.surface.8a36f1c826a82414', 'Custom CSS $1 bytes', MAX_CUSTOM_CSS_BYTES);
                throw new Error(`${message} ${limit}`);
            }
            return css;
        };

        const saveCustomize = () => {
            if (!workspaceLoaded) return null;
            const customCss = readCustomCssForSave();
            const profileId = workspace.activeProfileId;
            const scope = activeScope;
            const submittedDraft = getEditingDraft();
            const base = submittedDraft?.base || { layer: getEditingLayer() };
            const payload = {
                profileId,
                scope,
                variables: JSON.stringify(collectVariablesFromUi()),
                customCss
            };
            return queueWorkspaceMutation(async () => {
                const guarded = { ...payload, expectedLayer: JSON.stringify(base.layer) };
                const preview = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'preview_profile', ...guarded });
                const planNode = documentRef?.getElementById('fv-theme-profile-plan');
                if (planNode) planNode.textContent = preview?.plan?.changed ? `Updating: ${(preview.plan.changedScopes || []).join(', ') || scope}` : surfaceT("common.audit.no-output-changes", "No generated output changes.");
                const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'save_profile', ...guarded });
                const drafts = draftLayersByProfile.get(profileId);
                const latestDraft = drafts?.[scope];
                const saved = normalizeWorkspace(response.workspace).profiles.find(profile => profile.id === profileId)?.layers[scope];
                if (saved) base.layer = saved;
                if (submittedDraft && latestDraft === submittedDraft) {
                    delete drafts[scope];
                    if (!Object.keys(drafts).length) draftLayersByProfile.delete(profileId);
                } else if (saved && latestDraft?.base === base && latestDraft.presetBeforeLayer
                    && latestDraft.presetBeforeLayer === submittedDraft?.presetBeforeLayer) {
                    latestDraft.presetBeforeLayer = saved;
                }
                return setWorkspace(response.workspace || {}, { preserveDrafts: true });
            });
        };

        const createProfile = (name) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'create_profile', name });
            activeScope = 'global';
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const activateProfile = (profileId) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'activate_profile', profileId });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const saveAsProfile = (name) => {
            if (!workspaceLoaded) return null;
            const payload = {
                action: 'create_profile', name, sourceProfileId: workspace.activeProfileId, scope: activeScope,
                variables: JSON.stringify(collectVariablesFromUi()),
                customCss: readCustomCssForSave()
            };
            return queueWorkspaceMutation(async () => {
                const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', payload);
                return setWorkspace(response.workspace || {}, { preserveDrafts: true });
            });
        };

        const previewPreset = (presetId) => {
            if (!workspaceLoaded) return null;
            const before = getEditingLayer();
            const layer = applyPresetToLayer(before, presetId);
            updateEditingLayer(layer, { presetBeforeLayer: getEditingDraft()?.presetBeforeLayer || before, selectedPreset: presetId });
            renderWorkspace();
            setStatus(translate('settings.theme.preset-preview-status', 'Preview only. Save the customization layer or save as a new profile to apply these colors.'));
            return workspace;
        };

        const undoPreset = () => {
            if (!workspaceLoaded) return null;
            const presetBeforeLayer = getEditingDraft()?.presetBeforeLayer;
            if (presetBeforeLayer) {
                const current = getEditingLayer();
                const variables = { ...current.variables };
                PRESET_TOKENS.forEach(token => {
                    if (Object.prototype.hasOwnProperty.call(presetBeforeLayer.variables, token)) variables[token] = presetBeforeLayer.variables[token];
                    else delete variables[token];
                });
                updateEditingLayer({ ...current, variables }, { presetBeforeLayer: null, selectedPreset: '' });
            }
            renderWorkspace();
            return workspace;
        };

        const deleteProfile = (profileId) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'delete_profile', profileId });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const checkUpdates = () => queueWorkspaceMutation(async () => {
            const checkRevision = ++themeCheckRevision;
            const workspaceAtStart = publishedWorkspaceRevision;
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                action: 'check_updates'
            });
            if (checkRevision !== themeCheckRevision || workspaceAtStart !== publishedWorkspaceRevision) return null;
            setWorkspace(response.workspace || {}, { preserveDrafts: true });
            const complete = translate('legacy.surface.4d3d15fe9284ff59', 'Theme update check complete.');
            const failureCount = Number(response.failedCount) || 0;
            const message = failureCount > 0
                ? `${complete} ${translate('legacy.surface.2517b2dd9baadf0e', '$1 failed', failureCount)}.`
                : complete;
            setStatus(message);
            deps.recordActivity?.(message);
            return response;
        });

        const updateTheme = (themeId) => queueWorkspaceMutation(async () => {
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', {
                action: 'update_theme',
                themeId
            });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const updateAvailableThemes = () => queueWorkspaceMutation(async () => {
            const themeIds = workspace.themes.filter((theme) => theme.updateAvailable).map((theme) => theme.id);
            if (!themeIds.length) {
                setStatus(translate('settings.theme.no-updates', 'No managed theme updates are available.'));
                return null;
            }
            const payload = { themeIds: JSON.stringify(themeIds) };
            const preview = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'preview_theme_updates', ...payload });
            setStatus(translate('settings.theme.updating-count', 'Updating managed themes: $1…', Number(preview?.plan?.updateCount) || 0));
            const response = await apiPostJson('/plugins/folderview.plus/server/theme_workspace.php', { action: 'update_themes', ...payload });
            return setWorkspace(response.workspace || {}, { preserveDrafts: true });
        });

        const resetTokens = () => {
            if (!workspaceLoaded) return null;
            updateEditingLayer({ variables: {} });
            renderWorkspace();
            setStatus(surfaceT("common.audit.tokens-reset", "Token overrides reset. Save the customization layer to apply this change."));
            return workspace;
        };

        const bindEvents = () => {
            if (!$ || !documentRef) {
                return;
            }
            $(documentRef).off('click.fvthemehydration', '#fv-theme-appearance-retry').on('click.fvthemehydration', '#fv-theme-appearance-retry', () => {
                readWorkspaceWithStatus().catch(() => {});
            });
            $(documentRef).off('input.fvthemesource', '#fv-theme-github-source').on('input.fvthemesource', '#fv-theme-github-source', () => {
                scanRevision += 1;
                pendingScan = null;
                renderScanResult();
            });
            $(documentRef).off('change.fvthemesource', '#fv-theme-github-directory').on('change.fvthemesource', '#fv-theme-github-directory', (event) => {
                const { directories, commitSha, source } = pendingScan || {};
                const selection = event.target.value;
                const directory = selection === '' ? undefined : directories?.[Number(selection)];
                if (typeof directory !== 'string' || !commitSha) return;
                safeAction('Theme scan', () => scanGithub(source, { directories, commitSha, directory }), '').catch(() => {});
            });
            $(documentRef).off('input.fvthemeworkspace', '[data-fv-theme-token]').on('input.fvthemeworkspace', '[data-fv-theme-token]', (event) => {
                if (!workspaceLoaded) return;
                const token = String(event?.target?.getAttribute('data-fv-theme-token') || '').trim();
                const color = String(event?.target?.value || '').trim();
                if (!token || !color) {
                    return;
                }
                const resolved = themeProfiles.resolveLayer(workspace, activeScope).variables;
                const value = normalizeNativeTokenColor(color, documentRef, getTokenOpacity(resolved[token]), event.target.alpha === true);
                if (!value) {
                    syncVariableControl(event.target, resolved);
                    return;
                }
                updateEditingLayer({ variables: { ...(workspace.variables || {}), [token]: value } }, { selectedPreset: '' });
                renderPresetControls();
                // Keep the native input mounted while its picker or keyboard is active.
                syncVariableControl(event.target);
                applyPreviewCss();
                renderSummary();
            });
            $(documentRef).off('click.fvthemetokenreset', '[data-fv-theme-token-reset]').on('click.fvthemetokenreset', '[data-fv-theme-token-reset]', (event) => {
                const token = String(event?.currentTarget?.getAttribute('data-fv-theme-token-reset') || '').trim();
                if (!token) {
                    return;
                }
                const nextVariables = { ...(workspace.variables || {}) };
                delete nextVariables[token];
                updateEditingLayer({ variables: nextVariables });
                renderWorkspace();
                setStatus('Token override reset. Save the customization layer to apply this change.');
            });
            $(documentRef).off('input.fvthemecustomcss', '#fv-theme-custom-css').on('input.fvthemecustomcss', '#fv-theme-custom-css', () => {
                if (!workspaceLoaded) return;
                updateEditingLayer({ customCss: String(documentRef.getElementById('fv-theme-custom-css')?.value || '') });
                renderSummary();
            });
            $(documentRef).off('change.fvthemeprofile', '#fv-theme-profile-select').on('change.fvthemeprofile', '#fv-theme-profile-select', (event) => {
                const selection = event.target;
                const profileId = String(selection.value || '');
                selection.value = workspace.activeProfileId;
                safeAction('Profile activation', () => activateProfile(profileId), 'Appearance profile activated.').catch(() => {});
            });
            $(documentRef).off('change.fvthemescope', '#fv-theme-profile-scope').on('change.fvthemescope', '#fv-theme-profile-scope', (event) => {
                const scope = String(event?.target?.value || 'global');
                activeScope = themeProfiles.SCOPES.includes(scope) ? scope : 'global';
                renderWorkspace();
            });
            $(documentRef).off('click.fvthemepreset', '[data-fv-theme-preset]').on('click.fvthemepreset', '[data-fv-theme-preset]', (event) => {
                previewPreset(String(event.currentTarget.getAttribute('data-fv-theme-preset') || ''));
            });
            $(documentRef).off('click.fvthemepresetundo', '#fv-theme-preset-undo').on('click.fvthemepresetundo', '#fv-theme-preset-undo', undoPreset);
            $(documentRef).off('click.fvthemesaveas', '#fv-theme-save-as-profile').on('click.fvthemesaveas', '#fv-theme-save-as-profile', () => {
                const input = documentRef.getElementById('fv-theme-profile-name');
                if (!String(input?.value || '').trim()) {
                    input?.focus();
                    setStatus(translate('settings.theme.profile-name-required', 'Enter a name for the new appearance profile.'));
                    return;
                }
                const button = documentRef.getElementById('fv-theme-save-as-profile');
                if (button?.disabled) return;
                if (button) button.disabled = true;
                safeAction(translate('settings.theme.save-as-profile', 'Save as new profile'), () => saveAsProfile(String(input.value).trim()), translate('settings.theme.profile-saved', 'Appearance profile saved.'))
                    .catch(() => {}).finally(() => { if (button) button.disabled = false; });
            });
            $(documentRef).off('click.fvthemeprofilecreate', '#fv-theme-profile-create').on('click.fvthemeprofilecreate', '#fv-theme-profile-create', () => {
                const input = documentRef.getElementById('fv-theme-profile-name');
                const name = String(input?.value || '').trim();
                safeAction('Profile creation', () => createProfile(name), surfaceT("common.audit.profile-created", "Appearance profile created.")).then(() => { if (input) input.value = ''; }).catch(() => {});
            });
            $(documentRef).off('click.fvthemeprofiledelete', '#fv-theme-profile-delete').on('click.fvthemeprofiledelete', '#fv-theme-profile-delete', () => {
                safeAction('Profile deletion', () => deleteProfile(workspace.activeProfileId), 'Appearance profile deleted.').catch(() => {});
            });
            $(documentRef).off('click.fvthemeupdateavailable', '#fv-theme-update-available').on('click.fvthemeupdateavailable', '#fv-theme-update-available', () => {
                safeAction(translate('settings.theme.batch-update', 'Managed theme update'), updateAvailableThemes, translate('settings.theme.updated', 'Available managed themes updated.')).catch(() => {});
            });
        };

        const safeAction = async (title, action, successMessage) => {
            try {
                setStatus(`${title}...`);
                const result = await action();
                if (successMessage && result !== null) {
                    const message = globalThis.FolderViewPlusI18n?.message?.(successMessage) || successMessage;
                    setStatus(message);
                    deps.recordActivity?.(message);
                }
                return result;
            } catch (error) {
                const message = translate("legacy.surface.2517b2dd9baadf0e", '$1 failed', globalThis.FolderViewPlusI18n?.message?.(title) || title);
                setStatus(message);
                showError(message, error);
                if (typeof deps.showError === 'function' && error && typeof error === 'object') {
                    Reflect.set(error, 'fvplusOperationErrorShown', true);
                }
                throw error;
            }
        };

        return Object.freeze({
            TOKEN_DEFINITIONS,
            getWorkspace: () => workspace,
            renderSummary,
            renderWorkspace,
            setWorkspace,
            bindEvents,
            readWorkspace: readWorkspaceWithStatus,
            scanGithub: (source) => safeAction('Theme scan', () => scanGithub(source), ''),
            importGithub: (source) => safeAction('Theme import', () => importGithub(source), 'Theme imported.'),
            activateTheme: (themeId) => safeAction('Theme activation', () => activateTheme(themeId), surfaceT("common.audit.theme-activated", "Managed theme activated.")),
            deactivateTheme: () => safeAction('Theme deactivation', deactivateTheme, 'Managed theme disabled.'),
            deleteTheme: (themeId) => safeAction('Theme deletion', () => deleteTheme(themeId), 'Managed theme deleted.'),
            updateTheme: (themeId) => safeAction('Theme update', () => updateTheme(themeId), 'Managed theme updated.'),
            saveCustomize: () => safeAction('Theme customization save', saveCustomize, 'Customization layer saved.'),
            checkUpdates: () => safeAction('Theme update check', checkUpdates, ''),
            resetTokens,
            previewPreset,
            undoPreset,
            saveAsProfile,
            getPendingScan: () => pendingScan
        });
    };

    return Object.freeze({
        createApi,
        TOKEN_DEFINITIONS, PRESETS, applyPresetToLayer
    });
}));
