import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test('rotation keeps completed paths, cancels the active stroke and records only a later attempt', async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName !== 'chromium', 'Native touch gesture uses Chromium CDP.');
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Caminho');
  const { frame, iframe } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  const initialEvidence = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const r = db.transaction('evidence').objectStore('evidence').count();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return count;
  });
  const point = async (x: number, y: number) => {
    const zone = state.targets.find((t) => t.kind === 'draw-zone')!;
    const rect = (await frame.locator('canvas').boundingBox())!;
    return {
      x: rect.x + ((zone.x! + x * zone.w!) * rect.width) / state.viewport!.width,
      y: rect.y + ((zone.y! + y * zone.h!) * rect.height) / state.viewport!.height,
    };
  };
  const cdp = await page.context().newCDPSession(page);
  let start = await point(-0.3, 0),
    middle = await point(0, 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [middle] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await page.screenshot({ path: info.outputPath('before-390.png') });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [middle] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(568);
  state = await getGameState(frame);
  expect(state.strokeCount).toBe(1);
  expect(state.level).toBe(1);
  expect(state.attempts ?? 0).toBe(0);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Continue o desenho.');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await getGameState(frame)).strokeCount).toBe(1);
  await page.screenshot({ path: info.outputPath('after-568.png') });
  const exit = page.getByRole('button', { name: 'Sair do jogo' });
  await exit.focus();
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  await expect(exit).toBeFocused();
  expect((await getGameState(frame)).strokeCount).toBe(1);
  await page.screenshot({ path: info.outputPath('after-820.png') });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  expect((await getGameState(frame)).strokeCount).toBe(1);
  await page.screenshot({ path: info.outputPath('after-1280.png') });
  await page.setViewportSize({ width: 320, height: 720 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(320);
  state = await getGameState(frame);
  expect(state.strokeCount).toBe(1);
  await page.screenshot({ path: info.outputPath('after-320.png') });
  const guide = await frame.evaluate(
    () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
  );
  const rect = (await frame.locator('canvas').boundingBox())!;
  const toPage = (p: { x: number; y: number }) => ({
    x: rect.x + (p.x * rect.width) / state.viewport!.width,
    y: rect.y + (p.y * rect.height) / state.viewport!.height,
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [toPage(guide[0]!)] });
  for (const p of guide.slice(1))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [toPage(p)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  const action = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
  await page.touchscreen.tap(
    rect.x + (action.x! * rect.width) / state.viewport!.width,
    rect.y + (action.y! * rect.height) / state.viewport!.height,
  );
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
  const count = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const n = await new Promise<number>((resolve, reject) => {
      const r = db.transaction('evidence').objectStore('evidence').count();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return n;
  });
  expect(count).toBe(initialEvidence + 1);
  expect(errors).toEqual([]);
  await cdp.detach();
});
