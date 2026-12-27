import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState, clickCanvasTarget } from './helpers';

for (const [width, height] of [
  [320, 568],
  [390, 650],
  [568, 320],
  [820, 1180],
  [1280, 800],
] as const) {
  test(`guided painting layout ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
    await waitForGameInput(frame);
    const shot = await page.screenshot({
      path: test.info().outputPath(`painting-${width}x${height}.png`),
      scale: 'css',
    });
    const circle = (await frame.getByRole('button', { name: /Região círculo/ }).boundingBox())!;
    const square = (await frame.getByRole('button', { name: /Região quadrado/ }).boundingBox())!;
    for (const box of [circle, square]) expect.soft(Math.abs(box.width - box.height)).toBeLessThan(1);
    // Check actual pixels too. A long thin rectangle can otherwise announce
    // itself as a square, and a cue can drift above the circle after reflow.
    const pixels = await page.evaluate(
      async ({ data, circle, square }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const surface = document.createElement('canvas');
        surface.width = image.width;
        surface.height = image.height;
        const ctx = surface.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const at = (x: number, y: number) => ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
        const radius = Math.min(circle.width, circle.height) / 2;
        const [r, g, b] = at(circle.x + circle.width / 2 - 8, circle.y + circle.height / 2 - radius + 18);
        const side = Math.min(square.width, square.height);
        const cx = square.x + square.width / 2;
        const cy = square.y + square.height / 2;
        const edges = [at(cx + side / 2, cy), at(cx, cy + side / 2)];
        return {
          blueInside: r! < 80 && g! < 145 && b! > 185,
          squareEdges: edges.every(
            ([red, green, blue]) =>
              Math.abs(red! - 148) < 20 && Math.abs(green! - 163) < 20 && Math.abs(blue! - 184) < 20,
          ),
        };
      },
      { data: shot.toString('base64'), circle, square },
    );
    expect(pixels).toEqual({ blueInside: true, squareEdges: true });
    const state = await getGameState(frame);
    const targets = state.targets.filter((target) =>
      ['palette-choice', 'paint-region', 'action'].includes(target.kind || ''),
    );
    for (const target of targets) {
      expect(target.x! - target.w! / 2).toBeGreaterThanOrEqual(0);
      expect(target.x! + target.w! / 2).toBeLessThanOrEqual(state.viewport!.width);
      expect(target.y! - target.h! / 2).toBeGreaterThanOrEqual(0);
      expect(target.y! + target.h! / 2).toBeLessThanOrEqual(state.viewport!.height);
      expect(Math.min(target.w!, target.h!)).toBeGreaterThanOrEqual(48);
    }
    for (let i = 0; i < targets.length; i++)
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i]!,
          b = targets[j]!;
        expect(
          Math.abs(a.x! - b.x!) >= (a.w! + b.w!) / 2 || Math.abs(a.y! - b.y!) >= (a.h! + b.h!) / 2,
        ).toBeTruthy();
      }
    await expect(frame.getByRole('button', { name: 'Tinta azul' })).toHaveAttribute('aria-pressed', 'true');
  });
}

test('keyboard selects paint, paints and corrects regions without completing an incomplete picture', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  const blue = frame.getByRole('button', { name: 'Tinta azul' });
  const yellow = frame.getByRole('button', { name: 'Tinta amarelo' });
  await expect(blue).toHaveAttribute('aria-pressed', 'true');
  await yellow.focus();
  await page.keyboard.press('Enter');
  await expect(yellow).toHaveAttribute('aria-pressed', 'true');
  await expect(blue).toHaveAttribute('aria-pressed', 'false');
  await frame.getByRole('button', { name: /Região círculo/ }).focus();
  await page.keyboard.press('Space');
  await expect(frame.getByRole('button', { name: /Região círculo.*pintada de amarelo/ })).toBeAttached();
  await blue.focus();
  await page.keyboard.press('Space');
  await frame.getByRole('button', { name: /Região círculo/ }).focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('button', { name: /Região círculo.*pintada de azul/ })).toBeAttached();
  await yellow.focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('button', { name: /Região quadrado/ }).focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('button', { name: 'Conferir pintura' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
});

test('canvas selection keeps the accessible pressed state and region description in sync', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.kind === 'palette-choice' && target.value === 'verde')!,
  );
  await expect(frame.getByRole('button', { name: 'Tinta verde' })).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('button', { name: 'Tinta azul' })).toHaveAttribute('aria-pressed', 'false');
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.kind === 'paint-region' && target.value === 'jardim')!,
  );
  await expect(frame.getByRole('button', { name: /Região jardim.*pintada de verde/ })).toBeAttached();
});

test.describe('touch interaction', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 } });
  test('touch selects another color and paints a region', async ({ page }) => {
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const canvas = await frame.locator('canvas').boundingBox();
    expect(canvas).toBeTruthy();
    const tap = async (kind: string, value: string) => {
      const target = state.targets.find((item) => item.kind === kind && item.value === value)!;
      await page.touchscreen.tap(
        canvas!.x + (target.x! * canvas!.width) / state.viewport!.width,
        canvas!.y + (target.y! * canvas!.height) / state.viewport!.height,
      );
    };
    // A stale outline can mislead a child even if the accessible buttons update.
    const outlinedColors = async (filename: string) => {
      // A clipped screenshot can shift the next touch in Chrome's sandboxed
      // iframe by the height of the host header. Capture the whole viewport
      // and crop the same canvas pixels after decoding, outside the game.
      const shot = await page.screenshot({
        path: test.info().outputPath(filename),
        scale: 'css',
      });
      return page.evaluate(
        async ({ data, targets, viewport, box }) => {
          const image = new Image();
          image.src = 'data:image/png;base64,' + data;
          await image.decode();
          const surface = document.createElement('canvas');
          surface.width = viewport.width;
          surface.height = viewport.height;
          const ctx = surface.getContext('2d')!;
          if (box.x < 0 || box.y < 0 || box.x + box.width > image.width || box.y + box.height > image.height)
            throw new Error('Painting canvas is not fully visible');
          ctx.drawImage(image, box.x, box.y, box.width, box.height, 0, 0, surface.width, surface.height);
          return targets
            .filter(({ x, y, w, h }) => {
              const { data } = ctx.getImageData(x! - w! / 2, y! - h! / 2, w!, h!);
              let navyPixels = 0;
              for (let i = 0; i < data.length; i += 4) {
                if (data[i]! < 70 && data[i + 1]! < 70 && data[i + 2]! < 110 && data[i + 3]! > 200)
                  navyPixels++;
              }
              return navyPixels > 100;
            })
            .map((target) => target.value);
        },
        {
          data: shot.toString('base64'),
          box: canvas!,
          targets: state.targets.filter((t) => t.kind === 'palette-choice'),
          viewport: state.viewport!,
        },
      );
    };
    await expect.poll(() => outlinedColors('selected-blue.png')).toEqual(['azul']);
    await tap('palette-choice', 'verde');
    await expect(frame.getByRole('button', { name: 'Tinta verde' })).toHaveAttribute('aria-pressed', 'true');
    await expect(frame.getByRole('button', { name: 'Tinta azul' })).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => outlinedColors('selected-green.png')).toEqual(['verde']);
    await tap('paint-region', 'jardim');
    await expect(frame.getByRole('button', { name: /Região jardim.*pintada de verde/ })).toBeAttached();
    await page.screenshot({ path: test.info().outputPath('painting-touch.png') });
  });
});
