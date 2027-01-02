import { expect, test } from '@playwright/test';

test('draft literacy evidence recovers a lost acknowledgement without a duplicate write', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const { createLiteracyEvidence } = await load(
      `/@fs${root}/games/official/src/challenges/literacy-evidence.mjs`,
    );
    const { literacyDraft } = await load(`/@fs${root}/games/official/src/challenges/literacy.mjs`);
    const profileId = 'synthetic-literacy-retry';
    const gameId = 'aprincar.word-builder';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 6,
      createdAt: new Date().toISOString(),
    });
    const manifest = {
      id: gameId,
      version: '1.1.7',
      contributes: { skills: ['literacy.word.assemble-model'] },
      permissions: [],
    };
    const service = createGameServices(profileId, gameId, 'official');
    await service.handle({ type: 'session.start' }, manifest);
    const calls: Array<{ id: string; payload: unknown }> = [];
    const sdk = {
      capability: {
        request: (name: string) =>
          service.handle({ type: 'capability.request', payload: { name } }, manifest),
      },
      evidence: {
        submit: async (payload: unknown, id: string) => {
          calls.push({ payload: structuredClone(payload), id });
          const response = await service.handle(
            { type: 'evidence.submit', requestId: id, payload },
            manifest,
          );
          if (calls.length <= 2) throw new Error('Game host request timed out');
          return response;
        },
      },
    };
    const host = { state: 'started', start: async () => true };
    const evidence = createLiteracyEvidence(sdk, {
      enabled: true,
      mode: 'word',
      host,
      catalog: literacyDraft,
    });
    const first = await evidence.record({ targetId: 'mala', result: 'success', attempts: 2 });
    const accepted = await evidence.record({ targetId: 'mala', result: 'success', attempts: 2 });
    const community = createGameServices(profileId, gameId, 'community');
    let communityDenied = false;
    try {
      await community.handle(
        { type: 'capability.request', payload: { name: 'evidence.idempotent-v1' } },
        manifest,
      );
    } catch {
      communityDenied = true;
    }
    const rows = await db.evidence.where('profileId').equals(profileId).toArray();
    const receipts = await db.mutationReceipts.where('profileId').equals(profileId).toArray();
    await db.delete();
    return { first, accepted, communityDenied, calls, rows, receipts };
  }, process.cwd());
  expect(result.first).toBe(false);
  expect(result.accepted).toBe(true);
  expect(result.communityDenied).toBe(true);
  expect(result.calls).toHaveLength(3);
  expect(result.calls[0].id).toBeTruthy();
  expect(result.calls[1]).toEqual(result.calls[0]);
  expect(result.calls[2]).toEqual(result.calls[0]);
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0].attempts).toBe(2);
  expect(result.rows[0].independent).toBe(false);
  expect(result.receipts).toHaveLength(1);
});
