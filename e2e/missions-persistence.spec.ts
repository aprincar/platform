import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test('offline missions persist and remain isolated between child profiles', async ({ page }) => {
  await completeOnboarding(page, 'Sofia');
  await page.goto('/missions');
  const mission = page.locator('[data-mission-id]').first();
  await expect(mission).toBeVisible();
  const id = await mission.getAttribute('data-mission-id');
  expect(id).toBeTruthy();
  const card = page.locator(`[data-mission-id="${id}"]`);
  await card.getByRole('button', { name: /Fizemos/ }).click();
  await expect(card.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.reload();
  await expect(card.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Lucas');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Lucas');
  await expect(card.getByRole('button', { name: /Fizemos/ })).toBeVisible();
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Sofia' }).click();
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(card.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
});

test('math and logic missions have accessible filters and preserve completed status', async ({ page }) => {
  await completeOnboarding(page, 'Lia');
  await page.goto('/missions');
  await expect(page.locator('[data-mission-id]')).toHaveCount(11);
  await page.getByRole('button', { name: 'Números e Quantidades', exact: true }).click();
  await expect(page.locator('[data-mission-id]')).toHaveCount(3);
  const mission = page.locator('[data-mission-id="mission-quantities-2"]');
  await mission.getByRole('button', { name: /Fizemos/ }).click();
  await expect(mission.getByRole('button', { name: /Missão concluída/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Lógica e Memória', exact: true }).click();
  await expect(page.locator('[data-mission-id]')).toHaveCount(3);
  await expect(page.getByText('0 de 3 concluídas')).toBeVisible();
  await page.getByRole('button', { name: 'Números e Quantidades', exact: true }).click();
  await expect(page.getByText('1 de 3 concluídas')).toBeVisible();
});

for (const width of [320, 390, 430]) {
  test(`mission progress remains visible and correct on a ${width}px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await completeOnboarding(page, 'Perfil de teste');
    await page.goto('/missions');
    await page.getByRole('button', { name: 'Números e Quantidades', exact: true }).click();
    await expect(page.getByText('0 de 3 concluídas')).toBeVisible();
    await page
      .locator('[data-mission-id="mission-quantities-2"]')
      .getByRole('button', { name: /Fizemos/ })
      .click();
    await expect(page.getByText('1 de 3 concluídas')).toBeVisible();
    await page.getByRole('button', { name: 'Lógica e Memória', exact: true }).click();
    await expect(page.getByText('0 de 3 concluídas')).toBeVisible();
    await page.getByRole('button', { name: 'Números e Quantidades', exact: true }).click();
    await expect(page.getByText('1 de 3 concluídas')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Números e Quantidades', exact: true }).click();
    await expect(page.getByText('1 de 3 concluídas')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}
