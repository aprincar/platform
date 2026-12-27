import { test, expect, type Page } from '@playwright/test';

async function createTestProfile(page: Page) {
  await page.goto('/');
  await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    await db.profiles.add({
      id: 'idempotence-profile',
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
  }, process.cwd());
}

test('retries survive service recreation and concurrent delivery without duplicate writes', async ({
  page,
}) => {
  await createTestProfile(page);
  const result = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const all = (store: string): Promise<any[]> =>
      new Promise((resolve, reject) => {
        const request = database.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [profile] = await all('profiles');
    const { createGameServices } = await (
      new Function('return import("/src/game-services.ts")') as () => Promise<any>
    )();
    const gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.4',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    const first = createGameServices(profile.id, gameId, 'official');
    await first.handle({ type: 'session.start' }, manifest);
    const concurrent = createGameServices(profile.id, gameId, 'official');
    await concurrent.handle({ type: 'session.start' }, manifest);
    const evidence = {
      type: 'evidence.submit',
      requestId: 'stable-evidence',
      payload: {
        skillId: 'math.counting.1-10',
        result: 'success',
        independent: true,
        assistance: 'none',
        difficulty: 0.5,
        confidence: 0.8,
      },
    };
    const reward = {
      type: 'reward.request',
      requestId: 'stable-reward',
      payload: { reason: 'round', amount: 2 },
    };
    const evidenceReplies = await Promise.all([
      first.handle(evidence, manifest),
      concurrent.handle(evidence, manifest),
    ]);
    const rewardReplies = await Promise.all([
      first.handle(reward, manifest),
      concurrent.handle(reward, manifest),
    ]);
    await first.finish();
    await concurrent.finish();
    const restarted = createGameServices(profile.id, gameId, 'official');
    const replayEvidence = await restarted.handle(evidence, manifest);
    const replayReward = await restarted.handle(reward, manifest);
    let conflictRejected = false;
    try {
      await restarted.handle({ ...reward, payload: { reason: 'round', amount: 3 } }, manifest);
    } catch {
      conflictRejected = true;
    }
    const counts = await Promise.all(
      ['evidence', 'rewards', 'skillStates'].map(async (store) => (await all(store)).length),
    );
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('profiles', 'readwrite');
      tx.objectStore('profiles').add({
        id: 'other-profile',
        name: 'Teste',
        avatar: '⭐',
        createdAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const other = createGameServices('other-profile', gameId, 'official');
    await other.handle({ type: 'session.start' }, manifest);
    const otherReward = await other.handle({ ...reward, payload: { reason: 'round', amount: 3 } }, manifest);
    database.close();
    return {
      evidenceReplies,
      rewardReplies,
      replayEvidence,
      replayReward,
      conflictRejected,
      counts,
      otherReward,
    };
  });
  expect(result.counts).toEqual([1, 1, 1]);
  expect(result.evidenceReplies[0]).toEqual(result.evidenceReplies[1]);
  expect(result.replayEvidence).toEqual(result.evidenceReplies[0]);
  expect(result.rewardReplies[0]).toEqual(result.rewardReplies[1]);
  expect(result.replayReward).toEqual(result.rewardReplies[0]);
  expect(result.conflictRejected).toBe(true);
  expect(result.otherReward.profileId).toBe('other-profile');
  expect(result.otherReward.amount).toBe(3);
});

test('receipt failure rolls back the mutation and deleting a profile removes its receipts', async ({
  page,
}) => {
  await createTestProfile(page);
  const result = await page.evaluate(async (root) => {
    const loadStorage = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db, deleteChildProfile } = await loadStorage(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await (
      new Function('return import("/src/game-services.ts")') as () => Promise<any>
    )();
    const profile = (await db.profiles.toArray())[0];
    const gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.4',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    const service = createGameServices(profile.id, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    const message = {
      type: 'evidence.submit',
      requestId: 'rollback-evidence',
      payload: { skillId: 'math.counting.1-10', result: 'success' },
    };
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'mutationReceipts') throw new DOMException('fixture quota', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
    let failed = 0;
    for (let index = 0; index < 121; index++) {
      try {
        await service.handle(message, manifest);
      } catch (error) {
        if ((error as Error).name === 'QuotaExceededError') failed += 1;
      }
    }
    const reward = {
      type: 'reward.request',
      requestId: 'rollback-reward',
      payload: { reason: 'round', amount: 2 },
    };
    let failedRewards = 0;
    for (let index = 0; index < 61; index++) {
      try {
        await service.handle(reward, manifest);
      } catch (error) {
        if ((error as Error).name === 'QuotaExceededError') failedRewards += 1;
      }
    }
    IDBObjectStore.prototype.add = original;
    const rolledBack = [
      await db.evidence.count(),
      await db.skillStates.count(),
      await db.rewards.count(),
      await db.mutationReceipts.count(),
    ];
    await service.handle(message, manifest);
    await service.handle(reward, manifest);
    const saved = [await db.evidence.count(), await db.rewards.count(), await db.mutationReceipts.count()];
    await deleteChildProfile(profile.id);
    const deleted = [await db.evidence.count(), await db.rewards.count(), await db.mutationReceipts.count()];
    return { failed, failedRewards, rolledBack, saved, deleted };
  }, process.cwd());
  expect(result).toEqual({
    failed: 121,
    failedRewards: 61,
    rolledBack: [0, 0, 0, 0],
    saved: [1, 1, 2],
    deleted: [0, 0, 0],
  });
});

test('a saved acknowledgement can be recovered after a browser reload', async ({ page }) => {
  await createTestProfile(page);
  const send = async (start: boolean) =>
    page.evaluate(async (startSession) => {
      const { createGameServices } = await (
        new Function('return import("/src/game-services.ts")') as () => Promise<any>
      )();
      const gameId = 'aprincar.counting-animals';
      const manifest = {
        id: gameId,
        version: '1.1.4',
        contributes: { skills: ['math.counting.1-10'] },
        permissions: [],
      };
      const service = createGameServices('idempotence-profile', gameId, 'official');
      if (startSession) await service.handle({ type: 'session.start' }, manifest);
      return service.handle(
        {
          type: 'evidence.submit',
          requestId: 'after-reload',
          payload: { skillId: 'math.counting.1-10', result: 'success' },
        },
        manifest,
      );
    }, start);
  const first = await send(true);
  await page.reload();
  expect(await send(false)).toEqual(first);
  const count = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('aprincar');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('evidence').objectStore('evidence').count();
          request.onsuccess = () => {
            resolve(request.result);
            db.close();
          };
          request.onerror = () => reject(request.error);
        };
      }),
  );
  expect(count).toBe(1);
});

test('upgrades an existing version 2 database without changing historical records', async ({ page }) => {
  await page.goto('/icons/icon-192.png');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        // Dexie maps schema version 2 to IndexedDB version 20.
        const open = indexedDB.open('aprincar', 20);
        open.onupgradeneeded = () => {
          const db = open.result;
          const definitions: Record<string, [string | string[], (string | string[])[]]> = {
            profiles: ['id', ['createdAt']],
            library: ['id', ['profileId', 'extensionId']],
            evidence: ['id', [['profileId', 'skillId'], 'profileId', 'skillId', 'gameId', 'occurredAt']],
            skillStates: [
              ['profileId', 'skillId'],
              ['profileId', 'skillId'],
            ],
            rewards: ['id', ['profileId', 'gameId']],
            gameState: ['id', [['profileId', 'extensionId', 'key']]],
            extensionCache: ['key', ['manifest.id', 'manifest.version']],
            settings: ['key', []],
            sessions: ['id', ['profileId', 'extensionId', 'startedAt']],
            missionHistory: ['id', ['profileId', 'missionId', 'completedAt']],
          };
          for (const [name, [keyPath, indexes]] of Object.entries(definitions)) {
            const store = db.createObjectStore(name, { keyPath });
            for (const index of indexes)
              store.createIndex(Array.isArray(index) ? `[${index.join('+')}]` : index, index);
          }
          open
            .transaction!.objectStore('profiles')
            .add({ id: 'legacy', name: 'Teste', avatar: '⭐', age: 5, createdAt: '2020-01-01T00:00:00Z' });
          open.transaction!.objectStore('evidence').add({
            id: 'historic',
            profileId: 'legacy',
            skillId: 'math.counting.1-10',
            result: 'success',
            occurredAt: '2020-01-01T00:00:00Z',
          });
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
      }),
  );
  await page.goto('/');
  const data = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    await db.open();
    return {
      version: db.verno,
      indexedEvidence: await db.evidence.where('[profileId+id]').equals(['legacy', 'historic']).first(),
      indexedHistory: await db.evidence
        .where('[profileId+skillId+occurredAt+id]')
        .equals(['legacy', 'math.counting.1-10', '2020-01-01T00:00:00Z', 'historic'])
        .first(),
      profile: await db.profiles.get('legacy'),
      evidence: await db.evidence.get('historic'),
      receipts: await db.mutationReceipts.count(),
    };
  }, process.cwd());
  expect(data.version).toBe(4);
  expect(data.indexedEvidence).toEqual(data.evidence);
  expect(data.indexedHistory).toEqual(data.evidence);
  expect(data.profile.name).toBe('Teste');
  expect(data.evidence.result).toBe('success');
  expect(data.receipts).toBe(0);
});
