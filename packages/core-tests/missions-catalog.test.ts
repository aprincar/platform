import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, WORLDS, missionsForAge } from '../../apps/app/src/worlds.ts';

test('offline mission catalog has unique stable IDs and valid worlds', () => {
  assert.equal(MISSIONS.length, 11);
  assert.equal(new Set(MISSIONS.map((mission) => mission.id)).size, MISSIONS.length);
  for (const mission of MISSIONS) {
    assert.ok(WORLDS.some((world) => world.id === mission.worldId));
    assert.ok(mission.title.trim() && mission.prompt.trim());
    assert.ok(mission.category.trim());
  }
  assert.equal(MISSIONS.filter((mission) => mission.worldId === 'quantities').length, 3);
  assert.equal(MISSIONS.filter((mission) => mission.worldId === 'logic').length, 3);
});

test('two and three year olds get only missions without reading, syllables or small loose objects', () => {
  assert.deepEqual(
    missionsForAge(2).map((mission) => mission.id),
    ['mission-quantities-3', 'mission-logic-2', 'mission-spatial-2'],
  );
  // The first beta saved an empty age as 0. There must always be one to show.
  for (const age of [undefined, 0, NaN, 1]) assert.deepEqual(missionsForAge(age), missionsForAge(2));
  assert.equal(missionsForAge(4).length, MISSIONS.length);
});
