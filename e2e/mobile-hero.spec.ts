import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

for (const width of [320, 390, 430]) {
  test(`home mascot never obscures the main action or title at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await completeOnboarding(page, 'Teste');
    const hero = page.locator('.approved-home-hero');
    const mascot = hero.locator('.approved-mascot');
    const action = hero.getByRole('link', { name: 'Explorar jogos' });
    await expect(mascot).toBeVisible();
    const m = await mascot.boundingBox();
    for (const item of [hero.getByRole('heading', { level: 1 }), hero.locator('p'), action]) {
      await expect(item).toBeVisible();
      const b = await item.boundingBox();
      const overlap =
        Math.max(0, Math.min(m!.x + m!.width, b!.x + b!.width) - Math.max(m!.x, b!.x)) *
        Math.max(0, Math.min(m!.y + m!.height, b!.y + b!.height) - Math.max(m!.y, b!.y));
      expect(overlap).toBeLessThanOrEqual(1);
    }
    const box = await action.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await action.click();
    await expect(page.getByRole('heading', { name: 'Jogos educativos' })).toBeVisible();
  });
}
