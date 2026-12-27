import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('context loss pauses choices until WebGL restores', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const before = await getGameState(frame);
  const extensionAvailable = await frame.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#three-canvas')!;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    (window as any).__contextLossTest = ext;
    ext.loseContext();
    return true;
  });
  expect(extensionAvailable).toBe(true);
  await expect(frame.getByRole('alert')).toContainText('Imagem indisponível');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(false);
  for (const size of [
    { width: 320, height: 720 },
    { width: 844, height: 390 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.screenshot({ path: test.info().outputPath(`context-loss-${size.width}.png`) });
  }
  await expect(frame.getByRole('group', { name: 'Formas para escolher' })).toHaveAttribute('inert', '');
  await frame.getByRole('button', { name: 'Forma 1', includeHidden: true }).dispatchEvent('click');
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.evaluate(() => (window as any).__contextLossTest.restoreContext());
  await expect(frame.getByRole('alert')).toHaveCount(0);
  await waitForGameInput(frame);
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#three-canvas')!;
    const target = window.__APRINCAR_GAME_STATE__!.targets[0]!;
    const rect = canvas.getBoundingClientRect();
    const options = {
      bubbles: true,
      pointerId: 1,
      clientX: rect.left + target.x!,
      clientY: rect.top + target.y!,
    };
    canvas.dispatchEvent(new PointerEvent('pointercancel', options));
    canvas.dispatchEvent(new PointerEvent('pointerup', options));
  });
  expect((await getGameState(frame)).attempts).toBe(before.attempts);
  await frame.getByRole('button', { name: 'Forma 1' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(before.attempts + 1);
});
