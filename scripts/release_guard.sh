#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/lib.sh
source "${ROOT_DIR}/scripts/lib.sh"
# shellcheck source=scripts/release_note_categories.sh
source "${ROOT_DIR}/scripts/release_note_categories.sh"
PLG_FILE="${FVPLUS_PLG_FILE:-${ROOT_DIR}/folderview.plus.plg}"
CA_TEMPLATE_FILE="${FVPLUS_CA_TEMPLATE_FILE:-${ROOT_DIR}/folderview.plus.xml}"
PLUGIN_SRC_DIR="${ROOT_DIR}/src/folderview.plus/usr/local/emhttp/plugins/folderview.plus"
SERVER_DIR="${PLUGIN_SRC_DIR}/server"
ICON_ASSET_PACK_GUARD="${ROOT_DIR}/scripts/icon_asset_pack_guard.sh"
ARCHIVE_DIR="${FVPLUS_ARCHIVE_DIR:-${ROOT_DIR}/archive}"
MAX_ARCHIVE_BYTES="${FVPLUS_MAX_ARCHIVE_BYTES:-52428800}" # 50 MiB default ceiling
MAX_ARCHIVE_FILE_COUNT="${FVPLUS_MAX_ARCHIVE_FILE_COUNT:-10000}"
NODE_BIN="$(fvplus::resolve_platform_command node)"

if [[ ! -f "${PLG_FILE}" ]]; then
  echo "ERROR: Missing plugin manifest: ${PLG_FILE}" >&2
  exit 1
fi

VERSION="$(sed -n 's/^<!ENTITY version "\([^"]*\)".*/\1/p' "${PLG_FILE}" | head -n 1 || true)"
MD5_ENTITY="$(sed -n 's/^<!ENTITY md5 "\([^"]*\)".*/\1/p' "${PLG_FILE}" | head -n 1 || true)"
SHA256_ENTITY="$(sed -n 's/^<!ENTITY sha256 "\([^"]*\)".*/\1/p' "${PLG_FILE}" | head -n 1 || true)"
ICON_PACK_URL_ENTITY="$(sed -n 's/^<!ENTITY iconPackURL "\([^"]*\)".*/\1/p' "${PLG_FILE}" | head -n 1 || true)"

if [[ -z "${VERSION}" ]]; then
  echo "ERROR: Could not parse version entity from folderview.plus.plg" >&2
  exit 1
fi

if [[ -z "${MD5_ENTITY}" ]]; then
  echo "ERROR: Could not parse md5 entity from folderview.plus.plg" >&2
  exit 1
fi
if [[ ! "${SHA256_ENTITY}" =~ ^[a-f0-9]{64}$ ]]; then
  echo "ERROR: Could not parse a valid sha256 entity from folderview.plus.plg" >&2
  exit 1
fi
if [[ ! -x "${ICON_ASSET_PACK_GUARD}" && ! -f "${ICON_ASSET_PACK_GUARD}" ]]; then
  echo "ERROR: Missing icon asset-pack guard: ${ICON_ASSET_PACK_GUARD}" >&2
  exit 1
fi
if [[ "${FVPLUS_ICON_ASSET_PACK_GUARDED:-0}" != "1" ]]; then
  bash "${ICON_ASSET_PACK_GUARD}"
fi

PLUGIN_TAG_COMPACT="$(
  perl -0777 -ne '
    if (/<PLUGIN\b[^>]*>/s) {
      my $tag = $&;
      $tag =~ s/\s+/ /g;
      print $tag;
    }
  ' "${PLG_FILE}"
)"
if [[ -z "${PLUGIN_TAG_COMPACT}" ]]; then
  echo "ERROR: Could not locate <PLUGIN> tag in ${PLG_FILE}" >&2
  exit 1
fi
if [[ "${PLUGIN_TAG_COMPACT}" != *'name="&name;"'* ]] || [[ "${PLUGIN_TAG_COMPACT}" != *'author="&author;"'* ]] || [[ "${PLUGIN_TAG_COMPACT}" != *'version="&version;"'* ]] || [[ "${PLUGIN_TAG_COMPACT}" != *'launch="&launch;"'* ]] || [[ "${PLUGIN_TAG_COMPACT}" != *'pluginURL="&pluginURL;"'* ]]; then
  echo "ERROR: <PLUGIN> tag must remain in canonical entity form for Unraid plugin-check compatibility. tag=${PLUGIN_TAG_COMPACT}" >&2
  exit 1
fi

if ! [[ "${VERSION}" =~ ^[0-9]{4}\.[0-9]{2}\.[0-9]{2}(\.[0-9]{2,})$ ]]; then
  echo "ERROR: Version has unexpected format: ${VERSION}" >&2
  exit 1
fi

if [[ "${VERSION}" =~ ^([0-9]{4}\.[0-9]{2}\.[0-9]{2})(\.[0-9]{2,})$ ]]; then
  VERSION_DATE="${BASH_REMATCH[1]}"
  TODAY_DATE="$(date -u +"%Y.%m.%d")"
  if [[ "${VERSION_DATE}" > "${TODAY_DATE}" ]]; then
    echo "ERROR: Version date (${VERSION_DATE}) is in the future (today: ${TODAY_DATE})." >&2
    exit 1
  fi
fi

EXPECTED_PLUGIN_BRANCH="${FVPLUS_EXPECT_PLUGIN_BRANCH:-}"
if [[ -z "${EXPECTED_PLUGIN_BRANCH}" ]]; then
  if [[ "${GITHUB_BASE_REF:-}" =~ ^(main|dev)$ ]]; then
    EXPECTED_PLUGIN_BRANCH="${GITHUB_BASE_REF}"
  elif [[ -n "${GITHUB_REF_NAME:-}" ]]; then
    EXPECTED_PLUGIN_BRANCH="${GITHUB_REF_NAME#refs/heads/}"
  elif command -v git >/dev/null 2>&1 && git -C "${ROOT_DIR}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    EXPECTED_PLUGIN_BRANCH="$(git -C "${ROOT_DIR}" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
  fi
fi
if [[ ! -f "${CA_TEMPLATE_FILE}" ]]; then
  echo "ERROR: Missing CA template file: ${CA_TEMPLATE_FILE}" >&2
  exit 1
fi

CA_TEMPLATE_DATE="$(sed -n 's|.*<Date>\([^<]*\)</Date>.*|\1|p' "${CA_TEMPLATE_FILE}" | head -n 1 || true)"
if [[ -z "${CA_TEMPLATE_DATE}" ]]; then
  echo "ERROR: Could not parse <Date> from ${CA_TEMPLATE_FILE}" >&2
  exit 1
fi

EXPECTED_CA_TEMPLATE_DATE="${VERSION_DATE//./-}"
if [[ "${CA_TEMPLATE_DATE}" != "${EXPECTED_CA_TEMPLATE_DATE}" ]]; then
  echo "ERROR: CA template <Date> mismatch. expected=${EXPECTED_CA_TEMPLATE_DATE}, found=${CA_TEMPLATE_DATE}" >&2
  exit 1
fi
if [[ "${EXPECTED_PLUGIN_BRANCH}" =~ ^(main|dev)$ ]]; then
  PLUGIN_URL_ENTITY="$(sed -n 's/^<!ENTITY pluginURL "\([^"]*\)".*/\1/p' "${PLG_FILE}" | head -n 1 || true)"
  if [[ -z "${PLUGIN_URL_ENTITY}" ]]; then
    echo "ERROR: Could not parse pluginURL entity from folderview.plus.plg" >&2
    exit 1
  fi
  EXPECTED_PLUGIN_URL="https://raw.githubusercontent.com/&github;/${EXPECTED_PLUGIN_BRANCH}/folderview.plus.plg"
  if [[ "${PLUGIN_URL_ENTITY}" != "${EXPECTED_PLUGIN_URL}" ]]; then
    echo "ERROR: pluginURL branch mismatch. expected=${EXPECTED_PLUGIN_URL}, found=${PLUGIN_URL_ENTITY}" >&2
    exit 1
  fi

  ARCHIVE_URL_TEMPLATE="$(sed -n 's|.*<URL>\(https://raw.githubusercontent.com/&github;/[^<]*/archive/&name;-&version;.txz\)</URL>.*|\1|p' "${PLG_FILE}" | head -n 1 || true)"
  if [[ -z "${ARCHIVE_URL_TEMPLATE}" ]]; then
    echo "ERROR: Could not parse archive URL template from folderview.plus.plg" >&2
    exit 1
  fi
  EXPECTED_ARCHIVE_URL="https://raw.githubusercontent.com/&github;/${EXPECTED_PLUGIN_BRANCH}/archive/&name;-&version;.txz"
  if [[ "${ARCHIVE_URL_TEMPLATE}" != "${EXPECTED_ARCHIVE_URL}" ]]; then
    echo "ERROR: archive URL branch mismatch. expected=${EXPECTED_ARCHIVE_URL}, found=${ARCHIVE_URL_TEMPLATE}" >&2
    exit 1
  fi
  EXPECTED_ICON_PACK_URL="https://raw.githubusercontent.com/&github;/${EXPECTED_PLUGIN_BRANCH}/asset-packs/folderview.plus-icons-&iconPackVersion;.txz"
  if [[ "${ICON_PACK_URL_ENTITY}" != "${EXPECTED_ICON_PACK_URL}" ]]; then
    echo "ERROR: icon asset-pack URL branch mismatch. expected=${EXPECTED_ICON_PACK_URL}, found=${ICON_PACK_URL_ENTITY}" >&2
    exit 1
  fi
fi

fvplus::validate_plg_xml "${PLG_FILE}"

ARCHIVE_FILE="${ARCHIVE_DIR}/folderview.plus-${VERSION}.txz"
if [[ ! -f "${ARCHIVE_FILE}" ]]; then
  echo "ERROR: Missing archive package for current version: ${ARCHIVE_FILE}" >&2
  exit 1
fi

ARCHIVE_SIZE_BYTES="$(wc -c < "${ARCHIVE_FILE}" | tr -d '[:space:]')"
if [[ -z "${ARCHIVE_SIZE_BYTES}" || "${ARCHIVE_SIZE_BYTES}" -gt "${MAX_ARCHIVE_BYTES}" ]]; then
  echo "ERROR: Archive exceeds size budget (${ARCHIVE_SIZE_BYTES:-unknown} bytes > ${MAX_ARCHIVE_BYTES} bytes)." >&2
  exit 1
fi

SOURCE_SETTINGS_JS="${PLUGIN_SRC_DIR}/scripts/folderviewplus.js"
SOURCE_SETTINGS_CSS="${PLUGIN_SRC_DIR}/styles/folderviewplus.css"
SOURCE_SETTINGS_PAGE="${PLUGIN_SRC_DIR}/FolderViewPlus.page"

ARCHIVE_LIST="$(tar -tf "${ARCHIVE_FILE}")"
while IFS= read -r archive_page; do
  [[ "${archive_page}" == *.page ]] || continue
  tar -xOf "${ARCHIVE_FILE}" "${archive_page}" | \
    "${NODE_BIN}" "$(fvplus::path_for_command "${NODE_BIN}" "${ROOT_DIR}/scripts/package_page_format.mjs")" \
      --check-stdin "${archive_page}"
done <<< "${ARCHIVE_LIST}"
ARCHIVE_LIST_NORMALIZED="$(printf '%s\n' "${ARCHIVE_LIST}" | sed 's#^\./##')"
ARCHIVE_FILES_ONLY="$(printf '%s\n' "${ARCHIVE_LIST_NORMALIZED}" | grep -Ev '/$' || true)"
if grep -q '^usr/local/emhttp/plugins/folderview.plus/images/third-party-icons/' <<< "${ARCHIVE_LIST_NORMALIZED}"; then
  echo "ERROR: Core plugin archive still embeds the versioned third-party icon library." >&2
  exit 1
fi

ARCHIVE_FILE_COUNT="$(printf '%s\n' "${ARCHIVE_FILES_ONLY}" | sed '/^$/d' | wc -l | tr -d '[:space:]')"
if [[ -z "${ARCHIVE_FILE_COUNT}" || "${ARCHIVE_FILE_COUNT}" -gt "${MAX_ARCHIVE_FILE_COUNT}" ]]; then
  echo "ERROR: Archive file count exceeds budget (${ARCHIVE_FILE_COUNT:-unknown} > ${MAX_ARCHIVE_FILE_COUNT})." >&2
  exit 1
fi

if grep -q '^./local/' <<< "${ARCHIVE_LIST}"; then
  echo "ERROR: Archive contains invalid top-level './local/' paths. Must install under './usr/local/'." >&2
  exit 1
fi

DANGEROUS_ARCHIVE_EXTENSIONS='exe|dll|bat|cmd|com|msi|scr|ps1|jar|apk|deb|rpm|dmg|pkg|appimage|iso'
DANGEROUS_ARCHIVE_FILES="$(printf '%s\n' "${ARCHIVE_FILES_ONLY}" | grep -Ei "\.(${DANGEROUS_ARCHIVE_EXTENSIONS})$" || true)"
if [[ -n "${DANGEROUS_ARCHIVE_FILES}" ]]; then
  echo "ERROR: Archive contains blocked executable/binary artifacts:" >&2
  echo "${DANGEROUS_ARCHIVE_FILES}" >&2
  exit 1
fi

ALLOWED_ARCHIVE_EXTENSIONS='page|php|js|css|png|jpg|jpeg|gif|webp|svg|bmp|ico|avif|json|md|txt|woff|woff2|ttf|eot|otf|map'
UNEXPECTED_ARCHIVE_FILES="$(
  printf '%s\n' "${ARCHIVE_FILES_ONLY}" \
    | grep -Evi "\.(${ALLOWED_ARCHIVE_EXTENSIONS})$" \
    | grep -Fvx 'install/slack-desc' \
    | grep -Fvx 'usr/local/emhttp/plugins/folderview.plus/scripts/archive_preflight.sh' \
    | grep -Fvx 'usr/local/emhttp/plugins/folderview.plus/scripts/complete_native_registration.sh' \
    | grep -Fvx 'usr/local/emhttp/plugins/folderview.plus/scripts/install_icon_asset_pack.sh' \
    | grep -Fvx 'usr/local/emhttp/plugins/folderview.plus/scripts/install_report.sh' \
    || true
)"
if [[ -n "${UNEXPECTED_ARCHIVE_FILES}" ]]; then
  echo "ERROR: Archive contains files with unexpected extensions:" >&2
  echo "${UNEXPECTED_ARCHIVE_FILES}" >&2
  exit 1
fi

VERIFY_DIR="$(mktemp -d "${ROOT_DIR}/.tmp-release-guard.XXXXXX")"
trap 'rm -rf -- "${VERIFY_DIR}"' EXIT
fvplus::verify_package_tree "${ROOT_DIR}" "${ARCHIVE_FILE}" "${PLG_FILE}" "${VERIFY_DIR}"

ARCHIVE_BUILD_METADATA_PATH="./usr/local/emhttp/plugins/folderview.plus/build-metadata.json"
BUILD_METADATA_JSON="$(tar -xOf "${ARCHIVE_FILE}" "${ARCHIVE_BUILD_METADATA_PATH}")"
"${NODE_BIN}" - "${BUILD_METADATA_JSON}" "${VERSION}" "${EXPECTED_PLUGIN_BRANCH}" <<'NODE'
const metadata = JSON.parse(process.argv[2] || '{}');
const version = String(process.argv[3] || '');
const branch = String(process.argv[4] || '');
const expectedArchiveUrl = `https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/${branch}/archive/folderview.plus-${version}.txz`;
const fail = (message) => {
  console.error(`ERROR: Packaged build metadata ${message}`);
  process.exit(1);
};
if (metadata.packageVersion !== version) fail('version does not match the manifest.');
if (metadata.sourceBranch !== branch) fail('branch does not match the release channel.');
if (metadata.archiveUrl !== expectedArchiveUrl) fail('archive URL does not match version and channel.');
if (!/^[a-f0-9]{64}$/.test(String(metadata.sourceContentSha256 || ''))) fail('source content digest is invalid.');
if (metadata.sourceSnapshotMode !== 'content' || metadata.sourceCommitExact !== false) {
  fail('must use the reproducible content-addressed snapshot contract.');
}
for (const field of ['sourceCommitSha', 'headCommitSha', 'sourceTreeSha']) {
  if (String(metadata[field] || '') !== '') fail(`${field} must remain empty to avoid self-referential archives.`);
}
NODE

TMP_ARCHIVE_RUNTIME_INTEGRITY="${VERIFY_DIR}/package/usr/local/emhttp/plugins/folderview.plus/runtime-integrity.json"
NODE_RUNTIME_INTEGRITY_PATH="$(fvplus::path_for_command "${NODE_BIN}" "${TMP_ARCHIVE_RUNTIME_INTEGRITY}")"
"${NODE_BIN}" - "${NODE_RUNTIME_INTEGRITY_PATH}" <<'NODE'
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const fail = (message) => {
  console.error(`ERROR: Packaged runtime integrity manifest ${message}`);
  process.exit(1);
};
if (manifest.schemaVersion !== 1 || manifest.algorithm !== 'sha256') fail('has an invalid schema or algorithm.');
if (!Array.isArray(manifest.files) || manifest.files.length < 100 || manifest.files.length > 1000) {
  fail('has an implausible file inventory.');
}
const paths = new Set();
for (const entry of manifest.files) {
  if (!entry || typeof entry.path !== 'string' || !/^[^/].+/.test(entry.path) || entry.path.includes('..')) {
    fail('contains an invalid relative path.');
  }
  if (!/^[a-f0-9]{64}$/.test(String(entry.sha256 || '')) || !Number.isInteger(entry.size) || entry.size < 0) {
    fail(`contains invalid metadata for ${entry.path || 'unknown'}.`);
  }
  if (entry.mode !== '0755' || paths.has(entry.path)) fail(`contains a duplicate or invalid mode for ${entry.path}.`);
  paths.add(entry.path);
}
for (const required of [
  'server/lib.php',
  'server/lib.security.php',
  'server/security.php',
  'scripts/folderviewplus.request.js'
]) {
  if (!paths.has(required)) fail(`does not cover ${required}.`);
}
NODE

if ! grep -Fq 'class="fv-advanced-tabs"' "${SOURCE_SETTINGS_JS}"; then
  echo "ERROR: Source folderviewplus.js is missing Advanced tab navigation." >&2
  exit 1
fi
if ! grep -Fq "node.classList.toggle('fv-section-hidden', !visible)" "${SOURCE_SETTINGS_JS}"; then
  echo "ERROR: Source folderviewplus.js is missing tab-based section visibility." >&2
  exit 1
fi
if grep -Eq 'fv-advanced-compact|fv-section-toggle|fv-section-content-hidden|click\.fvsectionheader' "${SOURCE_SETTINGS_JS}"; then
  echo "ERROR: Source folderviewplus.js still includes retired Advanced collapse controls." >&2
  exit 1
fi
if ! grep -q 'window.FolderViewPlusDirtyTracker' "${SOURCE_SETTINGS_JS}"; then
  echo "ERROR: Source folderviewplus.js is missing dirty-tracker module integration." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.dirty\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.dirty.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.runtime-parity\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.runtime-parity.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.settings-sections\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.settings-sections.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.setup-assistant\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.setup-assistant.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.starter-templates\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.starter-templates.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.support-bundle-preview\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.support-bundle-preview.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.support-bundle-telemetry\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.support-bundle-telemetry.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.diagnostics-view-model\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.diagnostics-view-model.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.diagnostics-view\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.diagnostics-view.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.activity-diagnostics\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.activity-diagnostics.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.settings-tree\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.settings-tree.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.tree-integrity\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.tree-integrity.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.mobile-reorder\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.mobile-reorder.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.folder-editor\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.folder-editor.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.bulk-assignment\.shared\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.bulk-assignment.shared.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.bulk-assignment\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.bulk-assignment.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.runtime-actions\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.runtime-actions.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.wizard\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.wizard.js include." >&2
  exit 1
fi
if ! grep -q 'folderviewplus\.import\.js' "${SOURCE_SETTINGS_PAGE}"; then
  echo "ERROR: Source FolderViewPlus.page is missing folderviewplus.import.js include." >&2
  exit 1
fi
bash "${ROOT_DIR}/scripts/include_order_guard.sh"
bash "${ROOT_DIR}/scripts/theme_runtime_guard.sh"
if ! grep -q '@media (max-width: 760px)' "${SOURCE_SETTINGS_CSS}"; then
  echo "ERROR: Source folderviewplus.css is missing mobile settings breakpoint rules." >&2
  exit 1
fi
if grep -Eq '\.fv-section-toggle|\.fv-advanced-compact|\.fv-section-content-hidden' "${SOURCE_SETTINGS_CSS}"; then
  echo "ERROR: Source folderviewplus.css still includes retired Advanced collapse styles." >&2
  exit 1
fi

if ! grep -Eq "define\('FV3_DEBUG_MODE', false\)" "${SERVER_DIR}/lib.php"; then
  echo "ERROR: FV3_DEBUG_MODE must be false for release builds." >&2
  exit 1
fi
if grep -Eq "define\('FV3_DEBUG_MODE', true\)" "${SERVER_DIR}/lib.php"; then
  echo "ERROR: FV3_DEBUG_MODE is enabled in lib.php." >&2
  exit 1
fi
if grep -Eq 'const FOLDER_VIEW_DEBUG_MODE = true;' "${PLUGIN_SRC_DIR}/scripts/docker.js"; then
  echo "ERROR: FOLDER_VIEW_DEBUG_MODE is enabled in docker.js." >&2
  exit 1
fi
if grep -Eq 'const VM_DEBUG_MODE = true;' "${PLUGIN_SRC_DIR}/scripts/vm.js"; then
  echo "ERROR: VM_DEBUG_MODE is enabled in vm.js." >&2
  exit 1
fi
if grep -Eq 'const DASHBOARD_DEBUG_MODE = true;' "${PLUGIN_SRC_DIR}/scripts/dashboard.js"; then
  echo "ERROR: DASHBOARD_DEBUG_MODE is enabled in dashboard.js." >&2
  exit 1
fi

if command -v rg >/dev/null 2>&1; then
  TARGET_BLANK_LINES="$(rg -n 'target=\"_blank\"' "${PLUGIN_SRC_DIR}" -g '*.js' -g '*.page' || true)"
else
  TARGET_BLANK_LINES="$(grep -RIn --include='*.js' --include='*.page' 'target="_blank"' "${PLUGIN_SRC_DIR}" || true)"
fi
if [[ -n "${TARGET_BLANK_LINES}" ]]; then
  TARGET_BLANK_MISSING_REL="$(printf '%s\n' "${TARGET_BLANK_LINES}" | grep -Ev 'rel=\"noopener noreferrer\"' || true)"
  if [[ -n "${TARGET_BLANK_MISSING_REL}" ]]; then
    echo "ERROR: Found target=\"_blank\" without rel=\"noopener noreferrer\":" >&2
    echo "${TARGET_BLANK_MISSING_REL}" >&2
    exit 1
  fi
fi

if command -v rg >/dev/null 2>&1; then
  WINDOW_OPEN_BLANK_LINES="$(rg -n "window\\.open\\([^\\n]*['\"]_blank['\"]" "${PLUGIN_SRC_DIR}" -g '*.js' || true)"
else
  WINDOW_OPEN_BLANK_LINES="$(grep -RInE --include='*.js' "window\\.open\\([^)]*['_\"]_blank['_\"]" "${PLUGIN_SRC_DIR}" || true)"
fi
if [[ -n "${WINDOW_OPEN_BLANK_LINES}" ]]; then
  WINDOW_OPEN_MISSING_NOOPENER="$(printf '%s\n' "${WINDOW_OPEN_BLANK_LINES}" | grep -Evi 'noopener' || true)"
  if [[ -n "${WINDOW_OPEN_MISSING_NOOPENER}" ]]; then
    echo "ERROR: Found window.open(..., '_blank', ...) calls without noopener:" >&2
    echo "${WINDOW_OPEN_MISSING_NOOPENER}" >&2
    exit 1
  fi
fi

if [[ ! -f "${SERVER_DIR}/update_notes.php" ]]; then
  echo "ERROR: Missing update_notes.php endpoint." >&2
  exit 1
fi
if ! grep -q 'readCurrentVersionChangeSummary' "${SERVER_DIR}/update_notes.php"; then
  echo "ERROR: update_notes.php must use readCurrentVersionChangeSummary()." >&2
  exit 1
fi
if ! grep -q "'lines' =>" "${SERVER_DIR}/update_notes.php"; then
  echo "ERROR: update_notes.php must return lines payload." >&2
  exit 1
fi
if ! grep -q "'category' =>" "${SERVER_DIR}/update_notes.php"; then
  echo "ERROR: update_notes.php must return category payload." >&2
  exit 1
fi
if ! grep -q "'headline' =>" "${SERVER_DIR}/update_notes.php"; then
  echo "ERROR: update_notes.php must return headline payload." >&2
  exit 1
fi
RELEASE_NOTES_LIB="${SERVER_DIR}/lib.release-notes.php"
if [[ ! -f "${RELEASE_NOTES_LIB}" ]]; then
  echo "ERROR: Missing lib.release-notes.php module." >&2
  exit 1
fi
if ! grep -q 'function classifyChangesCategory' "${RELEASE_NOTES_LIB}"; then
  echo "ERROR: lib.release-notes.php must define classifyChangesCategory()." >&2
  exit 1
fi
if ! grep -q 'function readCurrentVersionChangeSummary' "${RELEASE_NOTES_LIB}"; then
  echo "ERROR: lib.release-notes.php must define readCurrentVersionChangeSummary()." >&2
  exit 1
fi
current_version_notes_pattern="readChangesSummaryForVersion\\(readInstalledVersion\\(\\),[[:space:]]*\\\$maxLines,[[:space:]]*false\\)"
if ! grep -Eq "${current_version_notes_pattern}" "${RELEASE_NOTES_LIB}"; then
  echo "ERROR: readCurrentVersionChangeSummary() must disable fallback so \"What Changed\" only shows current-version notes." >&2
  exit 1
fi

if [[ ! -d "${SERVER_DIR}" ]]; then
  echo "ERROR: Missing server directory: ${SERVER_DIR}" >&2
  exit 1
fi

API_CONTRACT_NODE_BIN="$(fvplus::resolve_platform_command node)"
API_CONTRACT_GUARD_PATH="$(fvplus::path_for_command "${API_CONTRACT_NODE_BIN}" "${ROOT_DIR}/scripts/api_contract_guard.mjs")"
API_CONTRACT_SERVER_PATH="$(fvplus::path_for_command "${API_CONTRACT_NODE_BIN}" "${SERVER_DIR}")"
"${API_CONTRACT_NODE_BIN}" "${API_CONTRACT_GUARD_PATH}" --server-dir "${API_CONTRACT_SERVER_PATH}"

if ! grep -q "###${VERSION}" "${PLG_FILE}"; then
  echo "ERROR: CHANGES section does not contain an entry for ${VERSION}" >&2
  exit 1
fi

CURRENT_CHANGES_BLOCK="$(fvplus::read_plg_changes_block "${PLG_FILE}" "${VERSION}")"

CURRENT_CHANGES_LINES="$(printf '%s\n' "${CURRENT_CHANGES_BLOCK}" | sed '/^[[:space:]]*$/d')"
if [[ -z "${CURRENT_CHANGES_LINES}" ]]; then
  echo "ERROR: CHANGES entry for ${VERSION} is empty." >&2
  exit 1
fi

if grep -Eiq 'Action required: replace these placeholder notes' <<< "${CURRENT_CHANGES_LINES}"; then
  echo "ERROR: CHANGES entry for ${VERSION} still contains placeholder notes from ensure_plg_changes_entry.sh." >&2
  exit 1
fi

is_metadata_only_changes_line() {
  local line="${1:-}"
  local lowered
  lowered="$(printf '%s' "${line}" | tr '[:upper:]' '[:lower:]')"
  [[ "${lowered}" == *"maintenance: release metadata and packaging sync"* ]] && return 0
  [[ "${lowered}" == *"maintenance: automated release metadata update"* ]] && return 0
  return 1
}

normalize_changes_lines() {
  sed -E 's/^[[:space:]]*-[[:space:]]*//;s/[[:space:]]+$//' | sed '/^[[:space:]]*$/d'
}

fvplus::validate_release_note_categories "${VERSION}" "${CURRENT_CHANGES_LINES}"

METADATA_DRIFT_LINES=""
while IFS= read -r raw_line; do
  [[ -z "${raw_line}" ]] && continue
  if is_metadata_only_changes_line "${raw_line}"; then
    METADATA_DRIFT_LINES+="${raw_line}"$'\n'
  fi
done <<< "${CURRENT_CHANGES_LINES}"

if [[ -n "${METADATA_DRIFT_LINES}" ]]; then
  echo "ERROR: CHANGES entry for ${VERSION} contains release-metadata boilerplate lines. Remove these from release notes:" >&2
  printf '%s' "${METADATA_DRIFT_LINES}" >&2
  exit 1
fi

HAS_NON_METADATA_CHANGE_LINE=0
while IFS= read -r raw_line; do
  [[ -z "${raw_line}" ]] && continue
  if is_metadata_only_changes_line "${raw_line}"; then
    continue
  fi
  HAS_NON_METADATA_CHANGE_LINE=1
  break
done <<< "${CURRENT_CHANGES_LINES}"

if [[ ${HAS_NON_METADATA_CHANGE_LINE} -ne 1 ]]; then
  echo "ERROR: CHANGES entry for ${VERSION} contains only release-metadata boilerplate notes." >&2
  echo "Add at least one user-facing categorized bullet (for example: '- Fix: ...' or '- UX: ...')." >&2
  exit 1
fi

PREVIOUS_CHANGES_BLOCK="$(fvplus::read_plg_changes_block "${PLG_FILE}" "${VERSION}" 1)"

CURRENT_NORMALIZED_LINES="$(printf '%s\n' "${CURRENT_CHANGES_LINES}" | normalize_changes_lines)"
PREVIOUS_NORMALIZED_LINES="$(printf '%s\n' "${PREVIOUS_CHANGES_BLOCK}" | normalize_changes_lines)"
if [[ -n "${CURRENT_NORMALIZED_LINES}" && -n "${PREVIOUS_NORMALIZED_LINES}" ]]; then
  CURRENT_LINE_COUNT="$(printf '%s\n' "${CURRENT_NORMALIZED_LINES}" | wc -l | tr -d '[:space:]')"
  DUPLICATE_LINE_COUNT=0
  while IFS= read -r normalized_line; do
    [[ -z "${normalized_line}" ]] && continue
    if grep -Fqx "${normalized_line}" <<< "${PREVIOUS_NORMALIZED_LINES}"; then
      DUPLICATE_LINE_COUNT=$((DUPLICATE_LINE_COUNT + 1))
    fi
  done <<< "${CURRENT_NORMALIZED_LINES}"

  if [[ "${CURRENT_LINE_COUNT}" -gt 0 && "${DUPLICATE_LINE_COUNT}" -eq "${CURRENT_LINE_COUNT}" ]]; then
    echo "ERROR: CHANGES entry for ${VERSION} duplicates the previous release notes block." >&2
    echo "Update CHANGES with the current release deltas before packaging." >&2
    exit 1
  fi
fi

MD5_CALC="$(md5sum "${ARCHIVE_FILE}" | awk '{print $1}')"
if [[ "${MD5_ENTITY}" != "${MD5_CALC}" ]]; then
  echo "ERROR: md5 entity mismatch. plg=${MD5_ENTITY}, archive=${MD5_CALC}" >&2
  exit 1
fi
SHA256_CALC="$(sha256sum "${ARCHIVE_FILE}" | awk '{print $1}')"
if [[ "${SHA256_ENTITY}" != "${SHA256_CALC}" ]]; then
  echo "ERROR: sha256 entity mismatch. plg=${SHA256_ENTITY}, archive=${SHA256_CALC}" >&2
  exit 1
fi
EXPECTED_CHECKSUM_LINE="${SHA256_CALC}  ${ARCHIVE_FILE##*/}"
if [[ "$(tr -d '\r' < "${ARCHIVE_FILE}.sha256")" != "${EXPECTED_CHECKSUM_LINE}" ]]; then
  echo "ERROR: package checksum sidecar does not exactly match the archive name and SHA-256." >&2
  exit 1
fi

echo "Release guard checks passed:"
echo "  version: ${VERSION}"
echo "  archive: ${ARCHIVE_FILE##*/}"
echo "  md5: ${MD5_CALC}"
echo "  sha256: ${SHA256_CALC}"
