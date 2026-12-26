import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

for (const width of [320, 390, 430]) {
  test(`game cards expose untruncated touch actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await completeOnboarding(page, 'Teste');
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    const card = page.locator('[data-game-id="aprincar.counting-animals"]');
    const bounds = await card.boundingBox();
    const actions = card.locator('.approved-game-card-content').last();
    const row = await actions.boundingBox();
    expect(row!.width).toBeGreaterThanOrEqual(bounds!.width - 4);
    for (const control of [
      card.getByRole('button', { name: 'Biblioteca', exact: true }),
      card.getByRole('button', { name: 'Disponibilizar offline', exact: true }),
      card.getByRole('link', { name: 'Abrir Conte os Bichos', exact: true }),
    ]) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(bounds!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
      const label = control.locator('.mantine-Button-label');
      if (await label.count()) {
        expect(
          await label.evaluate(
            (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          ),
        ).toBe(true);
      }
    }
    await card.getByRole('button', { name: 'Biblioteca', exact: true }).click();
    await card.getByRole('button', { name: 'Disponibilizar offline', exact: true }).click();
    await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Perfil', exact: true }).click();
    await page.getByRole('link', { name: /Favoritos e biblioteca/ }).click();
    await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
    await page.reload();
    await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  });
}
