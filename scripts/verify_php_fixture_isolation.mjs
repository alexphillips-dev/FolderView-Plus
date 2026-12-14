import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-php-isolation-'));
const marker = path.join(directory, 'fixture-marker');
const expected = randomUUID();
try {
    fs.writeFileSync(marker, expected);
    const result = execFileSync('php', [
        '-r',
        '$dir = getenv("FVPLUS_TEST_CONFIG_DIR"); if (is_string($dir) && is_dir($dir)) echo @file_get_contents($dir . "/fixture-marker");'
    ], {
        env: { ...process.env, FVPLUS_TEST_CONFIG_DIR: directory },
        encoding: 'utf8',
        timeout: 10000,
        stdio: ['ignore', 'pipe', 'ignore']
    });
    if (result !== expected) throw new Error('PHP could not read the marker in the isolated test directory.');
    console.log('PHP can read isolated fixture directories supplied by Node.');
} catch {
    console.error('PHP could not verify the isolated fixture directory. Use Node and PHP on the same platform for the test suite.');
    process.exitCode = 1;
} finally {
    if (fs.existsSync(marker)) fs.unlinkSync(marker);
    fs.rmdirSync(directory);
}
