import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/scripts/folderviewplus.utils.js');

const repoRoot = path.resolve(process.cwd());
const fixturesDir = path.join(repoRoot, 'tests/fixtures/imports');

const loadFixture = (filename) => {
    const raw = fs.readFileSync(path.join(fixturesDir, filename), 'utf8');
    return JSON.parse(raw);
};

test('import corpus: rejects schema payload with invalid type marker', () => {
    const parsed = utils.parseImportPayload(loadFixture('schema-invalid-type.json'), 'docker');
    assert.equal(parsed.ok, false);
    assert.match(parsed.error || '', /type .* invalid/i);
});

test('import corpus: rejects schema payload missing required type metadata', () => {
    const parsed = utils.parseImportPayload(loadFixture('schema-missing-type.json'), 'docker');
    assert.equal(parsed.ok, false);
    assert.match(parsed.error || '', /missing required type metadata/i);
});

test('import corpus: rejects schema payload when declared type mismatches expected type', () => {
    const parsed = utils.parseImportPayload(loadFixture('schema-type-mismatch.json'), 'docker');
    assert.equal(parsed.ok, false);
    assert.match(parsed.error || '', /does not match/i);
});

test('import corpus: rejects malformed single-folder schema payload', () => {
    const parsed = utils.parseImportPayload(loadFixture('schema-single-invalid-folder.json'), 'docker');
    assert.equal(parsed.ok, false);
    assert.match(parsed.error || '', /missing a valid folder object/i);
});

test('import corpus: legacy empty-object payload stays non-throwing and deterministic', () => {
    const parsed = utils.parseImportPayload(loadFixture('legacy-empty-object.json'), 'docker');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.legacy, true);
    assert.equal(parsed.mode, 'full');
    assert.deepEqual(parsed.folders, {});
});

test('full import rejects missing and malformed maps before an empty replacement plan is possible', () => {
    const envelope = loadFixture('folderview-plus-schema1-full.json');
    for (const folders of [undefined, null, 'not a folder map', { one: { name: 'One' }, bad: false }]) {
        const input = { ...envelope, folders };
        if (folders === undefined) delete input.folders;
        assert.deepEqual(utils.parseImportPayload(input, 'docker'), { ok: false, error: 'Invalid import format.' });
    }
    assert.equal(utils.parseImportPayload({ metadata: 'Another application export' }, 'docker').ok, false);
    assert.equal(utils.parseImportPayload({ docker: { malformed: false } }, 'docker').ok, false);
});

test('full import still distinguishes intentional empty maps and indexed historical exports', () => {
    const envelope = loadFixture('folderview-plus-schema1-full.json');
    const existing = { first: { name: 'First' } };
    for (const folders of [{}, []]) {
        const parsed = utils.parseImportPayload({ ...envelope, folders }, 'docker');
        assert.equal(parsed.ok, true);
        assert.deepEqual(utils.buildImportPlan(existing, parsed, 'replace').operations.deletes, ['first']);
    }
    const indexed = utils.parseImportPayload({ ...envelope, folders: [{ name: 'Numeric fixture folder' }] }, 'docker');
    assert.equal(indexed.ok, true);
    assert.equal(indexed.folders['0'].name, 'Numeric fixture folder');
});
