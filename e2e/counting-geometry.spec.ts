import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame } from './helpers';

for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`animals and choices remain separate at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
    const state = await getGameState(frame);
    await page.screenshot({ path: info.outputPath('render-before.png') });
    const animals = frame.getByRole('button', { name: 'Contar bicho', exact: true });
    const options = frame.getByRole('button', { name: /^Resposta:/ });
    expect(await animals.count()).toBe(state.challenge.answer);
    const canvas = (await frame.locator('canvas').boundingBox())!;
    for (const item of await animals.all()) {
      const a = (await item.boundingBox())!;
      expect(a.width).toBeGreaterThanOrEqual(48);
      expect(a.height).toBeGreaterThanOrEqual(48);
      expect(a.x).toBeGreaterThanOrEqual(canvas.x - 1);
      expect(a.y).toBeGreaterThanOrEqual(canvas.y - 1);
      expect(a.x + a.width).toBeLessThanOrEqual(canvas.x + canvas.width + 1);
      expect(a.y + a.height).toBeLessThanOrEqual(canvas.y + canvas.height + 1);
      for (const option of await options.all()) {
        const b = (await option.boundingBox())!;
        expect(
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        ).toBe(true);
      }
    }
    for (let index = 0; index < (await animals.count()); index++) {
      await animals.nth(index).focus();
      await expect(animals.nth(index)).toBeFocused();
      await page.keyboard.press('Space');
      await expect(animals.nth(index)).toHaveAttribute('aria-pressed', 'true');
    }
    await animals.first().focus();
    await page.keyboard.press('Space');
    await expect(frame.getByRole('status')).toContainText(`Bichos contados: ${state.challenge.answer}`);
    await page.screenshot({ path: info.outputPath('counted.png') });
    const answer = frame.getByRole('button', { name: `Resposta: ${state.challenge.answer}`, exact: true });
    await answer.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBe(state.level + 1);
  });
}

test.describe('ten animals in landscape', () => {
  test.use({ hasTouch: true, viewport: { width: 568, height: 320 } });
  test('all ten targets can be counted once and the numeral submitted', async ({ page }, info) => {
    await completeOnboarding(page, 'Teste');
    // Only the game frame receives a fixed challenge seed. No child data or
    // host clock is changed; level 10 with seed 1685 generates ten animals.
    await page.addInitScript(() => {
      if (window !== window.top) Date.now = () => 715;
    });
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const profile = await new Promise<any>((resolve, reject) => {
        const request = db.transaction('profiles').objectStore('profiles').getAll();
        request.onsuccess = () => resolve(request.result[0]);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('gameState', 'readwrite');
        const extensionId = 'aprincar.counting-animals',
          key = 'round-progress:v1';
        tx.objectStore('gameState').put({
          id: `${profile.id}:${extensionId}:${key}`,
          profileId: profile.id,
          extensionId,
          key,
          value: { nextLevel: 10 },
          updatedAt: new Date().toISOString(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
    const initial = await getGameState(frame);
    expect(initial.level).toBe(10);
    expect(initial.challenge.answer).toBe(10);
    const animals = frame.getByRole('button', { name: 'Contar bicho', exact: true });
    const options = frame.getByRole('button', { name: /^Resposta:/ });
    await expect(animals).toHaveCount(10);
    const all = [...(await animals.all()), ...(await options.all())];
    const rectangles = await Promise.all(all.map(async (button) => (await button.boundingBox())!));
    const canvas = (await frame.locator('canvas').boundingBox())!;
    for (let i = 0; i < rectangles.length; i++) {
      const a = rectangles[i]!;
      expect(a.width).toBeGreaterThanOrEqual(48);
      expect(a.height).toBeGreaterThanOrEqual(48);
      expect(a.x).toBeGreaterThanOrEqual(canvas.x - 1);
      expect(a.y).toBeGreaterThanOrEqual(canvas.y - 1);
      expect(a.x + a.width).toBeLessThanOrEqual(canvas.x + canvas.width + 1);
      expect(a.y + a.height).toBeLessThanOrEqual(canvas.y + canvas.height + 1);
      for (const b of rectangles.slice(i + 1))
        expect(
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        ).toBe(true);
    }
    await page.screenshot({ path: info.outputPath('ten-before.png') });
    for (let i = 0; i < 10; i++) {
      const box = rectangles[i]!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await expect(frame.getByRole('status')).toContainText(`Bichos contados: ${i + 1}`);
    }
    const first = rectangles[0]!;
    await page.touchscreen.tap(first.x + first.width / 2, first.y + first.height / 2);
    await expect(frame.getByRole('status')).toContainText('Bichos contados: 10');
    const correct = frame.getByRole('button', { name: 'Resposta: 10', exact: true });
    const box = (await correct.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(async () => (await getGameState(frame)).level).toBe(11);
    await page.screenshot({ path: info.outputPath('ten-after.png') });
  });
});
