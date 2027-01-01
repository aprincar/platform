import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, getGameState, waitForGameInput, clickCanvasTarget } from './helpers';
import path from 'node:path';

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`painting controls remain visible and separate at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Lia');
    const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const controls = state.targets.filter((item) => item.kind === 'action' || item.kind === 'palette-choice');
    const canvas = state.targets.find((item) => item.kind === 'draw-zone' && item.value === 'paint-zone')!;
    expect(canvas.w).toBeGreaterThan(40);
    expect(canvas.h).toBeGreaterThan(40);
    for (const [index, item] of controls.entries()) {
      expect(item.x! - item.w! / 2).toBeGreaterThanOrEqual(-1);
      expect(item.x! + item.w! / 2).toBeLessThanOrEqual(state.viewport!.width + 1);
      expect(item.y! - item.h! / 2).toBeGreaterThanOrEqual(-1);
      expect(item.y! + item.h! / 2).toBeLessThanOrEqual(state.viewport!.height + 1);
      expect(item.w).toBeGreaterThanOrEqual(44);
      expect(item.h).toBeGreaterThanOrEqual(44);
      for (const other of controls.slice(index + 1)) {
        const overlapX = (item.w! + other.w!) / 2 - Math.abs(item.x! - other.x!);
        const overlapY = (item.h! + other.h!) / 2 - Math.abs(item.y! - other.y!);
        expect(overlapX > 1 && overlapY > 1, `${item.value} sobrepõe ${other.value}`).toBe(false);
      }
      const overlapX = (item.w! + canvas.w!) / 2 - Math.abs(item.x! - canvas.x!);
      const overlapY = (item.h! + canvas.h!) / 2 - Math.abs(item.y! - canvas.y!);
      expect(overlapX > 1 && overlapY > 1, `${item.value} sobrepõe desenho`).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );
    const image = await page.screenshot({
      scale: 'css',
      path: process.env.APRINCAR_PAINT_EVIDENCE_DIR
        ? path.join(process.env.APRINCAR_PAINT_EVIDENCE_DIR, `${viewport.width}x${viewport.height}.png`)
        : testInfo.outputPath(`${viewport.width}x${viewport.height}.png`),
    });
    const save = (await frame.getByRole('button', { name: 'Guardar', exact: true }).boundingBox())!;
    // Check the actual text pixels. Sample the background inside the flat top of the
    // button and the text in its center strip, excluding rounded borders and shadows.
    const contrast = await page.evaluate(
      async ({ png, box }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + png;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const linear = (byte: number) => {
          const n = byte / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        };
        const lum = (data: Uint8ClampedArray, i: number) =>
          0.2126 * linear(data[i]!) + 0.7152 * linear(data[i + 1]!) + 0.0722 * linear(data[i + 2]!);
        const bg = lum(ctx.getImageData(box.x + box.width / 2, box.y + box.height * 0.18, 1, 1).data, 0);
        const pixels = ctx.getImageData(
          box.x + 4,
          box.y + box.height * 0.3,
          box.width - 8,
          box.height * 0.4,
        ).data;
        const ratios = [];
        for (let i = 0; i < pixels.length; i += 4) {
          const fg = lum(pixels, i);
          ratios.push((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05));
        }
        // Require multiple text pixels to meet the target, not just a single outlier.
        return ratios.sort((a, b) => b - a)[9]!;
      },
      { png: image.toString('base64'), box: save },
    );
    expect(contrast, 'Contraste do rótulo Guardar').toBeGreaterThanOrEqual(4.5);
    await clickCanvasTarget(
      page,
      frame,
      controls.find((item) => item.value === 'Galeria')!,
    );
    await expect
      .poll(async () =>
        (await getGameState(frame)).targets.some(
          (item) => item.kind === 'action' && item.value === 'Anterior',
        ),
      )
      .toBe(true);
    const gallery = await getGameState(frame);
    const actions = gallery.targets.filter((item) => item.kind === 'action');
    for (const label of ['Anterior', 'Próximo', 'Excluir', 'Voltar']) {
      expect(actions.some((item) => item.value === label)).toBe(true);
    }
    for (const [index, item] of actions.entries()) {
      expect(item.x! - item.w! / 2).toBeGreaterThanOrEqual(-1);
      expect(item.x! + item.w! / 2).toBeLessThanOrEqual(gallery.viewport!.width + 1);
      expect(item.y! + item.h! / 2).toBeLessThanOrEqual(gallery.viewport!.height + 1);
      for (const other of actions.slice(index + 1)) {
        const overlapX = (item.w! + other.w!) / 2 - Math.abs(item.x! - other.x!);
        const overlapY = (item.h! + other.h!) / 2 - Math.abs(item.y! - other.y!);
        expect(overlapX > 1 && overlapY > 1, `${item.value} sobrepõe ${other.value}`).toBe(false);
      }
    }
    await page.screenshot({
      path: process.env.APRINCAR_PAINT_EVIDENCE_DIR
        ? path.join(
            process.env.APRINCAR_PAINT_EVIDENCE_DIR,
            `galeria-${viewport.width}x${viewport.height}.png`,
          )
        : testInfo.outputPath(`galeria-${viewport.width}x${viewport.height}.png`),
    });
  });
}
