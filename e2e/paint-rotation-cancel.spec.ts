import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  drawCanvasStrokeInTarget,
} from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('rotation and touch cancellation preserve completed drawing without retaining interrupted ink', async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(browserName !== 'chromium', 'Native touch cancellation uses Chromium CDP.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  let zone = state.targets.find((t) => t.value === 'paint-zone')!;
  const originalAspect = zone.w! / zone.h!;
  const originalWidth = zone.w!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.15, y: 0.35 },
    { x: 0.65, y: 0.35 },
  ]);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  await frame.getByRole('button', { name: 'Tinta coral' }).focus();
  await page.keyboard.press('Enter');
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.5 },
    { x: 0.6, y: 0.5 },
  ]);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('before-390.png') });
  const cdp = await page.context().newCDPSession(page);
  const point = async (x: number, y: number) => {
    const s = await getGameState(frame);
    const target = s.targets.find((t) => t.value === 'paint-zone')!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    return {
      x: canvas.x + ((target.x! - target.w! / 2 + target.w! * x) * canvas.width) / s.viewport!.width,
      y: canvas.y + ((target.y! - target.h! / 2 + target.h! * y) * canvas.height) / s.viewport!.height,
    };
  };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await point(0.2, 0.6)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [await point(0.55, 0.6)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await point(0.2, 0.7)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [await point(0.55, 0.7)] });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport!.width).toBeGreaterThan(600);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.screenshot({ path: testInfo.outputPath('after-844.png') });
  state = await getGameState(frame);
  zone = state.targets.find((t) => t.value === 'paint-zone')!;
  expect(zone.w).toBeGreaterThan(0);
  expect(zone.w! / zone.h!).toBeCloseTo(originalAspect, 2);
  await frame.getByRole('button', { name: 'Guardar' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      const rows = await new Promise<any[]>((resolve, reject) => {
        const r = db.transaction('gameState').objectStore('gameState').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const id = rows.find((row) => row.key === 'paint:index').value.ids[0];
      return rows.find((row) => row.key === `paint:${id}`).value;
    } finally {
      db.close();
    }
  });
  expect(saved.strokes).toHaveLength(2);
  expect(saved.strokes[0].color).not.toBe(saved.strokes[1].color);
  expect(saved.strokes[0].width).toBeCloseTo(10 / originalWidth, 5);
  expect(saved.strokes[1].width).toBeCloseTo(10 / originalWidth, 5);
  expect(
    saved.strokes.every(
      (stroke: any) => stroke.normalizedWidth && stroke.width > 0 && stroke.points.length >= 2,
    ),
  ).toBe(true);
  await page.reload();
  await expect
    .poll(async () => {
      const restored = page.frames().find((f) => f !== page.mainFrame());
      if (!restored) return undefined;
      try {
        return (await getGameState(restored)).paintStrokeCount;
      } catch {
        return undefined;
      }
    })
    .toBe(2);
  const restored = page.frames().find((f) => f !== page.mainFrame())!;
  await restored.getByRole('button', { name: 'Desfazer' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(restored)).paintStrokeCount).toBe(1);
  await cdp.detach();
});

test('a second touch cannot append to or finish the first touch stroke', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Multiple real touch pointers use Chromium CDP.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const zone = state.targets.find((target) => target.value === 'paint-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = (x: number, y: number, id: number) => ({
    id,
    x: canvas.x + ((zone.x! - zone.w! / 2 + zone.w! * x) * canvas.width) / state.viewport!.width,
    y: canvas.y + ((zone.y! - zone.h! / 2 + zone.h! * y) * canvas.height) / state.viewport!.height,
  });
  const cdp = await page.context().newCDPSession(page);
  const a = point(0.2, 0.3, 1),
    b = point(0.8, 0.7, 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(0.4, 0.3, 1)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0.4, 0.3, 1), b] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [point(0.4, 0.3, 1), point(0.6, 0.7, 2)],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [b] });
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(0.7, 0.3, 1)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frame.getByRole('button', { name: 'Guardar' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      const rows = await new Promise<any[]>((resolve, reject) => {
        const r = db.transaction('gameState').objectStore('gameState').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const id = rows.find((row) => row.key === 'paint:index').value.ids[0];
      return rows.find((row) => row.key === `paint:${id}`).value;
    } finally {
      db.close();
    }
  });
  expect(saved.strokes).toHaveLength(1);
  expect(saved.strokes[0].points.length).toBeGreaterThanOrEqual(3);
  expect(saved.strokes[0].points.every((p: { y: number }) => Math.abs(p.y - 0.3) < 0.05)).toBe(true);
  await cdp.detach();
});

test('canceling touches on controls does not undo, save or change paint', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touch cancellation uses Chromium CDP.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const zone = initial.targets.find((target) => target.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.3 },
    { x: 0.7, y: 0.3 },
  ]);
  const cdp = await page.context().newCDPSession(page);
  for (const value of ['Desfazer', 'Guardar desenho', 'color-1']) {
    const state = await getGameState(frame);
    const target = state.targets.find((item) => item.value === value)!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const point = {
      x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
      y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
    };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  }
  const result = await getGameState(frame);
  expect(result.paintStrokeCount).toBe(1);
  expect(result.paintSaved).not.toBe(true);
  await expect(frame.getByRole('button', { name: 'Tinta azul' })).toHaveAttribute('aria-pressed', 'true');
  await cdp.detach();
});

test('canceling a stroke on a saved painting keeps it saved and does not require discard confirmation', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Native touch cancellation uses Chromium CDP.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  const zone = state.targets.find((target) => target.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.4 },
    { x: 0.7, y: 0.4 },
  ]);
  await frame.getByRole('button', { name: 'Guardar' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
  state = await getGameState(frame);
  const target = state.targets.find((item) => item.value === 'paint-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const at = (x: number) => ({
    x: canvas.x + ((target.x! - target.w! / 2 + target.w! * x) * canvas.width) / state.viewport!.width,
    y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0.2)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(0.6)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  expect((await getGameState(frame)).paintSaved).toBe(true);
  await frame.getByRole('button', { name: 'Novo' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(0);
  await expect(frame.getByRole('status')).toContainText('Novo desenho');
  await cdp.detach();
});
