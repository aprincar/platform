import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  clickCanvasTarget,
  drawCanvasStrokeInTarget,
  waitForGameInput,
} from './helpers';

test('pintura guarda cores e todos os pontos, e restaura após recarga', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Lia');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const zone = initial.targets.find((t) => t.kind === 'draw-zone' && t.value === 'paint-zone')!;
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.1, y: 0.3 },
    { x: 0.8, y: 0.3 },
  ]);
  const palette =
    initial.targets.find((t) => t.kind === 'palette-choice' && t.value === 'color-1') ??
    initial.targets.filter((t) => t.kind === 'palette-choice')[1]!;
  await clickCanvasTarget(page, frame, palette);
  const canvas = frame.locator('canvas');
  const box = (await canvas.boundingBox())!;
  const dims = await canvas.evaluate((element: HTMLCanvasElement) => ({
    width: element.width,
    height: element.height,
  }));
  const left = zone.x! - zone.w! / 2;
  const top = zone.y! - zone.h! / 2;
  await page.mouse.move(
    box.x + ((left + zone.w! * 0.1) * box.width) / dims.width,
    box.y + ((top + zone.h! * 0.5) * box.height) / dims.height,
  );
  await page.mouse.down();
  await page.mouse.move(
    box.x + ((left + zone.w! * 0.8) * box.width) / dims.width,
    box.y + ((top + zone.h! * 0.6) * box.height) / dims.height,
    { steps: 520 },
  );
  await page.mouse.up();

  await clickCanvasTarget(
    page,
    frame,
    initial.targets.find((t) => t.kind === 'action' && t.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return await new Promise<any>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result.find((row: any) => row.key === 'paint:last')?.value);
      request.onerror = () => reject(request.error);
    });
  });
  expect(saved.strokes).toHaveLength(2);
  expect(saved.strokes[0].color).not.toBe(saved.strokes[1].color);
  expect(saved.strokes[1].points.length).toBeGreaterThan(500);
  expect(saved.strokes[1].width).toBeGreaterThan(0);
  await page.reload();
  const game = page.frameLocator('iframe');
  await expect.poll(async () => game.locator('canvas').count()).toBeGreaterThan(0);
  const restored = page.frames().find((f) => f !== page.mainFrame())!;
  await expect.poll(async () => (await getGameState(restored)).paintStrokeCount).toBe(2);
});
