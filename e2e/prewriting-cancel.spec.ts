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
  [390, 844],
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
    if (width === 568) {
      expect(zone.h).toBeGreaterThanOrEqual(85);
      const actions = state.targets.filter((target) => target.kind === 'action');
      expect(actions).toHaveLength(2);
      for (const action of actions) {
        expect(action.w).toBeGreaterThanOrEqual(48);
        expect(action.h).toBeGreaterThanOrEqual(48);
        expect(
          Math.abs(zone.x! - action.x!) >= (zone.w! + action.w!) / 2 ||
            Math.abs(zone.y! - action.y!) >= (zone.h! + action.h!) / 2,
        ).toBe(true);
      }
    }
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

test('landscape path accepts touch across the guide and keeps actions reachable', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'The gesture uses Chromium CDP.');
  await page.setViewportSize({ width: 568, height: 320 });
  await completeOnboarding(page, 'Paisagem');
  const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const guide = await frame.evaluate(
    () =>
      (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: { x: number; y: number }[][] })
        .guidePoints,
  );
  const box = (await frame.locator('canvas').boundingBox())!;
  const xy = (point: { x: number; y: number }) => ({
    x: box.x + (point.x * box.width) / state.viewport!.width,
    y: box.y + (point.y * box.height) / state.viewport!.height,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [xy(guide[0]![0]!)] });
  for (const point of guide[0]!.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [xy(point)] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  const check = state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!;
  const point = xy({ x: check.x!, y: check.y! });
  await page.touchscreen.tap(point.x, point.y);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});

test('canceled touch on Conferir does not submit a path attempt', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touch cancellation uses Chromium CDP.');
  await completeOnboarding(page, 'Cancelar');
  const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const action = state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!;
  const box = (await frame.locator('canvas').boundingBox())!;
  const point = {
    x: box.x + (action.x! * box.width) / state.viewport!.width,
    y: box.y + (action.y! * box.height) / state.viewport!.height,
  };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await cdp.detach();
  await expect(frame.locator('.aprincar-game-feedback')).not.toContainText('Faça um traço');
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  const evidence = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<number>((resolve, reject) => {
        const r = db.transaction('evidence').objectStore('evidence').count();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  });
  expect(evidence).toBe(0);
  const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
  const at = (x: number, y: number) => ({
    x: box.x + (x * box.width) / state.viewport!.width,
    y: box.y + (y * box.height) / state.viewport!.height,
  });
  const cdp2 = await page.context().newCDPSession(page);
  await cdp2.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [at(zone.x! - zone.w! / 4, zone.y!)],
  });
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(zone.x!, zone.y!)] });
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  const clear = state.targets.find((target) => target.kind === 'action' && target.value === 'Limpar')!;
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(clear.x!, clear.y!)] });
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await cdp2.detach();
  expect((await getGameState(frame)).strokeCount).toBe(1);
});
