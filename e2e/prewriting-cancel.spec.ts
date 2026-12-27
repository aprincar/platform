import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test('canceling an unfinished path preserves completed ink without recording an attempt', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Native touch cancellation uses Chromium CDP.');
  await completeOnboarding(page, 'Caminho');
  const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const evidenceCount = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise<number>((resolve, reject) => {
          const request = db.transaction('evidence').objectStore('evidence').count();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    });
  const initialEvidence = await evidenceCount();
  const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = (x: number, y: number) => ({
    x: canvas.x + ((zone.x! + x * zone.w!) * canvas.width) / state.viewport!.width,
    y: canvas.y + ((zone.y! + y * zone.h!) * canvas.height) / state.viewport!.height,
  });
  const cdp = await page.context().newCDPSession(page);
  const start = point(-0.35, 0);
  const middle = point(0, 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [middle] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [middle] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  expect(await evidenceCount()).toBe(initialEvidence);
  await cdp.detach();
});

for (const [width, height] of [
  [320, 720],
  [568, 320],
  [820, 1180],
  [1280, 800],
] as const) {
  test(`prewriting draws at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Visual');
    const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const point = (x: number) => ({
      x: canvas.x + ((zone.x! + x * zone.w!) * canvas.width) / state.viewport!.width,
      y: canvas.y + (zone.y! * canvas.height) / state.viewport!.height,
    });
    const a = point(-0.3),
      b = point(0.3);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 12 });
    await page.mouse.up();
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
    await page.screenshot({ path: `/projetos/kiver/aprincar-audit/prewriting-cancel/after-${width}.png` });
  });
}
