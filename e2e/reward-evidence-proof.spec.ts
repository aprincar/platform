import { test, expect } from '@playwright/test';

test('v2 rewards bind one committed evidence event across concurrent sessions and service recreation', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'proof-profile';
    const gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.6',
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
    const a = createGameServices(profileId, gameId, 'official');
    const b = createGameServices(profileId, gameId, 'official');
    await a.handle({ type: 'session.start' }, manifest);
    await b.handle({ type: 'session.start' }, manifest);
    const denied = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        return false;
      } catch {
        return true;
      }
    };
    const reward = (requestId: string, evidenceId?: string) => ({
      type: 'reward.request',
      requestId,
      payload: { reason: 'round', amount: 2, ...(evidenceId ? { proofVersion: 2, evidenceId } : {}) },
    });
    const missingRejected = await denied(() => a.handle(reward('missing'), manifest));
    const forgedRejected = await denied(() => a.handle(reward('forged', 'not-an-evidence'), manifest));
    const failure = await a.handle(
      {
        type: 'evidence.submit',
        requestId: 'failure',
        payload: { skillId: 'math.counting.1-10', result: 'failure' },
      },
      manifest,
    );
    const failureRejected = await denied(() => a.handle(reward('failed', failure.evidenceId), manifest));
    const event = {
      type: 'evidence.submit',
      requestId: 'success',
      payload: { skillId: 'math.counting.1-10', result: 'success' },
    };
    const first = await a.handle(event, manifest);
    const repeated = await a.handle(event, manifest);
    const wrongSessionRejected = await denied(() =>
      b.handle(reward('other-session', first.evidenceId), manifest),
    );
    const identical = reward('first-reward', first.evidenceId);
    const duplicate = await Promise.all([a.handle(identical, manifest), a.handle(identical, manifest)]);
    const repeatedEvidenceRejected = await denied(() =>
      a.handle(reward('second-reward', first.evidenceId), manifest),
    );
    await a.finish();
    const replay = await createGameServices(profileId, gameId, 'official').handle(identical, manifest);
    const rows = await db.rewards.toArray();
    return {
      missingRejected,
      forgedRejected,
      failureRejected,
      first,
      repeated,
      wrongSessionRejected,
      duplicate,
      repeatedEvidenceRejected,
      replay,
      rows,
    };
  }, process.cwd());
  expect(result.missingRejected).toBe(true);
  expect(result.forgedRejected).toBe(true);
  expect(result.failureRejected).toBe(true);
  expect(result.first.evidenceId).toBeTruthy();
  expect(result.first).toEqual(result.repeated);
  expect(result.wrongSessionRejected).toBe(true);
  expect(result.duplicate[0]).toEqual(result.duplicate[1]);
  expect(result.repeatedEvidenceRejected).toBe(true);
  expect(result.replay).toEqual(result.duplicate[0]);
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0].evidenceId).toBe(result.first.evidenceId);
});

test('two different claims cannot consume the same evidence, and observational creation remains eligible', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'observed-profile';
    const gameId = 'aprincar.paint-free';
    const manifest = {
      id: gameId,
      version: '1.1.5',
      contributes: { skills: ['creativity.visual-expression'] },
      permissions: ['storage'],
    };
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    const observed = await service.handle(
      {
        type: 'evidence.submit',
        requestId: 'creation',
        payload: {
          skillId: 'creativity.visual-expression',
          result: 'observed',
          metadata: { strokeCount: 1 },
        },
      },
      manifest,
    );
    const claim = (requestId: string) =>
      service.handle(
        {
          type: 'reward.request',
          requestId,
          payload: { reason: 'creation', amount: 1, proofVersion: 2, evidenceId: observed.evidenceId },
        },
        manifest,
      );
    const results = await Promise.allSettled([claim('claim-a'), claim('claim-b')]);
    const rewards = await db.rewards.toArray();
    return { observed, statuses: results.map((item) => item.status).sort(), rewards };
  }, process.cwd());
  expect(result.observed.accepted).toBe(true);
  expect(result.observed.affectsProgress).toBe(false);
  expect(result.statuses).toEqual(['fulfilled', 'rejected']);
  expect(result.rewards).toHaveLength(1);
  expect(result.rewards[0].evidenceId).toBe(result.observed.evidenceId);
});

test('legacy bundles retain their contract, while unrecognized versions and unproven v2 do not silently downgrade', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'legacy-proof-profile',
      gameId = 'aprincar.counting-animals';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    const base = { id: gameId, contributes: { skills: ['math.counting.1-10'] }, permissions: [] };
    const legacy = { ...base, version: '1.1.4' },
      modern = { ...base, version: '1.1.5' },
      current = { ...base, version: '1.1.55-prewriting.1' },
      unknown = { ...base, version: '2.0.0' };
    await service.handle({ type: 'session.start' }, legacy);
    const legacyReward = await service.handle(
      { type: 'reward.request', requestId: 'legacy', payload: { reason: 'round', amount: 2 } },
      legacy,
    );
    const replay = await service.handle(
      { type: 'reward.request', requestId: 'legacy', payload: { reason: 'round', amount: 2 } },
      legacy,
    );
    const denied = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        return false;
      } catch {
        return true;
      }
    };
    const unknownRejected = await denied(() =>
      service.handle(
        { type: 'reward.request', requestId: 'unknown', payload: { reason: 'round', amount: 2 } },
        unknown,
      ),
    );
    const v2Rejected = await denied(() =>
      service.handle(
        { type: 'reward.request', requestId: 'v2-missing', payload: { reason: 'round', amount: 2 } },
        modern,
      ),
    );
    const currentRejected = await denied(() =>
      service.handle(
        { type: 'reward.request', requestId: 'current-missing', payload: { reason: 'round', amount: 2 } },
        current,
      ),
    );
    const legacyReceiptRejectedByV2 = await denied(() =>
      service.handle(
        { type: 'reward.request', requestId: 'legacy', payload: { reason: 'round', amount: 2 } },
        modern,
      ),
    );
    const legacyReceiptRejectedByUnknown = await denied(() =>
      service.handle(
        { type: 'reward.request', requestId: 'legacy', payload: { reason: 'round', amount: 2 } },
        unknown,
      ),
    );
    return {
      legacyReward,
      replay,
      unknownRejected,
      v2Rejected,
      currentRejected,
      legacyReceiptRejectedByV2,
      legacyReceiptRejectedByUnknown,
      count: await db.rewards.count(),
    };
  }, process.cwd());
  expect(result.legacyReward.evidenceId).toBeUndefined();
  expect(result.replay).toEqual(result.legacyReward);
  expect(result.unknownRejected).toBe(true);
  expect(result.v2Rejected).toBe(true);
  expect(result.currentRejected).toBe(true);
  expect(result.legacyReceiptRejectedByV2).toBe(true);
  expect(result.legacyReceiptRejectedByUnknown).toBe(true);
  expect(result.count).toBe(1);
});

test('a stored evidence acknowledgement can be redeemed once in a later session when the original is closed', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'recover-proof-profile',
      gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.5',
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
    const first = createGameServices(profileId, gameId, 'official');
    await first.handle({ type: 'session.start' }, manifest);
    const evidence = {
      type: 'evidence.submit',
      requestId: 'recovered-evidence',
      payload: { skillId: 'math.counting.1-10', result: 'success' },
    };
    const before = await first.handle(evidence, manifest);
    await first.finish();
    const next = createGameServices(profileId, gameId, 'official');
    await next.handle({ type: 'session.start' }, manifest);
    const recovered = await next.handle(evidence, manifest);
    const reward = {
      type: 'reward.request',
      requestId: 'recovered-reward',
      payload: { reason: 'round', amount: 2, proofVersion: 2, evidenceId: recovered.evidenceId },
    };
    const awarded = await next.handle(reward, manifest);
    await next.finish();
    const replay = await createGameServices(profileId, gameId, 'official').handle(reward, manifest);
    return {
      before,
      recovered,
      awarded,
      replay,
      evidenceCount: await db.evidence.count(),
      rewardCount: await db.rewards.count(),
    };
  }, process.cwd());
  expect(result.recovered).toEqual(result.before);
  expect(result.awarded.evidenceId).toBe(result.before.evidenceId);
  expect(result.replay).toEqual(result.awarded);
  expect(result.evidenceCount).toBe(1);
  expect(result.rewardCount).toBe(1);
});

test('an old acknowledgement without an evidence identifier is not retroactively linked', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'old-proof-profile',
      gameId = 'aprincar.counting-animals';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const signatureData = [
      'evidence.submit',
      'math.counting.1-10',
      'success',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ];
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(signatureData)),
    );
    const signature = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const oldResponse = { accepted: true, affectsProgress: true };
    await db.mutationReceipts.add({
      profileId,
      gameId,
      requestId: 'old-ack',
      signature,
      response: oldResponse,
    });
    const manifest = {
      id: gameId,
      version: '1.1.5',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    const service = createGameServices(profileId, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    const recovered = await service.handle(
      {
        type: 'evidence.submit',
        requestId: 'old-ack',
        payload: { skillId: 'math.counting.1-10', result: 'success' },
      },
      manifest,
    );
    let denied = false;
    try {
      await service.handle(
        { type: 'reward.request', requestId: 'old-unproven', payload: { reason: 'round', amount: 2 } },
        manifest,
      );
    } catch {
      denied = true;
    }
    return {
      oldResponse,
      recovered,
      denied,
      evidenceCount: await db.evidence.count(),
      rewardCount: await db.rewards.count(),
    };
  }, process.cwd());
  expect(result.recovered).toEqual(result.oldResponse);
  expect(result.recovered.evidenceId).toBeUndefined();
  expect(result.denied).toBe(true);
  expect(result.evidenceCount).toBe(0);
  expect(result.rewardCount).toBe(0);
});

test('v2 evidence and reward acknowledgements survive a browser reload without duplicate writes', async ({
  page,
}) => {
  await page.goto('/');
  const first = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'reload-proof-profile',
      gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.5',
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
    await service.handle({ type: 'session.start' }, manifest);
    const evidence = await service.handle(
      {
        type: 'evidence.submit',
        requestId: 'reload-evidence',
        payload: { skillId: 'math.counting.1-10', result: 'success' },
      },
      manifest,
    );
    await service.finish();
    return evidence;
  }, process.cwd());
  await page.reload();
  const second = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'reload-proof-profile',
      gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.5',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    const service = createGameServices(profileId, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    const evidence = await service.handle(
      {
        type: 'evidence.submit',
        requestId: 'reload-evidence',
        payload: { skillId: 'math.counting.1-10', result: 'success' },
      },
      manifest,
    );
    const reward = await service.handle(
      {
        type: 'reward.request',
        requestId: 'reload-reward',
        payload: { reason: 'round', amount: 2, proofVersion: 2, evidenceId: evidence.evidenceId },
      },
      manifest,
    );
    await service.finish();
    return {
      evidence,
      reward,
      evidenceCount: await db.evidence.count(),
      rewardCount: await db.rewards.count(),
    };
  }, process.cwd());
  await page.reload();
  const replay = await page.evaluate(async (evidenceId) => {
    const { createGameServices } = await (
      new Function('return import("/src/game-services.ts")') as () => Promise<any>
    )();
    const profileId = 'reload-proof-profile',
      gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.5',
      contributes: { skills: ['math.counting.1-10'] },
      permissions: [],
    };
    return createGameServices(profileId, gameId, 'official').handle(
      {
        type: 'reward.request',
        requestId: 'reload-reward',
        payload: { reason: 'round', amount: 2, proofVersion: 2, evidenceId },
      },
      manifest,
    );
  }, first.evidenceId);
  expect(second.evidence).toEqual(first);
  expect(second.reward.evidenceId).toBe(first.evidenceId);
  expect(replay).toEqual(second.reward);
  expect(second.evidenceCount).toBe(1);
  expect(second.rewardCount).toBe(1);
});

test('two actual tabs cannot award the same closed-session evidence twice', async ({ page, context }) => {
  await page.goto('/');
  const evidenceId = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'two-tabs-proof',
      gameId = 'aprincar.counting-animals';
    const manifest = {
      id: gameId,
      version: '1.1.5',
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
    const origin = createGameServices(profileId, gameId, 'official');
    await origin.handle({ type: 'session.start' }, manifest);
    const evidence = await origin.handle(
      {
        type: 'evidence.submit',
        requestId: 'tab-evidence',
        payload: { skillId: 'math.counting.1-10', result: 'success' },
      },
      manifest,
    );
    await origin.finish();
    return evidence.evidenceId as string;
  }, process.cwd());
  const other = await context.newPage();
  await other.goto('/');
  const start = (target: typeof page) =>
    target.evaluate(async () => {
      const { createGameServices } = await (
        new Function('return import("/src/game-services.ts")') as () => Promise<any>
      )();
      const gameId = 'aprincar.counting-animals';
      const manifest = {
        id: gameId,
        version: '1.1.5',
        contributes: { skills: ['math.counting.1-10'] },
        permissions: [],
      };
      const service = createGameServices('two-tabs-proof', gameId, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      (window as any).__proofTest = { service, manifest };
    });
  await Promise.all([start(page), start(other)]);
  const claim = (target: typeof page, requestId: string) =>
    target.evaluate(
      async ({ evidenceId, requestId }) => {
        const { service, manifest } = (window as any).__proofTest;
        try {
          await service.handle(
            {
              type: 'reward.request',
              requestId,
              payload: { reason: 'round', amount: 2, proofVersion: 2, evidenceId },
            },
            manifest,
          );
          return 'fulfilled';
        } catch {
          return 'rejected';
        }
      },
      { evidenceId, requestId },
    );
  expect((await Promise.all([claim(page, 'tab-a'), claim(other, 'tab-b')])).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  const count = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    return db.rewards.where('profileId').equals('two-tabs-proof').count();
  }, process.cwd());
  expect(count).toBe(1);
  await other.close();
});
