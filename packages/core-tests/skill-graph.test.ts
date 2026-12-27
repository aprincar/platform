import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SKILLS, getSkill } from '../skill-graph/src/index.ts';

test('ships a unique, internally consistent 51-skill starter graph', () => {
  assert.equal(SKILLS.length, 51);
  const context = getSkill('literacy.word.assemble-context');
  assert.equal(context?.evidenceMode, 'observational');
  assert.deepEqual(context?.prerequisites, ['literacy.word.assemble-model']);
  assert.deepEqual(context?.ageGuidance, { min: 6, max: 8 });
  assert.equal(new Set(SKILLS.map((skill) => skill.id)).size, SKILLS.length);
  for (const skill of SKILLS)
    for (const prerequisite of skill.prerequisites)
      assert.ok(getSkill(prerequisite), `${skill.id} references missing ${prerequisite}`);
});

test('official game ages stay within the declared skill age envelope', () => {
  const registry = JSON.parse(
    fs.readFileSync(new URL('../../apps/app/public/registry.json', import.meta.url), 'utf8'),
  );

  for (const entry of registry) {
    if (entry.trust !== 'official') continue;

    const skillIds = [...(entry.skills ?? []), ...(entry.secondarySkills ?? [])];
    assert.ok(skillIds.length > 0, `${entry.id} has no learning skills`);

    const definitions = skillIds.map((id: string) => {
      const skill = getSkill(id);
      assert.ok(skill, `${entry.id} references unknown skill ${id}`);
      assert.ok(skill.ageGuidance, `${id} has no age guidance`);
      return skill;
    });

    const envelopeMin = Math.min(...definitions.map((skill) => skill.ageGuidance!.min));
    const envelopeMax = Math.max(...definitions.map((skill) => skill.ageGuidance!.max));
    assert.ok(entry.ageGuidance, `${entry.id} has no game age guidance`);
    assert.ok(
      entry.ageGuidance.min >= envelopeMin,
      `${entry.id} starts below its declared skill envelope (${envelopeMin})`,
    );
    assert.ok(
      entry.ageGuidance.max <= envelopeMax,
      `${entry.id} extends beyond its declared skill envelope (${envelopeMax})`,
    );
  }
});

test('curriculum skill catalog stays aligned with the published skill graph', () => {
  const ids = JSON.parse(
    fs.readFileSync(new URL('../../content/curriculum-bncc/schemas/skill-ids.json', import.meta.url), 'utf8'),
  ) as string[];
  assert.deepEqual([...ids].sort(), SKILLS.map((skill) => skill.id).sort());
});

test('every skill declared by an official game has a draft review record', async () => {
  const { games } = await import('../../games/official/src/config/games.mjs');
  const draft = JSON.parse(
    fs.readFileSync(
      new URL('../../content/curriculum-bncc/draft-official-review.json', import.meta.url),
      'utf8',
    ),
  ) as {
    status: string;
    source: string;
    sourcePages: Record<string, number>;
    skills: { id: string; references: string[]; note: string }[];
  };
  const official = [
    ...new Set(
      games.flatMap((game: { skillId: string; secondarySkills?: string[] }) => [
        game.skillId,
        ...(game.secondarySkills ?? []),
      ]),
    ),
  ].sort();
  assert.equal(draft.status, 'pending-review');
  assert.match(draft.source, /^https:\/\/basenacionalcomum\.mec\.gov\.br\//);
  assert.deepEqual(draft.skills.map((row) => row.id).sort(), official);
  for (const row of draft.skills) {
    assert.ok(row.note.length > 20, row.id);
    assert.ok(
      row.references.every(
        (code) =>
          /^(EI|EF)\d{2}[A-Z]{2}\d{2}$/.test(code) &&
          Number.isInteger(draft.sourcePages[code]) &&
          draft.sourcePages[code]! > 0,
      ),
      row.id,
    );
  }
});
