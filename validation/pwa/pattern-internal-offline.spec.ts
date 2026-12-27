import { expect, test } from '@playwright/test';
import {
  clickCanvasTarget,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
} from '../../e2e/helpers';

test('internal pattern gap completes and retains its evidence after offline reload', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await completeOnboarding(page, 'Offline', 5);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator('[data-game-id="aprincar.pattern-play"]');
  await card.getByRole('button', { name: 'Biblioteca' }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload();
    const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
    for (let level = 1; level <= 2; level++) {
      await waitForGameInput(frame);
      const state = await getGameState(frame);
      expect(state.level).toBe(level);
      if (level === 2) {
        const challenge = state.challenge as { missingIndex: number; sequence: string[] };
        expect(challenge.missingIndex).toBeLessThan(challenge.sequence.length);
      }
      await clickCanvasTarget(
        page,
        frame,
        state.targets.find((target) => target.kind === 'choice' && target.value === state.challenge.answer)!,
      );
      await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
    }
    const count = async () =>
      page.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open('aprincar');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        try {
          return await new Promise<number>((resolve, reject) => {
            const req = database.transaction('evidence').objectStore('evidence').getAll();
            req.onsuccess = () =>
              resolve(
                req.result.filter((row) => row.gameId === 'aprincar.pattern-play' && row.result === 'success')
                  .length,
              );
            req.onerror = () => reject(req.error);
          });
        } finally {
          database.close();
        }
      });
    expect(await count()).toBe(2);
    await page.reload();
    expect(await count()).toBe(2);
    const iframe = page.locator('iframe[title="Trem dos Padrões"]');
    await expect(iframe).toBeVisible();
    const restored = await (await iframe.elementHandle())!.contentFrame();
    expect(restored).toBeTruthy();
    await expect
      .poll(async () => restored!.evaluate(() => window.__APRINCAR_GAME_STATE__?.level ?? 0))
      .toBe(3);
  } finally {
    await context.setOffline(false);
  }
});
