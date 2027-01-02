import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

for (const [width, height] of [
  [844, 390],
  [568, 320],
  [320, 568],
] as const) {
  test(`Pintura por Cores keeps the full check label inside its button at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const button = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir pintura')!;
    expect(button).toBeDefined();
    const canvas = frame.locator('canvas');
    const shot = await canvas.screenshot({ path: test.info().outputPath('painting.png'), scale: 'css' });
    // Inspect the rendered navy text, including the margins just outside the yellow button.
    const ink = await page.evaluate(
      async ({ data, button, viewport }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const surface = document.createElement('canvas');
        surface.width = viewport.width;
        surface.height = viewport.height;
        const ctx = surface.getContext('2d')!;
        ctx.drawImage(image, 0, 0, surface.width, surface.height);
        const w = Math.round(button.w!),
          h = Math.round(button.h!);
        const { data: rgba } = ctx.getImageData(button.x! - w / 2 - 4, button.y! - h / 2, w + 8, h);
        let pixels = 0,
          inMargin = 0;
        for (let i = 0; i < rgba.length; i += 4) {
          if (rgba[i + 3]! < 200 || rgba[i]! > 70 || rgba[i + 1]! > 70 || rgba[i + 2]! > 110) continue;
          pixels++;
          const x = ((i / 4) % (w + 8)) - 4;
          const y = Math.floor(i / 4 / (w + 8));
          if (x < 4 || x >= w - 4 || y < 2 || y >= h - 2) inMargin++;
        }
        return { pixels, inMargin };
      },
      { data: shot.toString('base64'), button, viewport: state.viewport! },
    );
    expect(ink.pixels).toBeGreaterThan(100);
    expect(ink.inMargin).toBe(0);
    const { canvasBounds: board } = state as typeof state & {
      canvasBounds: { left: number; top: number; width: number; height: number };
    };
    if (width > height) {
      expect(board.left + board.width).toBeLessThan(button.x! - button.w! / 2);
    } else {
      expect(board.top + board.height).toBeLessThan(button.y! - button.h! / 2);
    }
    const footer = await frame.locator('.aprincar-game-feedback-area').boundingBox();
    const box = await canvas.boundingBox();
    expect(box!.y + ((board.top + board.height) * box!.height) / state.viewport!.height).toBeLessThanOrEqual(
      footer!.y + 1,
    );
  });
}
