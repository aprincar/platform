import { expect, test } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput } from './helpers';

test('manual rotation leaves the inspected orientation still, with no idle rendering', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await completeOnboarding(page, 'Teste', 6);
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const control = frame.getByRole('button', { name: 'Forma 1', exact: true });
  await control.focus();
  await page.keyboard.press('ArrowRight');
  const probe = await frame.evaluate(async () => {
    const state = () => (window as any).__APRINCAR_GAME_STATE__;
    const raf = window.requestAnimationFrame;
    const tick = () => new Promise<void>((resolve) => raf.call(window, () => resolve()));
    await tick();
    await tick();
    let frames = 0;
    window.requestAnimationFrame = (fn) => {
      frames++;
      return raf.call(window, fn);
    };
    try {
      for (let i = 0; i < 8; i++) await tick();
      return { frames, yaw: state().targets[0].yaw, attempts: state().attempts };
    } finally {
      window.requestAnimationFrame = raf;
    }
  });
  expect(probe.frames).toBe(0);
  expect(probe.attempts).toBe(0);
  await page.keyboard.press('ArrowLeft');
  const result = await frame.evaluate(() => {
    const s = (window as any).__APRINCAR_GAME_STATE__;
    return { yaw: s.targets[0].yaw, attempts: s.attempts };
  });
  expect(result.yaw).toBeCloseTo(probe.yaw - 0.25, 6);
  expect(result.attempts).toBe(0);
  for (const size of [
    { width: 320, height: 720 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await expect(control).toBeFocused();
    await page.screenshot({ path: info.outputPath('solids-' + size.width + '.png') });
  }
});

test('landscape break keeps its keyboard focus ring inside the dialog', async ({ page }, info) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await completeOnboarding(page, 'Teste', 6);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    (window as any).AprincarRoundSession.offer(() => {});
  });
  const dialog = frame.getByRole('dialog');
  const more = dialog.getByRole('button', { name: 'Continuar', exact: true });
  await expect(more).toBeFocused();
  await page.screenshot({ path: info.outputPath('pause.png') });
  const bounds = (await dialog.boundingBox())!;
  for (const control of await dialog.getByRole('button').all()) {
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.y).toBeGreaterThanOrEqual(bounds.y + 6);
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height - 6);
  }
});
