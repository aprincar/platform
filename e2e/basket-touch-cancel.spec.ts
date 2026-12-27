import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame } from './helpers';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test.describe(`cancelled gesture ${viewport.width}x${viewport.height}`, () => {
    test.use({ hasTouch: true, viewport });
    test('does not place or remove fruit and keeps the next tap usable', async ({
      page,
      browserName,
    }, info) => {
      test.skip(browserName !== 'chromium', 'CDP touchCancel requires Chromium');
      await completeOnboarding(page, 'Teste');
      const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
      const state = await getGameState(frame);
      expect(state.selectedCount).toBe(0);
      const source = state.targets.find((t) => t.kind === 'drag-source')!;
      const basket = state.targets.find((t) => t.kind === 'drop-zone')!;
      const canvas = (await frame.locator('canvas').boundingBox())!;
      const xy = (x: number, y: number) => ({
        x: canvas.x + (x * canvas.width) / state.viewport!.width,
        y: canvas.y + (y * canvas.height) / state.viewport!.height,
        id: 1,
      });
      const cdp = await page.context().newCDPSession(page);
      const start = xy(source.x!, source.y!),
        end = xy(basket.x!, basket.y!);
      const evidenceCount = () =>
        page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('aprincar');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          return await new Promise<number>((resolve, reject) => {
            const request = db.transaction('evidence').objectStore('evidence').count();
            request.onsuccess = () => {
              db.close();
              resolve(request.result);
            };
            request.onerror = () => {
              db.close();
              reject(request.error);
            };
          });
        });
      await page.screenshot({ path: info.outputPath('before.png') });
      // A cancelled tap is not an activation.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
      // Cancelling a drag over the basket is not a drop.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (let n = 1; n <= 6; n++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: start.x + ((end.x - start.x) * n) / 6, y: start.y + ((end.y - start.y) * n) / 6, id: 1 },
          ],
        });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
      await expect(frame.locator('.aprincar-basket-counter')).toHaveText('Na cesta: 0');
      const after = await getGameState(frame);
      const moved = (after as any).fruitStates.find((f: any) => f.id === source.value);
      expect(moved.picked).toBe(false);
      expect(moved.x).toBe(moved.homeX);
      expect(moved.y).toBe(moved.homeY);
      await page.screenshot({ path: info.outputPath('after-cancel.png') });
      expect(await evidenceCount()).toBe(0);
      // A normal tap still picks the fruit; canceling its removal must keep it.
      await page.touchscreen.tap(start.x, start.y);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
      let current = await getGameState(frame);
      const picked = current.targets.find((t) => t.kind === 'drag-source' && t.value === source.value)!;
      const pickedPos = xy(picked.x!, picked.y!);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pickedPos] });
      for (let n = 1; n <= 6; n++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            {
              x: pickedPos.x + ((start.x - pickedPos.x) * n) / 6,
              y: pickedPos.y + ((start.y - pickedPos.y) * n) / 6,
              id: 1,
            },
          ],
        });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
      current = await getGameState(frame);
      const stillPicked = (current as any).fruitStates.find((f: any) => f.id === source.value);
      expect(stillPicked.picked).toBe(true);
      expect(stillPicked.x).toBe(picked.x);
      expect(stillPicked.y).toBe(picked.y);
      expect(await evidenceCount()).toBe(0);
      // Normal tap to remove and normal drag to add still work afterward.
      await page.touchscreen.tap(pickedPos.x, pickedPos.y);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (let n = 1; n <= 6; n++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: start.x + ((end.x - start.x) * n) / 6, y: start.y + ((end.y - start.y) * n) / 6, id: 1 },
          ],
        });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
      current = await getGameState(frame);
      const remove = current.targets.find((t) => t.kind === 'action' && t.value === 'Retirar')!;
      const removePos = xy(remove.x!, remove.y!);
      await page.touchscreen.tap(removePos.x, removePos.y);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
      await page.touchscreen.tap(start.x, start.y);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
      while (Number((await getGameState(frame)).selectedCount) < Number(state.challenge.answer)) {
        current = await getGameState(frame);
        const nextFruit = (current as any).fruitStates.find((f: any) => !f.picked);
        const target = current.targets.find((t) => t.kind === 'toggle' && t.value === nextFruit.id)!;
        const point = xy(target.x!, target.y!);
        await page.touchscreen.tap(point.x, point.y);
        await expect
          .poll(async () => (await getGameState(frame)).selectedCount)
          .toBe(Number(current.selectedCount) + 1);
      }
      current = await getGameState(frame);
      const check = current.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
      const checkPos = xy(check.x!, check.y!);
      await page.touchscreen.tap(checkPos.x, checkPos.y);
      await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
      await expect.poll(evidenceCount).toBe(1);
      await cdp.detach();
    });
  });
}

test.describe('synthetic touch cancellation', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('synthetic DOM touchcancel restores the fruit and a normal touchend places it', async ({ page }) => {
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
    const state = await getGameState(frame);
    const source = state.targets.find((t) => t.kind === 'drag-source')!;
    const basket = state.targets.find((t) => t.kind === 'drop-zone')!;
    // WebKit exposes no CDP touchCancel and its Touch constructor may be
    // unavailable. This dispatches synthetic DOM events, not hardware input.
    const dispatch = async (normalEnd: boolean) =>
      frame.evaluate(
        async ({ source, basket, viewport, normalEnd }) => {
          const canvas = document.querySelector('canvas')!;
          const rect = canvas.getBoundingClientRect();
          const fire = (type: string, x: number, y: number, active: boolean) => {
            const touch = {
              identifier: 1,
              target: canvas,
              clientX: rect.left + (x * rect.width) / viewport.width,
              clientY: rect.top + (y * rect.height) / viewport.height,
              pageX: rect.left + (x * rect.width) / viewport.width,
              pageY: rect.top + (y * rect.height) / viewport.height,
            };
            const event = new Event(type, { bubbles: true, cancelable: true });
            Object.defineProperties(event, {
              touches: { value: active ? [touch] : [] },
              targetTouches: { value: active ? [touch] : [] },
              changedTouches: { value: [touch] },
            });
            canvas.dispatchEvent(event);
          };
          fire('touchstart', source.x!, source.y!, true);
          for (let n = 1; n <= 6; n++) {
            fire(
              'touchmove',
              source.x! + ((basket.x! - source.x!) * n) / 6,
              source.y! + ((basket.y! - source.y!) * n) / 6,
              true,
            );
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          fire(normalEnd ? 'touchend' : 'touchcancel', basket.x!, basket.y!, false);
        },
        { source, basket, viewport: state.viewport!, normalEnd },
      );
    await dispatch(false);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
    const current = await getGameState(frame);
    const fruit = (current as any).fruitStates.find((f: any) => f.id === source.value);
    expect(fruit.picked).toBe(false);
    expect(fruit.x).toBe(fruit.homeX);
    expect(fruit.y).toBe(fruit.homeY);
    // Positive control proves this same synthetic event path actually moves fruit.
    await dispatch(true);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
  });
});
