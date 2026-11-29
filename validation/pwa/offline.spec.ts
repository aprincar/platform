import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, getGameState } from '../../e2e/helpers';

test('installed shell and explicitly prepared game survive network loss and reload', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Offline');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator('[data-game-id="aprincar.color-match"]');
  await card.getByRole('button', { name: 'Biblioteca' }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(card).toBeVisible();
    await expect(card.getByText('Offline pronto')).toBeVisible();
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
    await page.getByRole('button', { name: 'Sair do jogo' }).click();
  } finally {
    await context.setOffline(false);
  }
});
