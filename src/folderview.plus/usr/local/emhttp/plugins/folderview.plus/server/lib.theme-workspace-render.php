<?php
require_once __DIR__ . '/lib.theme-css.php';

function fvplusThemeWorkspaceBuildVariablesCss(array $variables): string {
    if ($variables === []) {
        return '';
    }
    $adaptableTokens = [
        '--fvplus-theme-accent', '--fvplus-theme-surface-panel', '--fvplus-theme-border-subtle',
        '--fvplus-status-started', '--fvplus-status-paused', '--fvplus-status-stopped'
    ];
    $lines = [':root {'];
    foreach ($variables as $token => $value) {
        $lines[] = "  $token: $value;";
        if (in_array($token, $adaptableTokens, true)) {
            $lines[] = '  --fvplus-custom-' . substr($token, strlen('--fvplus-')) . ": $value;";
        }
    }
    $lines[] = '}';
    return implode("\n", $lines);
}

function writeThemeWorkspaceManagedAssetsUnprotected(array $workspace, array $snapshots): void {
    $normalized = normalizeThemeWorkspacePayload($workspace);
    $activeTheme = null;
    foreach ((array)($normalized['themes'] ?? []) as $theme) {
        if (trim((string)($theme['id'] ?? '')) === trim((string)($normalized['activeThemeId'] ?? ''))) {
            $activeTheme = $theme;
            break;
        }
    }
    foreach (['docker', 'vm', 'dashboard'] as $type) {
        $resolvedLayer = fvplusThemeProfileResolvedLayer($normalized, $type);
        $variablesCss = fvplusThemeWorkspaceBuildVariablesCss((array)$resolvedLayer['variables']);
        $customCss = trim((string)$resolvedLayer['customCss']);
        $chunks = [
            '/* FolderView Plus generated Theme Workspace asset. Do not edit manually. */'
        ];
        if ($variablesCss !== '') {
            $chunks[] = $variablesCss;
        }
        if (is_array($activeTheme)) {
            foreach ((array)($activeTheme['files'] ?? []) as $file) {
                $tabs = is_array($file['tabs'] ?? null) ? $file['tabs'] : [];
                if (!in_array($type, $tabs, true)) {
                    continue;
                }
                $content = (string)($file['content'] ?? '');
                $contentScan = fvplusThemeWorkspaceScanCss($content);
                if (count((array)($contentScan['severe'] ?? [])) > 0) {
                    continue;
                }
                $chunks[] = $content;
            }
        }
        if ($customCss !== '') {
            $customScan = fvplusThemeWorkspaceScanCss($customCss);
            if (count((array)($customScan['severe'] ?? [])) === 0) {
                $chunks[] = "/* Theme Workspace custom CSS */\n" . $customCss;
            }
        }
        $output = trim(implode("\n\n", array_filter($chunks, static function($chunk): bool {
            return trim((string)$chunk) !== '';
        })));
        $path = fvplusThemeWorkspaceGeneratedCssPath($type);
        $before = $snapshots[$path];
        if ($output === '' || $output === '/* FolderView Plus generated Theme Workspace asset. Do not edit manually. */') {
            if ($before['exists'] && !@unlink($path)) {
                throw new FVPlusStorageException('Request failed.');
            }
            continue;
        }
        $contents = $output . "\n";
        $compiledScan = fvplusThemeWorkspaceScanCss($contents);
        if ($compiledScan['severe'] !== []) {
            throw new RuntimeException(implode(' ', $compiledScan['severe']));
        }
        if (!$before['exists'] || $before['content'] !== $contents || $before['mode'] === 0) {
            writeDurableFileAtomic($path, $contents);
        }
    }
}
