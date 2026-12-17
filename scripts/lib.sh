#!/usr/bin/env bash

FVPLUS_PACKAGE_SOURCE_ROOT=src/folderview.plus/

fvplus::fail() {
  echo "ERROR: $*" >&2
  exit 1
}

fvplus::read_package_build_paths() {
  local inputs
  inputs="$(dirname "${BASH_SOURCE[0]}")/package-build-inputs.txt"
  [[ -s "${inputs}" ]] || fvplus::fail "Package build input list is missing: ${inputs}"
  # Read by package guards after this function returns.
  # shellcheck disable=SC2034
  mapfile -t FVPLUS_PACKAGE_BUILD_PATHS < "${inputs}"
}

fvplus::copy_indexed_package_source() (
  set -o pipefail
  local repository="$1" destination="$2" filter="${3:-}" package_root file
  local entry indexed_path mode object_id stage target batch_start batch_hashes offset index
  local -a paths=() object_ids=() modes=() batch=() working_ids=()
  repository="$(cd "${repository}" && pwd -P)" || exit 1
  destination="$(cd "${destination}" && pwd -P)" || exit 1
  package_root="${repository}/src/folderview.plus"
  [[ "$(realpath -e -- "${package_root}")" == "${package_root}" ]] \
    || fvplus::fail 'The package source directory must be inside the checkout.'
  [[ -z "$(git -C "${repository}" ls-files --unmerged -- "${FVPLUS_PACKAGE_SOURCE_ROOT}")" ]] \
    || fvplus::fail 'Resolve source conflicts before building the package.'
  cd "${package_root}" || exit 1
  git -C "${repository}" ls-files -z --others --exclude-standard -- "${FVPLUS_PACKAGE_SOURCE_ROOT}" |
    while IFS= read -r -d '' file; do
      file="./${file#"${FVPLUS_PACKAGE_SOURCE_ROOT}"}"
      if [[ -n "${filter}" ]] && ! "${filter}" "${file}"; then continue; fi
      fvplus::fail "Package source is outside the Git index: ${file}. Stage the intended source before building."
    done || exit 1
  git -C "${repository}" ls-files --stage -z --error-unmatch -- "${FVPLUS_PACKAGE_SOURCE_ROOT}" |
    {
      while IFS= read -r -d '' entry; do
        IFS=' ' read -r mode object_id stage <<< "${entry%%$'\t'*}"
        indexed_path="${entry#*$'\t'}"
        file="./${indexed_path#"${FVPLUS_PACKAGE_SOURCE_ROOT}"}"
        if [[ -n "${filter}" ]] && ! "${filter}" "${file}"; then continue; fi
        [[ "${stage}" == 0 && ( "${mode}" == 100644 || "${mode}" == 100755 ) &&
          -f "${file}" && "$(realpath -e -- "${file}")" == "${package_root}/${file#./}" ]] \
          || fvplus::fail "The indexed package source is missing or redirected: ${file}"
        paths+=("${indexed_path}")
        object_ids+=("${object_id}")
        modes+=("${mode}")
      done

      # Compare Git-filtered bytes in batches to ignore checkout-only EOL changes and keep argv bounded.
      for ((batch_start=0; batch_start<${#paths[@]}; batch_start+=32)); do
        batch=("${paths[@]:batch_start:32}")
        batch_hashes="$(git -C "${repository}" hash-object -- "${batch[@]}")" || exit 1
        mapfile -t working_ids <<< "${batch_hashes}"
        [[ "${#working_ids[@]}" == "${#batch[@]}" ]] \
          || fvplus::fail 'Could not verify every package source against the Git index.'
        for offset in "${!working_ids[@]}"; do
          index=$((batch_start + offset))
          [[ "${working_ids[offset]}" == "${object_ids[index]}" ]] \
            || fvplus::fail "Package source differs from the Git index: ./${paths[index]#"${FVPLUS_PACKAGE_SOURCE_ROOT}"}. Stage the intended source before building."
        done
      done

      for index in "${!paths[@]}"; do
        file="./${paths[index]#"${FVPLUS_PACKAGE_SOURCE_ROOT}"}"
        target="${destination}/${file#./}"
        [[ "$(realpath -m -- "${target}")" == "${target}" ]] \
          || fvplus::fail "The package staging path is redirected: ${file}"
        [[ -d "${target%/*}" ]] || mkdir -p -- "${target%/*}" || exit 1
        git -C "${repository}" cat-file blob "${object_ids[index]}" > "${target}" || exit 1
        if [[ "${modes[index]}" == 100755 ]]; then
          chmod +x -- "${target}" || exit 1
        elif [[ -x "${target}" ]]; then
          chmod a-x -- "${target}" || exit 1
        fi
      done
    }
)

fvplus::resolve_platform_command() {
  local requested="${1:-}"
  local resolved=""
  [[ -n "${requested}" ]] || return 1
  if resolved="$(command -v "${requested}" 2>/dev/null)"; then
    printf '%s\n' "${resolved}"
    return 0
  fi
  if [[ "${requested}" != *.exe ]] && resolved="$(command -v "${requested}.exe" 2>/dev/null)"; then
    printf '%s\n' "${resolved}"
    return 0
  fi
  return 1
}

fvplus::path_for_command() {
  local command_path="${1:-}"
  local target_path="${2:-}"
  local normalized_path=""
  local translate_for_windows_runtime=1
  [[ -n "${target_path}" ]] || return 1
  translate_for_windows_runtime=0
  if [[ "${command_path}" == *.exe ]] || [[ "${command_path}" == *fvplus-bash-shims/* ]]; then
    translate_for_windows_runtime=1
  fi
  if [[ "${translate_for_windows_runtime}" -eq 1 ]] && command -v wslpath >/dev/null 2>&1; then
    normalized_path="${target_path}"
    if [[ "${normalized_path}" =~ ^[A-Za-z]:[\\/].* ]]; then
      printf '%s\n' "${normalized_path//\//\\}"
      return 0
    fi
    if [[ "${normalized_path}" != /* && ! "${normalized_path}" =~ ^[A-Za-z]:[\\/].* ]]; then
      normalized_path="$(realpath -m "${normalized_path}" 2>/dev/null || printf '%s/%s' "$(pwd)" "${normalized_path}")"
    fi
    wslpath -w "${normalized_path}"
    return 0
  fi
  printf '%s\n' "${target_path}"
}

fvplus::require_commands() {
  local missing=()
  local cmd
  for cmd in "$@"; do
    if ! fvplus::resolve_platform_command "$cmd" >/dev/null 2>&1; then
      missing+=("$cmd")
    fi
  done
  if [[ ${#missing[@]} -gt 0 ]]; then
    fvplus::fail "Missing required commands: ${missing[*]}"
  fi
}

fvplus::parse_plg_entity() {
  local entity_name="${1:-}"
  local plg_file="${2:-}"
  sed -n "s/^<!ENTITY ${entity_name} \"\\([^\"]*\\)\".*/\\1/p" "${plg_file}" | head -n 1 || true
}

fvplus::read_plg_version() {
  local plg_file="${1:-}"
  local version=""
  version="$(fvplus::parse_plg_entity version "${plg_file}")"
  if [[ -z "${version}" ]]; then
    fvplus::fail "Could not parse version from ${plg_file}"
  fi
  echo "${version}"
}

fvplus::validate_plg_xml() {
  local manifest="$1" php_bin
  if command -v xmllint >/dev/null 2>&1; then
    xmllint --nonet --noout "${manifest}"
    return
  fi
  php_bin="$(fvplus::resolve_platform_command php)" || fvplus::fail 'Manifest XML validation requires xmllint or PHP with DOM support.'
  # shellcheck disable=SC2016
  "${php_bin}" -r '
    libxml_use_internal_errors(true);
    $document = new DOMDocument();
    $xml = stream_get_contents(STDIN);
    if ($xml === false || $xml === "" || !$document->loadXML($xml, LIBXML_NONET)) {
        fwrite(STDERR, "ERROR: Invalid PLG XML\n");
        exit(1);
    }
  ' < "${manifest}"
}

fvplus::read_plg_changes_block() {
  # Read the requested Markdown section without parsing installer scripts.
  # shellcheck disable=SC2016
  perl -MEncode=encode_utf8 -0777 -e '
    my ($file, $version, $previous) = @ARGV;
    open my $manifest, "<:raw", $file or die "Cannot read $file: $!\n";
    my ($section) = <$manifest> =~ /^[\t ]*<CHANGES\b[^>\r\n]*>(.*)/ms;
    exit unless defined($section);
    my ($changes) = $section =~ /\A\s*<!\[CDATA\[(.*?)\]\]>/s;
    my $cdata = defined($changes);
    ($changes) = $section =~ /\A(.*?)<\/CHANGES[\t ]*>/s unless $cdata;
    exit unless defined($changes);
    my $heading = qr/^###[\t ]*([0-9]{4}\.[0-9]{2}\.[0-9]{2}(?:\.[0-9]+)?)[\t \r]*$/m;
    my @sections = split $heading, $changes;
    my %xml = (amp => "&", lt => "<", gt => ">", quot => chr(34), apos => chr(39));
    for (my $index = 1; $index + 1 < @sections; $index += 2) {
        next unless $sections[$index] eq $version;
        my $block = $sections[$index + ($previous ? 3 : 1)] // "";
        $block =~ s/\A\s+|\s+\z//g;
        $block =~ s/&(?:([a-z]+)|#(x[0-9a-fA-F]+|[0-9]+));/
            defined($1) ? ($xml{$1} \/\/ $&) : encode_utf8(chr(substr($2, 0, 1) eq "x" ? hex(substr($2, 1)) : $2))
        /ge unless $cdata;
        print $block;
        last;
    }
  ' "$1" "$2" "${3:-0}"
}

fvplus::archive_dir() {
  local root_dir="${1:-}"
  echo "${FVPLUS_ARCHIVE_DIR:-${root_dir}/archive}"
}

fvplus::archive_file() {
  local root_dir="${1:-}"
  local version="${2:-}"
  local archive_dir=""
  archive_dir="$(fvplus::archive_dir "${root_dir}")"
  echo "${archive_dir}/folderview.plus-${version}.txz"
}

fvplus::should_package_file() {
    local icon_ext_regex='^(png|jpg|jpeg|gif|webp|svg|bmp|ico|avif)$'
    local file_path="${1:-}"
    local basename="${file_path##*/}"
    case "${basename,,}" in
        pkg_build.sh|sftp-config.json) return 1 ;;
    esac
    case "$file_path" in
        ./usr/local/emhttp/plugins/folderview.plus/images/third-party-icons/*)
            return 1
            ;;
        ./usr/local/emhttp/plugins/folderview.plus/images/custom/*)
            local ext="${file_path##*.}"
            ext="${ext,,}"
            if [[ "$ext" =~ $icon_ext_regex ]]; then
                return 0
            fi
            return 1
            ;;
    esac
    return 0
}

fvplus::prepare_package_tree() (
    set -euo pipefail
    export LC_ALL=C
    local tree_repository="$1" tree_package_dir="$2" tree_branch="$3" tree_version="$4" tree_plgfile="$5" tree_node_bin
    tree_node_bin="$(fvplus::resolve_platform_command node)"
    fvplus::copy_indexed_package_source "$tree_repository" "$tree_package_dir" fvplus::should_package_file

    plugin_package_root="$tree_package_dir/usr/local/emhttp/plugins/folderview.plus"
    "${tree_node_bin}" "$(fvplus::path_for_command "${tree_node_bin}" "$tree_repository/scripts/package_page_format.mjs")" \
        --normalize "$(fvplus::path_for_command "${tree_node_bin}" "$plugin_package_root")"
    if [[ "$tree_branch" == dev ]]; then
        "${tree_node_bin}" "$(fvplus::path_for_command "${tree_node_bin}" "$tree_repository/scripts/package_channel_messages.mjs")" \
            "$(fvplus::path_for_command "${tree_node_bin}" "$plugin_package_root")" "$tree_branch"
    fi

    build_metadata_path="$plugin_package_root/build-metadata.json"
    build_source_content_sha256="$(
        cd "$tree_package_dir"
        find . -type f -print0 | sort -z | while IFS= read -r -d '' source_file; do
            sha256sum --text "$source_file"
        done | sha256sum | awk '{print $1}'
    )"
    # The archive must remain reproducible from the commit that stores it. A Git
    # commit cannot be embedded in an archive committed by that same commit without
    # creating a self-reference, so packaged identity is content-addressed instead.
    build_git_head_commit_sha=""
    build_git_snapshot_mode="content"
    build_git_tree_sha=""
    build_git_source_commit_sha=""
    build_git_commit_exact=false
    build_manifest_url="https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/${tree_branch}/folderview.plus.plg"
    build_archive_url="https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/${tree_branch}/archive/folderview.plus-${tree_version}.txz"
    build_icon_pack_version="$(sed -n 's/^<!ENTITY iconPackVersion "\([^"]*\)".*/\1/p' "$tree_plgfile" | head -n 1)"
    build_icon_pack_sha256="$(sed -n 's/^<!ENTITY iconPackSha256 "\([^"]*\)".*/\1/p' "$tree_plgfile" | head -n 1)"
    build_icon_pack_url="https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/${tree_branch}/asset-packs/folderview.plus-icons-${build_icon_pack_version}.txz"
    cat > "$build_metadata_path" <<EOF
{
  "sourceCommitSha": "${build_git_source_commit_sha}",
  "headCommitSha": "${build_git_head_commit_sha}",
  "sourceTreeSha": "${build_git_tree_sha}",
  "sourceContentSha256": "${build_source_content_sha256}",
  "sourceSnapshotMode": "${build_git_snapshot_mode}",
  "sourceCommitExact": ${build_git_commit_exact},
  "sourceBranch": "${tree_branch}",
  "manifestUrl": "${build_manifest_url}",
  "archiveUrl": "${build_archive_url}",
  "packageVersion": "${tree_version}",
  "iconAssetPackVersion": "${build_icon_pack_version}",
  "iconAssetPackSha256": "${build_icon_pack_sha256}",
  "iconAssetPackUrl": "${build_icon_pack_url}"
}
EOF

    "${tree_node_bin}" \
        "$(fvplus::path_for_command "${tree_node_bin}" "$tree_repository/scripts/generate_runtime_integrity_manifest.mjs")" \
        --root "$(fvplus::path_for_command "${tree_node_bin}" "$plugin_package_root")" \
        --output "$(fvplus::path_for_command "${tree_node_bin}" "$plugin_package_root/runtime-integrity.json")"
)

# Independently reconstruct every source-derived byte before using the extracted package.
fvplus::verify_package_tree() (
  set -euo pipefail
  local tree_repository="$1" archive="$2" manifest="$3" scratch="$4" tree_branch tree_version
  local expected="${scratch}/expected" actual="${scratch}/package"
  fvplus::require_commands git diff realpath node sha256sum sort find tar awk sed
  tree_version="$(fvplus::read_plg_version "${manifest}")"
  tree_branch="$(fvplus::parse_plg_entity pluginURL "${manifest}")"
  tree_branch="${tree_branch%/*}"
  tree_branch="${tree_branch##*/}"
  [[ "${tree_branch}" == dev || "${tree_branch}" == main ]] || fvplus::fail 'Invalid manifest channel.'
  mkdir -- "${expected}" "${actual}"
  fvplus::prepare_package_tree "${tree_repository}" "${expected}" "${tree_branch}" "${tree_version}" "${manifest}"

  # Host and installer entry points must exist even if removed from both trees.
  local plugin="${expected}/usr/local/emhttp/plugins/folderview.plus" required
  for required in "${expected}/install/slack-desc" \
      "${plugin}"/{Folder,FolderViewPlus,folderview.plus.Dashboard,folderview.plus.Docker,folderview.plus.VMs}.page \
      "${plugin}"/scripts/{archive_preflight,complete_native_registration,install_icon_asset_pack,install_report}.sh \
      "${plugin}/scripts/scheduled_backup.php"; do
    [[ -s "${required}" ]] || fvplus::fail "Missing or empty package entry point: ${required#"${expected}/"}"
  done

  # Compare directories and duplicate entries as well as regular files before extraction.
  (cd "${expected}" && find . -mindepth 1 \( -type d -printf '%p/\n' -o -type f -print \)) |
    LC_ALL=C sort > "${scratch}/expected.paths"
  LC_ALL=C tar --list --xz --quoting-style=escape --file "${archive}" | LC_ALL=C sort > "${scratch}/actual.paths"
  diff -u "${scratch}/expected.paths" "${scratch}/actual.paths" ||
    fvplus::fail 'Archive inventory differs from the indexed package source.'
  tar --list --verbose --numeric-owner --xz --file "${archive}" |
    awk '$1 !~ /^[-d]rwxr-xr-x$/ || $2 != "0/0" { invalid = 1 } END { exit invalid }' ||
    fvplus::fail 'Unexpected package file type, mode or ownership.'
  tar --extract --xz --file "${archive}" --directory "${actual}" --no-same-owner --no-same-permissions
  diff --brief --recursive "${expected}" "${actual}" ||
    fvplus::fail 'Packaged files differ from the indexed source and generated metadata. Rebuild the package.'
  echo 'Complete indexed package inventory and contents verified.'
)
