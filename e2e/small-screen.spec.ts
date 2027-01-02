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
  await surface.evaluate((element) => element.scrollTo(0, 150));
  const guide = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0]);
  await drawCanvasStroke(page, frame, guide);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await frame.getByRole('button', { name: 'Conferir' }).press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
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
