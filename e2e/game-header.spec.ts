import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput } from './helpers';

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

for (const [id, title] of [
  ['aprincar.guided-painting', 'Pintura por Cores'],
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
] as const) {
  test(`game header keeps the full title and touch controls after rotation for ${title}`, async ({
    page,
  }) => {
    await completeOnboarding(page, 'Teste', 5);
    const { frame, iframe } = await openGame(page, id, title);
    await waitForGameInput(frame);
    const header = page.getByRole('banner');
    const name = header.getByText(title, { exact: true });
    const exit = header.getByRole('button', { name: 'Sair do jogo' });
    const help = header.getByRole('button', { name: 'Como brincar' });
    const audio = header.getByRole('button', { name: /Silenciar jogo|Ativar som do jogo/ });
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(name).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: test.info().outputPath(`${id}-${width}x${height}.png`) });
      // The Poppins title can overflow by a fraction of a CSS pixel, which scrollWidth rounds away.
      const clipped = await name.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).some(
          (line) => line.left < bounds.left || line.right > bounds.right,
        );
      });
      expect.soft(clipped, `${title} at ${width}×${height}`).toBe(false);
      const text = (await name.boundingBox())!;
      const game = (await iframe.boundingBox())!;
      expect.soft(text.y + text.height).toBeLessThanOrEqual(game.y);
      for (const control of [exit, help, audio]) {
        await expect(control).toBeVisible();
        const box = (await control.boundingBox())!;
        expect.soft(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect.soft(box.x).toBeGreaterThanOrEqual(0);
        expect.soft(box.x + box.width).toBeLessThanOrEqual(width);
        expect.soft(box.y + box.height).toBeLessThanOrEqual(game.y);
        expect.soft(box.x + box.width <= text.x || box.x >= text.x + text.width).toBe(true);
      }
    }
    await help.tap();
    const dialog = page.getByRole('dialog', { name: 'Como brincar' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Voltar à brincadeira' }).tap();
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
  });
}
