import { setInitialPin } from './helpers';
import { test, expect } from '@playwright/test';

test.describe('Local smoke test', () => {
  test('opens the app, completes onboarding, and views Child Home', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Vamos criar seu espaço' })).toBeVisible({
      timeout: 15000,
    });
    await page.getByLabel('Nome ou apelido').fill('Alice');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'Quantos anos?' })).toBeVisible();
    await page.getByRole('button', { name: '6 anos', exact: true }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'O que gosta de explorar?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'O que desperta curiosidade?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'Tempo para brincar' })).toBeVisible();
    await setInitialPin(page);
    await page.getByRole('button', { name: 'Criar meu espaço' }).click();

    await page.getByRole('button', { name: 'Abrir perfil e controles' }).click();
    await expect(page.getByRole('menuitem', { name: /Alice/ })).toBeVisible();
    await expect(page.getByText('Categorias em destaque')).toBeVisible();
  });
});
