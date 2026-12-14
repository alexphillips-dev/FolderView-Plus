'use strict';

(function bootFolderEditorRuntimePage(win, doc) {
        const buildVersion = String(win.FolderViewPlusFolderEditorPageBuildVersion || '').trim() || String(Date.now());
        const assetVersion = encodeURIComponent(buildVersion);
        const runtimeMode = 'modern';
        const bootNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        let bootAttempt = 0;
        let nextScriptIndex = 0;
        let reloadRequired = false;
        let loading = false;
        const scriptQueue = [
            '/plugins/folderview.plus/scripts/icon-picker.runtime.js',
            '/plugins/folderview.plus/scripts/folder.editor.hierarchy.js',
            '/plugins/folderview.plus/scripts/folder.editor.chrome.js',
            '/plugins/folderview.plus/scripts/folder.editor.help.js',
            '/plugins/folderview.plus/scripts/folder.editor.parent-picker.js',
            '/plugins/folderview.plus/scripts/folder.editor.legacy-rule-model.js',
            '/plugins/folderview.plus/scripts/folderviewplus.rule-templates.js',
            '/plugins/folderview.plus/scripts/folder.editor.rule-template-workspace.js',
            '/plugins/folderview.plus/scripts/folder.editor.rules.js',
            '/plugins/folderview.plus/scripts/folder.settings-transfer.js',
            '/plugins/folderview.plus/scripts/folderviewplus.bulk-assignment.shared.js',
            '/plugins/folderview.plus/scripts/folder.editor.state.js',
            '/plugins/folderview.plus/scripts/folder.editor.members.js',
            '/plugins/folderview.plus/scripts/folder.editor.regex-selection.js',
            '/plugins/folderview.plus/scripts/folder.editor.member-list.js',
            '/plugins/folderview.plus/scripts/folder.editor.icon-browser.js', '/plugins/folderview.plus/scripts/folder.editor.icons.js',
            '/plugins/folderview.plus/scripts/folder.editor.type-docker.js',
            '/plugins/folderview.plus/scripts/folder.editor.type-vm.js',
            '/plugins/folderview.plus/scripts/folder.js'
        ];
        const formatDebug = () => [
            'build=' + buildVersion,
            'bootNonce=' + bootNonce,
            'pageMode=' + String(win.FolderViewPlusFolderEditorPageMode || '(empty)'),
            'pageType=' + String(win.FolderViewPlusFolderEditorPageType || '(empty)'),
            'pageRequested=' + String(win.FolderViewPlusFolderEditorRequestedId || '(empty)'),
            'pageResolved=' + String(win.FolderViewPlusFolderEditorResolvedId || '(empty)'),
            'runtimeState=' + String(win.FolderViewPlusFolderEditorRuntimeScriptState || '(empty)'),
            'runtimeSrc=' + String(win.FolderViewPlusFolderEditorRuntimeScriptSource || '(empty)'),
            'runtimeLoaded=' + (win.FolderViewPlusFolderEditorRuntimeLoaded === true ? 'yes' : 'no'),
            'stage=' + String(win.FolderViewPlusFolderEditorRuntimeBootStage || '(empty)')
        ].join('\n');
        const report = (summary, details, tone, stage) => {
            if (typeof win.FolderViewPlusReportFolderEditorBootstrap === 'function') {
                win.FolderViewPlusReportFolderEditorBootstrap({
                    summary,
                    details,
                    debug: formatDebug(),
                    tone,
                    stage
                });
                return;
            }
            const apply = () => {
                const summaryNode = doc.getElementById('fvValidationSummary');
                const detailsNode = doc.getElementById('fvValidationDetails');
                const debugNode = doc.getElementById('fvEditorBootstrapDebug');
                [summaryNode, detailsNode].forEach((node) => {
                    if (!node) {
                        return;
                    }
                    node.classList.remove('invalid', 'warning', 'info', 'ready');
                    node.classList.add(tone === 'invalid' ? 'invalid' : (tone === 'warning' ? 'warning' : 'info'));
                });
                if (summaryNode) {
                    summaryNode.textContent = summary;
                }
                if (detailsNode) {
                    detailsNode.textContent = details;
                }
                if (debugNode) {
                    debugNode.textContent = formatDebug();
                }
            };
            if (doc.readyState === 'loading') {
                doc.addEventListener('DOMContentLoaded', apply, { once: true });
            } else {
                apply();
            }
        };
        const scriptUrl = relativePath => {
            const separator = relativePath.includes('?') ? '&' : '?';
            const retryQuery = bootAttempt > 1 ? `&boot=${encodeURIComponent(bootNonce)}&attempt=${bootAttempt}` : '';
            return `${relativePath}${separator}v=${assetVersion}${retryQuery}`;
        };
        const preloadScripts = () => {
            const links = [];
            try {
                if (!doc.head?.appendChild) return links;
                for (const relativePath of scriptQueue.slice(nextScriptIndex)) {
                    const link = doc.createElement('link');
                    if (link.relList?.supports?.('preload') !== true) break;
                    link.rel = 'preload';
                    link.as = 'script';
                    link.href = scriptUrl(relativePath);
                    link.dataset.fvFolderEditorBootPreload = '1';
                    links.push(link);
                    doc.head.appendChild(link);
                }
            } catch (_error) {
                // Resource hints are optional; ordered script loading remains authoritative.
            }
            return links;
        };
        const loadScript = (relativePath, isRuntimeScript) => new Promise((resolve, reject) => {
            const script = doc.createElement('script');
            const src = scriptUrl(relativePath);
            const moduleName = relativePath.split('/').pop() || relativePath;
            const startedAt = new Date().toISOString();
            const startedMs = Date.now();
            let settled = false;
            let timeoutId = null;
            script.src = src;
            script.async = false;
            script.defer = false;
            script.dataset.fvFolderEditorBootManaged = '1';
            if (isRuntimeScript) {
                script.id = 'fv-folder-editor-runtime-script';
                script.dataset.runtime = runtimeMode;
            }
            win.FolderViewPlusFatalBanner?.recordModuleEvent?.({
                name: moduleName,
                stage: 'folder-editor-runtime',
                outcome: 'loading',
                startedAt,
                version: buildVersion
            });
            const finish = (outcome, error = null) => {
                if (settled) return;
                settled = true;
                if (timeoutId !== null) win.clearTimeout(timeoutId);
                win.FolderViewPlusFatalBanner?.recordModuleEvent?.({
                    name: moduleName,
                    stage: 'folder-editor-runtime',
                    outcome,
                    startedAt,
                    completedAt: new Date().toISOString(),
                    durationMs: Date.now() - startedMs,
                    version: buildVersion
                });
                if (outcome === 'loaded') {
                    resolve();
                    return;
                }
                script.remove();
                reject(error || new Error(`Failed to load ${relativePath}`));
            };
            script.onload = () => {
                if (settled) return;
                if (isRuntimeScript && typeof win.FolderViewPlusMarkFolderEditorRuntimeScriptEvent === 'function') {
                    win.FolderViewPlusMarkFolderEditorRuntimeScriptEvent('load', src);
                }
                finish('loaded');
            };
            script.onerror = () => {
                if (settled) return;
                if (isRuntimeScript && typeof win.FolderViewPlusMarkFolderEditorRuntimeScriptEvent === 'function') {
                    win.FolderViewPlusMarkFolderEditorRuntimeScriptEvent('error', src);
                }
                finish('failed', new Error(`Failed to load ${relativePath}`));
            };
            timeoutId = win.setTimeout(() => {
                if (settled) return;
                // A late classic script can execute even after removal. Recover in a new document.
                reloadRequired = true;
                win.FolderViewPlusFatalBanner?.unregisterRecoveryHandler?.('retry');
                finish('timed-out', new Error(`Timed out loading ${relativePath}`));
            }, 8000);
            doc.body.appendChild(script);
        });
        const run = ({ propagateFailure = false } = {}) => {
            if (reloadRequired) return Promise.reject(new Error('Reload the page to try loading the editor again.'));
            if (loading || nextScriptIndex === scriptQueue.length) return Promise.resolve();
            loading = true;
            bootAttempt += 1;
            win.FolderViewPlusFolderEditorRuntimeLoaded = false;
            win.FolderViewPlusFolderEditorRuntimeBootStage = 'page-boot-loader';
            win.FolderViewPlusFolderEditorRuntimeLastError = '';
            win.FolderViewPlusFolderEditorRuntimeScriptState = 'injecting';
            win.FolderViewPlusFolderEditorRuntimeScriptSource = '';
            const preloadLinks = preloadScripts();
            const loadRemaining = async () => {
                while (nextScriptIndex < scriptQueue.length) {
                    await loadScript(scriptQueue[nextScriptIndex], nextScriptIndex === scriptQueue.length - 1);
                    nextScriptIndex += 1;
                }
                if (win.FolderViewPlusFolderEditorRuntimeLoaded === true) return;
                reloadRequired = true;
                win.FolderViewPlusFatalBanner?.unregisterRecoveryHandler?.('retry');
                const error = new Error('The editor page has now attempted a direct runtime script injection and still did not receive a startup marker.');
                error.runtimeMarkerMissing = true;
                throw error;
            };
            return loadRemaining().catch((error) => {
                report(
                    error?.runtimeMarkerMissing ? 'Folder editor runtime still has not started.' : 'Folder editor runtime assets failed to load.',
                    String(error?.message || error || 'Unknown runtime asset failure.'),
                    'invalid',
                    error?.runtimeMarkerMissing ? 'runtime-script-still-pending' : 'runtime-asset-load-failed'
                );
                if (propagateFailure) {
                    throw error;
                }
                return null;
            }).finally(() => {
                loading = false;
                preloadLinks.forEach(link => {
                    try { link.remove(); } catch (_error) { /* Resource hint cleanup is best-effort. */ }
                });
            });
        };
        win.FolderViewPlusFatalBanner?.registerRecoveryHandler?.('retry', () => run({ propagateFailure: true }));
        if (doc.readyState === 'loading') {
            doc.addEventListener('DOMContentLoaded', run, { once: true });
        } else {
            run();
        }
    })(window, document);
