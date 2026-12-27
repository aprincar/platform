import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test('external extensions cannot write evidence or rewards, regardless of trust label', async ({ page }) => {
  await completeOnboarding(page, 'Perfil de teste');
  const results = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ id: string }[]>((resolve, reject) => {
      const request = database.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const readCount = (store: string) =>
      new Promise<number>((resolve, reject) => {
        const request = database.transaction(store).objectStore(store).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const before = await Promise.all(['evidence', 'rewards', 'skillStates'].map(readCount));
    const load = new Function('return import("/src/game-services.ts")') as () => Promise<any>;
    const { createGameServices } = await load();
    const gameId = 'author.example';
    const manifest = { id: gameId, contributes: { skills: ['math.counting.1-10'] }, permissions: [] };
    const rejected: boolean[] = [];
    for (const trust of ['community', 'curated', 'experimental']) {
      const service = createGameServices(rows[0].id, gameId, trust);
      await service.handle({ type: 'session.start' }, manifest);
      for (const message of [
        {
          type: 'evidence.submit',
          requestId: 'evidence',
          payload: {
            skillId: 'math.counting.1-10',
            result: 'success',
            independent: true,
            assistance: 'none',
            difficulty: 0.5,
            confidence: 0.8,
          },
        },
        { type: 'reward.request', requestId: 'reward', payload: { reason: 'play', amount: 1 } },
      ]) {
        try {
          await service.handle(message, manifest);
          rejected.push(false);
        } catch {
          rejected.push(true);
        }
      }
      await service.finish();
    }
    const after = await Promise.all(['evidence', 'rewards', 'skillStates'].map(readCount));
    database.close();
    return { rejected, before, after };
  });
  expect(results.rejected).toEqual([true, true, true, true, true, true]);
  expect(results.after).toEqual(results.before);
});
