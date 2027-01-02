import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

for (const width of [768, 820, 900, 1280]) {
  test(`desktop header keeps all navigation and profile controls visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await completeOnboarding(page, 'Teste');
    const header = page.locator('.desktop-topbar');
    const targets = header.locator('a, button');
    const rectangles = await targets.evaluateAll((elements) =>
      elements.map((element) => {
        const r = element.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width, height: r.height };
      }),
    );
    expect(rectangles.length).toBeGreaterThan(5);
    for (const rect of rectangles) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(width);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.height).toBeGreaterThanOrEqual(44);
    }
    await expect(header.getByRole('button', { name: 'Menu de perfis' })).toBeVisible();
    await header.getByRole('button', { name: 'Menu de perfis' }).click();
    await expect(page.getByRole('menuitem', { name: 'Área do responsável' })).toBeVisible();
  });
}
