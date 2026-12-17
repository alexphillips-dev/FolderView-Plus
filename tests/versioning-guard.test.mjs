import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import settingsRuntimeAssets from '../scripts/lib/settings-runtime-assets.cjs';

const repoRoot = path.resolve(process.cwd());
const pkgBuildPath = path.join(repoRoot, 'pkg_build.sh');
const stableTemplatePath = path.join(repoRoot, 'folderview.plus.xml');
const releaseGuardPath = path.join(repoRoot, 'scripts/release_guard.sh');
const devFinalizePath = path.join(repoRoot, 'scripts/dev_finalize.sh');
const releasePreparePath = path.join(repoRoot, 'scripts/release_prepare.sh');
const simulateMainReleasePath = path.join(repoRoot, 'scripts/simulate_main_release.sh');
const ciWorkflowPath = path.join(repoRoot, '.github/workflows/ci.yml');
const backmergeWorkflowPath = path.join(repoRoot, '.github/workflows/backmerge-main-to-dev.yml');
const releaseMainWorkflowPath = path.join(repoRoot, '.github/workflows/release-main.yml');
const releaseOnMainWorkflowPath = path.join(repoRoot, '.github/workflows/release-on-main.yml');
const scheduledValidationWorkflowPath = path.join(repoRoot, '.github/workflows/scheduled-validation.yml');
const dependencyVulnerabilityScanPath = path.join(repoRoot, '.github/workflows/dependency-vulnerability-scan.yml');
const setupCiEnvActionPath = path.join(repoRoot, '.github/actions/setup-ci-env/action.yml');
const browserSmokeShellPath = path.join(repoRoot, 'scripts/browser_smoke.sh');
const fixtureBrowserShellPath = path.join(repoRoot, 'scripts/fixture_browser_tests.sh');
const fixtureBrowserNodePath = path.join(repoRoot, 'scripts/fixture_browser_tests.mjs');
const runtimeBrowserFixturePath = path.join(repoRoot, 'tests/browser/fixtures/runtime.fixture.js');
const folderEditorBrowserFixturePath = path.join(repoRoot, 'tests/browser/fixtures/folder-editor.html');
const importBrowserFixturePath = path.join(repoRoot, 'tests/browser/fixtures/import.html');
const applyBranchProtectionPath = path.join(repoRoot, 'scripts/apply_branch_protection.sh');
const buildReleaseNotesPath = path.join(repoRoot, 'scripts/build_release_notes.sh');
const docsMetadataGuardPath = path.join(repoRoot, 'scripts/docs_metadata_guard.sh');
const remotePublishGuardPath = path.join(repoRoot, 'scripts/remote_publish_guard.sh');
const releaseNotesConsistencyGuardPath = path.join(repoRoot, 'scripts/release_notes_consistency_guard.sh');
const runCiSuitePath = path.join(repoRoot, 'scripts/run_ci_suite.sh');
const themeMatrixSmokeShellPath = path.join(repoRoot, 'scripts/theme_matrix_smoke.sh');
const installSmokePath = path.join(repoRoot, 'scripts/install_smoke.sh');
const apiContractGuardPath = path.join(repoRoot, 'scripts/api_contract_guard.sh');
const legacySupportGuardPath = path.join(repoRoot, 'scripts/legacy_support_guard.sh');
const i18nGuardPath = path.join(repoRoot, 'scripts/i18n_guard.sh');
const langUsageGuardPath = path.join(repoRoot, 'scripts/lang_usage_guard.sh');
const themeScopeGuardPath = path.join(repoRoot, 'scripts/theme_scope_guard.sh');
const themeRuntimeGuardPath = path.join(repoRoot, 'scripts/theme_runtime_guard.sh');
const perfBudgetGuardPath = path.join(repoRoot, 'scripts/perf_budget_guard.sh');
const reproBuildGuardPath = path.join(repoRoot, 'scripts/repro_build_guard.sh');
const mainBranchHistoryGuardPath = path.join(repoRoot, 'scripts/main_branch_history_guard.sh');
const devVersionBumpGuardPath = path.join(repoRoot, 'scripts/dev_version_bump_guard.sh');
const pruneArchivesPath = path.join(repoRoot, 'scripts/prune_archives.sh');
const ensureChangesPath = path.join(repoRoot, 'scripts/ensure_plg_changes_entry.sh');
const releaseNoteCategoriesShellPath = path.join(repoRoot, 'scripts/release_note_categories.sh');
const releaseNoteCategoryContractPath = path.join(repoRoot, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/release-note-categories.json');
const doctorPath = path.join(repoRoot, 'scripts/doctor.sh');
const sharedLibPath = path.join(repoRoot, 'scripts/lib.sh');
const syncMainToDevPath = path.join(repoRoot, 'scripts/sync_main_to_dev.sh');
const prePushHookPath = path.join(repoRoot, '.githooks/pre-push');
const perfBaselinePath = path.join(repoRoot, 'scripts/perf_baseline.json');
const jsUnusedSymbolsGuardPath = path.join(repoRoot, 'scripts/js_unused_symbols_guard.mjs');
const jsUnusedSymbolsBaselinePath = path.join(repoRoot, 'scripts/js_unused_symbols_baseline.json');
const eslintUnusedConfigPath = path.join(repoRoot, 'scripts/eslint-unused.config.mjs');
const phpUnusedHelpersGuardPath = path.join(repoRoot, 'scripts/php_unused_helpers_guard.php');
const phpUnusedHelpersBaselinePath = path.join(repoRoot, 'scripts/php_unused_helpers_baseline.json');
const visualRuntimeContractPath = path.join(repoRoot, 'docs/visual-runtime-contract.md');
const pkgBuild = fs.readFileSync(pkgBuildPath, 'utf8');
const stableTemplate = fs.readFileSync(stableTemplatePath, 'utf8');
const releaseGuard = fs.readFileSync(releaseGuardPath, 'utf8');
const devFinalize = fs.readFileSync(devFinalizePath, 'utf8');
const releasePrepare = fs.readFileSync(releasePreparePath, 'utf8');
const simulateMainRelease = fs.readFileSync(simulateMainReleasePath, 'utf8');
const ciWorkflow = fs.readFileSync(ciWorkflowPath, 'utf8');
const backmergeWorkflow = fs.readFileSync(backmergeWorkflowPath, 'utf8');
const releaseOnMainWorkflow = fs.readFileSync(releaseOnMainWorkflowPath, 'utf8');
const browserSmokeShell = fs.readFileSync(browserSmokeShellPath, 'utf8');
const fixtureBrowserShell = fs.readFileSync(fixtureBrowserShellPath, 'utf8');
const fixtureBrowserNode = [
    fixtureBrowserNodePath,
    path.join(repoRoot, 'scripts/lib/fixture-browser-server.mjs'),
    path.join(repoRoot, 'scripts/lib/fixture-browser-runner.mjs'),
    ...fs.readdirSync(path.join(repoRoot, 'tests/browser/cases'))
        .filter((file) => file.endsWith('.mjs'))
        .map((file) => path.join(repoRoot, 'tests/browser/cases', file))
].map((file) => fs.readFileSync(file, 'utf8')).join('\n');
const runtimeBrowserFixture = fs.readFileSync(runtimeBrowserFixturePath, 'utf8');
const folderEditorBrowserFixture = fs.readFileSync(folderEditorBrowserFixturePath, 'utf8');
const importBrowserFixture = fs.readFileSync(importBrowserFixturePath, 'utf8');
const buildReleaseNotes = fs.readFileSync(buildReleaseNotesPath, 'utf8');
const setupCiEnvAction = fs.readFileSync(setupCiEnvActionPath, 'utf8');
const applyBranchProtection = fs.readFileSync(applyBranchProtectionPath, 'utf8');
const docsMetadataGuard = fs.readFileSync(docsMetadataGuardPath, 'utf8');
const remotePublishGuard = fs.readFileSync(remotePublishGuardPath, 'utf8');
const releaseNotesConsistencyGuard = fs.readFileSync(releaseNotesConsistencyGuardPath, 'utf8');
const runCiSuite = fs.readFileSync(runCiSuitePath, 'utf8');
const scheduledValidationWorkflow = fs.readFileSync(scheduledValidationWorkflowPath, 'utf8');
const dependencyVulnerabilityScan = fs.readFileSync(dependencyVulnerabilityScanPath, 'utf8');
const workflowSelfCheck = fs.readFileSync(path.join(repoRoot, 'scripts/workflow_self_check.sh'), 'utf8');
const syncMainToDev = fs.readFileSync(syncMainToDevPath, 'utf8');
const themeMatrixSmokeShell = fs.readFileSync(themeMatrixSmokeShellPath, 'utf8');
const installSmoke = fs.readFileSync(installSmokePath, 'utf8');
const apiContractGuard = fs.readFileSync(apiContractGuardPath, 'utf8');
const legacySupportGuard = fs.readFileSync(legacySupportGuardPath, 'utf8');
const i18nGuard = fs.readFileSync(i18nGuardPath, 'utf8');
const langUsageGuard = fs.readFileSync(langUsageGuardPath, 'utf8');
const themeScopeGuard = fs.readFileSync(themeScopeGuardPath, 'utf8');
const themeRuntimeGuard = fs.readFileSync(themeRuntimeGuardPath, 'utf8');
const perfBudgetGuard = fs.readFileSync(perfBudgetGuardPath, 'utf8');
const reproBuildGuard = fs.readFileSync(reproBuildGuardPath, 'utf8');
const mainBranchHistoryGuard = fs.readFileSync(mainBranchHistoryGuardPath, 'utf8');
const devVersionBumpGuard = fs.readFileSync(devVersionBumpGuardPath, 'utf8');
const pruneArchives = fs.readFileSync(pruneArchivesPath, 'utf8');
const ensureChanges = fs.readFileSync(ensureChangesPath, 'utf8');
const releaseNoteCategoriesShell = fs.readFileSync(releaseNoteCategoriesShellPath, 'utf8');
const releaseNoteCategoryContract = JSON.parse(fs.readFileSync(releaseNoteCategoryContractPath, 'utf8'));
const doctorScript = fs.readFileSync(doctorPath, 'utf8');
const sharedLib = fs.readFileSync(sharedLibPath, 'utf8');
const prePushHook = fs.readFileSync(prePushHookPath, 'utf8');
const perfBaseline = JSON.parse(fs.readFileSync(perfBaselinePath, 'utf8'));
const jsUnusedSymbolsGuard = fs.readFileSync(jsUnusedSymbolsGuardPath, 'utf8');
const jsUnusedSymbolsBaseline = JSON.parse(fs.readFileSync(jsUnusedSymbolsBaselinePath, 'utf8'));
const eslintUnusedConfig = fs.readFileSync(eslintUnusedConfigPath, 'utf8');
const phpUnusedHelpersGuard = fs.readFileSync(phpUnusedHelpersGuardPath, 'utf8');
const phpUnusedHelpersBaseline = JSON.parse(fs.readFileSync(phpUnusedHelpersBaselinePath, 'utf8'));
const visualRuntimeContract = fs.readFileSync(visualRuntimeContractPath, 'utf8');

test('pkg_build computes stable versions per current date only', () => {
    assert.match(pkgBuild, /today_version="\$\(date -u \+"%Y\.%m\.%d"\)"/);
    assert.match(pkgBuild, /next_stable_version_for_date/);
    assert.match(pkgBuild, /highest_stable_archive_version_for_date/);
    assert.match(pkgBuild, /version="\$\(next_stable_version_for_date \"\$today_version\"\)"/);
    assert.match(pkgBuild, /sync_ca_template_metadata/);
});

test('channel metadata remains main/dev only', () => {
    assert.match(stableTemplate, /<PluginURL>https:\/\/raw\.githubusercontent\.com\/alexphillips-dev\/FolderView-Plus\/(main|dev)\/folderview\.plus\.plg<\/PluginURL>/);
    assert.match(stableTemplate, /<Beta>False<\/Beta>/);
    assert.doesNotMatch(pkgBuild, /folderview\.plus\.beta\.xml/);
    assert.doesNotMatch(releaseGuard, /BETA_CA_TEMPLATE_FILE/);
    assert.doesNotMatch(releaseGuard, /Beta CA template/);
});

test('pkg_build blocks stable override dates that are not today', () => {
    assert.match(pkgBuild, /FVPLUS_VERSION_OVERRIDE for stable releases must use today's date/);
    assert.match(pkgBuild, /override_date="\$\(stable_date_part \"\$version_override\"\)"/);
});

test('pkg_build includes dependency preflight, safe temp cleanup, dry-run, and checksum outputs', () => {
    assert.match(pkgBuild, /require_commands tar sha256sum md5sum sed find date awk grep cp chmod mkdir rm mktemp sort tail/);
    assert.match(pkgBuild, /tmpdir="\$\(mktemp -d \"\$CWD\/tmp\/build\.XXXXXX\"\)"/);
    assert.match(pkgBuild, /trap cleanup_tmpdir EXIT/);
    assert.match(pkgBuild, /ensure_repo_layout/);
    assert.match(pkgBuild, /acquire_build_lock/);
    assert.match(pkgBuild, /flock -n 9/);
    assert.match(pkgBuild, /--output-dir D/);
    assert.match(pkgBuild, /--keep-archives N/);
    assert.match(pkgBuild, /--no-prune-archives/);
    assert.match(pkgBuild, /archive_prune_keep_raw="\$\{FVPLUS_ARCHIVE_PRUNE_KEEP:-24\}"/);
    assert.match(pkgBuild, /changes_entry_timeout_raw="\$\{FVPLUS_CHANGES_ENTRY_TIMEOUT_SEC:-10\}"/);
    assert.match(pkgBuild, /Archive retention keep count: \$archive_prune_keep/);
    assert.match(pkgBuild, /CHANGES helper timeout seconds: \$changes_entry_timeout/);
    assert.match(pkgBuild, /require_commands timeout/);
    assert.match(pkgBuild, /timeout "\$\{changes_entry_timeout\}s" bash "\$ensure_changes_entry_script"/);
    assert.match(pkgBuild, /CHANGES helper timed out after \$\{changes_entry_timeout\}s/);
    assert.match(pkgBuild, /bash "\$prune_archives_script" --archive-dir "\$archive_dir" --keep "\$archive_prune_keep" --current-version "\$version"/);
    assert.match(pkgBuild, /--install-smoke/);
    assert.match(pkgBuild, /--dry-run/);
    assert.match(pkgBuild, /Release guard validation: \$validate_after_build/);
    assert.match(pkgBuild, /Install smoke: \$run_install_smoke/);
    assert.match(pkgBuild, /--sort=name/);
    assert.match(pkgBuild, /--mtime='UTC 1970-01-01'/);
    assert.match(pkgBuild, /--mode=0755/);
    assert.match(pkgBuild, /FVPLUS_EXPECT_PLUGIN_BRANCH="\$branch" FVPLUS_ICON_ASSET_PACK_GUARDED=1/);
    assert.match(pkgBuild, /FVPLUS_ARCHIVE_DIR="\$staged_archive_dir" bash "\$release_guard_script"/);
    assert.match(pkgBuild, /bash "\$install_smoke_script"/);
    assert.match(pkgBuild, /sha256=\$\(sha256sum "\$staged_archive" \| awk '\{print \$1\}'\)/);
    assert.match(pkgBuild, /fvplus::prepare_package_tree/);
    assert.match(sharedLib, /fvplus::prepare_package_tree\(\)[\s\S]*export LC_ALL=C[\s\S]*sort -z/);
    assert.match(sharedLib, /"sourceContentSha256": "\$\{build_source_content_sha256\}"/);
    assert.match(sharedLib, /build_git_snapshot_mode="content"/);
    assert.match(pkgBuild, /printf '%s  %s\\n' "\$sha256" "\$\(basename "\$staged_archive"\)" > "\$staged_sha256_file"/);
    assert.match(pkgBuild, /\^<!ENTITY pluginURL ".*">/);
    assert.match(pkgBuild, /<URL>https:\/\/raw\.githubusercontent\.com\/\.\*\?\/archive\/\.\*<\/URL>/);
    assert.match(pkgBuild, /rewrite_manifest_branch_metadata/);
    assert.match(pkgBuild, /validate_manifest_branch_matrix/);
    assert.match(pkgBuild, /detect_manifest_branch/);
    assert.match(pkgBuild, /expected_entity_url="https:\/\/raw\.githubusercontent\.com\/&github;\/\$\{branch_name\}\/folderview\.plus\.plg"/);
    assert.match(pkgBuild, /expected_archive_url="https:\/\/raw\.githubusercontent\.com\/&github;\/\$\{branch_name\}\/archive\/&name;-&version;\.txz"/);
    assert.match(pkgBuild, /canonical entity form/);
    assert.doesNotMatch(pkgBuild, /rm -R "\$CWD\/tmp"/);
});

function runBuildFixture(directory, script, ...args) {
    const windows = process.platform === 'win32';
    const shellPath = value => windows ? value.replaceAll('\\', '/').replace(/^([A-Z]):/i, (_, drive) => '/mnt/' + drive.toLowerCase()) : value;
    return execFileSync(windows ? 'wsl.exe' : 'bash', [
        ...(windows ? ['--exec', 'bash'] : []), '-s', '--', shellPath(directory), ...args.map(shellPath)
    ], { cwd: repoRoot, encoding: 'utf8', timeout: 30000, input: script });
}

test('dev version guard requires shipped changes to advance the published version', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-dev-version-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'scripts'));
    fs.mkdirSync(path.join(directory, 'src', 'folderview.plus'), { recursive: true });
    fs.copyFileSync(devVersionBumpGuardPath, path.join(directory, 'scripts', 'dev_version_bump_guard.sh'));
    fs.copyFileSync(sharedLibPath, path.join(directory, 'scripts', 'lib.sh'));
    fs.copyFileSync(path.join(repoRoot, 'scripts/package-build-inputs.txt'), path.join(directory, 'scripts/package-build-inputs.txt'));
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
git -c init.defaultBranch=dev init -q
git config user.name 'Synthetic Fixture'
git config user.email fixture@example.invalid
printf '<!ENTITY version "2026.01.01.10">\\n' > folderview.plus.plg
git add .
git commit -qm base
export FVPLUS_DEV_VERSION_BASE_REF="$(git rev-parse HEAD)"
printf 'notes only\\n' > notes.md
git add notes.md
git commit -qm docs
bash scripts/dev_version_bump_guard.sh
printf 'changed package transform\n' > scripts/package_page_format.mjs
git add scripts/package_page_format.mjs
git commit -qm transform
if bash scripts/dev_version_bump_guard.sh > result 2>&1; then exit 13; fi
grep -F 'must bump folderview.plus.plg version' result
for patch in 09 10 11; do
    printf '<!ENTITY version "2026.01.01.%s">\\n' "$patch" > folderview.plus.plg
    printf 'changed shipped source %s\\n' "$patch" > src/folderview.plus/fixture
    git add .
    git commit -qm "fixture $patch"
    if [ "$patch" = 11 ]; then
        bash scripts/dev_version_bump_guard.sh
    else
        if bash scripts/dev_version_bump_guard.sh > result 2>&1; then exit 11; fi
        grep -F 'must bump folderview.plus.plg version' result
    fi
    if [ "$patch" = 10 ]; then bad_candidate="$(git rev-parse HEAD)"; fi
done
git checkout -qb other
printf '<!ENTITY version "2026.01.01.99">\\n' > folderview.plus.plg
if FVPLUS_DEV_VERSION_CANDIDATE_REF="$bad_candidate" bash scripts/dev_version_bump_guard.sh > result 2>&1; then exit 12; fi
grep -F 'must bump folderview.plus.plg version' result
FVPLUS_DEV_VERSION_CANDIDATE_REF="$(git rev-parse HEAD)" bash scripts/dev_version_bump_guard.sh
`);
    assert.match(output, /passed: no package inputs changed/);
    assert.equal(output.match(/must bump folderview\.plus\.plg version/g).length, 4);
    assert.match(output, /passed: 2026\.01\.01\.10 -> 2026\.01\.01\.11/);
});

test('package version resolution stops when the two-digit revision is exhausted', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-build-version-limit-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'src', 'folderview.plus'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'scripts'));
    fs.mkdirSync(path.join(directory, 'archive'));
    for (const file of ['folderview.plus.plg', 'folderview.plus.xml', 'scripts/ensure_plg_changes_entry.sh', 'scripts/generate_runtime_integrity_manifest.mjs', 'scripts/icon_asset_pack_guard.sh']) {
        fs.writeFileSync(path.join(directory, file), '');
    }
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
today="$(date -u +%Y.%m.%d)"
touch "archive/folderview.plus-$today.98.txz"
bash "$2" --branch dev --dry-run --no-validate
touch "archive/folderview.plus-$today.99.txz"
if bash "$2" --branch dev --dry-run --no-validate > result 2>&1; then exit 10; fi
grep -F '99 revisions per date' result
if FVPLUS_VERSION_OVERRIDE="$today.100" FVPLUS_HISTORICAL_REBUILD=1 bash "$2" --branch dev --dry-run --no-validate > result 2>&1; then exit 11; fi
grep -F '99 revisions per date' result
test ! -e "archive/folderview.plus-$today.100.txz"
`, pkgBuildPath);
    assert.match(output, /Version: \d{4}\.\d{2}\.\d{2}\.99/);
    assert.equal(output.match(/99 revisions per date/g).length, 2);
});

test('package build rejects an unsupported channel before preparing artifacts', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-build-channel-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'src', 'folderview.plus'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'scripts'));
    for (const file of ['folderview.plus.plg', 'folderview.plus.xml', 'scripts/release_guard.sh', 'scripts/ensure_plg_changes_entry.sh', 'scripts/generate_runtime_integrity_manifest.mjs']) {
        fs.writeFileSync(path.join(directory, file), '');
    }
    fs.writeFileSync(path.join(directory, 'scripts/icon_asset_pack_guard.sh'), 'touch icon-checked\n');
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
if bash "$2" --branch deev > result 2>&1; then exit 10; fi
grep -F 'Unsupported package channel: deev' result
if FVPLUS_BUILD_BRANCH=other bash "$2" --dry-run > result 2>&1; then exit 11; fi
grep -F 'Unsupported package channel: other' result
test ! -e icon-checked && test ! -e archive && test ! -e tmp
for branch in dev main; do
    bash "$2" --branch "$branch" --dry-run | grep -F "Branch: $branch"
done
`, pkgBuildPath);
    assert.match(output, /Unsupported package channel: deev/);
    assert.match(output, /Unsupported package channel: other/);
    assert.match(output, /Branch: dev[\s\S]*Branch: main/);
});

test('package modes share a lock which recovers after abrupt owner termination', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-build-lock-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'src', 'folderview.plus'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'scripts'));
    for (const file of ['folderview.plus.plg', 'folderview.plus.xml', 'scripts/ensure_plg_changes_entry.sh', 'scripts/generate_runtime_integrity_manifest.mjs']) {
        fs.writeFileSync(path.join(directory, file), '');
    }
    fs.writeFileSync(path.join(directory, 'scripts/icon_asset_pack_guard.sh'), `#!/bin/bash
    if [ "\${FVPLUS_FIXTURE_BLOCK_BUILD:-}" = 1 ]; then
        touch owner-ready
        for ((attempt=0; attempt<200; attempt++)); do
            [ ! -f release-child ] || exit 0
            sleep 0.05
        done
    fi
`);
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
builder="$2"
FVPLUS_FIXTURE_BLOCK_BUILD=1 bash "$builder" --branch dev --dry-run --no-validate &
owner=$!
trap 'touch release-child' EXIT
for ((attempt=0; attempt<200; attempt++)); do
    [ ! -f owner-ready ] || break
    sleep 0.05
done
test -f owner-ready
for mode in --dry-run --no-prune-archives; do
    if bash "$builder" --branch dev --no-validate "$mode" > contender.log 2>&1; then exit 10; fi
    grep -q 'Another pkg_build.sh instance is already running' contender.log
done
kill -KILL "$owner"
wait "$owner" 2>/dev/null || test "$?" -eq 137
touch release-child
for ((attempt=0; attempt<200; attempt++)); do
    if bash "$builder" --branch dev --dry-run --no-validate > recovered.log 2>&1; then
        cat recovered.log
        exit 0
    fi
    grep -q 'Another pkg_build.sh instance is already running' recovered.log
    sleep 0.05
done
exit 11
`, pkgBuildPath);
    assert.match(output, /Dry run: no package or release files will be written/);
    assert.equal(fs.existsSync(path.join(directory, 'archive')), false);
});

test('repro guard builds from the same snapshot and preserves concurrent checkout metadata', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-repro-snapshot-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    for (const folder of ['.github', 'archive', 'asset-packs', 'docs/releases', 'scripts', 'src']) {
        fs.mkdirSync(path.join(directory, folder), { recursive: true });
    }
    const version = '2026.01.01.01';
    const initialManifest = `<!ENTITY version "${version}">\n`;
    fs.writeFileSync(path.join(directory, 'folderview.plus.plg'), initialManifest);
    fs.writeFileSync(path.join(directory, 'folderview.plus.xml'), 'original CA metadata\n');
    fs.writeFileSync(path.join(directory, 'docs/sbom.cdx.json'), 'original SBOM\n');
    fs.writeFileSync(path.join(directory, 'package-lock.json'), '{}');
    fs.writeFileSync(path.join(directory, 'archive', `folderview.plus-${version}.txz`), 'synthetic archive\n');
    fs.mkdirSync(path.join(directory, 'src/folderview.plus/tmp'), { recursive: true });
    fs.writeFileSync(path.join(directory, '.gitignore'), 'tmp/\n');
    fs.writeFileSync(path.join(directory, 'src/folderview.plus/runtime.js'), 'synthetic runtime\n');
    fs.writeFileSync(path.join(directory, 'src/folderview.plus/tmp/ignored.txt'), 'ignored fixture\n');
    fs.copyFileSync(reproBuildGuardPath, path.join(directory, 'scripts', 'repro_build_guard.sh'));
    fs.copyFileSync(sharedLibPath, path.join(directory, 'scripts', 'lib.sh'));
    fs.writeFileSync(path.join(directory, 'pkg_build.sh'), `#!/bin/bash
set -euo pipefail
test "$PWD" != "$FVPLUS_FIXTURE_REPRO_ROOT"
test "$1 $2 $3 $5" = "--branch main --output-dir --no-validate"
grep -q '2026.01.01.01' folderview.plus.plg
grep -q '^original CA metadata$' folderview.plus.xml
git ls-files --error-unmatch src/folderview.plus/runtime.js
test ! -e src/folderview.plus/tmp/ignored.txt
printf '%s\\n' "$PWD" >> "$FVPLUS_FIXTURE_REPRO_ROOT/build-paths"
printf 'scratch manifest\\n' > folderview.plus.plg
printf 'scratch CA metadata\\n' > folderview.plus.xml
printf 'scratch SBOM\\n' > docs/sbom.cdx.json
printf 'synthetic archive\\n' > "$4/folderview.plus-$FVPLUS_VERSION_OVERRIDE.txz"
if mkdir "$FVPLUS_FIXTURE_REPRO_ROOT/competing-release" 2>/dev/null; then
    printf 'newer manifest\\n' > "$FVPLUS_FIXTURE_REPRO_ROOT/folderview.plus.plg"
    printf 'newer CA metadata\\n' > "$FVPLUS_FIXTURE_REPRO_ROOT/folderview.plus.xml"
    printf 'newer SBOM\\n' > "$FVPLUS_FIXTURE_REPRO_ROOT/docs/sbom.cdx.json"
fi
`);
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
git -c init.defaultBranch=main init -q
git add -- src/folderview.plus/runtime.js
FVPLUS_REPRO_VERSION_OVERRIDE=2026.01.01.01 FVPLUS_FIXTURE_REPRO_ROOT="$PWD" bash scripts/repro_build_guard.sh
`);
    assert.match(output, /Deterministic build guard passed/);
    const buildPaths = fs.readFileSync(path.join(directory, 'build-paths'), 'utf8').trim().split('\n');
    assert.equal(buildPaths.length, 2);
    assert.notEqual(buildPaths[0], buildPaths[1]);
    assert.equal(fs.readFileSync(path.join(directory, 'folderview.plus.plg'), 'utf8'), 'newer manifest\n');
    assert.equal(fs.readFileSync(path.join(directory, 'folderview.plus.xml'), 'utf8'), 'newer CA metadata\n');
    assert.equal(fs.readFileSync(path.join(directory, 'docs/sbom.cdx.json'), 'utf8'), 'newer SBOM\n');
});

test('repro guard requires archived bytes for exact qualified candidates after midnight UTC', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-repro-qualified-date-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'scripts'));
    fs.copyFileSync(reproBuildGuardPath, path.join(directory, 'scripts', 'repro_build_guard.sh'));
    fs.copyFileSync(sharedLibPath, path.join(directory, 'scripts', 'lib.sh'));
    fs.writeFileSync(path.join(directory, 'folderview.plus.plg'), '<!ENTITY version "2026.11.24.01">\n');
    const output = runBuildFixture(directory, `set -euo pipefail
cd "$1"
mkdir bin
printf '#!/bin/bash\\nexec /bin/date --date="2026-11-25 00:30 UTC" "$@"\\n' > bin/date
chmod +x bin/date
export PATH="$PWD/bin:$PATH" TZ=America/New_York
GITHUB_REF_NAME=dev bash scripts/repro_build_guard.sh
for branch in release sync; do
    if GITHUB_REF_NAME="fvplus-$branch-candidate-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" \\
        bash scripts/repro_build_guard.sh > exact-result 2>&1; then exit 11; fi
    grep -F 'could not locate the repository archive' exact-result
done
`);
    assert.match(output, /Skipping deterministic build guard.*today: 2026\.11\.25/);
    assert.equal(output.match(/could not locate the repository archive/g).length, 2);
});

test('archive pruning script keeps newest versions and preserves current release artifacts', () => {
    assert.match(pruneArchives, /Usage: prune_archives\.sh/);
    assert.match(pruneArchives, /--keep N/);
    assert.match(pruneArchives, /--current-version VER/);
    assert.match(pruneArchives, /FVPLUS_ARCHIVE_PRUNE_KEEP:-24/);
    assert.match(pruneArchives, /CURRENT_VERSION="\$\(fvplus::read_plg_version "\$\{ROOT_DIR\}\/folderview\.plus\.plg"\)"/);
    assert.match(pruneArchives, /folderview\.plus-\*\.txz/);
    assert.match(pruneArchives, /sort -Vu/);
    assert.match(pruneArchives, /Archive prune complete:/);
});

test('release_guard blocks future-dated versions', () => {
    assert.match(releaseGuard, /Version date \(\$\{VERSION_DATE\}\) is in the future/);
    assert.match(releaseGuard, /TODAY_DATE="\$\(date -u \+\"%Y\.%m\.%d\"\)"/);
});

test('release_guard validates pull-request packages against the protected base channel', () => {
    assert.match(releaseGuard, /GITHUB_BASE_REF/);
    assert.match(releaseGuard, /GITHUB_BASE_REF:-}" =~ \^\(main\|dev\)\$/);
    assert.match(releaseGuard, /EXPECTED_PLUGIN_BRANCH="\$\{GITHUB_BASE_REF\}"/);
});

test('release_guard enforces explicit changelog category contract for current version', () => {
    assert.match(releaseGuard, /CURRENT_CHANGES_BLOCK="\$\(fvplus::read_plg_changes_block/);
    assert.match(releaseGuard, /CHANGES entry for \$\{VERSION\} is empty/);
    assert.match(releaseGuard, /fvplus::validate_release_note_categories/);
    assert.match(releaseNoteCategoriesShell, /must include at least one category-formatted bullet/);
    assert.match(releaseGuard, /is_metadata_only_changes_line/);
    assert.match(releaseGuard, /METADATA_DRIFT_LINES/);
    assert.match(releaseGuard, /contains release-metadata boilerplate lines/);
    assert.match(releaseGuard, /duplicates the previous release notes block/);
    assert.match(releaseGuard, /contains only release-metadata boilerplate notes/);
    assert.match(releaseGuard, /source "\$\{ROOT_DIR\}\/scripts\/release_note_categories\.sh"/);
    assert.match(releaseNoteCategoriesShell, /fvplus::is_release_note_category/);
    assert.match(releaseNoteCategoriesShell, /fvplus::release_note_category_list/);
    assert.match(ensureChanges, /fvplus::validate_release_note_categories/);
    assert.match(releaseNoteCategoriesShell, /FVPLUS_RELEASE_NOTE_CATEGORY_FILE=/);
    assert.deepEqual(releaseNoteCategoryContract.categories.map((entry) => entry.tag), [
        'Feature',
        'Improvement',
        'Fix',
        'Security',
        'Performance',
        'Reliability',
        'Privacy',
        'UX',
        'UI/UX',
        'Accessibility',
        'Localization',
        'Diagnostics',
        'Maintenance',
        'Dependencies',
        'Deprecation',
        'Removal',
        'Breaking change',
        'Docs',
        'Test',
        'Quality',
        'Regression guard',
        'Compatibility',
        'Refactor'
    ]);
});

test('canonical release-note tags are accepted by the shared shell reader without synonym aliases', () => {
    const output = execFileSync('bash', ['-s'], {
        cwd: repoRoot, encoding: 'utf8', timeout: 30000, input: `set -euo pipefail
source scripts/release_note_categories.sh
for category in Improvement Dependencies Deprecation Removal 'Breaking change'; do
    fvplus::is_release_note_category "$category"
done
for category in Enhancement Testing Documentation; do
    if fvplus::is_release_note_category "$category"; then exit 1; fi
done
fvplus::release_note_categories
`
    });
    assert.deepEqual(output.trim().split(/\r?\n/), releaseNoteCategoryContract.categories.map(entry => entry.tag));
});

test('release_guard enforces archive size, file-count, and extension policy', () => {
    assert.match(releaseGuard, /ARCHIVE_DIR="\$\{FVPLUS_ARCHIVE_DIR:-\$\{ROOT_DIR\}\/archive\}"/);
    assert.match(releaseGuard, /MAX_ARCHIVE_BYTES="\$\{FVPLUS_MAX_ARCHIVE_BYTES:-52428800\}"/);
    assert.match(releaseGuard, /MAX_ARCHIVE_FILE_COUNT="\$\{FVPLUS_MAX_ARCHIVE_FILE_COUNT:-10000\}"/);
    assert.match(releaseGuard, /Archive exceeds size budget/);
    assert.match(releaseGuard, /Archive file count exceeds budget/);
    assert.match(releaseGuard, /DANGEROUS_ARCHIVE_EXTENSIONS='exe\|dll\|bat\|cmd/);
    assert.match(releaseGuard, /ALLOWED_ARCHIVE_EXTENSIONS='page\|php\|js\|css/);
    assert.match(releaseGuard, /contains blocked executable\/binary artifacts/);
    assert.match(releaseGuard, /contains files with unexpected extensions/);
    assert.match(releaseGuard, /grep -Fvx 'install\/slack-desc'/);
    assert.match(releaseGuard, /grep -Fvx 'usr\/local\/emhttp\/plugins\/folderview\.plus\/scripts\/complete_native_registration\.sh'/);
    assert.match(releaseGuard, /fvplus::verify_package_tree/);
    assert.match(releaseGuard, /scripts\/install_report\.sh/);
});

test('release_guard checks debug flags and mutation endpoint guards', () => {
    assert.match(releaseGuard, /FV3_DEBUG_MODE must be false for release builds/);
    assert.match(releaseGuard, /FOLDER_VIEW_DEBUG_MODE is enabled in docker\.js/);
    assert.match(releaseGuard, /VM_DEBUG_MODE is enabled in vm\.js/);
    assert.match(releaseGuard, /DASHBOARD_DEBUG_MODE is enabled in dashboard\.js/);
    assert.doesNotMatch(releaseGuard, /FVPLUS_ALLOW_PACKAGED_SOURCE_DRIFT/);
    assert.match(releaseGuard, /scripts\/api_contract_guard\.mjs/);
    assert.match(releaseGuard, /--server-dir "\$\{API_CONTRACT_SERVER_PATH\}"/);
});

test('release_guard checks target blank and update-notes release contract', () => {
    assert.match(releaseGuard, /target=\\"_blank\\" without rel=\\"noopener noreferrer\\"/);
    assert.match(releaseGuard, /window\.open\(\.\.\., '_blank', \.\.\.\) calls without noopener/);
    assert.match(releaseGuard, /update_notes\.php must use readCurrentVersionChangeSummary/);
    assert.match(releaseGuard, /update_notes\.php must return lines payload/);
    assert.match(releaseGuard, /update_notes\.php must return category payload/);
    assert.match(releaseGuard, /update_notes\.php must return headline payload/);
    assert.match(releaseGuard, /Missing lib\.release-notes\.php module/);
    assert.match(releaseGuard, /lib\.release-notes\.php must define classifyChangesCategory/);
    assert.match(releaseGuard, /lib\.release-notes\.php must define readCurrentVersionChangeSummary/);
    assert.match(releaseGuard, /must disable fallback so \\\"What Changed\\\" only shows current-version notes/);
});

test('remote publish guard validates raw manifest, archive, and checksum after push', () => {
    assert.match(remotePublishGuard, /FVPLUS_REMOTE_PUBLISH_ATTEMPTS/);
    assert.match(remotePublishGuard, /FVPLUS_REMOTE_PUBLISH_DELAY_SEC/);
    assert.match(remotePublishGuard, /mkdir -p "\$\{TMP_BASE_DIR\}"/);
    assert.match(remotePublishGuard, /TMP_DIR="\$\(mktemp -d "\$\{TMP_BASE_DIR\}\/remote-publish\.XXXXXX"\)"/);
    assert.match(remotePublishGuard, /expand_manifest_url/);
    assert.match(remotePublishGuard, /curl -fsSL/);
    const command = process.platform === 'win32' ? 'wsl.exe' : 'bash';
    const prefix = process.platform === 'win32' ? ['--exec', 'bash'] : [];
    const output = execFileSync(command, [...prefix, 'tests/fixtures/remote-publish-guard.sh'], {
        cwd: repoRoot,
        encoding: 'utf8',
        timeout: 30000
    });
    assert.match(output, /dev publication fixture passed/);
    assert.match(output, /main publication fixture passed/);
});

test('dev pushes that change shipped plugin files must bump the manifest version', () => {
    assert.match(devVersionBumpGuard, /TARGET_BRANCH="\$\(detect_branch\)"/);
    assert.match(devVersionBumpGuard, /if \[\[ "\$\{TARGET_BRANCH\}" != "dev" \]\]/);
    assert.match(devVersionBumpGuard, /FVPLUS_DEV_VERSION_BASE_REF/);
    assert.match(devVersionBumpGuard, /read_version_from_ref "\$\{CANDIDATE_REF\}"/);
    assert.match(devVersionBumpGuard, /git show "\$\{ref_name\}:folderview\.plus\.plg"/);
    assert.match(sharedLib, /FVPLUS_PACKAGE_SOURCE_ROOT=src\/folderview\.plus\//);
    assert.match(devVersionBumpGuard, /FVPLUS_PACKAGE_BUILD_PATHS/);
    assert.match(devVersionBumpGuard, /change package inputs must bump folderview\.plus\.plg version/);
    assert.match(devVersionBumpGuard, /bash scripts\/dev_finalize\.sh --message/);
    assert.match(devVersionBumpGuard, /bash pkg_build\.sh/);
    assert.match(prePushHook, /echo "\[pre-push\] Running dev version bump guard\.\.\."/);
    assert.match(prePushHook, /bash scripts\/dev_version_bump_guard\.sh/);
});

test('dev finalize script validates, packages, commits, and pushes dev safely', () => {
    assert.match(devFinalize, /--message TEXT/);
    assert.match(devFinalize, /--skip-build/);
    assert.match(devFinalize, /--no-push/);
    assert.match(devFinalize, /--full-local-checks/);
    assert.match(devFinalize, /--fast-dev-push/);
    assert.match(devFinalize, /bash scripts\/doctor\.sh/);
    assert.match(devFinalize, /bash scripts\/run_ci_suite\.sh --lane lint --lane tests/);
    assert.match(devFinalize, /--skip-build requires --full-local-checks/);
    assert.match(devFinalize, /dev_finalize\.sh default dev push: skipping doctor \+ shared lint\/tests; GitHub CI will validate/);
    assert.match(devFinalize, /--fast-dev-push is now the default and can be omitted/);
    assert.match(devFinalize, /--message is required unless --skip-build is used/);
    assert.match(devFinalize, /must run from branch 'dev'/);
    assert.match(devFinalize, /git diff --cached --name-only \|\| true/);
    assert.match(devFinalize, /git diff --name-only \|\| true/);
    assert.match(devFinalize, /git ls-files --others --exclude-standard/);
    assert.doesNotMatch(devFinalize, /--diff-filter=ACMR/);
    assert.match(devFinalize, /git ls-files --others --exclude-standard \|\| true/);
    assert.match(devFinalize, /Stage the intended source changes before running dev_finalize\.sh/);
    assert.match(devFinalize, /bash pkg_build\.sh/);
    assert.match(devFinalize, /bash pkg_build\.sh --branch "\$\{CURRENT_BRANCH\}"/);
    assert.match(devFinalize, /git add folderview\.plus\.plg folderview\.plus\.xml archive\//);
    assert.match(devFinalize, /git commit -m "\$\{COMMIT_MESSAGE\}"/);
    assert.match(devFinalize, /git push --no-verify -u origin dev/);
    assert.match(devFinalize, /git push -u origin dev/);
});

test('developer docs point dev packaging work to the staged dev finalize workflow', () => {
    assert.match(visualRuntimeContract, /git add <files>/);
    assert.match(visualRuntimeContract, /bash scripts\/dev_finalize\.sh --message "Describe the fix" --open-fixture/);
    assert.match(visualRuntimeContract, /bash scripts\/dev_finalize\.sh --message "Describe the fix"/);
});

test('browser smoke wrapper runs the deterministic local fixture suite', () => {
    assert.match(browserSmokeShell, /FVPLUS_BROWSER_SMOKE_BROWSERS/);
    assert.match(browserSmokeShell, /FVPLUS_BROWSER_SMOKE_COLOR_SCHEMES/);
    assert.match(browserSmokeShell, /FVPLUS_BROWSER_SMOKE_VIEWPORTS/);
    assert.match(browserSmokeShell, /FVPLUS_FIXTURE_BROWSER_ARTIFACT_DIR/);
    assert.match(browserSmokeShell, /no live Unraid target/);
    assert.match(browserSmokeShell, /bash scripts\/fixture_browser_tests\.sh/);
    assert.doesNotMatch(browserSmokeShell, /FVPLUS_BROWSER_SMOKE_URL/);
});

test('theme matrix wrapper runs local fixtures across themes and responsive viewports', () => {
    assert.match(themeMatrixSmokeShell, /FVPLUS_THEME_SMOKE_BROWSERS/);
    assert.match(themeMatrixSmokeShell, /FVPLUS_THEME_COLOR_SCHEMES/);
    assert.match(themeMatrixSmokeShell, /light,dark/);
    assert.match(themeMatrixSmokeShell, /FVPLUS_THEME_VIEWPORTS/);
    assert.match(themeMatrixSmokeShell, /1180x720,390x844/);
    assert.match(themeMatrixSmokeShell, /bash scripts\/fixture_browser_tests\.sh/);
    assert.doesNotMatch(themeMatrixSmokeShell, /FVPLUS_THEME_MATRIX_URLS/);
});

test('shared ci suite centralizes linting, tests, guards, docs metadata, and smoke flows', () => {
    assert.match(runCiSuite, /Usage: run_ci_suite\.sh/);
    assert.match(runCiSuite, /--release/);
    assert.match(runCiSuite, /--lane <name>/);
    assert.match(runCiSuite, /workflow-tests/);
    assert.match(runCiSuite, /workflow-guards/);
    assert.match(runCiSuite, /docs-guards/);
    assert.match(runCiSuite, /shellcheck -x --source-path=SCRIPTDIR/);
    assert.match(runCiSuite, /NODE_BIN="\$\(fvplus::resolve_platform_command node\)"/);
    assert.match(runCiSuite, /PHP_BIN="\$\(fvplus::resolve_platform_command php\)"/);
    assert.match(runCiSuite, /NPM_BIN="\$\(fvplus::resolve_platform_command npm\)"/);
    assert.match(runCiSuite, /NPX_BIN="\$\(fvplus::resolve_platform_command npx\)"/);
    assert.match(runCiSuite, /"\$\{NODE_BIN\}" --check/);
    assert.match(runCiSuite, /"\$\{PHP_BIN\}" -l/);
    assert.match(runCiSuite, /"\$\{NODE_BIN\}" "\$\(fvplus::path_for_command "\$\{NODE_BIN\}" "scripts\/js_unused_symbols_guard\.mjs"\)"/);
    assert.match(runCiSuite, /"\$\{PHP_BIN\}" "\$\(fvplus::path_for_command "\$\{PHP_BIN\}" "scripts\/php_unused_helpers_guard\.php"\)"/);
    assert.doesNotMatch(runCiSuite, /"\$\{NODE_BIN\}" --test tests\/mobile-touch-support\.test\.mjs tests\/mobile-regression-guard\.test\.mjs/);
    assert.match(runCiSuite, /"\$\{NODE_BIN\}" --test tests\/\*\.mjs/);
    assert.match(runCiSuite, /"\$\{NODE_BIN\}" --test tests\/versioning-guard\.test\.mjs tests\/support-policy-contract\.test\.mjs/);
    assert.match(runCiSuite, /bash scripts\/release_guard\.sh/);
    assert.match(runCiSuite, /bash scripts\/install_smoke\.sh/);
    assert.match(runCiSuite, /bash scripts\/main_branch_history_guard\.sh/);
    assert.match(runCiSuite, /bash scripts\/docs_metadata_guard\.sh/);
    assert.match(runCiSuite, /bash scripts\/release_notes_consistency_guard\.sh/);
    assert.match(runCiSuite, /bash scripts\/workflow_self_check\.sh/);
    assert.match(runCiSuite, /bash scripts\/actionlint_guard\.sh/);
    assert.match(runCiSuite, /bash scripts\/browser_smoke\.sh/);
    assert.match(runCiSuite, /bash scripts\/fixture_browser_tests\.sh/);
    assert.match(runCiSuite, /bash scripts\/theme_matrix_smoke\.sh/);
    assert.match(runCiSuite, /scripts\/test_runner_contract_guard\.mjs/);
    assert.match(runCiSuite, /"\$\{NPM_BIN\}" ci --ignore-scripts/);
    assert.match(runCiSuite, /FVPLUS_PLAYWRIGHT_SKIP_BROWSER_INSTALL_IF_CACHED/);
    assert.match(runCiSuite, /Matching Playwright browsers already cached/);
    assert.match(runCiSuite, /"\$\{NODE_BIN\}" != \*\.exe/);
    assert.match(runCiSuite, /run_playwright_install install-deps "\$\{browser_names\[@\]\}"/);
    assert.match(runCiSuite, /run_playwright_install install --with-deps "\$\{browser_names\[@\]\}"/);
    assert.match(runCiSuite, /FVPLUS_PLAYWRIGHT_INSTALL_ATTEMPTS:-2/);
    assert.match(runCiSuite, /FVPLUS_PLAYWRIGHT_INSTALL_TIMEOUT:-20m/);
    assert.match(runCiSuite, /timeout --kill-after=30s/);
    assert.match(runCiSuite, /Playwright installation attempt/);
    assert.match(runCiSuite, /FVPLUS_CI_TIMINGS_PATH/);
    assert.doesNotMatch(runCiSuite, /FVPLUS_UNRAID_MATRIX/);
    assert.doesNotMatch(runCiSuite, /FVPLUS_BROWSER_SMOKE_URL/);
    assert.doesNotMatch(runCiSuite, /FVPLUS_THEME_MATRIX_URLS/);
});

test('scheduled validation runs deterministic cross-browser fixtures without live Unraid configuration', () => {
    assert.match(scheduledValidationWorkflow, /schedule:/);
    assert.match(scheduledValidationWorkflow, /workflow_dispatch:/);
    assert.match(scheduledValidationWorkflow, /permissions:\s*\n\s*contents:\s*read/);
    assert.match(scheduledValidationWorkflow, /browser: \[chromium, firefox, webkit\]/);
    assert.match(scheduledValidationWorkflow, /bash scripts\/run_ci_suite\.sh --lane theme-matrix/);
    assert.doesNotMatch(scheduledValidationWorkflow, /issues:\s*write/);
    assert.doesNotMatch(scheduledValidationWorkflow, /FVPLUS_UNRAID_MATRIX/);
    assert.doesNotMatch(scheduledValidationWorkflow, /FVPLUS_BROWSER_SMOKE_URL/);
    assert.doesNotMatch(scheduledValidationWorkflow, /FVPLUS_THEME_MATRIX_URLS/);
    assert.doesNotMatch(scheduledValidationWorkflow, /live-unraid:/);
    assert.doesNotMatch(scheduledValidationWorkflow, /gh issue/);
});

test('scheduled dependency vulnerability scanning covers the generated SBOM', () => {
    assert.match(dependencyVulnerabilityScan, /schedule:/);
    assert.match(dependencyVulnerabilityScan, /workflow_dispatch:/);
    assert.match(dependencyVulnerabilityScan, /permissions:\s*\n\s*contents:\s*read/);
    assert.match(dependencyVulnerabilityScan, /google\/osv-scanner-action\/osv-scanner-action@[0-9a-f]{40}\s+# v2\.\d+\.\d+/);
    assert.match(dependencyVulnerabilityScan, /google\/osv-scanner-action\/osv-reporter-action@[0-9a-f]{40}\s+# v2\.\d+\.\d+/);
    assert.match(dependencyVulnerabilityScan, /--sbom=docs\/sbom\.cdx\.json/);
    assert.match(dependencyVulnerabilityScan, /github\/codeql-action\/upload-sarif@[0-9a-f]{40}\s+# v4/);
    assert.match(dependencyVulnerabilityScan, /--fail-on-vuln=true/);
    assert.match(dependencyVulnerabilityScan, /Enforce clean vulnerability scan/);
    assert.doesNotMatch(dependencyVulnerabilityScan, /secrets\.|live-unraid|FVPLUS_UNRAID/i);
});

test('validation workflows delegate to the shared ci suite with dev coverage, fast lanes, caches, and release smoke enforcement', () => {
    assert.match(ciWorkflow, /branches: \[main, dev\]/);
    assert.match(ciWorkflow, /node scripts\/classify_ci_changes\.mjs/);
    assert.doesNotMatch(ciWorkflow, /dorny\/paths-filter@|^  browser-smoke:/m);
    assert.match(ciWorkflow, /browser: \[chromium, firefox, webkit\]/);
    for (const lane of ['lint', 'tests', 'guards', 'workflow-tests', 'workflow-guards', 'docs-guards', 'fixture-browser', 'layout-checks', 'performance', 'theme-matrix']) {
        assert.ok(ciWorkflow.includes('--lane ' + lane), lane);
    }
    assert.match(ciWorkflow, /inputs\.profile == 'exhaustive'/);
    assert.match(ciWorkflow, /needs_performance/);
    assert.match(ciWorkflow, /release_validation\.mjs (?:write|reissue)/);
    assert.match(ciWorkflow, /dev-release-preview|ci-duration-report/);
    for (const name of ['lint-and-syntax', 'node-tests', 'fixture-browser', 'layout-checks', 'performance', 'theme-matrix']) {
        const block = ciWorkflow.match(new RegExp('^  ' + name + ':\\s*$([\\s\\S]*?)(?=^  [A-Za-z0-9_-]+:\\s*$|(?![\\s\\S]))', 'm'))?.[1];
        assert.match(block, /fetch-depth:\s*1/, name);
        assert.match(block, /timeout-minutes:\s*[1-9]/, name);
    }
    for (const name of ['guard-suite', 'release-preview']) {
        const block = ciWorkflow.match(new RegExp('^  ' + name + ':\\s*$([\\s\\S]*?)(?=^  [A-Za-z0-9_-]+:\\s*$|(?![\\s\\S]))', 'm'))?.[1];
        assert.match(block, /fetch-depth:\s*0/, name);
        assert.match(block, /filter: blob:none/, name);
    }
    assert.match(releasePrepare, /release_validation\.mjs qualify/);
    assert.doesNotMatch(releasePrepare + releaseOnMainWorkflow + backmergeWorkflow, /run_ci_suite\.sh --release/);
    assert.match(releaseOnMainWorkflow, /release_validation\.mjs wait/);
    assert.match(backmergeWorkflow, /sync_plan\.mjs/);
    assert.doesNotMatch(backmergeWorkflow, /git push|pull-requests:\s*write|--force/);
});

test('deterministic browser fixtures exercise shipped runtime modules without a live Unraid URL', () => {
    assert.match(fixtureBrowserShell, /NODE_BIN="\$\(fvplus::resolve_platform_command node\)"/);
    assert.match(fixtureBrowserShell, /"\$\{NODE_BIN\}" "\$\{FIXTURE_SCRIPT\}"/);
    assert.match(runtimeBrowserFixture, /FolderViewPlusDockerRuntimeActionBar/);
    assert.match(runtimeBrowserFixture, /FolderViewPlusDockerRuntimeReconcile/);
    assert.match(folderEditorBrowserFixture, /folderviewplus\.folder-editor\.js/);
    assert.match(importBrowserFixture, /folderviewplus\.import\.js/);
    assert.match(fixtureBrowserNode, /FolderViewPlusRuntimePrivacy/);
    assert.match(fixtureBrowserNode, /FolderViewPlusRequest\.postJson/);
    assert.match(fixtureBrowserNode, /Folder action sheet/);
    assert.match(fixtureBrowserNode, /Import selection/);
    assert.doesNotMatch(fixtureBrowserNode, /FVPLUS_BROWSER_SMOKE_URL/);
});

test('release-on-main validates remote raw publish artifacts before publishing releases', () => {
    assert.match(releaseOnMainWorkflow, /Detect release artifact changes/);
    assert.match(releaseOnMainWorkflow, /MANUAL_DISPATCH='.*workflow_dispatch.*'/);
    assert.match(releaseOnMainWorkflow, /should_publish/);
    assert.match(releaseOnMainWorkflow, /manual_dispatch=\$\{MANUAL_DISPATCH\}/);
    assert.match(releaseOnMainWorkflow, /if \[\[ "\$\{MANUAL_DISPATCH\}" == '1' \]\]; then/);
    assert.match(releaseOnMainWorkflow, /Skip release publish for non-release main pushes/);
    assert.match(releaseOnMainWorkflow, /Validate remote raw publish artifacts/);
    assert.match(releaseOnMainWorkflow, /FVPLUS_REMOTE_PUBLISH_ATTEMPTS:\s*'30'/);
    assert.match(releaseOnMainWorkflow, /FVPLUS_REMOTE_PUBLISH_DELAY_SEC:\s*'10'/);
    assert.match(releaseOnMainWorkflow, /bash scripts\/remote_publish_guard\.sh/);
});

test('release notes builder supports curated per-version override files', () => {
    assert.match(buildReleaseNotes, /OVERRIDE_FILE="docs\/releases\/\$\{VERSION\}\.md"/);
    assert.match(buildReleaseNotes, /\[\[ -f "\$\{OVERRIDE_FILE\}" \]\]/);
    assert.match(buildReleaseNotes, /Install URL:[\s\S]*### Changes[\s\S]*cat "\$\{OVERRIDE_FILE\}"/);
    assert.match(buildReleaseNotes, /cat "\$\{OVERRIDE_FILE\}"/);
});

test('release notes keep concise provenance without embedded commit history', () => {
    assert.match(buildReleaseNotes, /### Release provenance/);
    assert.match(buildReleaseNotes, /Full source comparison/);
    assert.doesNotMatch(buildReleaseNotes, /git log --no-merges/);
    assert.doesNotMatch(buildReleaseNotes, /### Included commit history/);
    assert.match(releaseNotesConsistencyGuard, /Generated release notes must not include commit history/);
});

test('release note parsers distinguish category headings from version headings', () => {
    for (const script of [ensureChanges, releaseGuard, buildReleaseNotes, releaseNotesConsistencyGuard]) {
        assert.match(script, /fvplus::read_plg_changes_block/);
    }
});

test('Settings asset baseline and guard share aggregation on synthetic metrics', () => {
    const { settingsRuntimePaths, measureSettingsRuntimeAssets } = settingsRuntimeAssets;
    const synthetic = Object.fromEntries(settingsRuntimePaths.map(asset => [asset, { bytes: 5, gzipBytes: 3 }]));
    assert.ok(settingsRuntimePaths.includes('scripts/folderviewplus.folder-groups-model.js'));
    assert.ok(settingsRuntimePaths.includes('scripts/folderviewplus.folder-groups.js'));
    assert.deepEqual(measureSettingsRuntimeAssets(synthetic), {
        bytes: 5 * settingsRuntimePaths.length, gzipBytes: 3 * settingsRuntimePaths.length, missing: []
    });
    delete synthetic[settingsRuntimePaths[0]];
    assert.deepEqual(measureSettingsRuntimeAssets(synthetic).missing, [settingsRuntimePaths[0]]);
    for (const script of [perfBudgetGuard, fs.readFileSync(path.join(repoRoot, 'scripts/perf_baseline_refresh.sh'), 'utf8')]) {
        assert.match(script, /settings-runtime-assets\.cjs/);
        assert.match(script, /measureSettingsRuntimeAssets\(metricsByPath\)/);
    }
});

test('release publishing serializes concurrent runs and enforces isolated validation', () => {
    assert.match(releaseOnMainWorkflow, /group:\s*folderview-plus-release/);
    assert.match(releaseOnMainWorkflow, /cancel-in-progress:\s*false/);
    assert.match(releaseOnMainWorkflow, /release_validation\.mjs wait/);
    assert.doesNotMatch(releaseOnMainWorkflow, /run_ci_suite|FVPLUS_UNRAID_MATRIX|FVPLUS_BROWSER_SMOKE_URL|FVPLUS_THEME_MATRIX_URLS/);
});

test('release preparation keeps an explicit guarded push option for operator use', () => {
    assert.match(releasePrepare, /PUSH_MAIN=0/);
    assert.match(releasePrepare, /--push-main/);
    assert.match(releasePrepare, /git push origin main/);
});

test('release-on-main is the single authoritative release workflow', () => {
    assert.equal(fs.existsSync(releaseMainWorkflowPath), false);
    assert.match(releaseOnMainWorkflow, /push:\s*\n\s*branches:\s*\n\s*-\s*main/);
    assert.match(releaseOnMainWorkflow, /workflow_dispatch:/);
    assert.match(releaseOnMainWorkflow, /Create or update GitHub release/);
    assert.match(releaseOnMainWorkflow, /bash scripts\/build_release_notes\.sh --version "\$\{VERSION\}" --output release_notes\.md/);
});

test('release-on-main workflow auto-publishes validated releases from current plg version', () => {
    const publisher = fs.readFileSync(path.join(repoRoot, 'scripts/publish_github_release.sh'), 'utf8');
    assert.match(releaseOnMainWorkflow, /name:\s*Release On Main/);
    assert.match(releaseOnMainWorkflow, /release_validation\.mjs wait/);
    assert.match(releaseOnMainWorkflow, /committed checksum is missing/);
    assert.doesNotMatch(releaseOnMainWorkflow, /Generated missing checksum|npm ci/);
    assert.match(releaseOnMainWorkflow, /bash scripts\/publish_github_release\.sh/);
    assert.match(publisher, /gh release create.*--draft.*--target "\$\{candidate\}"/);
    assert.match(publisher, /git rev-parse 'FETCH_HEAD\^\{commit\}'/);
    assert.match(publisher, /retry 'Verify uploaded release package'[\s\S]*retry 'Verify uploaded release checksum'[\s\S]*gh release edit.*--draft=false/);
    assert.doesNotMatch(publisher, /--clobber/);
});

test('back-merge workflow validates merged dev state before pushing', () => {
    assert.match(backmergeWorkflow, /workflows: \[Release On Main\]/);
    assert.match(backmergeWorkflow, /workflow_run\.conclusion == 'success'/);
    assert.match(backmergeWorkflow, /release_validation\.mjs wait/);
    assert.match(backmergeWorkflow, /sync_main_to_dev\.sh/);
    assert.match(backmergeWorkflow, /sync_plan\.mjs/);
    assert.match(backmergeWorkflow, /release_sync\.sh --push-dev/);
    assert.match(backmergeWorkflow, /synchronization-plan/);
    assert.doesNotMatch(backmergeWorkflow, /git push|pull-requests:\s*write|contents:\s*write|FVPLUS_BACKMERGE_TOKEN|npm ci|run_ci_suite/);
});

test('back-merge sync script preserves main ancestry while restoring dev release artifacts', () => {
    assert.match(syncMainToDev, /git merge --no-ff --no-commit -m "Sync main into dev" "\$\{MAIN_REF\}"/);
    assert.match(syncMainToDev, /PRE_MERGE_REF="\$\(git rev-parse HEAD\)"/);
    assert.match(syncMainToDev, /resolve_release_only_conflicts_from_ref/);
    assert.match(syncMainToDev, /changed_paths_since_ref/);
    assert.match(syncMainToDev, /git diff --name-only --find-renames "\$\{source_ref\}"/);
    assert.match(syncMainToDev, /reconcile_release_only_paths_from_ref "\$\{PRE_MERGE_REF\}" "\$\{MERGED_PATHS\[@\]\}"/);
    assert.match(syncMainToDev, /git commit --no-verify --allow-empty --no-edit/);
    assert.match(syncMainToDev, /git commit --no-verify --no-edit/);
    assert.match(syncMainToDev, /docs\/sbom\.cdx\.json/);
    assert.match(syncMainToDev, /docs\/releases\/\*\.md/);
    assert.match(syncMainToDev, /git restore --source="\$\{source_ref\}" --staged --worktree -- "\$\{restore_paths\[@\]\}"/);
    assert.match(syncMainToDev, /git rm -f --ignore-unmatch -- "\$\{remove_paths\[@\]\}"/);
    assert.doesNotMatch(syncMainToDev, /git cherry-pick -x/);
});

test('synchronization stops if an initial pinned branch moves', () => {
    const windows = process.platform === 'win32';
    const command = windows ? 'wsl.exe' : 'bash';
    const prefix = windows ? ['--exec', 'bash'] : [];
    const output = execFileSync(command, [...prefix, 'tests/fixtures/release-sync-moving-refs.sh'], {
        cwd: repoRoot,
        encoding: 'utf8',
        timeout: 30000
    });
    assert.match(output, /main moved during wait/);
    assert.match(output, /dev moved during wait/);
    assert.match(output, /main moved during nested fetch/);
    assert.match(output, /dev moved during nested fetch/);
});

test('install smoke supports configurable archive directory override', () => {
    assert.match(installSmoke, /source "\$\{ROOT_DIR\}\/scripts\/lib\.sh"/);
    assert.match(installSmoke, /VERSION="\$\(fvplus::read_plg_version "\$\{PLG_FILE\}"\)"/);
    assert.match(installSmoke, /fvplus::require_commands php node tar sed grep find/);
    assert.match(installSmoke, /ARCHIVE_DIR="\$\{FVPLUS_ARCHIVE_DIR:-\$\{ROOT_DIR\}\/archive\}"/);
    assert.match(installSmoke, /ARCHIVE_FILE="\$\{ARCHIVE_DIR\}\/folderview\.plus-\$\{VERSION\}\.txz"/);
    assert.match(installSmoke, /fvplus::verify_package_tree/);
    assert.match(installSmoke, /package\/install\/slack-desc/);
    assert.match(sharedLib, /fvplus::copy_indexed_package_source .*fvplus::should_package_file/);
    assert.match(installSmoke, /must contain exactly 11 folderview\.plus description lines/);
});

test('ensure changes entry seeds category-signaling release note text', () => {
    assert.match(ensureChanges, /source "\$\{ROOT_DIR\}\/scripts\/lib\.sh"/);
    assert.match(ensureChanges, /VERSION_OVERRIDE="\$\{FVPLUS_TARGET_RELEASE_VERSION:-\}"/);
    assert.match(ensureChanges, /VERSION="\$\{VERSION_OVERRIDE:-\$\(fvplus::read_plg_version "\$\{PLG_FILE\}"\)\}"/);
    assert.match(ensureChanges, /--check-only/);
    assert.match(ensureChanges, /--require-explicit/);
    assert.match(ensureChanges, /FVPLUS_TARGET_RELEASE_VERSION/);
    assert.match(ensureChanges, /FVPLUS_REQUIRE_EXPLICIT_RELEASE_NOTES/);
    assert.match(ensureChanges, /PRUNE_STALE_CHANGES="\$\{FVPLUS_PRUNE_STALE_CHANGES:-0\}"/);
    assert.match(ensureChanges, /docs\/releases\/\$\{VERSION\}\.md/);
    assert.match(ensureChanges, /guess_category_from_subject/);
    assert.match(ensureChanges, /is_subject_metadata_only/);
    assert.match(ensureChanges, /is_metadata_only_changes_line/);
    assert.match(ensureChanges, /block_is_metadata_only/);
    assert.match(ensureChanges, /duplicates the previous release notes block/);
    assert.match(ensureChanges, /Explicit release notes are required/);
    assert.match(ensureChanges, /head_manifest_version/);
    assert.match(ensureChanges, /prune_unreleased_retry_blocks/);
    assert.match(ensureChanges, /\[\[ "\$\{CHECK_ONLY\}" != "1" && "\$\{PRUNE_STALE_CHANGES\}" == "1" \]\]/);
    assert.match(ensureChanges, /Pruned .* unreleased local CHANGES block\(s\) newer than HEAD before inserting/);
    assert.match(ensureChanges, /git -C "\$\{ROOT_DIR\}" show HEAD:folderview\.plus\.plg/);
    assert.match(ensureChanges, /version_greater_than/);
    assert.match(ensureChanges, /remove_changes_block_for_version/);
    assert.match(ensureChanges, /resolve_changes_anchor_ref/);
    assert.match(ensureChanges, /collect_changed_files/);
    assert.match(ensureChanges, /classify_changed_path_subsystems/);
    assert.match(ensureChanges, /format_subsystem_note_line/);
    assert.match(ensureChanges, /build_diff_based_notes/);
    assert.match(ensureChanges, /git -C "\$\{ROOT_DIR\}" diff --name-only --relative "\$\{range\}" -- \./);
    assert.match(ensureChanges, /git -C "\$\{ROOT_DIR\}" diff --name-only --relative HEAD -- \./);
    assert.match(ensureChanges, /log --no-merges --format=%H -S "###\$\{previous_version\}" -- "\$\{PLG_FILE\}"/);
    assert.match(ensureChanges, /range="\$\{anchor_ref\}\.\.HEAD"/);
    assert.match(ensureChanges, /docker-runtime/);
    assert.match(ensureChanges, /folder-editor/);
    assert.match(ensureChanges, /settings-diagnostics/);
    assert.match(ensureChanges, /release-tooling/);
    assert.match(ensureChanges, /Docker runtime rows, folder state, and container interactions/);
    assert.match(ensureChanges, /Diagnostics surfaces, issue reports, and support bundle coverage/);
    assert.match(ensureChanges, /Release automation, CI smoke coverage, and packaging guards/);
    assert.match(ensureChanges, /AUTO_FALLBACK_NOTE='Maintenance: Release metadata and packaging sync\.'/);
    assert.doesNotMatch(ensureChanges, /Refined settings and on-screen update messaging for clarity and consistency/);
    assert.doesNotMatch(ensureChanges, /Improved backend release-note parsing and category detection for accurate summaries/);
});

test('release preparation uses dry-run version resolution and explicit notes before stable packaging', () => {
    assert.match(releasePrepare, /pkg_build\.sh --branch main --dry-run/);
    assert.match(releasePrepare, /FVPLUS_TARGET_RELEASE_VERSION="\$\{RELEASE_VERSION\}"/);
    assert.match(releasePrepare, /FVPLUS_REQUIRE_EXPLICIT_RELEASE_NOTES=1/);
    assert.match(releasePrepare, /ensure_plg_changes_entry\.sh --check-only --require-explicit --version "\$\{RELEASE_VERSION\}"/);
    assert.match(releasePrepare, /bash pkg_build\.sh --branch main --no-validate/);
    assert.match(releasePrepare, /release_validation\.mjs qualify/);
    assert.match(releasePrepare, /git commit -m "Stable release \$\{FINAL_VERSION\}"/);
    assert.match(releasePrepare, /git push origin main/);
});

test('simulate main release uses a temporary worktree and shared release preparation path', () => {
    assert.match(simulateMainRelease, /git -C "\$\{ROOT_DIR\}" worktree add --detach "\$\{WORKTREE_DIR\}" HEAD/);
    assert.match(simulateMainRelease, /git -C "\$\{ROOT_DIR\}" worktree remove --force "\$\{WORKTREE_DIR\}"/);
    assert.match(simulateMainRelease, /FVPLUS_EXPECT_PLUGIN_BRANCH=main[\s\S]*bash scripts\/release_prepare\.sh --notes-output/);
    assert.match(simulateMainRelease, /release-main-simulation-notes\.md/);
});

test('release workflows keep checksum assets and metadata changes', () => {
    assert.match(releaseOnMainWorkflow, /CHECKSUM="\$\{ARCHIVE\}\.sha256"/);
    assert.match(releaseOnMainWorkflow, /bash scripts\/publish_github_release\.sh "\$TAG" "\$ARCHIVE" "\$CHECKSUM" release_notes\.md/);
});

test('CI includes shellcheck linting for repository shell scripts', () => {
    assert.match(setupCiEnvAction, /Restore npm cache/);
    assert.match(setupCiEnvAction, /Restore Playwright browser cache/);
    assert.match(setupCiEnvAction, /package-lock\.json/);
    assert.match(setupCiEnvAction, /Install shellcheck/);
    assert.match(ciWorkflow, /bash scripts\/run_ci_suite\.sh --lane lint/);
    assert.match(runCiSuite, /shellcheck -x --source-path=SCRIPTDIR "\$\{file\}"/);
});

test('validation pins the qualified runner and isolates every Playwright cache restore', () => {
    for (const file of ['.github/workflows/ci.yml', '.github/workflows/scheduled-validation.yml']) {
        const workflow = fs.readFileSync(file, 'utf8');
        const runners = [...workflow.matchAll(/^\s+runs-on:\s*(.+)$/gm)].map(match => match[1].trim());
        assert.ok(runners.length > 0, file);
        assert.ok(runners.every(runner => runner === 'ubuntu-24.04'), file);
    }
    const browserCache = setupCiEnvAction.split('    - name: Restore Playwright browser cache')[1]
        .split('    - name: Select required Playwright engines')[0];
    const keys = browserCache.split(/\r?\n/).map(line => line.trim())
        .filter(line => line.startsWith('key:') || line.startsWith('${{ runner.os }}'));
    assert.equal(keys.length, 2);
    for (const key of keys) {
        for (const field of ['runner.os', 'env.ImageOS', 'runner.arch', 'inputs.browsers']) {
            assert.ok(key.includes('${{ ' + field + ' }}'), field);
        }
    }
});

test('shared script library and doctor preflight exist with required helpers', () => {
    assert.match(sharedLib, /fvplus::require_commands/);
    assert.match(sharedLib, /fvplus::read_plg_version/);
    assert.match(sharedLib, /fvplus::archive_file/);
    assert.match(doctorScript, /source "\$\{ROOT_DIR\}\/scripts\/lib\.sh"/);
    assert.match(doctorScript, /REQUIRED_COMMANDS=\(/);
    assert.match(doctorScript, /gh/);
    assert.match(doctorScript, /npm/);
    assert.match(doctorScript, /npx/);
    assert.match(doctorScript, /Tooling doctor passed/);
});

test('docs metadata guard keeps readme and packaged descriptions aligned', () => {
    assert.match(docsMetadataGuard, /Packaged README fallback text must match langs\/en\.json folderviewplus-desc/);
    assert.match(docsMetadataGuard, /README\.md is missing required current-state phrase/);
    assert.match(docsMetadataGuard, /docs\/current-state\.json/);
    assert.match(docsMetadataGuard, /visibleSavedIndicator/);
    assert.match(docsMetadataGuard, /performance profiles do not match the runtime resolver/);
    assert.match(docsMetadataGuard, /does not match the current branch model/);
    assert.match(docsMetadataGuard, /Docker runtime views do not match the action bar/);
    assert.match(docsMetadataGuard, /Docker privacy options do not match the runtime menu/);
    assert.match(docsMetadataGuard, /README\.md does not link the public guide/);
    assert.match(docsMetadataGuard, /must disclose that uninstall deletes the persistent plugin configuration root/);
    assert.match(docsMetadataGuard, /still uses retired current-state terminology/);
    assert.match(docsMetadataGuard, /folderview\.plus\.xml description is missing expected phrase/);
    assert.match(docsMetadataGuard, /Docs metadata guard passed/);
    assert.match(buildReleaseNotes, /Missing CHANGES block for version/);
    assert.match(buildReleaseNotes, /Install URL: \\`https:\/\/raw\.githubusercontent\.com\/alexphillips-dev\/FolderView-Plus\/\$\{INSTALL_BRANCH\}\/folderview\.plus\.plg\\`/);
    assert.match(buildReleaseNotes, /### Changes/);
    assert.match(releaseNotesConsistencyGuard, /Release notes consistency guard passed/);
    assert.match(releaseNotesConsistencyGuard, /docs', 'releases', `\$\{version\}\.md`/);
    assert.match(releaseNotesConsistencyGuard, /Generated release notes are missing the curated override body/);
    assert.match(releaseNotesConsistencyGuard, /mkdir -p "\$\{ROOT_DIR\}\/tmp"/);
    assert.match(releaseNotesConsistencyGuard, /TMP_DIR="\$\(mktemp -d "\$\{ROOT_DIR\}\/tmp\/release-notes-guard\.XXXXXX"\)"/);
    assert.match(releaseNotesConsistencyGuard, /build_release_notes\.sh --version/);
    assert.match(releaseNotesConsistencyGuard, /Release On Main workflow is not using scripts\/build_release_notes\.sh/);
    assert.match(workflowSelfCheck, /Workflow self-check passed/);
    assert.match(workflowSelfCheck, /repository-owned change classifier/);
    assert.match(workflowSelfCheck, /single push and manual release publisher/);
    assert.match(workflowSelfCheck, /pinned actionlint guard/);
    assert.match(workflowSelfCheck, /dev release preview artifact/);
    assert.match(workflowSelfCheck, /CI duration report artifact/);
});

test('standards guard scripts exist with expected core checks', () => {
    assert.match(apiContractGuard, /api_contract_guard\.mjs/);
    assert.match(legacySupportGuard, /Legacy support guard passed/);
    assert.match(legacySupportGuard, /folder\.view2/);
    assert.match(legacySupportGuard, /folder\.view3/);
    assert.match(i18nGuard, /i18n guard passed/);
    assert.match(i18nGuard, /Missing base locale file/);
    assert.match(langUsageGuard, /Language usage guard passed/);
    assert.match(langUsageGuard, /data-i18n/);
    assert.match(langUsageGuard, /i18nCallRegexes/);
    assert.match(langUsageGuard, /\$\\\.i18n/);
    assert.match(langUsageGuard, /jq\\\.i18n/);
    assert.match(langUsageGuard, /i18nWrapperRegex/);
    assert.match(langUsageGuard, /i18nLabel\|i18nText/);
    assert.match(themeScopeGuard, /Theme scope guard passed/);
    assert.match(themeScopeGuard, /#fv-settings-root/);
    assert.match(themeRuntimeGuard, /Theme runtime guard passed/);
    assert.match(themeRuntimeGuard, /docker inline status color painting/);
    assert.match(themeRuntimeGuard, /scripts loader path boundary check/);
    assert.match(eslintUnusedConfig, /no-unused-vars/);
    assert.match(eslintUnusedConfig, /'no-undef': 'error'/);
    assert.match(eslintUnusedConfig, /scripts\/docker\.js/);
    assert.match(eslintUnusedConfig, /scripts\/include/);
    assert.match(jsUnusedSymbolsGuard, /eslint@9/);
    assert.match(jsUnusedSymbolsGuard, /FVPLUS_JS_UNUSED_STRICT/);
    assert.match(jsUnusedSymbolsGuard, /JS unused-symbol guard passed/);
    assert.equal(jsUnusedSymbolsBaseline.version, 1);
    assert.equal(Array.isArray(jsUnusedSymbolsBaseline.findings), true);
    assert.match(phpUnusedHelpersGuard, /token_get_all/);
    assert.match(phpUnusedHelpersGuard, /FVPLUS_PHP_UNUSED_STRICT/);
    assert.match(phpUnusedHelpersGuard, /PHP unused-helper guard passed/);
    assert.equal(phpUnusedHelpersBaseline.version, 1);
    assert.equal(Array.isArray(phpUnusedHelpersBaseline.findings), true);
    assert.match(perfBudgetGuard, /Performance budget guard passed/);
    assert.match(perfBudgetGuard, /FVPLUS_MAX_FOLDERVIEWPLUS_JS_BYTES/);
    assert.match(perfBudgetGuard, /FVPLUS_PERF_BASELINE_FILE/);
    assert.match(perfBudgetGuard, /FVPLUS_MAX_BUDGET_GROWTH_PCT/);
    assert.match(perfBudgetGuard, /FVPLUS_REQUIRE_PERF_BASELINE/);
    assert.match(reproBuildGuard, /Deterministic build guard passed/);
    assert.match(reproBuildGuard, /FVPLUS_REPRO_VERSION_OVERRIDE/);
    assert.match(reproBuildGuard, /FVPLUS_REPRO_ALLOW_STALE_STABLE/);
    assert.match(reproBuildGuard, /repository archive differs from the reproducible build/);
    assert.match(mainBranchHistoryGuard, /Main branch history guard skipped/);
    assert.match(mainBranchHistoryGuard, /FVPLUS_MAIN_HISTORY_BASE_REF/);
    assert.match(mainBranchHistoryGuard, /@\{upstream\}\.\.HEAD/);
    assert.match(mainBranchHistoryGuard, /merge_commit_allowed/);
    assert.match(mainBranchHistoryGuard, /Merge\\ pull\\ request\\ #\[0-9\]\+/);
    assert.ok(mainBranchHistoryGuard.includes('^Stable\\ release\\ [0-9]{4}'));
    assert.match(mainBranchHistoryGuard, /git merge-base --is-ancestor "\$\{allowed_ref\}" "\$\{parent_commit\}"/);
    assert.match(mainBranchHistoryGuard, /main-branch merge commits must promote only dev history/);
    assert.match(mainBranchHistoryGuard, /Main branch history guard passed/);
    assert.equal(fs.existsSync(path.join(repoRoot, 'scripts/unraid_matrix_smoke.sh')), false);
    assert.equal(fs.existsSync(path.join(repoRoot, 'scripts/browser_smoke.mjs')), false);
    assert.equal(fs.existsSync(path.join(repoRoot, 'scripts/theme_matrix_smoke.mjs')), false);
    assert.match(docsMetadataGuard, /folderviewplus-desc/);
    assert.match(setupCiEnvAction, /Setup CI Environment/);
    assert.match(setupCiEnvAction, /actions\/setup-node@[0-9a-f]{40}\s+# v7/);
    assert.match(setupCiEnvAction, /actions\/cache@[0-9a-f]{40}\s+# v6/);
    assert.match(applyBranchProtection, /branches\/main\/protection/);
    assert.match(applyBranchProtection, /branches\/dev\/protection/);
    assert.match(applyBranchProtection, /Analyze \(JavaScript\)/);
    assert.match(applyBranchProtection, /"quality"/);
    assert.match(applyBranchProtection, /Applied branch protection for main and dev/);
});

test('performance baseline contract file exists and includes tracked asset metrics', () => {
    assert.equal(typeof perfBaseline, 'object');
    assert.equal(perfBaseline.version, 1);
    assert.equal(typeof perfBaseline.assets, 'object');
    assert.equal(typeof perfBaseline.totals, 'object');
    for (const key of [
        'scripts/folderviewplus.js',
        'styles/folderviewplus.css',
        'scripts/docker.js',
        'scripts/vm.js',
        'scripts/folder.js'
    ]) {
        assert.equal(typeof perfBaseline.assets[key], 'object');
        assert.equal(typeof perfBaseline.assets[key].bytes, 'number');
        assert.equal(typeof perfBaseline.assets[key].gzipBytes, 'number');
    }
});
