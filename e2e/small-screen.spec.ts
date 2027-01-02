import { expect, test } from '@playwright/test';
import { completeOnboarding, drawCanvasStroke, getGameState, openGame, waitForGameInput } from './helpers';

test('main buttons show whole words at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste', 3);
  const button = page.getByRole('link', { name: 'Ver brincadeiras fora da tela' }).first();
  await expect(button).toBeVisible();
  const cut = await button
    .locator('.mantine-Button-label')
    .evaluate(
      (label) => label.scrollWidth > label.clientWidth + 1 || label.scrollHeight > label.clientHeight + 1,
    );
  expect(cut).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('a game that is missing explains itself inside the margins', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/play/aprincar.nao-existe');
  const text = page.getByRole('alert').locator('p');
  await expect(text).toContainText('não foi encontrada');
  expect((await text.boundingBox())!.x).toBeGreaterThanOrEqual(12);
});

test('a letter can be traced on a page zoomed to 400%', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  await page.setViewportSize({ width: 320, height: 256 });
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const bounds = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.drawingBounds);
  expect(bounds.height).toBeGreaterThan(120);
  const surface = page.locator('.approved-game-surface');
  expect(await surface.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  // The wheel and Tab, not a script: the game used to keep both to itself.
  const scrolled = () => surface.evaluate((element) => element.scrollTop);
  const inView = (name: string) =>
    frame
      .getByRole('button', { name })
      .evaluate((button) => button.getBoundingClientRect())
      .then(async ({ top, bottom }) => {
        const view = (await surface.boundingBox())!;
        const game = (await page.locator('iframe').boundingBox())!;
        return game.y + top >= view.y - 1 && game.y + bottom <= view.y + view.height + 1;
      });
  await page.mouse.move(160, 200);
  await page.mouse.wheel(0, 150);
  await expect.poll(scrolled).toBeGreaterThan(100);
  await page.mouse.wheel(0, -400);
  await expect.poll(scrolled).toBe(0);
  expect(await inView('Conferir')).toBe(false);
  await frame.getByRole('button', { name: 'Copiar' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(frame.getByRole('button', { name: 'Conferir' })).toBeFocused();
  await expect.poll(() => inView('Conferir')).toBe(true);
  await page.mouse.move(160, 200);
  await page.mouse.wheel(0, -400);
  await expect.poll(scrolled).toBe(0);
  await page.mouse.wheel(0, 150);
  await expect.poll(scrolled).toBeGreaterThan(100);
  const guide = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0]);
  await drawCanvasStroke(page, frame, guide);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await frame.getByRole('button', { name: 'Conferir' }).press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});

for (const size of [
  { width: 800, height: 280 },
  { width: 640, height: 300 },
  { width: 844, height: 340 },
  { width: 740, height: 352 },
  { width: 932, height: 430 },
  { width: 568, height: 320 },
  { width: 480, height: 270 },
])
  test(`games keep their room on a phone on its side, ${size.width}x${size.height}`, async ({ page }) => {
    await completeOnboarding(page, 'Teste', 5);
    await page.setViewportSize(size);
    for (const [gameId, title] of [
      ['aprincar.print-letters', 'Letras de Forma'],
      ['aprincar.counting-animals', 'Conte os Bichos'],
      ['aprincar.fruit-basket', 'Cesta de Frutas'],
      ['aprincar.block-tower', 'Torre de Blocos'],
    ] as const) {
      await page.goto(`/play/${gameId}`);
      const iframe = page.locator('iframe');
      await expect(iframe).toBeVisible();
      const frame = (await (await iframe.elementHandle())!.contentFrame())!;
      await expect
        .poll(() => frame.evaluate(() => Boolean((window as any).__APRINCAR_GAME_STATE__)))
        .toBe(true);
      await waitForGameInput(frame);
      await expect(page.getByRole('button', { name: 'Sair do jogo' })).toBeInViewport();
      if (gameId === 'aprincar.print-letters') {
        const bounds = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.drawingBounds);
        expect(bounds.height).toBeGreaterThan(90);
      }
      const name = page.getByRole('banner').getByText(title, { exact: true });
      await expect(name).toBeInViewport({ ratio: 1 });
      const edges = (await name.boundingBox())!;
      const game = (await iframe.boundingBox())!;
      expect(edges.x + edges.width <= game.x || edges.y + edges.height <= game.y).toBe(true);
      const overlaps = await frame.evaluate(() => {
        const boxes = [...document.querySelectorAll('button')]
          .map((button) => button.getBoundingClientRect())
          .filter((box) => box.width && box.height);
        return boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter(
              (b) =>
                a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2,
            ),
        ).length;
      });
      expect(overlaps).toBe(0);
      const smallest = await frame.evaluate(() =>
        Math.min(
          ...[...document.querySelectorAll('button')]
            .map((button) => button.getBoundingClientRect())
            .filter((box) => box.width && box.height)
            .map((box) => Math.min(box.width, box.height)),
        ),
      );
      expect(smallest).toBeGreaterThanOrEqual(44);
    }
  });

test.describe('a small phone with a browser bar', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('a letter can be drawn and checked by touch', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await completeOnboarding(page, 'Teste', 5);
    await page.setViewportSize({ width: 568, height: 240 });
    const { frame, iframe } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
    await waitForGameInput(frame);
    const bounds = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.drawingBounds);
    expect(bounds.height).toBeGreaterThan(90);
    const game = (await iframe.boundingBox())!;
    for (const name of ['Limpar', 'Conferir']) {
      const bottom = await frame
        .getByRole('button', { name })
        .evaluate((element) => element.getBoundingClientRect().bottom);
      expect(game.y + bottom).toBeLessThanOrEqual(240);
    }
    await expect(page.getByRole('button', { name: 'Sair do jogo' })).toBeInViewport();
  });
});

test('Back does not reopen a game the child has just left', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/discover');
  await page.getByRole('link', { name: 'Jogar Pintura Livre' }).click();
  await expect(page.locator('iframe[title="Pintura Livre"]')).toBeVisible();
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/discover/);
  await expect(page.locator('iframe')).toHaveCount(0);
});
