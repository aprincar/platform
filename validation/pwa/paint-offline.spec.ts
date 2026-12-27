import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
  drawCanvasStrokeInTarget,
  clickCanvasTarget,
} from '../../e2e/helpers';

test('pintura preparada guarda e restaura traços sem rede', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator('[data-game-id="aprincar.paint-free"]');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const zone = state.targets.find((item) => item.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.3 },
    { x: 0.8, y: 0.7 },
  ]);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
  await page.reload();
  await expect.poll(async () => page.frameLocator('iframe').locator('canvas').count()).toBeGreaterThan(0);
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await expect
    .poll(async () => restored.evaluate(() => window.__APRINCAR_GAME_STATE__?.paintStrokeCount ?? 0))
    .toBe(1);
  const evidence = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<{ gameId: string; result: string }>>((resolve, reject) => {
        const request = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  });
  expect(evidence.filter((row) => row.gameId === 'aprincar.paint-free').map((row) => row.result)).toEqual([
    'observed',
  ]);
  await context.setOffline(false);
});
