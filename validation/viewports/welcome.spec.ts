import { test, expect } from '@playwright/test';

for (const [width, height] of [
  [568, 320],
  [844, 390],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('landscape welcome keeps the first action and progress in view', async ({ page }, info) => {
      await page.goto('/');
      const field = page.getByLabel('Nome ou apelido');
      await expect(field).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: info.outputPath('welcome.png') });
      for (const item of [
        page.locator('.onboarding-progress'),
        page.getByRole('heading', { name: 'Vamos criar seu espaço' }),
        field,
      ]) {
        await expect.soft(item).toBeInViewport({ ratio: 1 });
      }
      await field.fill('Exemplo');
      await page.getByRole('button', { name: 'Continuar' }).tap();
      await expect(page.getByRole('heading', { name: 'Quantos anos?' })).toBeFocused();
    });
  });
}

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [1280, 800],
  [1440, 900],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 1000 });
    test('welcome preserves the brand and form on taller screens', async ({ page }, info) => {
      await page.goto('/');
      const field = page.getByLabel('Nome ou apelido');
      await expect(field).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const branding = page.locator(width < 768 ? '.approved-onboarding-mobile-hero' : '.onboarding-visual');
      await expect(branding).toBeVisible();
      await page.screenshot({ path: info.outputPath('welcome.png') });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      await field.fill('Exemplo');
      await expect(field).toHaveValue('Exemplo');
    });
  });
}
