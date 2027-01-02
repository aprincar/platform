import { expect, test, type Frame } from '@playwright/test';
import {
  completeOnboarding,
  drawCanvasStrokeInTarget,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

// WebKit Playwright exposes taps but not a multi-step touchscreen API. The
// cancellation below is a synthetic DOM TouchEvent, not a physical touch.
async function syntheticTouch(
  frame: Frame,
  value: string,
  kind: 'start' | 'move' | 'cancel',
  x = 0.5,
  y = 0.5,
) {
  const state = await getGameState(frame);
  const target = state.targets.find((item) => item.value === value)!;
  expect(target).toBeTruthy();
  await frame.evaluate(
    ({ target, viewport, x, y, kind }) => {
      const canvas = document.querySelector('canvas')!;
      const rect = canvas.getBoundingClientRect();
      const clientX = rect.left + ((target.x! - target.w! / 2 + target.w! * x) * rect.width) / viewport.width;
      const clientY =
        rect.top + ((target.y! - target.h! / 2 + target.h! * y) * rect.height) / viewport.height;
      const touch = {
        identifier: 27,
        target: canvas,
        clientX,
        clientY,
        pageX: clientX,
        pageY: clientY,
        screenX: clientX,
        screenY: clientY,
      };
      // WebKit does not expose a public Touch constructor. This event exercises
      // Phaser's cancellation path with synthetic TouchList-shaped arrays.
      const event = new Event(`touch${kind}`, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        touches: { value: kind === 'cancel' ? [] : [touch] },
        targetTouches: { value: kind === 'cancel' ? [] : [touch] },
        changedTouches: { value: [touch] },
      });
      canvas.dispatchEvent(event);
    },
    { target, viewport: state.viewport!, x, y, kind },
  );
}

test('WebKit: completed paint survives rotation; canceled strokes and controls stay neutral', async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const original = await getGameState(frame);
  const zone = original.targets.find((target) => target.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.15, y: 0.35 },
    { x: 0.7, y: 0.35 },
  ]);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  await frame.getByRole('button', { name: 'Tinta coral' }).focus();
  await page.keyboard.press('Enter');
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.55 },
    { x: 0.6, y: 0.55 },
  ]);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('portrait-before.png') });
  await syntheticTouch(frame, 'paint-zone', 'start', 0.2, 0.7);
  await syntheticTouch(frame, 'paint-zone', 'move', 0.6, 0.7);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(3);
  await syntheticTouch(frame, 'paint-zone', 'cancel', 0.6, 0.7);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
  await syntheticTouch(frame, 'Desfazer', 'start');
  await syntheticTouch(frame, 'Desfazer', 'cancel');
  expect((await getGameState(frame)).paintStrokeCount).toBe(2);
  await syntheticTouch(frame, 'paint-zone', 'start', 0.2, 0.8);
  await syntheticTouch(frame, 'paint-zone', 'move', 0.6, 0.8);
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(3);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport!.width).toBeGreaterThan(600);
  const rotated = await getGameState(frame);
  expect(rotated.paintStrokeCount).toBe(2);
  await syntheticTouch(frame, 'paint-zone', 'cancel', 0.6, 0.8);
  expect((await getGameState(frame)).paintStrokeCount).toBe(2);
  const rotatedZone = rotated.targets.find((target) => target.value === 'paint-zone')!;
  expect(rotatedZone.w! / rotatedZone.h!).toBeCloseTo(zone.w! / zone.h!, 2);
  await page.screenshot({ path: testInfo.outputPath('landscape-after.png') });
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
  expect(saved.strokes.every((stroke: any) => stroke.normalizedWidth && stroke.width > 0)).toBe(true);
  await page.reload();
  await expect
    .poll(async () => {
      const child = page.frames().find((item) => item !== page.mainFrame());
      if (!child) return undefined;
      try {
        return (await getGameState(child)).paintStrokeCount;
      } catch {
        return undefined;
      }
    })
    .toBe(2);
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await restored.getByRole('button', { name: 'Desfazer' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(restored)).paintStrokeCount).toBe(1);
});
