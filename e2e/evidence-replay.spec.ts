import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState, clickCanvasTarget } from './helpers';

test('replayed evidence and reward requests are counted once but new attempts still count', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...args: Parameters<typeof original>) {
      const message = args[0];
      const result = Reflect.apply(original, this, args);
      if (['evidence.submit', 'reward.request'].includes(message?.type) && message.requestId)
        Reflect.apply(original, this, args);
      return result;
    };
  });
  const read = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('aprincar');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        const readAll = (name: string) =>
          new Promise<any[]>((resolve, reject) => {
            const r = db.transaction(name, 'readonly').objectStore(name).getAll();
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
          });
        const evidence = await readAll('evidence');
        const rewards = await readAll('rewards');
        const states = await readAll('skillStates');
        return {
          evidence: evidence.length,
          rewards: rewards.length,
          states: states.map((s) => s.evidenceCount),
        };
      } finally {
        db.close();
      }
    });
  for (let round = 1; round <= 2; round++) {
    await waitForGameInput(frame);
    const initial = await getGameState(frame);
    const answer = initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer);
    expect(answer).toBeTruthy();
    await clickCanvasTarget(page, frame, answer!);
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(initial.level);
    expect(await read()).toEqual({ evidence: round, rewards: round, states: [round] });
  }
});
