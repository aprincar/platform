import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('official bridge retries a lost acknowledgement without duplicating evidence or reward', async ({
  page,
}) => {
  await page.goto('/');
  // Scale only the test clock while preserving the bridge retry and deadline ratio.
  const bridge = readFileSync('games/official/src/runtime/sdk-bridge.js', 'utf8').replace(
    'REQUEST_TIMEOUT_MS=15000',
    'REQUEST_TIMEOUT_MS=2000',
  );
  await page.addScriptTag({ content: bridge });
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'retry-profile',
      gameId = 'aprincar.counting-animals';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      age: 5,
      avatar: '⭐',
      createdAt: new Date().toISOString(),
    });
    const service = createGameServices(profileId, gameId, 'official');
    const manifest = { id: gameId, contributes: { skills: ['math.counting.1-10'] }, permissions: [] };
    await service.handle({ type: 'session.start' }, manifest);
    const channel = new MessageChannel();
    const ids: Record<string, string[]> = {};
    channel.port1.onmessage = async ({ data }) => {
      if (!['evidence.submit', 'reward.request'].includes(data.type)) return;
      ids[data.type] ??= [];
      ids[data.type].push(data.requestId);
      try {
        const response = await service.handle(data, manifest);
        if (ids[data.type].length > 1)
          channel.port1.postMessage({
            type: 'host.response',
            requestId: data.requestId,
            ok: true,
            payload: response,
          });
      } catch (error) {
        channel.port1.postMessage({
          type: 'host.response',
          requestId: data.requestId,
          ok: false,
          error: String(error),
        });
      }
    };
    channel.port1.start();
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: { type: 'APRINCAR_CONNECT', protocolVersion: 1 },
        ports: [channel.port2],
      }),
    );
    const bridgeApi = (window as any).aprincar;
    let evidence, reward;
    try {
      evidence = await bridgeApi.evidence.submit({ skillId: 'math.counting.1-10', result: 'success' });
      reward = await bridgeApi.rewards.request({ reason: 'round', amount: 2 });
    } catch (error) {
      throw new Error(
        `${String(error)} received=${JSON.stringify(ids)} demo=${JSON.stringify(bridgeApi.demoEvents)}`,
      );
    }
    const counts = [
      await db.evidence.count(),
      await db.skillStates.count(),
      await db.rewards.count(),
      await db.mutationReceipts.count(),
    ];
    channel.port1.close();
    channel.port2.close();
    await service.finish();
    return { ids, evidence, reward, counts };
  }, process.cwd());
  expect(result.evidence.accepted).toBe(true);
  expect(result.reward.amount).toBe(2);
  expect(result.counts).toEqual([1, 1, 1, 2]);
  for (const ids of Object.values(result.ids) as string[][]) {
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  }
});
