import { test, expect } from '@playwright/test';

test('failed offline writes do not consume the session quota and can be retried', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'storage-retry-fixture';
    const gameId = 'aprincar.counting-animals';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      createdAt: new Date().toISOString(),
    });
    const manifest = { id: gameId, contributes: { skills: [] }, permissions: ['storage'] };
    const set = { type: 'storage.set', payload: { key: 'fixture', value: 42 } };
    const remove = { type: 'storage.remove', payload: { key: 'fixture' } };
    const simulate = async (method: 'put' | 'delete', message: any) => {
      const service = createGameServices(profileId, gameId, 'official');
      const original = IDBObjectStore.prototype[method];
      let failedWithQuota = 0;
      try {
        (IDBObjectStore.prototype as any)[method] = function (...args: any[]) {
          if (this.name === 'gameState') throw new DOMException('Fixture quota', 'QuotaExceededError');
          return Reflect.apply(original, this, args);
        };
        for (let i = 0; i < 120; i++) {
          try {
            await service.handle(message, manifest);
          } catch (error) {
            if ((error as Error).name === 'QuotaExceededError') failedWithQuota++;
          }
        }
      } finally {
        (IDBObjectStore.prototype as any)[method] = original;
      }
      try {
        return { failedWithQuota, retry: await service.handle(message, manifest) };
      } catch (error) {
        return { failedWithQuota, error: (error as Error).message };
      }
    };
    const setResult = await simulate('put', set);
    const stored = (await db.gameState.get(`${profileId}:${gameId}:fixture`))?.value;
    const removeResult = await simulate('delete', remove);
    const remains = !!(await db.gameState.get(`${profileId}:${gameId}:fixture`));
    return { setResult, stored, removeResult, remains };
  }, process.cwd());
  expect(result).toEqual({
    setResult: { failedWithQuota: 120, retry: { saved: true } },
    stored: 42,
    removeResult: { failedWithQuota: 120, retry: { removed: true } },
    remains: false,
  });
});
