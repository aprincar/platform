import { test, expect } from '@playwright/test';

test('new reward requires an active game session while a saved acknowledgement can be replayed', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'reward-session-profile';
    const gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.4',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    const reward = { type: 'reward.request', requestId: 'saved', payload: { reason: 'round', amount: 2 } };
    const reject = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        return false;
      } catch {
        return true;
      }
    };
    const beforeSessionRejected = await reject(() =>
      service.handle({ ...reward, requestId: 'before' }, manifest),
    );
    await service.handle({ type: 'session.start' }, manifest);
    const [first, duplicate] = await Promise.all([
      service.handle(reward, manifest),
      service.handle(reward, manifest),
    ]);
    await service.finish();
    const replay = await service.handle(reward, manifest);
    const afterSessionRejected = await reject(() =>
      service.handle({ ...reward, requestId: 'after' }, manifest),
    );
    return {
      beforeSessionRejected,
      afterSessionRejected,
      first,
      duplicate,
      replay,
      count: await db.rewards.count(),
    };
  }, process.cwd());
  expect(result.beforeSessionRejected).toBe(true);
  expect(result.afterSessionRejected).toBe(true);
  expect(result.first).toEqual(result.duplicate);
  expect(result.replay).toEqual(result.first);
  expect(result.count).toBe(1);
});
