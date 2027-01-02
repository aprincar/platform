import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true });

test('only a primary tap on the same solid counts as a choice', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const canvas = frame.locator('#three-canvas');
  await canvas.evaluate((el) =>
    el.addEventListener('pointerdown', (e) => {
      el.setAttribute('data-test-id', String((e as PointerEvent).pointerId));
    }),
  );
  const box = (await canvas.boundingBox())!;
  const initial = await getGameState(frame);
  const target = initial.targets.find((t) => t.value === initial.challenge.answer)!;
  const x = box.x + target.x!;
  const y = box.y + target.y!;
  await page.screenshot({ path: test.info().outputPath('start.png'), scale: 'css' });

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 45, y + 12, { steps: 4 });
  await page.mouse.move(x, y);
  await page.mouse.up();
  expect((await getGameState(frame)).attempts).toBe(0);

  for (const interrupt of [
    'pointercancel',
    'lostpointercapture',
    'resize',
    'aprincar-mouse-cancel',
    'second touch',
    'jump',
  ]) {
    await page.mouse.down();
    await canvas.evaluate((el, reason) => {
      const s = window.__APRINCAR_GAME_STATE__!;
      const target = s.targets.find((t) => t.value === s.challenge.answer)!;
      const pointer = {
        bubbles: true,
        pointerId: Number(el.getAttribute('data-test-id')),
        pointerType: 'mouse',
        isPrimary: true,
        clientX: target.x!,
        clientY: target.y!,
        button: 0,
      };
      if (reason === 'jump') {
        // A quick release may be delivered with no intermediate move.
        el.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: target.x! + 18 }));
      } else if (reason === 'second touch') {
        el.dispatchEvent(
          new PointerEvent('pointerdown', {
            ...pointer,
            isPrimary: false,
            pointerId: 3,
            pointerType: 'touch',
          }),
        );
      } else if (reason === 'resize' || reason === 'aprincar-mouse-cancel') {
        window.dispatchEvent(new Event(reason));
      } else el.dispatchEvent(new PointerEvent(reason, pointer));
    }, interrupt);
    await page.mouse.up();
    expect((await getGameState(frame)).attempts, interrupt).toBe(0);
  }
  await page.mouse.click(x, y, { button: 'right' });
  expect((await getGameState(frame)).attempts).toBe(0);
  await page.touchscreen.tap(x, y);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});
