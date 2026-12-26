import { expect, test } from '@playwright/test';
import { completeOnboarding, openGame, getGameState, waitForGameInput } from './helpers';

test('the start cue is visibly painted above the trail background', async ({ page }) => {
  await completeOnboarding(page, 'Trilhas');
  const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const start = await frame.evaluate(
    () =>
      (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: { x: number; y: number }[][] })
        .guidePoints[0][0],
  );
  const canvas = frame.locator('canvas');
  await expect(canvas).toBeVisible();
  const screenshot = await canvas.screenshot({ scale: 'css', path: test.info().outputPath('start-cue.png') });
  const pixel = await page.evaluate(
    async ({ data, x, y, w, h }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const surface = document.createElement('canvas');
      surface.width = img.naturalWidth;
      surface.height = img.naturalHeight;
      const ctx = surface.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const px = Math.round((x * surface.width) / w),
        py = Math.round((y * surface.height) / h);
      return Array.from(ctx.getImageData(px, py, 1, 1).data);
    },
    {
      data: screenshot.toString('base64'),
      x: start.x,
      y: start.y,
      w: state.viewport!.width,
      h: state.viewport!.height,
    },
  );
  console.log('start cue RGBA', pixel);
  expect(pixel[1]).toBeGreaterThan(pixel[0] + 80);
  expect(pixel[1]).toBeGreaterThan(pixel[2] + 20);
});
