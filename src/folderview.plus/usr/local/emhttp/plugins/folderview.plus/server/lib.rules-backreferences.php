<?php
require_once __DIR__ . '/lib.rules-legacy-escapes.php';
function fvplusRuleUsesLegacyRegex(array $rule): bool {
    return ($rule['kind'] ?? 'name_regex') === 'name_regex' && ($rule['regexMode'] ?? '') === 'legacy';
}
function fvplusTranslateRuleBackreferences(string $pattern, bool $legacy = false): string {
    if (!preg_match('/\\\\[0-9kg]/', $pattern)) return $pattern;
    $tokens = '/\\\\(?:[0-9]+|k<[A-Za-z_][A-Za-z_0-9]*>|.)|\(\?<[=!]|\(\?<((?:[\w$\x80-\xff]|\\\\u(?:[a-fA-F0-9]{4}|\{[a-fA-F0-9]+\}))+)>|\(\?[:=!]|\(|\)|\[|\]/s';
    [$captureCount, $hasNamed] = $legacy ? fvplusLegacyRegexCaptureInfo($pattern, $tokens) : [0, false];
    $inClass = false; $depth = 0; $lookbehinds = [];
    return preg_replace_callback($tokens,
        static function (array $match) use (&$inClass, &$depth, &$lookbehinds, $legacy, $captureCount, $hasNamed): string {
            $token = $match[0];
            if ($legacy && ($token === '\\g' || (!$hasNamed && str_starts_with($token, '\\k')))) return substr($token, 1);
            $group = substr($token, 1);
            if ($legacy && $token[0] === '\\' && ctype_digit($group)
                && ($inClass || $group[0] === '0' || (int)$group > $captureCount)) return fvplusTranslateLegacyDecimalEscape($token);
            if ($token === '[' || $token === ']') {
                $inClass = $token === '[';
            } elseif ($inClass) {
                return $token;
            } elseif ($token[0] === '(') {
                ++$depth;
                if ($token === '(?<=' || $token === '(?<!') $lookbehinds[$depth] = true;
            } elseif ($token === ')') {
                unset($lookbehinds[$depth--]);
            } elseif (!$lookbehinds && $group !== '') {
                if ($group[0] >= '1' && $group[0] <= '9') {
                    return '(?(' . $group . ')\\g{' . $group . '}|)';
                }
                if (str_starts_with($token, '\\k<')) {
                    $group = substr($token, 3, -1);
                    return "(?(<$group>)\\k<$group>|)";
                }
            }
            return $token;
        }, $pattern) ?? $pattern;
}
