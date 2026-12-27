import { test, expect } from '@playwright/test';

test('concurrent paint sessions preserve drawings and delete only the requested item', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'paint-atomic-profile';
    const gameId = 'aprincar.paint-free';
    const manifest = { id: gameId, version: '1.1.25', permissions: ['storage'], contributes: { skills: [] } };
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const a = createGameServices(profileId, gameId, 'official');
    const b = createGameServices(profileId, gameId, 'official');
    await Promise.all([
      a.handle({ type: 'session.start' }, manifest),
      b.handle({ type: 'session.start' }, manifest),
    ]);
    const first = '00000000-0000-4000-8000-000000000001';
    const second = '00000000-0000-4000-8000-000000000002';
    const third = '00000000-0000-4000-8000-000000000003';
    const save = (service: any, id: string) =>
      service.handle(
        {
          type: 'storage.paintCommit',
          payload: {
            action: 'save',
            id,
            existing: false,
            expectedRevision: null,
            value: { version: 3, strokes: [] },
          },
        },
        manifest,
      );
    const remove = (service: any, id: string, expectedRevision: string) =>
      service.handle(
        { type: 'storage.paintCommit', payload: { action: 'delete', id, expectedRevision } },
        manifest,
      );
    const [firstReceipt, secondReceipt] = await Promise.all([save(a, first), save(b, second)]);
    const indexAfterSaves = (await db.gameState.get(`${profileId}:${gameId}:paint:index`)).value.ids;
    await Promise.all([remove(a, first, firstReceipt.revision), save(b, third)]);
    const prefix = `${profileId}:${gameId}:`;
    const edit = (service: any, label: string) =>
      service.handle(
        {
          type: 'storage.paintCommit',
          payload: {
            action: 'save',
            id: second,
            existing: true,
            expectedRevision: secondReceipt.revision,
            value: { version: 3, strokes: [], label },
          },
        },
        manifest,
      );
    const conflictingEdits = await Promise.allSettled([edit(a, 'a'), edit(b, 'b')]);
    let staleDeleteRejected = false;
    try {
      await remove(b, second, secondReceipt.revision);
    } catch {
      staleDeleteRejected = true;
    }
    let staleSaveRejected = false;
    try {
      await b.handle(
        {
          type: 'storage.paintCommit',
          payload: {
            action: 'save',
            id: first,
            existing: true,
            expectedRevision: firstReceipt.revision,
            value: { version: 3, strokes: [] },
          },
        },
        manifest,
      );
    } catch {
      staleSaveRejected = true;
    }
    const otherId = 'paint-other-profile';
    await db.profiles.add({
      id: otherId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const other = createGameServices(otherId, gameId, 'official');
    await other.handle({ type: 'session.start' }, manifest);
    const otherInitial = await save(other, first);
    const otherConcurrent = createGameServices(otherId, gameId, 'official');
    await otherConcurrent.handle({ type: 'session.start' }, manifest);
    const retryRequest = {
      type: 'storage.paintCommit',
      requestId: 'paint-stable-retry',
      payload: {
        action: 'save',
        id: first,
        existing: true,
        expectedRevision: otherInitial.revision,
        value: { version: 3, strokes: [] },
      },
    };
    const retryReplies = await Promise.all([
      other.handle(retryRequest, manifest),
      otherConcurrent.handle(retryRequest, manifest),
    ]);
    let reusedIdRejected = false;
    try {
      await other.handle(
        {
          ...retryRequest,
          payload: { ...retryRequest.payload, value: { version: 3, strokes: ['different'] } },
        },
        manifest,
      );
    } catch {
      reusedIdRejected = true;
    }
    const community = createGameServices(profileId, gameId, 'community');
    await community.handle({ type: 'session.start' }, manifest);
    let communityRejected = false;
    try {
      await save(community, first);
    } catch {
      communityRejected = true;
    }
    let oldWriterRejected = false;
    try {
      await a.handle(
        { type: 'storage.set', payload: { key: 'paint:index', value: { version: 1, ids: [] } } },
        manifest,
      );
    } catch {
      oldWriterRejected = true;
    }
    let oldRemoveRejected = false;
    try {
      await b.handle({ type: 'storage.remove', payload: { key: `paint:${second}` } }, manifest);
    } catch {
      oldRemoveRejected = true;
    }
    return {
      indexAfterSaves,
      final: (await db.gameState.get(`${prefix}paint:index`)).value.ids,
      hasFirst: !!(await db.gameState.get(`${prefix}paint:${first}`)),
      hasSecond: !!(await db.gameState.get(`${prefix}paint:${second}`)),
      hasThird: !!(await db.gameState.get(`${prefix}paint:${third}`)),
      oldWriterRejected,
      oldRemoveRejected,
      staleSaveRejected,
      editResults: conflictingEdits.map((entry) => entry.status),
      staleDeleteRejected,
      otherIds: (await db.gameState.get(`${otherId}:${gameId}:paint:index`)).value.ids,
      communityRejected,
      sameRetryRevision: retryReplies[0].revision === retryReplies[1].revision,
      reusedIdRejected,
    };
  }, process.cwd());
  expect(new Set(result.indexAfterSaves).size).toBe(2);
  expect(new Set(result.final).size).toBe(2);
  expect(result.hasFirst).toBe(false);
  expect(result.hasSecond).toBe(true);
  expect(result.hasThird).toBe(true);
  expect(result.oldWriterRejected).toBe(true);
  expect(result.oldRemoveRejected).toBe(true);
  expect(result.staleSaveRejected).toBe(true);
  expect(result.editResults.sort()).toEqual(['fulfilled', 'rejected']);
  expect(result.staleDeleteRejected).toBe(true);
  expect(result.otherIds).toEqual(['00000000-0000-4000-8000-000000000001']);
  expect(result.communityRejected).toBe(true);
  expect(result.sameRetryRevision).toBe(true);
  expect(result.reusedIdRejected).toBe(true);
});

test('failure while updating the index rolls back the drawing write', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'paint-rollback-profile';
    const gameId = 'aprincar.paint-free';
    const prefix = `${profileId}:${gameId}:`;
    const manifest = { id: gameId, version: '1.1.25', permissions: ['storage'], contributes: { skills: [] } };
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    await db.gameState.add({
      id: `${prefix}paint:index`,
      profileId,
      extensionId: gameId,
      key: 'paint:index',
      value: { version: 1, ids: ['old'] },
      updatedAt: new Date().toISOString(),
    });
    await db.gameState.add({
      id: `${prefix}paint:old`,
      profileId,
      extensionId: gameId,
      key: 'paint:old',
      value: { strokes: [] },
      updatedAt: new Date().toISOString(),
    });
    const failIndex = (_mods: unknown, key: string) => {
      if (key === `${prefix}paint:index`) throw new Error('synthetic index failure');
    };
    db.gameState.hook('updating', failIndex);
    let rejected = false;
    try {
      await service.handle(
        {
          type: 'storage.paintCommit',
          payload: {
            action: 'save',
            id: 'new',
            existing: false,
            expectedRevision: null,
            value: { version: 3, strokes: [] },
          },
        },
        manifest,
      );
    } catch {
      rejected = true;
    }
    db.gameState.hook('updating').unsubscribe(failIndex);
    return {
      rejected,
      index: (await db.gameState.get(`${prefix}paint:index`)).value.ids,
      oldExists: !!(await db.gameState.get(`${prefix}paint:old`)),
      newExists: !!(await db.gameState.get(`${prefix}paint:new`)),
      markerExists: !!(await db.gameState.get(`${prefix}system:paint-atomic-v1`)),
    };
  }, process.cwd());
  expect(result).toEqual({
    rejected: true,
    index: ['old'],
    oldExists: true,
    newExists: false,
    markerExists: false,
  });
});

test('atomic migration recovers both legacy journals without discarding completed drawings', async ({
  page,
}) => {
  await page.goto('/');
  const results = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const gameId = 'aprincar.paint-free';
    const manifest = { id: gameId, version: '1.1.43', permissions: ['storage'], contributes: { skills: [] } };
    const outputs = [];
    for (const mode of ['save-present', 'save-missing', 'delete', 'invalid']) {
      const profileId = `legacy-${mode}`;
      const prefix = `${profileId}:${gameId}:`;
      await db.profiles.add({
        id: profileId,
        name: 'Teste',
        avatar: '⭐',
        age: 5,
        createdAt: new Date().toISOString(),
      });
      const service = createGameServices(profileId, gameId, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      const put = (key: string, value: unknown) =>
        db.gameState.put({
          id: `${prefix}${key}`,
          profileId,
          extensionId: gameId,
          key,
          value,
          updatedAt: new Date().toISOString(),
        });
      await put('paint:old', { strokes: [] });
      const index =
        mode === 'delete'
          ? { version: 1, ids: ['old', 'pending'], pendingDelete: 'pending' }
          : { version: 1, ids: ['old'], pendingSave: 'pending' };
      await put('paint:index', index);
      if (mode !== 'save-missing')
        await put(
          'paint:pending',
          mode === 'invalid' ? { strokes: [{ points: [{ x: 'bad', y: 0 }] }] } : { strokes: [] },
        );
      let rejected = false;
      try {
        await service.handle(
          { type: 'storage.paintCommit', payload: { action: 'recover', id: 'pending' } },
          manifest,
        );
      } catch {
        rejected = true;
      }
      outputs.push({
        mode,
        rejected,
        index: (await db.gameState.get(`${prefix}paint:index`)).value,
        old: !!(await db.gameState.get(`${prefix}paint:old`)),
        pending: !!(await db.gameState.get(`${prefix}paint:pending`)),
      });
    }
    return outputs;
  }, process.cwd());
  expect(results[0]).toEqual({
    mode: 'save-present',
    rejected: false,
    index: { version: 1, ids: ['old', 'pending'] },
    old: true,
    pending: true,
  });
  expect(results[1]).toEqual({
    mode: 'save-missing',
    rejected: false,
    index: { version: 1, ids: ['old'] },
    old: true,
    pending: false,
  });
  expect(results[2]).toEqual({
    mode: 'delete',
    rejected: false,
    index: { version: 1, ids: ['old'] },
    old: true,
    pending: false,
  });
  expect(results[3]).toEqual({
    mode: 'invalid',
    rejected: true,
    index: { version: 1, ids: ['old'], pendingSave: 'pending' },
    old: true,
    pending: true,
  });
});

test('two browser tabs concurrently retain both indexed drawings', async ({ context }) => {
  const [first, second] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([first.goto('/'), second.goto('/')]);
  const root = process.cwd();
  await first.evaluate(async (path) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${path}/packages/storage/src/index.ts`);
    await db.profiles.add({
      id: 'paint-two-tabs',
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
  }, root);
  const prepare = (page: typeof first) =>
    page.evaluate(async () => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { createGameServices } = await load('/src/game-services.ts');
      const gameId = 'aprincar.paint-free';
      const manifest = {
        id: gameId,
        version: '1.1.44',
        permissions: ['storage'],
        contributes: { skills: [] },
      };
      const service = createGameServices('paint-two-tabs', gameId, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      (window as any).__paintAtomicFixture = { service, manifest };
    });
  await Promise.all([prepare(first), prepare(second)]);
  const save = (page: typeof first, id: string) =>
    page.evaluate(async (drawingId) => {
      const { service, manifest } = (window as any).__paintAtomicFixture;
      return service.handle(
        {
          type: 'storage.paintCommit',
          requestId: `request-${drawingId}`,
          payload: {
            action: 'save',
            id: drawingId,
            existing: false,
            expectedRevision: null,
            value: { version: 3, strokes: [] },
          },
        },
        manifest,
      );
    }, id);
  const ids = ['00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012'];
  await Promise.all([save(first, ids[0]!), save(second, ids[1]!)]);
  const stored = await first.evaluate(async (path) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${path}/packages/storage/src/index.ts`);
    const prefix = 'paint-two-tabs:aprincar.paint-free:';
    const index = (await db.gameState.get(`${prefix}paint:index`)).value.ids;
    const drawings = await Promise.all(index.map((id: string) => db.gameState.get(`${prefix}paint:${id}`)));
    return { index, complete: drawings.every(Boolean) };
  }, root);
  expect(stored.complete).toBe(true);
  expect(new Set(stored.index)).toEqual(new Set(ids));
  await Promise.all([first.close(), second.close()]);
});

for (const mode of ['missing-sdk-method', 'host-rejects-operation'])
  test(`older host ${mode} never reports a save`, async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(
      async ({ root, mode }) => {
        const source = await fetch(`/@fs${root}/games/official/src/games/paint-free.js`).then((response) =>
          response.text(),
        );
        let Scene: any;
        const fakeWindow = {
          AprincarConstants: { C: {} },
          AprincarBaseScene: class {},
          createAprincarPhaserConfig: (scene: any) => {
            Scene = scene;
            return {};
          },
        };
        let writes = 0;
        const sdk = {
          storage: {
            set: async () => {
              writes++;
            },
            ...(mode === 'host-rejects-operation'
              ? {
                  paintCommit: async () => {
                    throw new Error('unsupported operation');
                  },
                }
              : {}),
          },
        };
        const phaser = { Game: class {} };
        new Function('window', 'Phaser', 'aprincar', 'crypto', source)(fakeWindow, phaser, sdk, crypto);
        const marker = 'Guardar: async () => {';
        const start = source.indexOf(marker);
        const end = source.indexOf('\n        }\n      };', start);
        if (start < 0 || end < 0) throw new Error('save action missing');
        const constantsStart = source.indexOf('  const CONFLICT_MESSAGE =');
        const constantsEnd = source.indexOf('  class PaintFreeScene', constantsStart);
        if (constantsStart < 0 || constantsEnd < 0) throw new Error('painting constants missing');
        const save = new Function(
          'aprincar',
          'crypto',
          'console',
          `${source.slice(constantsStart, constantsEnd)}\nreturn async function () {${source.slice(start + marker.length, end)}\n}`,
        )(sdk, crypto, { warn() {} });
        const scene = new Scene();
        const messages: string[] = [];
        const updates: any[] = [];
        Object.assign(scene, {
          sceneEpoch: 1,
          paintId: null,
          paintIds: [],
          paintAspect: 1,
          paintStrokes: [],
          paintDirty: true,
          statusText: { setText: (message: string) => messages.push(message) },
          updateState: (value: unknown) => updates.push(value),
        });
        await save.call(scene);
        return {
          writes,
          message: messages.at(-1),
          saved: updates.some((entry) => entry.paintSaved === true),
          dirty: scene.paintDirty,
          locked: scene.locked,
        };
      },
      { root: process.cwd(), mode },
    );
    expect(result).toEqual({
      writes: 0,
      message: 'Registro não confirmado. Saia e tente de novo.',
      saved: false,
      dirty: true,
      locked: true,
    });
  });

test('a lost paint acknowledgement can be retried after session recreation', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'paint-retry-profile';
    const gameId = 'aprincar.paint-free';
    const manifest = { id: gameId, version: '1.1.44', permissions: ['storage'], contributes: { skills: [] } };
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const first = createGameServices(profileId, gameId, 'official');
    await first.handle({ type: 'session.start' }, manifest);
    const request = {
      type: 'storage.paintCommit',
      requestId: 'synthetic-lost-ack',
      payload: {
        action: 'save',
        id: '00000000-0000-4000-8000-000000000022',
        existing: false,
        expectedRevision: null,
        value: { version: 3, strokes: [] },
      },
    };
    const committed = await first.handle(request, manifest);
    await first.finish();
    const second = createGameServices(profileId, gameId, 'official');
    await second.handle({ type: 'session.start' }, manifest);
    const replay = await second.handle(request, manifest);
    const prefix = `${profileId}:${gameId}:`;
    const index = (await db.gameState.get(`${prefix}paint:index`)).value.ids;
    const receipts = await db.mutationReceipts
      .where('[profileId+gameId+requestId]')
      .equals([profileId, gameId, request.requestId])
      .count();
    return { sameRevision: committed.revision === replay.revision, index, receipts };
  }, process.cwd());
  expect(result).toEqual({
    sameRevision: true,
    index: ['00000000-0000-4000-8000-000000000022'],
    receipts: 1,
  });
});
