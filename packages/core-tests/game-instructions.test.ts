import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAME_INSTRUCTIONS } from '../../apps/app/src/game-instructions.ts';

test('every official game has a short plain-language instruction', () => {
  const registry = JSON.parse(
    fs.readFileSync(new URL('../../apps/app/public/registry.json', import.meta.url), 'utf8'),
  );
  const expected = new Set([
    ...registry.map((entry: { id: string }) => entry.id),
    'aprincar.letter-sound-explorer',
    'aprincar.syllable-listening',
    'aprincar.word-builder',
    'aprincar.math-workshop',
    'aprincar.math-lab',
    'aprincar.reading-workshop',
    'aprincar.reading-lab',
  ]);
  assert.deepEqual(Object.keys(GAME_INSTRUCTIONS).sort(), [...expected].sort());
  for (const instruction of Object.values(GAME_INSTRUCTIONS)) {
    assert.ok(instruction.length > 0 && instruction.length <= 200);
  }
});
