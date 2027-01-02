import { test, expect } from '@playwright/test';

test('progress advances monotonically across tabs and cannot revive a deleted profile', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  const root = process.cwd();
  const setup = async (target: typeof page, create: boolean) =>
    target.evaluate(
      async ({ root, create }) => {
        const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
        const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
        const { createGameServices } = await load('/src/game-services.ts');
        const profileId = 'round-profile',
          gameId = 'aprincar.counting-animals';
        if (create)
          await db.profiles.add({
            id: profileId,
            name: 'Teste',
            age: 5,
            avatar: '⭐',
            createdAt: new Date().toISOString(),
          });
        const manifest = { id: gameId, contributes: { skills: [] }, permissions: ['storage'] };
        const service = createGameServices(profileId, gameId, 'official');
        await service.handle({ type: 'session.start' }, manifest);
        Object.assign(window, { roundFixture: { service, manifest } });
      },
      { root, create },
    );
  await setup(page, true);
  await setup(other, false);
  const send = (target: typeof page, nextLevel: number) =>
    target.evaluate(async (level) => {
      const { service, manifest } = (window as any).roundFixture;
      return service.handle(
        { type: 'storage.advanceLevel', payload: { key: 'round-progress:v1', nextLevel: level } },
        manifest,
      );
    }, nextLevel);
  await Promise.all([send(page, 10), send(other, 4)]);
  expect((await send(other, 2)).nextLevel).toBe(10);
  for (let index = 0; index < 121; index++) expect((await send(page, 10)).nextLevel).toBe(10);
  expect((await send(page, 100001)).nextLevel).toBe(100001);
  expect((await send(other, 100000)).nextLevel).toBe(100001);
  const details = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db, deleteChildProfile } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { service, manifest } = (window as any).roundFixture;
    const reject = async (message: any, alternate = manifest) => {
      try {
        await service.handle(message, alternate);
        return false;
      } catch {
        return true;
      }
    };
    const invalid = [];
    for (const nextLevel of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN])
      invalid.push(
        await reject({ type: 'storage.advanceLevel', payload: { key: 'round-progress:v1', nextLevel } }),
      );
    invalid.push(await reject({ type: 'storage.advanceLevel', payload: { key: 'other', nextLevel: 1 } }));
    invalid.push(
      await reject(
        { type: 'storage.advanceLevel', payload: { key: 'round-progress:v1', nextLevel: 1 } },
        { ...manifest, permissions: [] },
      ),
    );
    const legacy = await service.handle(
      { type: 'storage.set', payload: { key: 'legacy', value: { ok: true } } },
      manifest,
    );
    const stored = (
      await db.gameState
        .where('[profileId+extensionId+key]')
        .equals(['round-profile', manifest.id, 'round-progress:v1'])
        .first()
    ).value.nextLevel;
    await Promise.allSettled([
      deleteChildProfile('round-profile'),
      service.handle(
        { type: 'storage.advanceLevel', payload: { key: 'round-progress:v1', nextLevel: 11 } },
        manifest,
      ),
    ]);
    return {
      invalid,
      legacy,
      stored,
      profile: await db.profiles.get('round-profile'),
      rows: await db.gameState.filter((row: any) => row.profileId === 'round-profile').count(),
    };
  }, root);
  expect(details.invalid).toEqual([true, true, true, true, true, true, true]);
  expect(details.legacy.saved).toBe(true);
  expect(details.stored).toBe(100001);
  expect(details.profile).toBeUndefined();
  expect(details.rows).toBe(0);
  await other.close();
});

test('progress requires an active official session and a failed write can be retried', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'round-profile',
      gameId = 'aprincar.counting-animals';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      createdAt: new Date().toISOString(),
    });
    const manifest = { id: gameId, contributes: { skills: [] }, permissions: ['storage'] };
    const request = { type: 'storage.advanceLevel', payload: { key: 'round-progress:v1', nextLevel: 2 } };
    const rejected = async (service: any) => {
      try {
        await service.handle(request, manifest);
        return false;
      } catch {
        return true;
      }
    };
    const official = createGameServices(profileId, gameId, 'official');
    const missingSession = await rejected(official);
    const community = createGameServices(profileId, gameId, 'community');
    await community.handle({ type: 'session.start' }, manifest);
    const untrusted = await rejected(community);
    await official.handle({ type: 'session.start' }, manifest);
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'gameState') throw new DOMException('fixture quota', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
    let quotaFailures = 0;
    for (let index = 0; index < 121; index++) {
      try {
        await official.handle(request, manifest);
      } catch (error) {
        if ((error as Error).name === 'QuotaExceededError') quotaFailures++;
      }
    }
    IDBObjectStore.prototype.put = original;
    const afterFailure = await db.gameState.count();
    const saved = await official.handle(request, manifest);
    await official.finish();
    const ended = await rejected(official);
    return { missingSession, untrusted, quotaFailures, afterFailure, saved, ended };
  }, process.cwd());
  expect(result).toEqual({
    missingSession: true,
    untrusted: true,
    quotaFailures: 121,
    afterFailure: 0,
    saved: { saved: true, nextLevel: 2 },
    ended: true,
  });
});

test('symbol checkpoint is scoped to color game and keeps transactional acknowledgement', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profile = {
      id: 'variant-profile',
      name: 'Teste',
      age: 5,
      avatar: '⭐',
      createdAt: new Date().toISOString(),
    };
    await db.profiles.add(profile);
    const create = async (id: string) => {
      const manifest = { id, contributes: { skills: [] }, permissions: ['storage'] };
      const service = createGameServices(profile.id, id, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      return { manifest, service };
    };
    const color = await create('aprincar.color-match');
    const other = await create('aprincar.counting-animals');
    const send = (target: any, key: string, nextLevel: number) =>
      target.service.handle({ type: 'storage.advanceLevel', payload: { key, nextLevel } }, target.manifest);
    const legacy = await send(color, 'round-progress:v1', 7);
    const symbol = await send(color, 'round-progress:symbols:v1', 2);
    await Promise.all([
      send(color, 'round-progress:symbols:v1', 5),
      send(color, 'round-progress:symbols:v1', 3),
    ]);
    const stale = await send(color, 'round-progress:symbols:v1', 1);
    let rejected = false;
    try {
      await send(other, 'round-progress:symbols:v1', 2);
    } catch {
      rejected = true;
    }
    const rows = await db.gameState.filter((row: any) => row.profileId === profile.id).toArray();
    return {
      legacy,
      symbol,
      stale,
      rejected,
      rows: rows.map((row: any) => [row.key, row.value.nextLevel]).sort(),
    };
  }, process.cwd());
  expect(result).toEqual({
    legacy: { saved: true, nextLevel: 7 },
    symbol: { saved: true, nextLevel: 2 },
    stale: { saved: true, nextLevel: 5 },
    rejected: true,
    rows: [
      ['round-progress:symbols:v1', 5],
      ['round-progress:v1', 7],
    ],
  });
});
