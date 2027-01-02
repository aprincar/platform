import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.describe('Profiles Management', () => {
  test('creates multiple profiles and switches between them', async ({ page }) => {
    await completeOnboarding(page, 'Sofia');
    await page.getByLabel('Menu de perfis').click();
    await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
    await expect(page.getByText('Criar novo perfil infantil')).toBeVisible();
    await confirmAdult(page);
    await page.getByLabel('Nome ou apelido').fill('Lucas');
    await page.getByRole('button', { name: 'Criar perfil' }).click();
    await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Lucas');
    await page.getByLabel('Menu de perfis').click();
    await page.getByRole('menuitem', { name: 'Sofia' }).click();
    await confirmAdult(page);
    await page.getByRole('button', { name: 'Confirmar troca' }).click();
    await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Sofia');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Sofia');
  });
});
