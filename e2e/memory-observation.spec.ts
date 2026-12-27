import { expect, test } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('a different pair is recorded as exploration without treating it as failure', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const cards = state.challenge.cards!;
  const first = cards[0]!;
  const different = cards.find((card) => card.pairId !== first.pairId)!;
  const target = (id: string) =>
    state.targets.find((item) => item.kind === 'memory-card' && item.value === id)!;
  await clickCanvasTarget(page, frame, target(first.id));
  await clickCanvasTarget(page, frame, target(different.id));
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  await expect(frame.locator('.aprincar-game-feedback')).toHaveText('Tente outro par!');
  const evidence = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<{ result: string; metadata?: { memoryMismatch?: boolean } }>>(
        (resolve, reject) => {
          const request = db.transaction('evidence').objectStore('evidence').getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        },
      );
    } finally {
      db.close();
    }
  });
  expect(evidence).toHaveLength(1);
  expect(evidence[0]).toMatchObject({ result: 'observed', metadata: { memoryMismatch: true } });
  const counts = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await Promise.all(
        ['rewards', 'skillStates'].map(
          (store) =>
            new Promise<number>((resolve, reject) => {
              const request = db.transaction(store).objectStore(store).count();
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            }),
        ),
      );
    } finally {
      db.close();
    }
  });
  expect(counts).toEqual([0, 0]);
  expect((await getGameState(frame)).matchedPairs).toBe(0);
});
