import test from 'node:test';
import assert from 'node:assert/strict';
import { evidenceMetadataForStorage, validateGameMessagePayload } from '../extension-sdk/src/protocol.ts';

test('the host accepts every workshop result and keeps which situation was practised', async () => {
  const { activities } = await import('../../games/official/src/journeys/math-workshop-content.mjs');
  const { createWorkshopEvidence } =
    await import('../../games/official/src/journeys/math-workshop-evidence.mjs');
  const { journeyGames } = await import('../../games/official/src/config/journey-games.mjs');
  const game = journeyGames.find((item: { slug: string }) => item.slug === 'math-workshop')!;
  const manifest = {
    id: game.id,
    version: game.version,
    permissions: game.permissions,
    optionalPermissions: [],
    contributes: { skills: [game.skillId], secondarySkills: game.secondarySkills },
  } as unknown as Parameters<typeof validateGameMessagePayload>[1];
  let count = 0;
  for (const activity of activities)
    for (const variation of activity.variations) {
      const { payload, requestId } = createWorkshopEvidence({}).prepare({
        taskId: variation.id,
        skillId: activity.skillId,
        attempts: 1,
        helped: false,
        outcome: true,
      })!;
      const verdict = validateGameMessagePayload({ type: 'evidence.submit', requestId, payload }, manifest);
      assert.deepEqual(verdict, { ok: true }, variation.id);
      assert.deepEqual(evidenceMetadataForStorage(payload.metadata, game.id, payload.skillId), {
        target: variation.id,
      });
      count++;
    }
  assert.equal(count, 29);
});
