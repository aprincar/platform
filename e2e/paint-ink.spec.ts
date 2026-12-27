import { expect, test, type Frame } from '@playwright/test';
import {
  clickCanvasTarget,
  completeOnboarding,
  drawCanvasStrokeInTarget,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test('painted pixels, eraser and undo survive a full redraw and reload', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 6);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const { targets } = await getGameState(frame);
  const target = (value: string) => targets.find((item) => item.value === value)!;
  const zone = target('paint-zone');
  const blue = [0x25, 0x63, 0xeb];
  const coral = [0xef, 0x44, 0x44];
  const white = [255, 255, 255];
  const verify = async (current: Frame, name: string, center: number[]) => {
    await current.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    const box = (await current.getByRole('button', { name: 'Área de pintura' }).boundingBox())!;
    const shot = await page.screenshot({ scale: 'css', path: info.outputPath(name + '.png') });
    const pixels = await page.evaluate(
      async ({ png, box }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + png;
        await image.decode();
        const surface = document.createElement('canvas');
        surface.width = image.width;
        surface.height = image.height;
        const ctx = surface.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const sample = (x: number, y: number) =>
          Array.from(ctx.getImageData(box.x + x * box.width, box.y + y * box.height, 1, 1).data).slice(0, 3);
        return [sample(0.3, 0.3), sample(0.5, 0.3), sample(0.7, 0.3), sample(0.5, 0.7), sample(0.5, 0.5)];
      },
      { png: shot.toString('base64'), box },
    );
    // The paint is drawn with 95% opacity on white. Allow the expected blend.
    for (const [i, expected] of [blue, center, blue, coral, white].entries()) {
      const delta = expected.map((channel, j) => Math.abs(channel - pixels[i]![j]!));
      expect(Math.max(...delta), name + ' sample ' + i).toBeLessThanOrEqual(15);
    }
  };
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.3 },
    { x: 0.8, y: 0.3 },
  ]);
  await clickCanvasTarget(page, frame, target('color-1'));
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.2, y: 0.7 },
    { x: 0.8, y: 0.7 },
  ]);
  await clickCanvasTarget(page, frame, target('Borracha'));
  await drawCanvasStrokeInTarget(page, frame, zone, [
    { x: 0.5, y: 0.2 },
    { x: 0.5, y: 0.4 },
  ]);
  await verify(frame, 'before-save', white);
  await clickCanvasTarget(page, frame, target('Guardar desenho'));
  await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
  await page.reload();
  await expect(page.frameLocator('iframe').locator('canvas')).toBeVisible();
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await expect
    .poll(() => restored.evaluate(() => window.__APRINCAR_GAME_STATE__))
    .toMatchObject({ inputReady: true, paintStrokeCount: 3 });
  await verify(restored, 'after-reload', white);
  await restored.getByRole('button', { name: 'Desfazer' }).press('Enter');
  await expect.poll(async () => (await getGameState(restored)).paintStrokeCount).toBe(2);
  await verify(restored, 'undo-eraser', blue);
});
