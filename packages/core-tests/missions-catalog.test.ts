import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, WORLDS } from '../../apps/app/src/worlds.ts';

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
