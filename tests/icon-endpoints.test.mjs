import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const repoRoot = path.resolve(process.cwd());
const thirdPartyEndpointPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/third_party_icons.php'
);
const uploadEndpointPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/upload_custom_icon.php'
);
const libPath = path.join(
    repoRoot,
    'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server/lib.php'
);
const pkgBuildPath = path.join(repoRoot, 'pkg_build.sh');

const thirdPartyPhp = fs.readFileSync(thirdPartyEndpointPath, 'utf8');
const uploadPhp = [
    'upload_custom_icon.php',
    'lib.custom-icon-endpoint-foundation.php',
    'lib.custom-icon-storage.php',
    'lib.custom-icon-validation.php',
    'lib.custom-icon-chunks.php',
    'lib.custom-icon-actions.php',
    'lib.custom-icon-rename.php'
].map((name) => fs.readFileSync(path.join(path.dirname(uploadEndpointPath), name), 'utf8')).join('\n');
const libPhp = fs.readFileSync(libPath, 'utf8');
const pkgBuild = fs.readFileSync(pkgBuildPath, 'utf8');
const packageLib = fs.readFileSync(path.join(repoRoot, 'scripts/lib.sh'), 'utf8');

test('inline PHP input preserves URL-safe bytes through 16 MiB and rejects larger files', () => {
    const server = path.dirname(uploadEndpointPath).replaceAll('\\', '/');
    const result = execFileSync('php', ['-d', 'memory_limit=256M', '-r', `
        require ${JSON.stringify(server + '/lib.custom-icon-endpoint-foundation.php')};
        require ${JSON.stringify(server + '/lib.custom-icon-validation.php')};
        $GLOBALS['fvplus_custom_icon_response_sent']=true;
        $rows=[];
        foreach([22528,1060000,16777216,16777217] as $size) {
            $bytes=str_repeat("\\xff",$size);
            $_FILES=[]; $_POST=['icon_inline_name'=>'fixture.png','icon_inline_data'=>strtr(base64_encode($bytes),'+/','-_')];
            try {
                $input=resolveCustomIconUploadInput();
                $rows[]=['size'=>$size,'bytes'=>(int)filesize($input['tmpPath']),'match'=>hash_file('sha256',$input['tmpPath'])===hash('sha256',$bytes)];
                unlink($input['cleanupPath']);
            } catch(Throwable $error) { $rows[]=['size'=>$size,'error'=>$error->getMessage()]; }
        }
        $rows[]=['legacy'=>decodeInlineIconPayload('data:image/png;base64,+/8=')===hex2bin('fbff')];
        echo json_encode($rows);
    `], { encoding: 'utf8' });
    const rows = JSON.parse(result);
    for (const row of rows.slice(0, 3)) { assert.equal(row.bytes, row.size); assert.equal(row.match, true); }
    assert.match(rows[3].error, /16MB limit/);
    assert.equal(rows[4].legacy, true);
});

const parsePhpStringArray = (source, constantName) => {
    const pattern = new RegExp(`${constantName}\\s*=\\s*\\[([^\\]]+)\\]`, 'm');
    const match = source.match(pattern);
    if (!match) {
        return [];
    }
    return [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
};

test('third-party endpoint supports nested folder paths with sanitization', () => {
    assert.match(thirdPartyPhp, /function sanitizeThirdPartyFolderPath\s*\(/);
    assert.match(thirdPartyPhp, /const FVPLUS_THIRD_PARTY_ICON_FOLDER_MAX_DEPTH = 6;/);
    assert.match(thirdPartyPhp, /sanitizeThirdPartyFolderPath\(\$folder,\s*'Folder'\)/);
    assert.doesNotMatch(thirdPartyPhp, /'baseDir'\s*=>/);
});

test('third-party endpoint exposes metadata-rich icon index for advanced picker workflows', () => {
    assert.match(thirdPartyPhp, /function buildThirdPartyIconRecord\s*\(/);
    assert.match(thirdPartyPhp, /function listThirdPartyIconIndex\s*\(/);
    assert.match(thirdPartyPhp, /\$action === 'list_index'/);
    assert.match(thirdPartyPhp, /'relativePath'\s*=>/);
    assert.match(thirdPartyPhp, /'ext'\s*=>/);
    assert.match(thirdPartyPhp, /'size'\s*=>/);
    assert.match(thirdPartyPhp, /'hash'\s*=>/);
    assert.match(thirdPartyPhp, /'validation'\s*=>/);
    assert.match(thirdPartyPhp, /thirdPartyFolderIconsSignature/);
});

test('upload endpoint enforces request guard and uploads into images\\/custom', () => {
    assert.match(uploadPhp, /requireMutationRequestGuard\(\)/);
    assert.match(uploadPhp, /function customIconDirPath\(\): string/);
    assert.match(uploadPhp, /return fvplusCustomIconDirPath\(\);/);
    assert.match(uploadPhp, /fvplusEnsureCustomIconStorageReady\(\$requireWritable\)/);
    assert.match(uploadPhp, /return \(string\)\(\$health\['storageDir'\] \?\? customIconDirPath\(\)\);/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_MAX_BYTES = 16777216;/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_MAX_FILES = 2000;/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_MAX_TOTAL_BYTES = 268435456;/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_RATE_WINDOW_SECONDS = 60;/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_RATE_MAX_UPLOADS = 24;/);
    assert.match(uploadPhp, /const FVPLUS_CUSTOM_ICON_LOCK_TIMEOUT_SECONDS = 10;/);
    assert.match(uploadPhp, /enforceCustomIconUploadRateLimit\(\)/);
    assert.match(uploadPhp, /withCustomIconLock\(true/);
    assert.match(uploadPhp, /enforceCustomIconStorageLimit\(\$customDir,\s*\$incomingBytes,\s*\$replaced \? \$targetName : ''\)/);
    assert.match(uploadPhp, /writeDurableFileAtomic\(\$targetPath, \$iconContents, \['mode' => 0644\]\)/);
    assert.match(uploadPhp, /\/plugins\/folderview\.plus\/images\/custom\//);
    assert.match(uploadPhp, /function customIconStorageStats\s*\(/);
    assert.match(uploadPhp, /function syncCustomIconMetadataIndex\s*\(/);
    assert.match(uploadPhp, /function appendCustomIconAuditEvent\s*\(/);
});

test('upload endpoint hardens SVG uploads against active content', () => {
    assert.match(uploadPhp, /validateAndNormalizeSvgContent\s*\(/);
    assert.match(uploadPhp, /SVG contains blocked content/);
    assert.match(uploadPhp, /foreignObject/);
    assert.match(uploadPhp, /xlink:href/);
    assert.match(uploadPhp, /Too many icon uploads/);
    assert.match(uploadPhp, /Custom icon storage limit reached/);
    assert.match(uploadPhp, /@\\s\*import/);
    assert.match(uploadPhp, /vbscript:/);
    assert.match(uploadPhp, /LIBXML_NONET/);
});

test('upload endpoint guarantees JSON output even on fatal failures', () => {
    assert.match(uploadPhp, /register_shutdown_function\s*\(/);
    assert.match(uploadPhp, /\$GLOBALS\['fvplus_custom_icon_response_sent'\]\s*=\s*false/);
    assert.match(uploadPhp, /FVPLUS_CUSTOM_ICON_FATAL_TYPES/);
    assert.match(uploadPhp, /ob_end_clean/);
    const shutdownHandler = uploadPhp.slice(uploadPhp.indexOf('register_shutdown_function'), uploadPhp.indexOf('register_shutdown_function') + 1100);
    assert.match(shutdownHandler, /'Upload failed\.'/);
    assert.doesNotMatch(shutdownHandler, /\$error\[['"](?:message|file)['"]]/);
    assert.match(uploadPhp, /\$GLOBALS\['fvplus_custom_icon_response_sent'\]\s*=\s*true/);
});

test('upload endpoint supports inline fallback payloads when multipart uploads fail', () => {
    assert.match(uploadPhp, /function decodeInlineIconPayload\s*\(/);
    assert.match(uploadPhp, /function writeInlineIconTempFile\s*\(/);
    assert.match(uploadPhp, /function resolveCustomIconUploadInput\s*\(/);
    assert.match(uploadPhp, /icon_inline_data/);
    assert.match(uploadPhp, /icon_inline_name/);
    assert.match(uploadPhp, /base64_decode\(/);
    assert.match(uploadPhp, /tempnam\(/);
    assert.match(uploadPhp, /isHttpUpload/);
    assert.match(uploadPhp, /file_get_contents\(\$tmpPath\)/);
    assert.match(uploadPhp, /writeDurableFileAtomic\(\$targetPath, \$iconContents/);
});

test('upload endpoint supports custom icon manager actions', () => {
    assert.match(uploadPhp, /function handleCustomIconListAction\s*\(/);
    assert.match(uploadPhp, /function handleCustomIconStatsAction\s*\(/);
    assert.match(uploadPhp, /function handleCustomIconDeleteAction\s*\(/);
    assert.match(uploadPhp, /function handleCustomIconRenameAction\s*\(/);
    assert.match(uploadPhp, /function handleCustomIconUsageAction\s*\(/);
    assert.match(uploadPhp, /\$action === 'list'/);
    assert.match(uploadPhp, /\$action === 'stats'/);
    assert.match(uploadPhp, /\$action === 'usage'/);
    assert.match(uploadPhp, /\$action === 'delete'/);
    assert.match(uploadPhp, /\$action === 'rename'/);
    assert.match(uploadPhp, /throw new RuntimeException\('Unsupported action\.'\)/);
});

test('upload endpoint stores metadata and supports dedupe or replace flows', () => {
    assert.match(libPhp, /const FVPLUS_CUSTOM_ICON_METADATA_SCHEMA_VERSION = 1;/);
    assert.match(uploadPhp, /function readCustomIconMetadataIndex\s*\(/);
    assert.match(uploadPhp, /function writeCustomIconMetadataIndex\s*\(/);
    assert.match(uploadPhp, /function findCustomIconNameByHash\s*\(/);
    assert.match(uploadPhp, /Identical icon already exists; reusing existing file/);
    assert.match(uploadPhp, /replaceExisting/);
    assert.match(uploadPhp, /dedupeByHash/);
    assert.match(uploadPhp, /function customIconUsageMap\s*\(/);
    assert.match(uploadPhp, /usageCount/);
    assert.match(uploadPhp, /Icon is in use by folder references and cannot be deleted/);
});

test('upload endpoint includes self-heal directory checks and fix hints', () => {
    assert.match(uploadPhp, /function customIconDirectoryHealth\s*\(/);
    assert.match(uploadPhp, /function customIconRepairHintCommand\s*\(/);
    assert.match(uploadPhp, /function customIconLockPath\(\): string/);
    assert.match(uploadPhp, /sys_get_temp_dir/);
    assert.match(uploadPhp, /return \$normalized \. '\/folderview\.plus-custom-icons\.lock';/);
    assert.match(uploadPhp, /'runtimePath'\s*=>\s*\$runtimePath/);
    assert.match(uploadPhp, /'publicMode'\s*=>\s*\(string\)\(\$health\['publicMode'\] \?\? 'missing'\)/);
    assert.match(uploadPhp, /'migratedFileCount'\s*=>\s*max\(0,\s*\(int\)\(\$health\['migratedFileCount'\] \?\? 0\)\)/);
    assert.match(uploadPhp, /fvplusEnsureCustomIconStorageReady\(false\)/);
    assert.match(uploadPhp, /repairHint/);
});

test('upload endpoint uses shared locks for read-only custom icon actions and tmp-backed lock storage', () => {
    assert.match(uploadPhp, /function handleCustomIconListAction\(\): array \{[\s\S]*?withCustomIconLock\(false,/);
    assert.match(uploadPhp, /function handleCustomIconStatsAction\(\): array \{[\s\S]*?withCustomIconLock\(false,/);
    assert.match(uploadPhp, /function handleCustomIconUsageAction\(\): array \{[\s\S]*?withCustomIconLock\(false,/);
    assert.match(uploadPhp, /function handleCustomIconUploadAction\(\): array \{[\s\S]*?withCustomIconLock\(true,/);
});

test('upload and third-party endpoints share the same icon extension allowlist', () => {
    const thirdPartyExt = parsePhpStringArray(thirdPartyPhp, 'FVPLUS_THIRD_PARTY_ICON_EXTENSIONS');
    const uploadExt = parsePhpStringArray(uploadPhp, 'FVPLUS_CUSTOM_ICON_EXTENSIONS');
    assert.deepEqual([...thirdPartyExt].sort(), [...uploadExt].sort());
    assert.ok(thirdPartyExt.includes('ico'));
    assert.ok(thirdPartyExt.includes('svg'));
});

test('pkg_build excludes the versioned third-party library and still filters custom icons', () => {
    assert.match(packageLib, /should_package_file\(\)/);
    assert.match(pkgBuild, /fvplus::prepare_package_tree/);
    assert.match(packageLib, /images\/third-party-icons\/\*\)\s*return 1/);
    assert.match(packageLib, /images\/custom/);
    assert.match(packageLib, /icon_ext_regex/);
    assert.match(packageLib, /iconAssetPackVersion/);
    assert.match(packageLib, /iconAssetPackSha256/);
});

test('third-party endpoint reports versioned asset-pack health', () => {
    assert.match(thirdPartyPhp, /function thirdPartyIconAssetPackStatus\(\): array/);
    assert.match(thirdPartyPhp, /icon-asset-pack\.json/);
    assert.match(thirdPartyPhp, /'assetPack' => thirdPartyIconAssetPackStatus\(\)/);
});
