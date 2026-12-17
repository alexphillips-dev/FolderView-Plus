#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLG_FILE="${FVPLUS_PLG_FILE:-${ROOT_DIR}/folderview.plus.plg}"
ARCHIVE_DIR="${FVPLUS_ARCHIVE_DIR:-${ROOT_DIR}/archive}"
# shellcheck source=scripts/lib.sh
source "${ROOT_DIR}/scripts/lib.sh"

if [[ ! -f "${PLG_FILE}" ]]; then
  fvplus::fail "Missing plugin manifest: ${PLG_FILE}"
fi

VERSION="$(fvplus::read_plg_version "${PLG_FILE}")"

ARCHIVE_FILE="${ARCHIVE_DIR}/folderview.plus-${VERSION}.txz"
if [[ ! -f "${ARCHIVE_FILE}" ]]; then
  fvplus::fail "Missing archive for current version: ${ARCHIVE_FILE}"
fi

fvplus::require_commands php node tar sed grep find
PHP_BIN="$(fvplus::resolve_platform_command php)"
NODE_BIN="$(fvplus::resolve_platform_command node)"

command_uses_windows_path_translation() {
  local command_path="${1:-}"
  [[ -n "${command_path}" ]] || return 1
  [[ "${command_path}" == *.exe ]] && return 0
  [[ "${command_path}" == *fvplus-bash-shims/* ]] && return 0
  return 1
}

ARCHIVE_LIST="$(tar -tf "${ARCHIVE_FILE}")"
ARCHIVE_LIST_NORMALIZED="$(printf '%s\n' "${ARCHIVE_LIST}" | sed 's#^\./##')"
if grep -q '^./local/' <<< "${ARCHIVE_LIST}"; then
  echo "ERROR: Archive contains invalid top-level './local/' paths." >&2
  exit 1
fi

ICON_ARCHIVE_ENTRIES="$(printf '%s\n' "${ARCHIVE_LIST_NORMALIZED}" | grep -E '^usr/local/emhttp/plugins/folderview.plus/images/third-party-icons/' || true)"
if [[ -n "${ICON_ARCHIVE_ENTRIES}" ]]; then
  echo "ERROR: Core plugin archive must not contain the versioned third-party icon library." >&2
  exit 1
fi

TMP_DIR="$(mktemp -d "${ROOT_DIR}/.tmp-install-smoke.XXXXXX")"
trap 'rm -rf "${TMP_DIR}"' EXIT
fvplus::verify_package_tree "${ROOT_DIR}" "${ARCHIVE_FILE}" "${PLG_FILE}" "${TMP_DIR}"
PLUGIN_DIR="${TMP_DIR}/package/usr/local/emhttp/plugins/folderview.plus"

if [[ ! -d "${PLUGIN_DIR}" ]]; then
  echo "ERROR: Extracted plugin directory not found: ${PLUGIN_DIR}" >&2
  exit 1
fi

"${NODE_BIN}" - "$(fvplus::path_for_command "${NODE_BIN}" "${PLUGIN_DIR}")" <<'NODE'
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
const manifestPath = path.join(root, 'runtime-integrity.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.schemaVersion !== 1 || manifest.algorithm !== 'sha256' || !Array.isArray(manifest.files)) {
  throw new Error('Extracted runtime integrity manifest is invalid.');
}
for (const entry of manifest.files) {
  const absolute = path.resolve(root, entry.path);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Runtime integrity path escapes the plugin root: ${entry.path}`);
  }
  const contents = fs.readFileSync(absolute);
  const digest = crypto.createHash('sha256').update(contents).digest('hex');
  if (digest !== entry.sha256 || contents.length !== entry.size) {
    throw new Error(`Runtime integrity verification failed for ${entry.path}`);
  }
}
console.log(`Runtime integrity smoke verification passed for ${manifest.files.length} files.`);
NODE

SLACK_DESC_PATH="${TMP_DIR}/package/install/slack-desc"
if [[ ! -s "${SLACK_DESC_PATH}" ]]; then
  echo "ERROR: Missing Slackware package description: ${SLACK_DESC_PATH}" >&2
  exit 1
fi
SLACK_DESC_LINES="$(grep -c '^folderview\.plus:' "${SLACK_DESC_PATH}" || true)"
if [[ "${SLACK_DESC_LINES}" -ne 11 ]]; then
  echo "ERROR: install/slack-desc must contain exactly 11 folderview.plus description lines (found: ${SLACK_DESC_LINES})." >&2
  exit 1
fi
if ! grep -Fq 'folderview.plus: FolderView Plus for Unraid' "${SLACK_DESC_PATH}"; then
  echo "ERROR: install/slack-desc is missing the package summary." >&2
  exit 1
fi

while IFS= read -r -d '' file; do
  if command -v wslpath >/dev/null 2>&1 && command_uses_windows_path_translation "${PHP_BIN}"; then
    php_target="$(wslpath -w "${file}")"
  else
    php_target="${file}"
  fi
  "${PHP_BIN}" -l "${php_target}" >/dev/null
done < <(find "${PLUGIN_DIR}/server" -type f -name "*.php" -print0)

PHP_FIXTURE_DIR="${TMP_DIR}/php-bootstrap"
mkdir -p "${PHP_FIXTURE_DIR}/config" "${PHP_FIXTURE_DIR}/host"
cat > "${PHP_FIXTURE_DIR}/bootstrap.php" <<'PHP'
<?php
$pluginRoot = $argv[1];
$configRoot = __DIR__ . '/config';
$_SERVER['DOCUMENT_ROOT'] = __DIR__ . '/host';
putenv('FVPLUS_TEST_CONFIG_DIR=' . $configRoot);
putenv('FVPLUS_TEST_SOURCE_DIR=' . $pluginRoot);
putenv('FVPLUS_TEST_STORAGE_DIR=' . $configRoot);
require $pluginRoot . '/server/lib.php';
PHP
"${PHP_BIN}" -d display_errors=stderr \
  "$(fvplus::path_for_command "${PHP_BIN}" "${PHP_FIXTURE_DIR}/bootstrap.php")" \
  "$(fvplus::path_for_command "${PHP_BIN}" "${PLUGIN_DIR}")"
echo "Extracted shared PHP bootstrap passed."

while IFS= read -r -d '' file; do
  if command -v wslpath >/dev/null 2>&1 && command_uses_windows_path_translation "${NODE_BIN}"; then
    node_target="$(wslpath -w "${file}")"
  else
    node_target="${file}"
  fi
  "${NODE_BIN}" --check "${node_target}" >/dev/null
done < <(find "${PLUGIN_DIR}/scripts" -type f -name "*.js" ! -path "*/scripts/include/*" -print0)

API_CONTRACT_GUARD_PATH="${ROOT_DIR}/scripts/api_contract_guard.mjs"
API_CONTRACT_SERVER_PATH="${PLUGIN_DIR}/server"
if command -v wslpath >/dev/null 2>&1 && command_uses_windows_path_translation "${NODE_BIN}"; then
  API_CONTRACT_GUARD_PATH="$(wslpath -w "${API_CONTRACT_GUARD_PATH}")"
  API_CONTRACT_SERVER_PATH="$(wslpath -w "${API_CONTRACT_SERVER_PATH}")"
fi
"${NODE_BIN}" "${API_CONTRACT_GUARD_PATH}" --server-dir "${API_CONTRACT_SERVER_PATH}"

echo "Install smoke checks passed:"
echo "  version: ${VERSION}"
echo "  archive: ${ARCHIVE_FILE##*/}"
