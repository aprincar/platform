import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.use({ reducedMotion: 'reduce' });

test('theme changes apply text and background together under reduced motion', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/settings');
  await confirmAdult(page);
  await page.evaluate(() => {
    const changes = new Set<string>();
    document.addEventListener(
      'transitionrun',
      (event) => {
        if (event.propertyName === 'color' || event.propertyName === 'background-color')
          changes.add(event.propertyName);
      },
      true,
    );
    Object.assign(window, { themeChanges: changes });
  });
  for (const [width, height] of [
    [390, 844],
    [820, 1180],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [label, theme] of [
      ['Escuro', 'dark'],
      ['Alto contraste', 'contrast'],
      ['Claro', 'light'],
    ] as const) {
      const button = page.getByRole('button', { name: label, exact: true });
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
      await expect(button).toBeFocused();
      await expect.soft(button).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
      if (theme === 'contrast') {
        const colors = await page.evaluate(() => {
          const title = document.querySelector('.approved-catalog-header h1')!;
          const mobile = document.querySelector('.approved-mobile-topbar');
          return {
            title: getComputedStyle(title).color,
            bar: mobile?.getClientRects().length ? getComputedStyle(mobile).backgroundColor : undefined,
          };
        });
        expect.soft(colors.title).toEqual('rgb(255, 255, 0)');
        if (colors.bar) expect.soft(colors.bar).toEqual('rgb(0, 0, 0)');
      }
      await page.screenshot({ path: info.outputPath(width + '-' + theme + '.png') });
    }
  }
  expect(
    await page.evaluate(() =>
      Array.from((window as Window & { themeChanges?: Set<string> }).themeChanges ?? []),
    ),
  ).toEqual([]);
});
