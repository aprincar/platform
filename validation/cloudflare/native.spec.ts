import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, getGameState } from '../../e2e/helpers';

test('native app and hub resolve deep links and prepared games survive offline', async ({ page, context }) => {
  await completeOnboarding(page, 'Validação');
  await expect(page).toHaveURL(/\/app\//);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.goto('/hub/');
  await expect(page.getByRole('heading', { name: 'Jogos são peças do ecossistema.' })).toBeVisible();
  await expect(page.locator('.hub-card')).toHaveCount(14);
  const game = page.locator('.hub-card').filter({ hasText: 'Mundo das Cores' });
  await game.getByRole('link', { name: 'Abrir no Aprincar' }).click();
  await expect(page).toHaveURL(/\/app\/play\/aprincar\.color-match/);
  await expect(page.locator('iframe[title="Mundo das Cores"]')).toBeVisible();
  await page.goto('/app/discover');
  const card = page.locator('[data-game-id="aprincar.color-match"]');
  await card.getByRole('button', { name: 'Biblioteca' }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByText('Offline pronto')).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(card.getByText('Offline pronto')).toBeVisible();
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  } finally {
    await context.setOffline(false);
  }
});

test('draft literacy preview is usable on mobile without network or unapproved audio assessment', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/__validation/literacy.html');
  await expect(page.getByRole('heading', { name: 'Explore os sons' })).toBeVisible();
  await context.setOffline(true);
  try {
    await page.getByLabel('Família de sílabas').selectOption('P');
    await expect(page.getByRole('button', { name: 'PA', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ouvir e encontrar' }).click();
    await page.getByRole('button', { name: 'Ouvir som' }).click();
    await expect(page.getByRole('status')).toContainText('Gravação ainda não aprovada');
    for (const option of await page.locator('#choices button').all()) await expect(option).toBeDisabled();
    await page.getByRole('button', { name: 'Silenciar áudio' }).click();
    await page.getByRole('button', { name: 'Ouvir som' }).click();
    await expect(page.getByRole('status')).toContainText('silenciado');
    await page.getByRole('button', { name: 'Montar palavras' }).click();
    await expect(page.getByText('Encontre as sílabas de PIPA.')).toBeVisible();
    await page.locator('#choices').getByRole('button', { name: 'PA', exact: true }).click();
    await page.locator('#choices').getByRole('button', { name: 'PI', exact: true }).click();
    await page.getByRole('button', { name: 'Conferir' }).click();
    await expect(page.getByRole('status')).toContainText('Experimente outra ordem');
    await expect(page.getByRole('button', { name: 'Conferir' })).toBeDisabled();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await page.locator('#choices').getByRole('button', { name: 'PI', exact: true }).click();
    await page.locator('#choices').getByRole('button', { name: 'PA', exact: true }).click();
    await page.getByRole('button', { name: 'Conferir' }).click();
    await expect(page.getByRole('status')).toContainText('Muito bem');
    await page.getByRole('button', { name: 'Próxima palavra' }).click();
    await expect(page.getByText('Encontre as sílabas de PATO.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});
