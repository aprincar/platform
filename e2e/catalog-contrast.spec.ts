import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.use({ reducedMotion: 'reduce' });

test('catalog metadata and actions remain readable after changing themes', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  for (const [theme, label] of [
    ['light', 'Claro'],
    ['dark', 'Escuro'],
  ] as const) {
    await page.goto('/settings');
    await confirmAdult(page);
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    const card = page.locator('[data-game-id="aprincar.block-tower"]');
    await expect(card.getByRole('button', { name: 'Disponibilizar offline' })).toBeVisible();
    await expect(page.locator('.approved-game-list')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-aprincar-theme', theme);
    const results = await card.evaluate((root) => {
      // Composite translucent badge and button fills over their own card.
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const paint = (color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
      };
      const luminance = () => {
        const channels = Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
      };
      const measure = (node: Element, pseudo?: string) => {
        const backgrounds: string[] = [];
        for (let el: Element | null = node; el; el = el.parentElement) {
          backgrounds.unshift(getComputedStyle(el).backgroundColor);
          if (el === root || (el === node && node.tagName === 'INPUT')) break;
        }
        ctx.clearRect(0, 0, 1, 1);
        backgrounds.forEach(paint);
        if (ctx.getImageData(0, 0, 1, 1).data[3] !== 255)
          throw new Error('Expected an opaque card background');
        const bg = luminance();
        const color = getComputedStyle(node, pseudo).color;
        paint(color);
        const fg = luminance();
        return {
          label: pseudo ?? (node.textContent?.trim() || 'Buscar jogos'),
          color,
          backgrounds,
          ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
        };
      };
      const labels = root.querySelectorAll(
        '.approved-game-card-copy > :not(.sr-only), .mantine-Badge-label, .mantine-Button-label',
      );
      const input = document.querySelector('.approved-search-input input')!;
      return [
        ...Array.from(labels, (node) => measure(node)),
        measure(input),
        measure(input, '::placeholder'),
      ];
    });
    await page.screenshot({ path: info.outputPath(theme + '.png') });
    writeFileSync(info.outputPath(theme + '.json'), JSON.stringify(results, null, 2));
    expect(results).toHaveLength(9);
    for (const { label: text, ratio } of results)
      expect.soft(ratio, theme + ' – ' + text).toBeGreaterThanOrEqual(4.5);
  }
});
