import { setInitialPin } from './helpers';
import { test, expect } from '@playwright/test';

test.describe('Onboarding and Profile Creation', () => {
  test('completes the five-step local onboarding and enters child home', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Vamos criar seu espaço' })).toBeVisible();
    const continueButton = page.getByRole('button', { name: 'Continuar' });
    await expect(continueButton).toBeDisabled();

    await page.getByLabel('Nome ou apelido').fill('Sofia');
    await page.getByRole('button', { name: 'Avatar 🦊' }).click();
    await expect(continueButton).toBeEnabled();
    await continueButton.click();

    await expect(page.getByRole('heading', { name: 'Quantos anos?' })).toBeVisible();
    const age = page.getByLabel('Idade aproximada');
    for (const invalid of ['5.5', '15', '1', '']) {
      await age.fill(invalid);
      await age.blur();
      await expect(continueButton).toBeDisabled();
    }
    await page.getByRole('button', { name: '6 anos', exact: true }).click();
    await continueButton.click();

    await expect(page.getByRole('heading', { name: 'O que gosta de explorar?' })).toBeVisible();
    await page.getByRole('button', { name: /Letras/ }).click();
    await continueButton.click();

    await expect(page.getByRole('heading', { name: 'O que desperta curiosidade?' })).toBeVisible();
    await page.getByRole('button', { name: /Bichos/ }).click();
    await continueButton.click();

    await expect(page.getByRole('heading', { name: 'Tempo para brincar' })).toBeVisible();
    await page.getByRole('button', { name: /30 min/ }).click();
    await setInitialPin(page);
    await page.getByRole('button', { name: 'Criar meu espaço' }).click();

    await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Sofia');
    await expect(page.getByText('Categorias em destaque')).toBeVisible();
  });
});
