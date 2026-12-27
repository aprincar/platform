import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewMatrix } from './matrix.mjs';
const read = (name) => JSON.parse(readFileSync(name, 'utf8'));
const draft = read('content/curriculum-bncc/draft-official-review.json');
const registry = read('games/official/dist/registry.json');
test('each skill has an explicit review decision pending for every relevant age band', () => {
  const rows = reviewMatrix(registry, draft);
  assert.equal(new Set(rows.map((r) => r.game)).size, 14);
  assert.equal(new Set(rows.map((r) => r.skill)).size, 19);
  const shapes = rows.filter(
    (r) => r.game === 'aprincar.color-match' && r.skill === 'perception.shapes.match',
  );
  assert.deepEqual(
    shapes.flatMap((r) => r.ages),
    [2, 3, 4, 5],
  );
  assert.ok(shapes.every((r) => r.secondary && r.code === null && r.status === 'pending'));
  for (const item of registry)
    for (const skill of [...item.skills, ...item.secondarySkills]) {
      for (let age = item.ageGuidance.min; age <= item.ageGuidance.max; age++) {
        const matches = rows.filter((r) => r.game === item.id && r.skill === skill && r.ages.includes(age));
        assert.ok(matches.length);
        assert.ok(
          matches.every((m) => m.status === 'pending' && m.reviewer === null && m.transfer.length > 10),
        );
        assert.deepEqual(
          matches.map((r) => r.code),
          draft.skills.find((s) => s.id === skill).references.length
            ? draft.skills.find((s) => s.id === skill).references
            : [null],
        );
      }
    }
  assert.deepEqual([...new Set(rows.filter((r) => !r.code).map((r) => r.skill))].sort(), [
    'perception.shapes.match',
    'writing.copy-letter',
    'writing.cursive.join',
  ]);
  assert.ok(rows.every((row) => (row.code ? row.page === draft.sourcePages[row.code] : row.page === null)));
});
test('missing page, skill, transfer or invalid scope cannot be silently omitted', () => {
  assert.throws(() => reviewMatrix(registry, { ...draft, sourcePages: {} }), /page/);
  assert.throws(() => reviewMatrix(registry, { ...draft, skills: [] }), /skill/);
  assert.throws(() => reviewMatrix([{ ...registry[0], id: 'new' }], draft), /transfer/);
  assert.throws(() => reviewMatrix([{ ...registry[0], ageGuidance: { min: 2, max: 15 } }], draft), /age/);
  assert.throws(() => reviewMatrix(registry, { ...draft, status: 'approved' }), /pending/);
});
