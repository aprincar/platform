import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('crosswalk validator enforces Aprincar Skill and BNCC reference catalogs', () => {
  const source = fs.readFileSync(new URL('../scripts/validate.mjs', import.meta.url), 'utf8');
  assert.match(source, /skill-ids\.json/);
  assert.match(source, /bncc-v1\.json/);
  assert.match(source, /duplicate/i);
});

import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

function runWithMappings(mappings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-bncc-'));
  const file = path.join(dir, 'mappings.json');
  fs.writeFileSync(file, JSON.stringify(mappings));
  const result = spawnSync(process.execPath, ['scripts/validate.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, APRINCAR_MAPPINGS_FILE: file },
    encoding: 'utf8',
  });
  fs.rmSync(dir, { recursive: true, force: true });
  return result;
}

test('validator rejects an unknown Aprincar Skill ID', () => {
  const valid = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  const result = runWithMappings([{ ...valid[0], skillId: 'math.not-a-real-skill' }]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unknown skill/i);
});

test('validator rejects an unknown BNCC reference code', () => {
  const valid = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  const result = runWithMappings([
    { ...valid[0], reference: { ...valid[0].reference, code: 'EF99ZZ99' } },
  ]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unknown BNCC/i);
});

test('validator rejects duplicate crosswalk relations', () => {
  const valid = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  const result = runWithMappings([valid[0], valid[0]]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate/i);
});

test('published crosswalk avoids unreviewed direct equivalence and numeric confidence', () => {
  const mappings = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  for (const mapping of mappings) {
    if (mapping.relation === 'direct') {
      assert.equal(mapping.review?.status, 'approved', mapping.skillId);
      assert.ok(mapping.review?.reviewer && mapping.review?.date, mapping.skillId);
    }
    assert.equal('confidence' in mapping, false, mapping.skillId);
    assert.ok(typeof mapping.notes === 'string' && mapping.notes.length > 0, mapping.skillId);
  }
});

test('validator rejects unsupported direct claims and arbitrary confidence', () => {
  const valid = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  const direct = runWithMappings([{ ...valid[0], relation: 'direct' }]);
  assert.notEqual(direct.status, 0);
  assert.match(direct.stderr, /direct.*review/i);
  const claimedReview = runWithMappings([
    { ...valid[0], relation: 'direct', review: { status: 'approved', reviewer: 'exemplo', date: '2026-01-01' } },
  ]);
  assert.notEqual(claimedReview.status, 0);
  const confidence = runWithMappings([{ ...valid[0], confidence: 0.99 }]);
  assert.notEqual(confidence.status, 0);
  assert.match(confidence.stderr, /confidence/i);
});

test('validator requires explanatory notes and catalog stage and grade', () => {
  const valid = JSON.parse(fs.readFileSync(new URL('../mappings.json', import.meta.url), 'utf8'));
  for (const mapping of [
    { ...valid[0], notes: '  ' },
    { ...valid[0], reference: { ...valid[0].reference, stage: undefined } },
    { ...valid[2], reference: { ...valid[2].reference, grade: undefined } },
  ]) assert.notEqual(runWithMappings([mapping]).status, 0);
});
