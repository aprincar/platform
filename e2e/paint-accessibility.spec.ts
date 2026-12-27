import { expect, test, type Frame } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

// WebKit can show the canvas before the scene has restored the gallery.
// Poll the nullable state itself so an early read cannot abort the retry.
async function expectRestoredStroke(frame: Frame, timeout?: number) {
  await expect
    .poll(() => frame.evaluate(() => window.__APRINCAR_GAME_STATE__), { timeout })
    .toMatchObject({ inputReady: true, paintStrokeCount: 1 });
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`painting can be made, undone and saved by keyboard at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
    await waitForGameInput(frame);
    const area = frame.getByRole('button', { name: 'Área de pintura' });
    await expect(area).toBeVisible({ timeout: 3000 });
    const red = frame.getByRole('button', { name: 'Tinta coral' });
    await red.focus();
    await page.keyboard.press('Tab');
    await expect(frame.getByRole('button', { name: 'Tinta verde' })).toBeFocused();
    await red.focus();
    await page.keyboard.press('Enter');
    await expect(red).toHaveAttribute('aria-pressed', 'true');
    await area.focus();
    await page.screenshot({ path: info.outputPath('area-focused.png') });
    await page.keyboard.press('Space');
    await expect(area).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await expect(area).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
    const undo = frame.getByRole('button', { name: 'Desfazer' });
    await undo.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(0);
    await area.focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');
    const save = frame.getByRole('button', { name: 'Guardar' });
    await save.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
    await page.screenshot({ path: info.outputPath('saved.png') });
    const saved = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return await new Promise<any>((resolve, reject) => {
        const request = db.transaction('gameState').objectStore('gameState').getAll();
        request.onsuccess = () => {
          const index = request.result.find((row: any) => row.key === 'paint:index')?.value;
          resolve(request.result.find((row: any) => row.key === `paint:${index?.ids?.[0]}`)?.value);
        };
        request.onerror = () => reject(request.error);
      });
    });
    expect(saved.strokes).toHaveLength(1);
    expect(saved.strokes[0].color).toBe(0xef4444);
    expect(saved.strokes[0].points.length).toBeGreaterThan(1);
    await page.reload();
    await expect(page.frameLocator('iframe').locator('canvas')).toBeVisible({ timeout: 15000 });
    const restored = page.frames().find((item) => item !== page.mainFrame());
    expect(restored).toBeTruthy();
    await expectRestoredStroke(restored!, 15000);
  });
}

test.describe('paint without dragging', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a tap makes a visible mark that can be saved', async ({ page }, info) => {
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const zone = state.targets.find((item) => item.value === 'paint-zone')!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    await page.touchscreen.tap(
      canvas.x + (zone.x! / state.viewport!.width) * canvas.width,
      canvas.y + (zone.y! / state.viewport!.height) * canvas.height,
    );
    await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
    await page.screenshot({ path: info.outputPath('tap-mark.png') });
    const save = state.targets.find((item) => item.value === 'Guardar desenho')!;
    await page.touchscreen.tap(
      canvas.x + (save.x! / state.viewport!.width) * canvas.width,
      canvas.y + (save.y! / state.viewport!.height) * canvas.height,
    );
    await expect.poll(async () => (await getGameState(frame)).paintSaved, { timeout: 15000 }).toBe(true);
    await page.reload();
    await expect(page.frameLocator('iframe').locator('canvas')).toBeVisible({ timeout: 15000 });
    const restored = page.frames().find((item) => item !== page.mainFrame());
    expect(restored).toBeTruthy();
    await expectRestoredStroke(restored!);
  });
});
