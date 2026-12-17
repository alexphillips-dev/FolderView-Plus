import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const write = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); };
const fixture = (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-tooling-path-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
};
const bash = (dir, args, env = {}) => execFileSync('bash', args, {
    cwd: dir, encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe']
});

test('branch protection prepares both request files on a fresh checkout without a tmp directory', t => {
    const dir = fixture(t);
    for (const file of ['scripts/lib.sh', 'scripts/apply_branch_protection.sh']) {
        write(path.join(dir, file), fs.readFileSync(path.join(root, file), 'utf8'));
    }
    const output = bash(dir, ['-c', `
        gh() {
            [[ "$1" == api && "$3" == PUT && "$7" == --input && -s "$8" ]] || return 1
            basename "$8" >> requests
        }
        source scripts/apply_branch_protection.sh
    `], { FVPLUS_GITHUB_REPO: 'fixture/only' });
    assert.match(output, /fixture\/only/);
    assert.equal(fs.readFileSync(path.join(dir, 'requests'), 'utf8'), 'main.json\ndev.json\n');
    assert.deepEqual(fs.readdirSync(path.join(dir, 'tmp')), []);
});

for (const outputDirectory of ['archive', 'custom-output']) {
    test(`whole synthetic package validates staged files before publishing to ${outputDirectory}`, (t) => {
        const dir = fixture(t);
        for (const file of ['pkg_build.sh', 'scripts/lib.sh', 'folderview.plus.plg', 'folderview.plus.xml']) {
            write(path.join(dir, file), fs.readFileSync(path.join(root, file), 'utf8'));
        }
        const pluginRoot = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus';
        const shippedFile = `${pluginRoot}/fixture.txt`;
        write(path.join(dir, shippedFile), 'Synthetic payload only\n');
        write(path.join(dir, '.gitignore'), 'tmp/\n');
        write(path.join(dir, pluginRoot, 'tmp/ignored-sentinel.txt'), 'Untracked fixture data\n');
        execFileSync('git', ['init', '-q'], { cwd: dir });
        execFileSync('git', ['add', '--', shippedFile], { cwd: dir });
        for (const name of ['icon_asset_pack_guard', 'ensure_plg_changes_entry', 'release_guard']) {
            write(path.join(dir, `scripts/${name}.sh`), '#!/usr/bin/env bash\nexit 0\n');
        }
        write(path.join(dir, 'scripts/generate_runtime_integrity_manifest.mjs'), '');
        write(path.join(dir, 'fake-bin/node'), '#!/usr/bin/env bash\nif [[ -n "${FVPLUS_SBOM_FILE:-}" ]]; then printf "staged SBOM\\n" > "$FVPLUS_SBOM_FILE"; fi\n');
        fs.chmodSync(path.join(dir, 'fake-bin/node'), 0o755);
        write(path.join(dir, 'scripts/install_smoke.sh'), `#!/usr/bin/env bash
set -euo pipefail
source scripts/lib.sh
archive="$(fvplus::archive_file "$PWD" "$(fvplus::read_plg_version "$FVPLUS_PLG_FILE")")"
test -f "$archive"
test ! -e "$PWD/${outputDirectory}/$(basename "$archive")"
printf '%s' "$archive" > smoke-archive.txt
tar -tf "$archive" > smoke-contents.txt
`);
        bash(dir, ['pkg_build.sh', '--branch', 'dev', '--output-dir', outputDirectory, '--no-prune-archives', '--install-smoke'], {
            PATH: `${path.join(dir, 'fake-bin')}${path.delimiter}${process.env.PATH || ''}`,
            FVPLUS_HISTORICAL_REBUILD: '1', FVPLUS_VERSION_OVERRIDE: '2020.01.01.01', FVPLUS_ARCHIVE_DIR: ''
        });
        const stagedArchive = fs.readFileSync(path.join(dir, 'smoke-archive.txt'), 'utf8');
        assert.match(path.relative(path.join(dir, 'tmp'), stagedArchive).split(path.sep).join('/'), /^build\.[^/]+\/archive\/folderview\.plus-2020\.01\.01\.01\.txz$/);
        assert.equal(fs.existsSync(stagedArchive), false);
        assert.equal(fs.existsSync(path.join(dir, outputDirectory, path.basename(stagedArchive))), true);
        const entries = fs.readFileSync(path.join(dir, 'smoke-contents.txt'), 'utf8').trim().split('\n');
        assert.ok(entries.includes('./usr/local/emhttp/plugins/folderview.plus/fixture.txt'));
        assert.ok(entries.every(entry => !entry.includes('ignored-sentinel.txt')));
    });
}

test('shared and install-smoke path classification follows executable runtime instead of mount location', (t) => {
    const dir = fixture(t);
    write(path.join(dir, 'lib.sh'), fs.readFileSync(path.join(root, 'scripts/lib.sh'), 'utf8'));
    const smoke = fs.readFileSync(path.join(root, 'scripts/install_smoke.sh'), 'utf8');
    const predicate = smoke.match(/^command_uses_windows_path_translation\(\) \{[\s\S]*?^\}/m)?.[0];
    assert.ok(predicate, 'exercise the actual smoke runtime predicate');
    write(path.join(dir, 'probe.sh'), `#!/usr/bin/env bash
set -euo pipefail
source ./lib.sh
${predicate}
wslpath() { printf 'WINDOWS:%s\\n' "$2"; }
for command_path in /usr/bin/node /mnt/c/tools/node /mnt/c/tools/php /mnt/c/tools/node.exe /tmp/fvplus-bash-shims/node; do
  printf '%s|' "$(fvplus::path_for_command "$command_path" /tmp/fixture.js)"
  if command_uses_windows_path_translation "$command_path"; then printf 'windows\\n'; else printf 'native\\n'; fi
done
`);
    assert.deepEqual(bash(dir, ['probe.sh']).trim().split('\n'), [
        '/tmp/fixture.js|native', '/tmp/fixture.js|native', '/tmp/fixture.js|native',
        'WINDOWS:/tmp/fixture.js|windows', 'WINDOWS:/tmp/fixture.js|windows'
    ]);
});
