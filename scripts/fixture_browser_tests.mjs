import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { readFixtureBrowserConfig } from './lib/fixture-browser-config.mjs';
import { createFixtureBrowserServer } from './lib/fixture-browser-server.mjs';
import { runFixtureBrowserSuite } from './lib/fixture-browser-runner.mjs'; import { registerNeoraidFixtureCases } from '../tests/browser/cases/neoraid.mjs'; import { registerAuroraControlCases } from '../tests/browser/cases/aurora-controls.mjs';
import { registerFoundationFixtureCases } from '../tests/browser/cases/foundation.mjs'; import { registerHostThemeFixtureCases } from '../tests/browser/cases/host-theme.mjs';
import { registerDockerFixtureCases } from '../tests/browser/cases/docker.mjs'; import { registerDockerNativeLifecycleCases } from '../tests/browser/cases/docker-native-lifecycle.mjs';
import { registerDashboardTileLoadingFixtureCases } from '../tests/browser/cases/dashboard-tile-loading.mjs'; import { registerDashboardUnassignedGroupCases } from '../tests/browser/cases/dashboard-unassigned-group.mjs'; import { registerDashboardLifecycleFixtureCases } from '../tests/browser/cases/dashboard-lifecycle.mjs'; import { registerStatusTextThemeFixtureCase } from '../tests/browser/cases/status-text-theme.mjs'; import { registerDashboardAccordionFixtureCases } from '../tests/browser/cases/dashboard-accordion.mjs'; import { registerDashboardDensityFixtureCases } from '../tests/browser/cases/dashboard-density.mjs'; import { registerRuntimeNativeIdentityCases } from '../tests/browser/cases/runtime-native-identity.mjs'; import { registerDashboardRuntimeConsistencyCases } from '../tests/browser/cases/dashboard-runtime-consistency.mjs'; import { registerRuntimeHostReconciliationCases } from '../tests/browser/cases/runtime-host-reconciliation.mjs'; import { registerDashboardNativeReconciliationCases } from '../tests/browser/cases/dashboard-native-reconciliation.mjs';
import { registerDashboardRuntimeRecoveryCases } from '../tests/browser/cases/dashboard-runtime-recovery.mjs'; import { registerRuntimeOrderedRecoveryCases } from '../tests/browser/cases/runtime-ordered-recovery.mjs';
import { registerRuntimeInteractionsFixtureCases } from '../tests/browser/cases/runtime-interactions.mjs'; import { registerRuntimeQuickFinderCases } from '../tests/browser/cases/runtime-quick-finder.mjs'; import { registerQuickFinderControlCases } from '../tests/browser/cases/runtime-quick-finder-controls.mjs'; import { registerRuntimeFolderIdentityPersistenceCases } from '../tests/browser/cases/runtime-folder-identity-persistence.mjs'; import { registerDashboardNativeControlCases } from '../tests/browser/cases/dashboard-runtime-native-controls.mjs';
import { registerDockerHiddenFolderFixtureCases } from '../tests/browser/cases/docker-hidden-folders.mjs'; import { registerRuntimePeerPersistenceCases } from '../tests/browser/cases/runtime-peer-persistence.mjs';
import { registerRuntimePreviewColorSecurityCases } from '../tests/browser/cases/runtime-preview-color-security.mjs'; import { registerEditorActionRoundtripCases } from '../tests/browser/cases/editor-action-roundtrip.mjs'; import { registerEditorMemberRoundtripCases } from '../tests/browser/cases/editor-member-roundtrip.mjs'; import { registerEditorAssignmentCases } from '../tests/browser/cases/editor-assignment.mjs';
import { registerRuntimePreviewSummaryCases } from '../tests/browser/cases/runtime-preview-summary.mjs'; import { registerUnassignedGroupCases } from '../tests/browser/cases/unassigned-group.mjs'; import { registerDockerUnassignedCases } from '../tests/browser/cases/docker-unassigned.mjs';
import { registerSettingsFixtureCases } from '../tests/browser/cases/settings.mjs'; import { registerPageTitleCases } from '../tests/browser/cases/page-title.mjs'; import { registerEngineIdentityCases } from '../tests/browser/cases/engine-identity.mjs'; import { registerEngineRuntimeFactCases } from '../tests/browser/cases/engine-runtime-facts.mjs';
import { registerSettingsStartOrderFixtureCases } from '../tests/browser/cases/settings-start-order.mjs'; import { registerAuditSettingsEditorRegressionCases } from '../tests/browser/cases/audit-settings-editor-regressions.mjs';
import { registerFolderEditorFixtureCases } from '../tests/browser/cases/folder-editor.mjs'; import { registerFolderEditorTabCases } from '../tests/browser/cases/folder-editor-tabs.mjs'; import { registerFolderEditorSettingsCases } from '../tests/browser/cases/folder-editor-settings.mjs'; import { registerFolderEditorHelpCases } from '../tests/browser/cases/folder-editor-help.mjs';
import { registerFolderWebuiProfileFixtureCases } from '../tests/browser/cases/folder-webui-profiles.mjs'; import { registerFolderWebuiProfileThemeFixtureCase } from '../tests/browser/cases/folder-webui-profile-theme.mjs';
import { registerImportFixtureCases } from '../tests/browser/cases/import.mjs'; import { registerFolderRenderRecoveryFixtureCases } from '../tests/browser/cases/folder-render-recovery.mjs'; import { registerForumReportFixtureCases } from '../tests/browser/cases/forum-reports.mjs'; import { registerDownloadNoticeFixtureCases } from '../tests/browser/cases/download-notice.mjs';
const scriptPath = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(scriptPath), '..');
const pluginDir = path.join(rootDir, 'src', 'folderview.plus', 'usr', 'local', 'emhttp', 'plugins', 'folderview.plus');
const fixtureDir = path.join(rootDir, 'tests', 'browser', 'fixtures');
const { artifactDir, timeoutMs, requestedBrowsers, colorSchemes, viewports, accessibilityEnabled } =
    readFixtureBrowserConfig(rootDir);
const browserTypes = { chromium, firefox, webkit };
const axeScriptPath = path.join(rootDir, 'node_modules', 'axe-core', 'axe.min.js');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const englishSurfaceCatalog = readJson(path.join(pluginDir, 'langs', 'namespaces', 'en', 'legacy-surface.json'));
const germanSurfaceCatalog = readJson(path.join(pluginDir, 'langs', 'namespaces', 'de', 'legacy-surface.json'));
const surfaceKeyFor = (phrase) => Object.keys(englishSurfaceCatalog).find((key) => englishSurfaceCatalog[key] === phrase);
fs.mkdirSync(artifactDir, { recursive: true });
const fixtureServer = createFixtureBrowserServer({ rootDir, pluginDir, fixtureDir });
await new Promise((resolve, reject) => {
    fixtureServer.once('error', reject);
    fixtureServer.listen(0, '127.0.0.1', resolve);
});
const address = fixtureServer.address();
const baseUrl = `http://127.0.0.1:${address.port}`;
const tests = [];
const test = (name, handler, options = {}) => tests.push({ name, handler, ...options });
const caseContext = { test, baseUrl, surfaceKeyFor, germanSurfaceCatalog };
registerAuroraControlCases(caseContext); registerNeoraidFixtureCases(caseContext); registerFoundationFixtureCases(caseContext); registerHostThemeFixtureCases(caseContext);
registerDockerFixtureCases(caseContext); registerDockerNativeLifecycleCases(caseContext);
registerDashboardTileLoadingFixtureCases(caseContext); registerDashboardUnassignedGroupCases(caseContext); registerRuntimeNativeIdentityCases(caseContext); registerDashboardLifecycleFixtureCases(caseContext); registerDashboardRuntimeConsistencyCases(caseContext); registerStatusTextThemeFixtureCase(caseContext); registerDashboardAccordionFixtureCases(caseContext); registerDashboardDensityFixtureCases(caseContext); registerRuntimeHostReconciliationCases(caseContext); registerDashboardRuntimeRecoveryCases(caseContext); registerRuntimeOrderedRecoveryCases(caseContext); registerDashboardNativeReconciliationCases(caseContext);
registerRuntimeInteractionsFixtureCases(caseContext); registerRuntimeQuickFinderCases(caseContext); registerQuickFinderControlCases(caseContext); registerRuntimeFolderIdentityPersistenceCases(caseContext); registerDashboardNativeControlCases(caseContext);
registerDockerHiddenFolderFixtureCases(caseContext); registerRuntimePeerPersistenceCases(caseContext);
registerRuntimePreviewColorSecurityCases(caseContext); registerEditorActionRoundtripCases(caseContext); registerEditorMemberRoundtripCases(caseContext); registerEditorAssignmentCases(caseContext);
registerRuntimePreviewSummaryCases(caseContext); registerUnassignedGroupCases(caseContext); registerDockerUnassignedCases(caseContext);
registerSettingsFixtureCases(caseContext); registerPageTitleCases(caseContext); registerEngineRuntimeFactCases(caseContext);
registerSettingsStartOrderFixtureCases(caseContext); registerAuditSettingsEditorRegressionCases(caseContext);
registerFolderEditorFixtureCases(caseContext); registerFolderEditorTabCases(caseContext); registerFolderWebuiProfileFixtureCases(caseContext); registerFolderWebuiProfileThemeFixtureCase(caseContext); registerFolderEditorSettingsCases(caseContext); registerFolderEditorHelpCases(caseContext);
registerImportFixtureCases(caseContext); registerFolderRenderRecoveryFixtureCases(caseContext); registerForumReportFixtureCases(caseContext); registerDownloadNoticeFixtureCases(caseContext); registerEngineIdentityCases(caseContext);
await runFixtureBrowserSuite({
    fixtureServer, tests, requestedBrowsers, browserTypes, colorSchemes, viewports,
    timeoutMs, accessibilityEnabled,
    axeScriptPath, artifactDir, rootDir
});
