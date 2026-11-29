<?php
function fvplusLegacyRegexCaptureInfo(string $pattern, string $tokens): array {
    preg_match_all($tokens, $pattern, $matches, PREG_SET_ORDER);
    $count = 0;
    $hasNamed = false;
    $inClass = false;
    foreach ($matches as $match) {
        $token = $match[0];
        if ($token === '[' || $token === ']') $inClass = $token === '[';
        if ($inClass) continue;
        if ($token === '(' || isset($match[1])) $count++;
        $hasNamed = $hasNamed || isset($match[1]);
    }
    return [$count, $hasNamed];
}

function fvplusTranslateLegacyDecimalEscape(string $token): string {
    $digits = substr($token, 1);
    if (!preg_match('/\A(?:[0-3][0-7]{0,2}|[4-7][0-7]?)/', $digits, $octal)) {
        return $digits; // A legacy escape beginning with 8 or 9 is an identity escape.
    }
    return sprintf('\\x%02x', octdec($octal[0])) . substr($digits, strlen($octal[0]));
}

function fvplusTranslateLegacyClassRanges(string $pattern): string {
    if (!str_contains($pattern, '-') || !preg_match('/\\\\[dDsSwW]/', $pattern)) return $pattern;
    $classOrEscape = '/\\\\.|\[(\^?)((?:\\\\.|[^\\\\\]])*)\]/su';
    return preg_replace_callback($classOrEscape, static function (array $match): string {
        if (!isset($match[2]) || !str_contains($match[2], '-')) return $match[0];
        preg_match_all('/\\\\(?:u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|c[A-Za-z0-9_]|.)|./su', $match[2], $tokens);
        $atoms = $tokens[0];
        $isSet = static fn(string $atom): bool => strlen($atom) === 2 && $atom[0] === '\\' && str_contains('dDsSwW', $atom[1]);
        $translated = '[' . $match[1];
        for ($index = 0, $count = count($atoms); $index < $count; $index++) {
            $left = $atoms[$index];
            if ($index + 2 < $count && $atoms[$index + 1] === '-') {
                $right = $atoms[$index + 2];
                // JavaScript consumes both endpoints even if a set makes the hyphen literal.
                $translated .= $left . ($isSet($left) || $isSet($right) ? '\\-' : '-') . $right;
                $index += 2;
            } else {
                $translated .= $left === '-' ? '\\-' : $left;
            }
        }
        return $translated . ']';
    }, $pattern) ?? $pattern;
}
