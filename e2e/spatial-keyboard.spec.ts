import { expect, test } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ reducedMotion: 'reduce' });
test('recognizes and rotates solids by keyboard without revealing the answer or duplicating evidence', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const buttons = frame.getByRole('button', { name: /^Forma [1-4]$/ });
  await expect(buttons).toHaveCount(initial.targets.length);
  await buttons.first().focus();
  await expect(buttons.first()).toBeFocused();
  expect(await buttons.first().evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
  const canvas = frame.locator('#three-canvas');
  const checkPositions = async () => {
    // Read canvas, controls and published targets in one iframe task.
    // During rotation the host can resize the iframe again between separate reads.
    await expect
      .poll(async () =>
        frame.evaluate(() => {
          const s = window.__APRINCAR_GAME_STATE__!;
          const c = document.querySelector('#three-canvas')!.getBoundingClientRect();
          const hud = document.querySelector('.three-ui')!.getBoundingClientRect();
          const elements = [
            ...document.querySelectorAll<HTMLButtonElement>('[aria-describedby="three-keyboard-help"]'),
          ];
          return elements.map((el, i) => {
            const t = s.targets[i]!;
            const b = el.getBoundingClientRect();
            return (
              Math.abs(b.x + b.width / 2 - (c.x + t.x!)) < 2 &&
              Math.abs(b.y + b.height / 2 - (c.y + t.y!)) < 2 &&
              b.width >= 64 &&
              b.height >= 64 &&
              b.y >= hud.bottom
            );
          });
        }),
      )
      .toEqual(Array.from({ length: initial.targets.length }, () => true));
  };
  await checkPositions();
  await expect(frame.getByRole('status')).toContainText('Setas: gire');
  await page.screenshot({ path: test.info().outputPath('keyboard-focus.png'), scale: 'css' });
  const before = await canvas.screenshot({ scale: 'css' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await canvas.screenshot({ scale: 'css' })).equals(before)).toBe(false);
  expect((await getGameState(frame)).attempts).toBe(0);
  await page.keyboard.press('Tab');
  await expect(buttons.nth(1)).toBeFocused();
  const wrong = initial.targets.findIndex((t) => t.value !== initial.challenge.answer);
  const correct = initial.targets.findIndex((t) => t.value === initial.challenge.answer);
  await buttons.nth(wrong).focus();
  await page.keyboard.press('Enter');
  await waitForGameInput(frame);
  await expect(frame.getByRole('status')).toContainText('Quase');
  expect((await getGameState(frame)).attempts).toBe(1);
  const view = page.viewportSize();
  if (view && view.width < 500) {
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
    await expect(buttons.nth(wrong)).toBeFocused();
    await checkPositions();
    await page.setViewportSize(view);
    await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(true);
    await checkPositions();
  }
  await buttons.nth(correct).focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await expect(buttons.first()).toBeFocused();
  await waitForGameInput(frame);
  const next = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    next.targets.find((t) => t.value === next.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(3);
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<Array<{ gameId: string; result: string }>>((resolve, reject) => {
        const r = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  });
  expect(
    rows
      .filter((r) => r.gameId === 'aprincar.space-shapes-3d')
      .map((r) => r.result)
      .sort(),
  ).toEqual(['failure', 'success', 'success']);
});
