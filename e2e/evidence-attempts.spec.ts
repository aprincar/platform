import { test, expect } from '@playwright/test';

test('missing or repeated attempts remain recorded without becoming independent success', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'attempt-evidence-test';
    const gameId = 'aprincar.counting-animals';
    const skillId = 'math.counting.1-10';
    await db.profiles.put({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    const manifest = { id: gameId, contributes: { skills: [skillId] }, permissions: [] };
    await service.handle({ type: 'session.start' }, manifest);
    for (const [index, attempts] of [undefined, 3, 1].entries()) {
      await service.handle(
        {
          type: 'evidence.submit',
          requestId: `attempt-${index}`,
          payload: {
            skillId,
            result: 'success',
            independent: true,
            assistance: 'none',
            confidence: 0.9,
            difficulty: 0.5,
            ...(attempts === undefined ? {} : { attempts }),
          },
        },
        manifest,
      );
    }
    const evidence = await db.evidence.where('[profileId+skillId]').equals([profileId, skillId]).toArray();
    const state = await db.skillStates.get([profileId, skillId]);
    await service.finish();
    return {
      attempts: evidence
        .map((entry: any) => entry.attempts ?? null)
        .sort((a: number | null, b: number | null) => (a ?? 0) - (b ?? 0)),
      independent: state.independentSuccesses,
      assisted: state.assistedSuccesses,
    };
  }, process.cwd());
  expect(result.attempts).toEqual([null, 1, 3]);
  expect(result.independent).toBe(1);
  expect(result.assisted).toBe(0);
});
