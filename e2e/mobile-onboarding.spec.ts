import { setInitialPin } from './helpers';
import { test, expect } from '@playwright/test';

for (const width of [320, 390, 430]) {
  test(`onboarding keeps the current step and touch controls accessible at ${width}px`, async ({ page }) => {
    const height = width === 320 ? 568 : 844;
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const form = page.locator('.onboarding-form');
    const heading = form.getByRole('heading', { level: 1 });
    const hero = form.locator('.approved-onboarding-mobile-hero');
    await expect(heading).toHaveText('Vamos criar seu espaço');
    await expect(hero).toBeVisible();
    await expect(form.locator('img.aprincar-brand-logo')).toBeVisible();
    const grid = form.locator('.avatar-choice-grid');
    await expect(grid.getByRole('button')).toHaveCount(12);
    expect((await grid.boundingBox())!.height).toBeLessThanOrEqual(190);
    for (const avatar of await grid.getByRole('button').all()) {
      const box = (await avatar.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await form.getByLabel('Nome ou apelido').fill('Teste');
    await grid.getByRole('button', { name: 'Avatar 🦊' }).click();
    await form.getByRole('button', { name: 'Continuar' }).click();
    await expect(heading).toHaveText('Quantos anos?');
    await expect(hero).toBeHidden();
    await expect(heading).toBeFocused();
    expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    expect((await heading.boundingBox())!.y).toBeLessThan(180);
    const age = form.getByLabel('Idade aproximada');
    const ageBox = (await age.boundingBox())!;
    for (const control of await form.locator('.mantine-NumberInput-control').all()) {
      if (await control.isVisible()) {
        const box = (await control.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(ageBox.y + ageBox.height + 1);
      }
    }
    await age.fill('13');
    await form.getByRole('button', { name: 'Continuar' }).click();
    await expect(heading).toHaveText('O que gosta de explorar?');
    await expect(heading).toBeFocused();
    await form.getByRole('button', { name: 'Voltar' }).click();
    await expect(age).toHaveValue('13');
    await form.getByRole('button', { name: '6 anos', exact: true }).click();
    await expect(age).toHaveValue('6');
    await form.getByRole('button', { name: 'Voltar' }).click();
    await expect(form.getByLabel('Nome ou apelido')).toHaveValue('Teste');
    await expect(grid.getByRole('button', { name: 'Avatar 🦊' })).toHaveClass(/selected/);
    await form.getByRole('button', { name: 'Continuar' }).click();
    await form.getByRole('button', { name: 'Continuar' }).click();
    await form.getByRole('button', { name: /Letras/ }).click();
    await form.getByRole('button', { name: 'Continuar' }).click();
    await form.getByRole('button', { name: 'Continuar' }).click();
    await setInitialPin(page);
    await form.getByRole('button', { name: 'Criar meu espaço' }).click();
    await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  });
}
