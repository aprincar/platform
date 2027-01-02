import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.describe('Parent Mode, Screen Time and PIN Protection', () => {
  test('configures parent PIN and daily screen time limit', async ({ page }) => {
    await completeOnboarding(page, 'Bernardo');
    await page.getByLabel('Menu de perfis').click();
    await page.getByRole('menuitem', { name: 'Configurações' }).click();
    await confirmAdult(page);
    await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible();
    await page.getByPlaceholder('Definir PIN').fill('4321');
    await page.getByLabel('Confirme o novo PIN').fill('4321');
    await page.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(page.getByText('O PIN foi alterado. Entre novamente para continuar.')).toBeVisible();
    await confirmAdult(page, '4321');
    await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible();

    await page.getByRole('link', { name: 'Início', exact: true }).click();
    await page.getByLabel('Menu de perfis').click();
    await page.getByRole('menuitem', { name: 'Área do responsável' }).click();
    await expect(page.getByText('Acesso do responsável')).toBeVisible();
    await page.getByLabel('PIN do responsável').fill('9999');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('PIN incorreto. Tente novamente.')).toBeVisible();
    await page.getByLabel('PIN do responsável').fill('4321');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Painel do responsável')).toBeVisible();
    await expect(page.getByText('Tempo de tela & Limites')).toBeVisible();
    await page.getByLabel('Limite diário (minutos)').fill('25');
    await page.getByRole('button', { name: 'Salvar limite' }).click();
    await expect(page.getByText('Limite salvo.')).toBeVisible();
    for (const route of ['/settings', '/parent/offline', '/parent/skills/math.counting.1-10']) {
      await page.goto(route);
      await expect(page.getByLabel('PIN do responsável')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Exportar cópia dos dados' })).toHaveCount(0);
      await page.getByLabel('PIN do responsável').fill('9999');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect(page.getByText('PIN incorreto. Tente novamente.')).toBeVisible();
    }
  });

  test('an unknown skill has no page and states fit a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await completeOnboarding(page, 'Teste');
    await page.goto('/parent');
    await confirmAdult(page);
    await page.getByRole('button', { name: 'Habilidades' }).click();
    const states = page.locator('.skill-row .progress-state-badge .mantine-Badge-label');
    await expect(states.first()).toBeVisible();
    expect(
      await states.evaluateAll((all) => all.filter((one) => one.scrollWidth > one.clientWidth + 1).length),
    ).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.evaluate(() => {
      history.pushState(null, '', '/parent/skills/nada');
    });
    await expect(page.getByText('Não encontramos esta página')).toBeVisible();
  });
});
