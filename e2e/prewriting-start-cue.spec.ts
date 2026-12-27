import { expect, test } from '@playwright/test';
import {
  clickCanvasTarget,
  allowCursivePractice,
  completeOnboarding,
  openGame,
  getGameState,
  waitForGameInput,
} from './helpers';

type Point = { x: number; y: number };

for (const [id, title] of [
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
  ['aprincar.print-letters', 'Letras de Forma'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva'],
] as const) {
  test(
    title + ' paints the start cue above the background and clears the caption while drawing',
    async ({ page }) => {
      await completeOnboarding(page, 'Trilhas', 6);
      if (id === 'aprincar.cursive-letters') await allowCursivePractice(page);
      const { frame } = await openGame(page, id, title);
      await waitForGameInput(frame);
      const state = await getGameState(frame);
      const [start, next] = await frame.evaluate(
        () => (window.__APRINCAR_GAME_STATE__ as unknown as { guidePoints: Point[][] }).guidePoints[0]!,
      );
      const canvas = frame.locator('canvas');
      await expect(canvas).toBeVisible();
      const inspect = async (name: string) => {
        const screenshot = await canvas.screenshot({
          scale: 'css',
          path: test.info().outputPath(name + '.png'),
        });
        return page.evaluate(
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
            const marker = Array.from(ctx.getImageData(px, py, 1, 1).data);
            // Look for the dark green letters near the brighter leaf-colored dot.
            const area = ctx.getImageData(px - 96, py - 56, 192, 112).data;
            let letters = 0;
            let clearance = Infinity;
            for (let i = 0; i < area.length; i += 4) {
              if (area[i]! < 55 && area[i + 1]! > 85 && area[i + 1]! < 130 && area[i + 2]! < 85) {
                letters++;
                clearance = Math.min(clearance, Math.abs(Math.floor(i / 4 / 192) - 56));
              }
            }
            return { marker, letters, clearance };
          },
          {
            data: screenshot.toString('base64'),
            x: start!.x,
            y: start!.y,
            w: state.viewport!.width,
            h: state.viewport!.height,
          },
        );
      };
      const before = await inspect('start-cue');
      expect.soft(before.marker[1]!).toBeGreaterThan(before.marker[0]! + 80);
      expect.soft(before.marker[1]!).toBeGreaterThan(before.marker[2]! + 20);
      expect.soft(before.letters).toBeGreaterThan(12);
      // The first trail is horizontal. Its thick line must not paint through "comece".
      if (id === 'aprincar.prewriting-trails') expect.soft(before.clearance).toBeGreaterThan(8);
      const box = (await canvas.boundingBox())!;
      const move = (point: Point) =>
        page.mouse.move(
          box.x + (point.x * box.width) / state.viewport!.width,
          box.y + (point.y * box.height) / state.viewport!.height,
          { steps: 4 },
        );
      await move(start!);
      await page.mouse.down();
      await move(next!);
      await page.mouse.up();
      await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
      expect.soft((await inspect('ink')).letters).toBe(0);
      const clear = state.targets.find((t) => t.kind === 'action' && t.value === 'Limpar')!;
      await clickCanvasTarget(page, frame, clear);
      await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
      const restored = await inspect('cleared');
      expect(restored.letters).toBeGreaterThan(12);
      expect(restored.marker).toEqual(before.marker);
    },
  );
}
