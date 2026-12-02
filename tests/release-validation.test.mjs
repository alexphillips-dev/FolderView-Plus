import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeReleaseEvidence, reissueReleaseEvidence, releaseIdentity, RELEASE_JOBS, trustedValidationRun, verifyReleaseEvidence } from '../scripts/lib/release-evidence.mjs';
import { findReleaseEvidence, waitForWorkflow } from '../scripts/lib/github-release-validation.mjs';
import { durationReport } from '../scripts/ci_duration_report.mjs';

const repository = 'example/fixture';
const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), version: '2026.10.05.03', channel: 'main',
    archiveSha256: 'c'.repeat(64), lockSha256: 'd'.repeat(64), validationInputsSha256: 'e'.repeat(64) };
const now = Date.parse('2026-10-05T20:00:00Z');
const results = Object.fromEntries(RELEASE_JOBS.map(name => [name, { result: 'success' }]));
const evidence = () => makeReleaseEvidence(identity, results, { repository, runId: 42, now });
const run = overrides => ({ id: 42, head_sha: identity.commit, repository: { full_name: repository },
    head_repository: { full_name: repository }, path: '.github/workflows/ci.yml', event: 'workflow_dispatch',
    head_branch: `fvplus-release-candidate-${identity.commit}`, status: 'completed', conclusion: 'success', ...overrides });

test('reissuing receipts cannot renew the original qualification expiry', () => {
    const options = { repository, runId: 43, now: now + 23 * 3600000 };
    const reissued = reissueReleaseEvidence(evidence(), identity, options);
    assert.equal(reissued.validatedAt, evidence().validatedAt);
    assert.equal(reissued.createdAt, new Date(options.now).toISOString());
    assert.equal(reissued.runId, 43);
    const again = reissueReleaseEvidence(reissued, identity, { ...options, runId: 44, now: options.now + 60000 });
    assert.equal(again.validatedAt, evidence().validatedAt);
    assert.throws(() => verifyReleaseEvidence(again, identity, { repository, runId: 44, now: now + 25 * 3600000 }), /expired/);
    assert.throws(() => reissueReleaseEvidence(again, identity, { repository, runId: 45, now: now + 25 * 3600000 }), /expired/);
    for (const overrides of [{ profile: 'release-v2' }, { validatedAt: undefined },
        { validatedAt: new Date(now + 1).toISOString() }]) {
        assert.throws(() => verifyReleaseEvidence({ ...evidence(), ...overrides }, identity, { repository, runId: 42, now }));
    }
});

test('duration reporting uses completed job timestamps without treating pending jobs as zero', () => {
    const report = durationReport([{ name: 'Fixture (chromium)', conclusion: 'success',
        started_at: '2026-10-05T20:00:00Z', completed_at: '2026-10-05T20:01:30Z' },
        { name: 'Quality', status: 'in_progress', started_at: '2026-10-05T20:01:30Z' }], results);
    assert.match(report, /success \| 90.0/);
    assert.match(report, /in_progress \| Pending/);
});

test('validation evidence binds every candidate input and rejects stale or skipped checks', () => {
    assert.deepEqual(verifyReleaseEvidence(evidence(), identity, { repository, runId: 42, now }), evidence());
    for (const key of Object.keys(identity)) {
        assert.throws(() => verifyReleaseEvidence({ ...evidence(), [key]: 'different' }, identity, { repository, runId: 42, now }), /differs/);
    }
    for (const name of RELEASE_JOBS) {
        for (const status of ['skipped', 'failure', 'cancelled', undefined]) {
            assert.throws(() => makeReleaseEvidence(identity, { ...results, [name]: { result: status } }, { repository, runId: 42, now }), /did not succeed/);
        }
    }
    for (const createdAt of ['invalid', new Date(now - 86400001).toISOString(), new Date(now + 60001).toISOString()]) {
        assert.throws(() => verifyReleaseEvidence({ ...evidence(), createdAt }, identity, { repository, runId: 42, now }), /timestamp/);
    }
    assert.throws(() => verifyReleaseEvidence(evidence(), identity, { repository: 'foreign/repo', runId: 42, now }));
    assert.throws(() => verifyReleaseEvidence(evidence(), identity, { repository, runId: 99, now }));
    assert.throws(() => verifyReleaseEvidence(evidence(), identity, { repository, runId: 42, now, comparisonBase: 'f'.repeat(40) }), /comparison base mismatch/);
});

test('only exact same-repository branch or qualification-tag workflow runs are trusted', () => {
    assert.equal(trustedValidationRun(run(), repository, identity.commit), true);
    for (const overrides of [{ head_sha: 'f'.repeat(40) }, { head_repository: { full_name: 'fork/fixture' } },
        { repository: { full_name: 'fork/fixture' } }, { event: 'pull_request' }, { head_branch: 'unrelated' },
        { head_branch: `fvplus-release-candidate-${'f'.repeat(40)}` }, { path: '.github/workflows/other.yml' }]) {
        assert.equal(trustedValidationRun(run(overrides), repository, identity.commit), false);
    }
});

test('artifact lookup ignores failed, foreign and expired runs and verifies downloaded run identity', async () => {
    const fresh = makeReleaseEvidence(identity, results, { repository, runId: 42 });
    let downloads = 0;
    const api = endpoint => endpoint.includes('/artifacts') ? { artifacts: [{ name: `release-validation-${identity.commit}`, expired: false }] }
        : endpoint.includes('/runs/42') ? run() : { workflow_runs: [run({ id: 43, event: 'pull_request' }), run({ id: 41, conclusion: 'failure' }), run()] };
    const command = args => { downloads++; fs.writeFileSync(path.join(args.at(-1), 'release-validation.json'), JSON.stringify(fresh)); };
    assert.deepEqual(await findReleaseEvidence(identity, repository, { api, command }), fresh);
    assert.equal(downloads, 1);
    assert.equal(await findReleaseEvidence(identity, repository, { api: () => ({ workflow_runs: [run({ id: 43, conclusion: 'failure' }), run()] }), command }), null);
    await assert.rejects(findReleaseEvidence(identity, repository, { runId: 42,
        api: endpoint => endpoint.includes('/artifacts') ? api(endpoint) : run({ run_attempt: 2 }), command }), /attempt identity/);
    assert.equal(await findReleaseEvidence(identity, repository, { api: endpoint => endpoint.includes('/artifacts')
        ? { artifacts: [{ name: `release-validation-${identity.commit}`, expired: true }] } : { workflow_runs: [run()] }, command }), null);
    assert.equal(downloads, 2, 'Expired artifacts do not add downloads');
    await assert.rejects(findReleaseEvidence(identity, repository, { runId: 42, api,
        command: args => fs.writeFileSync(path.join(args.at(-1), 'release-validation.json'), JSON.stringify({ ...fresh, runId: 99 })) }), /identity mismatch/);
});

test('workflow waits reject failure and timeout and do not accept an earlier failed dispatch', async () => {
    for (const conclusion of ['failure', 'cancelled', 'skipped']) {
        await assert.rejects(waitForWorkflow(repository, identity.commit, 'ci.yml', run().head_branch,
            { api: () => ({ workflow_runs: [run({ conclusion })] }), pause: async () => {}, attempts: 1 }), /ended with/);
    }
    await assert.rejects(waitForWorkflow(repository, identity.commit, 'ci.yml', run().head_branch,
        { api: () => ({ workflow_runs: [run({ status: 'queued' })] }), pause: async () => {}, attempts: 1 }), /bounded/);
    const accepted = await waitForWorkflow(repository, identity.commit, 'ci.yml', run().head_branch, {
        api: () => ({ workflow_runs: [run({ id: 40, conclusion: 'failure' }), run()] }), afterRunId: 40,
        pause: async () => {}, attempts: 1 });
    assert.equal(accepted.id, 42);
});

test('recent workflow runs fill gaps in the commit index without hiding a newer failure', async () => {
    const exact = run({ id: 43 });
    const foreign = run({ id: 44, head_repository: { full_name: 'fork/fixture' } });
    const api = endpoint => ({ workflow_runs: endpoint.includes('head_sha=') ? [] : [foreign, exact] });
    const accepted = await waitForWorkflow(repository, identity.commit, 'ci.yml', exact.head_branch,
        { api, pause: async () => {}, attempts: 1 });
    assert.equal(accepted.id, exact.id);

    const apiWithNewerFailure = endpoint => ({ workflow_runs: endpoint.includes('head_sha=')
        ? [run()] : [run({ id: 43, conclusion: 'cancelled' })] });
    assert.equal(await findReleaseEvidence(identity, repository, { api: apiWithNewerFailure,
        command: () => assert.fail('An older success must not supply evidence') }), null);

    const apiWithRerun = endpoint => ({ workflow_runs: endpoint.includes('head_sha=')
        ? [run({ run_attempt: 1 })] : [run({ run_attempt: 2, status: 'in_progress', conclusion: null })] });
    assert.equal(await findReleaseEvidence(identity, repository, { api: apiWithRerun,
        command: () => assert.fail('An earlier attempt must not supply evidence') }), null);
});

test('ordinary evidence lookup skips unreadable receipts and explicit verification fails closed', async () => {
    const fresh = makeReleaseEvidence(identity, results, { repository, runId: 42 });
    const api = endpoint => {
        if (endpoint.includes('/artifacts')) return { artifacts: [{ name: `release-validation-${identity.commit}` }] };
        if (endpoint.endsWith('/runs/43')) return run({ id: 43 });
        return { workflow_runs: [run({ id: 45 }), run({ id: 44 }), run({ id: 43 }), run()] };
    };
    const calls = [];
    const command = args => {
        const runId = Number(args[2]);
        const receipt = path.join(args.at(-1), 'release-validation.json');
        calls.push(runId);
        if (runId === 45) throw new Error('Artifact was removed during download');
        if (runId === 44) return;
        fs.writeFileSync(receipt, runId === 43 ? '{' : JSON.stringify(fresh));
    };
    assert.deepEqual(await findReleaseEvidence(identity, repository, { api, command }), fresh);
    assert.deepEqual(calls, [45, 44, 43, 42]);
    await assert.rejects(findReleaseEvidence(identity, repository, { api, command, runId: 43 }), SyntaxError);
    const withCancelledRun = endpoint => endpoint.includes('/artifacts') ? api(endpoint)
        : { workflow_runs: [run({ id: 45 }), run({ id: 44, conclusion: 'cancelled' }), run()] };
    assert.equal(await findReleaseEvidence(identity, repository, { api: withCancelledRun, command }), null);
    assert.deepEqual(calls, [45, 44, 43, 42, 43, 45]);
});

test('candidate identity binds committed bytes above the Git subprocess buffer limit', t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-evidence-fixture-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe' });
    git('init'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.com');
    fs.mkdirSync(path.join(directory, 'archive'));
    fs.writeFileSync(path.join(directory, 'folderview.plus.plg'), '<!ENTITY version "2026.10.05.03">\n<!ENTITY pluginURL "https://example.com/main/folderview.plus.plg">\n');
    fs.writeFileSync(path.join(directory, 'package-lock.json'), '{}\n');
    const archive = path.join(directory, 'archive/folderview.plus-2026.10.05.03.txz');
    const packageBytes = Buffer.alloc(16 * 1024 * 1024 + 1, 0x61);
    fs.writeFileSync(archive, packageBytes);
    git('add', '.'); git('commit', '--no-verify', '-m', 'Fixture candidate');
    const first = releaseIdentity(directory);
    assert.equal(first.version, identity.version);
    packageBytes[packageBytes.length - 1] = 0x62;
    fs.writeFileSync(archive, packageBytes);
    assert.throws(() => releaseIdentity(directory), /differs from committed/);
});

test('release-note guard rejects disagreement between curated notes and the published manifest', { skip: process.platform === 'win32' }, t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-notes-fixture-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'docs/releases'), { recursive: true });
    fs.mkdirSync(path.join(directory, '.github/workflows'), { recursive: true });
    for (const name of ['lib.sh', 'build_release_notes.sh', 'release_notes_consistency_guard.sh', 'publish_github_release.sh']) {
        fs.copyFileSync(path.join(process.cwd(), 'scripts', name), path.join(directory, 'scripts', name));
    }
    fs.writeFileSync(path.join(directory, '.github/workflows/release-on-main.yml'), 'bash scripts/build_release_notes.sh\nbash scripts/publish_github_release.sh "$TAG" "$ARCHIVE" "$CHECKSUM" release_notes.md\n');
    const notes = path.join(directory, 'docs/releases/2026.10.05.03.md');
    fs.writeFileSync(notes, '- Fix: Current behavior.\n');
    fs.writeFileSync(path.join(directory, 'folderview.plus.plg'), '<!ENTITY version "2026.10.05.03">\n<CHANGES><![CDATA[\n###2026.10.05.03\n- Fix: Current behavior.\n]]></CHANGES>\n');
    const git = (...args) => execFileSync('git', args, { cwd: directory, stdio: 'pipe' });
    git('init'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.com');
    git('add', '.'); git('commit', '--no-verify', '-m', 'Notes fixture');
    const check = () => execFileSync('bash', ['scripts/release_notes_consistency_guard.sh'], {
        cwd: directory, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, FVPLUS_REQUIRE_EXPLICIT_RELEASE_NOTES: '0' }
    });
    assert.match(check(), /guard passed/);
    fs.writeFileSync(notes, '- Fix: Different behavior.\n');
    assert.throws(check, error => String(error.stderr).includes('CHANGES and curated release notes disagree'));
});

test('curated notes round-trip XML characters, paragraphs and backslashes through manifest validation', { skip: process.platform === 'win32' }, t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-notes-roundtrip-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'scripts'));
    fs.mkdirSync(path.join(directory, 'docs/releases'), { recursive: true });
    fs.mkdirSync(path.join(directory, '.github/workflows'), { recursive: true });
    for (const name of ['lib.sh', 'build_release_notes.sh', 'ensure_plg_changes_entry.sh', 'release_note_categories.sh', 'release_notes_consistency_guard.sh', 'publish_github_release.sh']) {
        fs.copyFileSync(path.join(process.cwd(), 'scripts', name), path.join(directory, 'scripts', name));
    }
    const categories = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/release-note-categories.json';
    fs.mkdirSync(path.join(directory, path.dirname(categories)), { recursive: true });
    fs.copyFileSync(categories, path.join(directory, categories));
    fs.copyFileSync(path.join(process.cwd(), '.github/workflows/release-on-main.yml'), path.join(directory, '.github/workflows/release-on-main.yml'));
    const manifest = path.join(directory, 'folderview.plus.plg');
    const notes = path.join(directory, 'docs/releases/2026.10.05.03.md');
    const original = '<?xml version="1.0"?>\n<!DOCTYPE PLUGIN [\n<!ENTITY version "2026.10.05.03">\n]>\n<PLUGIN>\n<CHANGES>\n###2026.10.05.02\n- Fix: Previous release.\n</CHANGES>\n</PLUGIN>\n';
    const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe' });
    git('init'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.com');
    git('commit', '--allow-empty', '--no-verify', '-m', 'Notes fixture');
    const bash = (...args) => execFileSync('bash', args, {
        cwd: directory, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, FVPLUS_REQUIRE_EXPLICIT_RELEASE_NOTES: '1' }
    });
    for (const body of [
        '- Fix: Preserve the first Markdown bullet.\n\n- Test: Preserve the next paragraph.',
        String.raw`- Fix: Explain C:\temp, \n, Docker & VM, <value> and the literal string &amp;.`
    ]) {
        fs.writeFileSync(manifest, original);
        fs.writeFileSync(notes, `${body}\n`);
        assert.match(bash('scripts/ensure_plg_changes_entry.sh', '--check-only'), /Validated curated release notes/);
        assert.equal(fs.readFileSync(manifest, 'utf8'), original);
        assert.match(bash('scripts/ensure_plg_changes_entry.sh'), /Inserted CHANGES entry/);
        const encodedBody = body.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
        assert.ok(fs.readFileSync(manifest, 'utf8').includes(encodedBody));
        assert.match(bash('scripts/release_notes_consistency_guard.sh'), /guard passed/);
        assert.match(bash('scripts/ensure_plg_changes_entry.sh', '--check-only'), /already present/);
        const rendered = fs.readFileSync(manifest, 'utf8');
        fs.writeFileSync(notes, '- Fix: Different updated notes.\n');
        assert.throws(() => bash('scripts/ensure_plg_changes_entry.sh', '--check-only'), /CHANGES and curated release notes disagree/);
        assert.equal(fs.readFileSync(manifest, 'utf8'), rendered);
        fs.unlinkSync(notes);
        bash('scripts/build_release_notes.sh', '--version', '2026.10.05.03', '--output', 'notes.md');
        assert.ok(fs.readFileSync(path.join(directory, 'notes.md'), 'utf8').includes(body));
    }
    fs.writeFileSync(manifest, original);
    fs.writeFileSync(notes, '- Unsupported tag: Rejected before compression.\n');
    assert.throws(() => bash('scripts/ensure_plg_changes_entry.sh'), /contains unsupported category tag/);
    assert.equal(fs.readFileSync(manifest, 'utf8'), original);
    for (const delimiter of ['###2026.10.05.01', '### 2026.10.05.01', '</CHANGES>', ']]>']) {
        fs.writeFileSync(notes, `- Fix: Delimiter.\n${delimiter}\n`);
        assert.throws(() => bash('scripts/ensure_plg_changes_entry.sh', '--check-only'), /reserved manifest delimiter/);
        assert.equal(fs.readFileSync(manifest, 'utf8'), original);
    }
    fs.writeFileSync(notes, '- Fix: Reject an XML control character.\u0001\n');
    assert.throws(() => bash('scripts/ensure_plg_changes_entry.sh', '--check-only'), /character forbidden in XML/);
    assert.equal(fs.readFileSync(manifest, 'utf8'), original);

    // A real package invocation must stop before any archive, checksum, or metadata can be written.
    fs.copyFileSync(path.join(process.cwd(), 'pkg_build.sh'), path.join(directory, 'pkg_build.sh'));
    fs.mkdirSync(path.join(directory, 'src/folderview.plus'), { recursive: true });
    fs.mkdirSync(path.join(directory, 'archive'));
    fs.writeFileSync(path.join(directory, 'scripts/generate_runtime_integrity_manifest.mjs'), '');
    fs.writeFileSync(path.join(directory, 'scripts/icon_asset_pack_guard.sh'), 'exit 0\n');
    const caManifest = path.join(directory, 'folderview.plus.xml');
    const publishedArchive = path.join(directory, 'archive/folderview.plus-2026.10.05.02.txz');
    fs.writeFileSync(caManifest, '<FILE/>\n');
    fs.writeFileSync(publishedArchive, 'fixture archive');
    fs.writeFileSync(publishedArchive + '.sha256', 'fixture checksum\n');
    assert.throws(() => execFileSync('bash', ['pkg_build.sh', '--branch', 'dev', '--no-validate'], {
        cwd: directory, encoding: 'utf8', stdio: 'pipe', env: {
            ...process.env, FVPLUS_VERSION_OVERRIDE: '2026.10.05.03', FVPLUS_HISTORICAL_REBUILD: '1'
        }
    }), /character forbidden in XML/);
    assert.equal(fs.readFileSync(manifest, 'utf8'), original);
    assert.equal(fs.readFileSync(caManifest, 'utf8'), '<FILE/>\n');
    assert.equal(fs.readFileSync(publishedArchive, 'utf8'), 'fixture archive');
    assert.equal(fs.readFileSync(publishedArchive + '.sha256', 'utf8'), 'fixture checksum\n');
    assert.equal(fs.readdirSync(path.join(directory, 'archive')).length, 2);

    git('add', 'folderview.plus.plg');
    git('commit', '--no-verify', '-m', 'Original fixture manifest');
    const withStaleNotes = original.replace('###2026.10.05.02', '###2026.10.05.04\n- Fix: Stale retry.\n###2026.10.05.02');
    fs.writeFileSync(manifest, withStaleNotes);
    assert.throws(() => execFileSync('bash', ['scripts/ensure_plg_changes_entry.sh'], {
        cwd: directory, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, FVPLUS_PRUNE_STALE_CHANGES: '1' }
    }), /character forbidden in XML/);
    assert.equal(fs.readFileSync(manifest, 'utf8'), withStaleNotes);

    const cdataManifest = original.replace('<CHANGES>', '<CHANGES>\n<![CDATA[').replace('</CHANGES>', ']]></CHANGES>');
    const cdataNote = '- Fix: Preserve Docker & VM and the literal string &amp;.';
    fs.writeFileSync(manifest, cdataManifest);
    fs.writeFileSync(notes, cdataNote + '\n');
    assert.match(bash('scripts/ensure_plg_changes_entry.sh'), /Inserted CHANGES entry/);
    assert.ok(fs.readFileSync(manifest, 'utf8').includes(cdataNote));
    assert.match(bash('scripts/release_notes_consistency_guard.sh'), /guard passed/);
});

test('package validation and promotion failures preserve the published release and archive retention', { skip: process.platform === 'win32' }, t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-package-staging-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const write = (file, content) => fs.writeFileSync(path.join(directory, file), content);
    const read = file => fs.readFileSync(path.join(directory, file), 'utf8');
    const copy = file => {
        fs.mkdirSync(path.join(directory, path.dirname(file)), { recursive: true });
        fs.copyFileSync(file, path.join(directory, file));
    };
    const plugin = 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus';
    for (const file of ['pkg_build.sh', 'folderview.plus.plg', 'folderview.plus.xml',
        'scripts/lib.sh', 'scripts/ensure_plg_changes_entry.sh', 'scripts/release_note_categories.sh',
        `${plugin}/release-note-categories.json`]) copy(file);
    const version = '2000.01.01.02';
    const archived = 'folderview.plus-2000.01.01.01.txz';
    for (const root of ['archive', 'docs/releases']) fs.mkdirSync(path.join(directory, root), { recursive: true });
    write(`docs/releases/${version}.md`, '- Fix: Validate the entire staged package before publishing.\n');
    write('docs/sbom.cdx.json', 'published SBOM\n');
    write(`archive/${archived}`, 'published archive\n');
    write(`archive/${archived}.sha256`, 'published checksum\n');
    write('scripts/icon_asset_pack_guard.sh', 'exit 0\n');
    write('scripts/package_page_format.mjs', '');
    write('scripts/generate_runtime_integrity_manifest.mjs', '');
    write('scripts/generate_sbom.mjs', `import fs from 'node:fs';\nfs.writeFileSync(process.env.FVPLUS_SBOM_FILE, 'staged SBOM\\n');\n`);
    write('scripts/prune_archives.sh', 'touch retention-ran\n');
    write('scripts/release_guard.sh', `set -euo pipefail
archive=folderview.plus-${version}.txz
[[ "$FVPLUS_PLG_FILE" != "$PWD/folderview.plus.plg" && "$FVPLUS_CA_TEMPLATE_FILE" != "$PWD/folderview.plus.xml" ]]
grep -q 'version "${version}"' "$FVPLUS_PLG_FILE"
grep -q '2000-01-01' "$FVPLUS_CA_TEMPLATE_FILE"
test "$(cat "$(dirname "$FVPLUS_PLG_FILE")/sbom.cdx.json")" = 'staged SBOM'
(
    cd "$FVPLUS_ARCHIVE_DIR"
    sha256sum -c "$archive.sha256"
    tar -tf "$archive" > archive-list
    grep -q release-note-categories.json archive-list
    rm archive-list
)
if [[ "$FIXTURE_REJECT_RELEASE" == 1 ]]; then echo 'fixture release rejection' >&2; exit 1; fi
`);
    write('scripts/install_smoke.sh', `set -euo pipefail
grep -q 'version "${version}"' "$FVPLUS_PLG_FILE"
test -f "$FVPLUS_ARCHIVE_DIR/folderview.plus-${version}.txz"
echo 'fixture smoke rejection' >&2
exit 1
`);
    const published = ['folderview.plus.plg', 'folderview.plus.xml', 'docs/sbom.cdx.json',
        `archive/${archived}`, `archive/${archived}.sha256`];
    const prior = published.map(read);
    const git = (...args) => execFileSync('git', args, { cwd: directory, stdio: 'pipe' });
    git('init'); git('add', 'src');
    const fixtureBin = path.join(directory, 'bin');
    fs.mkdirSync(fixtureBin);
    write('bin/mv', `#!/usr/bin/env bash
if [[ "$3" == "$PWD"/tmp/build.*/folderview.plus.plg && "$4" == "$PWD/folderview.plus.plg" ]]; then
    echo 'fixture promotion rejection' >&2
    exit 1
fi
exec /usr/bin/mv "$@"
`);
    fs.chmodSync(path.join(fixtureBin, 'mv'), 0o755);
    for (const [extraArgs, rejectRelease, message] of [
        [['--install-smoke'], '1', /fixture release rejection/],
        [['--install-smoke'], '0', /fixture smoke rejection/],
        [[], '0', /fixture promotion rejection/]
    ]) {
        assert.throws(() => execFileSync('bash', ['pkg_build.sh', '--branch', 'main', '--keep-archives', '1', ...extraArgs], {
            cwd: directory, encoding: 'utf8', stdio: 'pipe', env: {
                ...process.env, PATH: `${fixtureBin}${path.delimiter}${process.env.PATH || ''}`,
                FVPLUS_VERSION_OVERRIDE: version, FVPLUS_HISTORICAL_REBUILD: '1', FIXTURE_REJECT_RELEASE: rejectRelease
            }
        }), message);
        assert.deepEqual(published.map(read), prior);
        assert.deepEqual(fs.readdirSync(path.join(directory, 'archive')).sort(), [archived, `${archived}.sha256`]);
        assert.equal(fs.existsSync(path.join(directory, 'retention-ran')), false);
    }
});

test('historical shell release notes stop at unpadded version headings and the end of CHANGES', { skip: process.platform === 'win32' }, t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-historical-notes-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.mkdirSync(path.join(directory, 'scripts'));
    for (const name of ['lib.sh', 'build_release_notes.sh']) {
        fs.copyFileSync(path.join(process.cwd(), 'scripts', name), path.join(directory, 'scripts', name));
    }
    fs.writeFileSync(path.join(directory, 'folderview.plus.plg'), [
        '<CHANGES><![CDATA[', '###2026.10.05.10', '### Section heading', '- Fix: Recent release.',
        '###2026.10.05.9', '- Fix: Last historical release with literal &amp;.', ']]></CHANGES>', '<FILE Run="/bin/bash">',
        '###2026.10.05.08', 'Installer-only detail.', '</FILE>', ''
    ].join('\n'));
    const git = (...args) => execFileSync('git', args, { cwd: directory, stdio: 'pipe' });
    git('init'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '--allow-empty', '--no-verify', '-m', 'Historical notes');
    const render = version => {
        execFileSync('bash', ['scripts/build_release_notes.sh', '--version', version, '--output', 'notes.md'], { cwd: directory, stdio: 'pipe' });
        return fs.readFileSync(path.join(directory, 'notes.md'), 'utf8');
    };
    const recent = render('2026.10.05.10');
    assert.match(recent, /### Section heading/);
    assert.match(recent, /Recent release/);
    assert.doesNotMatch(recent, /Last historical release|Installer-only detail|<\/CHANGES>/);
    const historical = render('2026.10.05.9');
    assert.match(historical, /Last historical release with literal &amp;/);
    assert.doesNotMatch(historical, /Recent release|Installer-only detail|<\/CHANGES>/);
    assert.throws(() => render('2026.10.05.08'), /Missing CHANGES block/);
});

test('qualification dispatches independent checks on an exact tag and never promotes a failed candidate', { skip: process.platform === 'win32' }, t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-qualification-fixture-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const work = path.join(directory, 'work');
    const remote = path.join(directory, 'remote.git');
    const bin = path.join(directory, 'bin');
    const stateFile = path.join(directory, 'state.json');
    fs.mkdirSync(work); fs.mkdirSync(bin);
    const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe' }).trim();
    git('init'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.com');
    for (const name of ['release_validation.mjs', 'lib/release-evidence.mjs', 'lib/github-release-validation.mjs']) {
        const target = path.join(work, 'scripts', name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(process.cwd(), 'scripts', name), target);
    }
    fs.mkdirSync(path.join(work, 'archive'));
    fs.writeFileSync(path.join(work, '.gitignore'), 'tmp/\n');
    fs.writeFileSync(path.join(work, 'folderview.plus.plg'), '<!ENTITY version "2026.10.05.03">\n<!ENTITY pluginURL "https://example.com/main/folderview.plus.plg">\n');
    fs.writeFileSync(path.join(work, 'package-lock.json'), '{}\n');
    fs.writeFileSync(path.join(work, 'archive/folderview.plus-2026.10.05.03.txz'), 'synthetic package');
    git('add', '.'); git('commit', '--no-verify', '-m', 'Fixture base'); git('branch', '-M', 'main');
    git('init', '--bare', remote); git('remote', 'add', 'origin', remote);
    for (const branch of ['main', 'dev', 'metrics']) git('push', 'origin', `HEAD:refs/heads/${branch}`);
    git('fetch', 'origin');
    const base = git('rev-parse', 'HEAD');
    const mock = path.join(bin, 'gh.mjs');
    fs.writeFileSync(mock, `import fs from 'node:fs';
import { releaseIdentity, makeReleaseEvidence, RELEASE_JOBS } from ${JSON.stringify(new URL('file://' + path.join(work, 'scripts/lib/release-evidence.mjs')).href)};
const file=process.env.FVPLUS_MOCK_STATE, state=JSON.parse(fs.readFileSync(file)), args=process.argv.slice(2);
const tag='fvplus-release-candidate-'+state.commit, repository='example/fixture';
const metadata=(workflow)=>({id:workflow==='ci.yml'?100:workflow==='codeql.yml'?101:102,run_attempt:1,head_sha:state.commit,head_branch:tag,event:'workflow_dispatch',path:'.github/workflows/'+workflow,repository:{full_name:repository},head_repository:{full_name:repository},status:'completed',conclusion:workflow==='ci.yml'?state.result:'success'});
if(args[0]==='workflow') { const workflow=args[2]; state.dispatched.push(workflow); fs.writeFileSync(file,JSON.stringify(state)); }
else if(args[0]==='api') {
 const endpoint=args[1], workflow=endpoint.match(/workflows\\/([^/]+)\\/runs/)?.[1];
 const output=workflow?{workflow_runs:!endpoint.includes('head_sha=')&&state.dispatched.includes(workflow)?[metadata(workflow)]:[]}:endpoint.includes('/artifacts')?{artifacts:[{name:'release-validation-'+state.commit,expired:false}]}:metadata('ci.yml');
 console.log(JSON.stringify(output));
} else if(args[0]==='run'&&args[1]==='download') {
 const proof=makeReleaseEvidence(releaseIdentity(),Object.fromEntries(RELEASE_JOBS.map(name=>[name,{result:'success'}])),{repository,runId:100,comparisonBase:state.base});
 fs.writeFileSync(args.at(-1)+'/release-validation.json',JSON.stringify(proof));
} else throw Error('Unexpected mock GitHub command');
`);
    fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env bash\nexec '${process.execPath}' '${mock}' "$@"\n`, { mode: 0o755 });
    const qualify = result => {
        fs.writeFileSync(stateFile, JSON.stringify({ commit: git('rev-parse', 'HEAD'), base, result, dispatched: [] }));
        return execFileSync(process.execPath, ['scripts/release_validation.mjs', 'qualify'], { cwd: work,
            encoding: 'utf8', stdio: 'pipe', env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH,
                GITHUB_REPOSITORY: 'example/fixture', FVPLUS_MOCK_STATE: stateFile } });
    };
    fs.writeFileSync(path.join(work, 'candidate.txt'), 'qualified candidate'); git('add', '.'); git('commit', '--no-verify', '-m', 'Fixture candidate');
    assert.match(qualify('success'), /Qualified exact candidate/);
    assert.deepEqual(JSON.parse(fs.readFileSync(stateFile)).dispatched, ['codeql.yml', 'dependency-vulnerability-scan.yml', 'ci.yml']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(work, 'tmp/release-validation.json'))).commit, git('rev-parse', 'HEAD'));
    fs.writeFileSync(path.join(work, 'candidate.txt'), 'failing candidate'); git('add', '.'); git('commit', '--no-verify', '-m', 'Failing fixture candidate');
    assert.throws(() => qualify('failure'), error => String(error.stderr).includes('ended with failure'));
    assert.equal(git('--git-dir=' + remote, 'rev-parse', 'main'), base);
    const branches = git('ls-remote', '--heads', 'origin').split('\n').map(line => line.split('\t')[1]);
    assert.deepEqual(branches, ['refs/heads/dev', 'refs/heads/main', 'refs/heads/metrics']);
    assert.match(git('ls-remote', '--tags', 'origin'), new RegExp('fvplus-release-candidate-' + git('rev-parse', 'HEAD')));
});
