import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test('the original wordmark preserves transparent letter counters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const logo = page.locator('.approved-onboarding-logo img.aprincar-brand-logo');
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const alpha = await logo.evaluate((img: HTMLImageElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = 745;
    canvas.height = 195;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 745, 195);
    return [
      [274, 94],
      [363, 103],
      [645, 104],
    ].map(([x, y]) => ctx.getImageData(x!, y!, 1, 1).data[3]);
  });
  expect(alpha).toEqual([0, 0, 0]);
});

for (const width of [320, 390, 430]) {
  test(`mobile home fits a useful first viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await completeOnboarding(page, 'Teste');
    const hero = page.locator('.approved-home-hero');
    expect((await hero.boundingBox())!.height).toBeLessThanOrEqual(265);
    const action = hero.getByRole('link', { name: 'Explorar jogos' });
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const control of [
      page.getByRole('link', { name: 'Buscar jogos' }),
      page.getByRole('button', { name: 'Abrir perfil e controles' }),
    ]) {
      const size = (await control.boundingBox())!;
      expect(size.width).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole('heading', { name: 'Categorias em destaque' })).toBeVisible();
    await action.click();
    await expect(page.getByRole('heading', { name: 'Jogos educativos' })).toBeVisible();
  });
}
