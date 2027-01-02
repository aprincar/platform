import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';

const actions = [
  { name: /Ver todas/i, path: '/worlds' },
  { name: /Ver catálogo/i, path: '/discover' },
];

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [768, 1024],
  [820, 1180],
  [1280, 800],
] as const) {
  test.describe('Home ' + width + ' × ' + height, () => {
    const touch = width < 1000;
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    test('section links show the whole label and icon and reach the right destination', async ({
      page,
      browser,
    }, info) => {
      await completeOnboarding(page, 'Teste', 5);
      for (const { name, path } of actions) {
        const link = page.locator('.approved-section-head').getByRole('link', { name });
        await expect(link).toBeVisible();
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        await link.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const metrics = await link.evaluate((element) => {
          const label = element.querySelector('.mantine-Button-label');
          const text = label?.firstChild;
          const icon = label?.querySelector('svg');
          const heading = element.closest('.approved-section-head')?.querySelector('h2');
          if (!label || !text || !icon || !heading) throw new Error('Missing link content');
          // The outer box can fit the viewport while overflow:hidden on
          // the label still crops a line of text or the top of an SVG.
          const range = document.createRange();
          range.selectNodeContents(text);
          const words = range.getBoundingClientRect();
          const image = icon.getBoundingClientRect();
          const target = element.getBoundingClientRect();
          const box = label.getBoundingClientRect();
          const title = heading.getBoundingClientRect();
          const clipped = (inner: DOMRect, outer: DOMRect) =>
            Math.max(
              outer.left - inner.left,
              outer.top - inner.top,
              inner.right - outer.right,
              inner.bottom - outer.bottom,
              0,
            );
          return {
            width: target.width,
            height: target.height,
            iconWidth: image.width,
            iconHeight: image.height,
            textWidth: words.width,
            crop: Math.max(clipped(words, box), clipped(image, box), clipped(box, target)),
            overlap: title.bottom > target.top && title.right > target.left,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            dpr: devicePixelRatio,
            theme: document.documentElement.dataset.aprincarTheme,
          };
        });
        console.log(browser.version(), width, path, JSON.stringify(metrics));
        await page.screenshot({ path: info.outputPath(path.slice(1) + '.png'), scale: 'css' });
        expect.soft(metrics.width).toBeGreaterThanOrEqual(44);
        expect.soft(metrics.height).toBeGreaterThanOrEqual(44);
        expect.soft(metrics.iconWidth).toBeGreaterThanOrEqual(16);
        expect.soft(metrics.iconHeight).toBeGreaterThanOrEqual(16);
        expect.soft(metrics.textWidth).toBeGreaterThan(0);
        expect.soft(metrics.crop).toBeLessThanOrEqual(1);
        expect.soft(metrics.overlap).toBe(false);
        expect.soft(metrics.overflow).toBeLessThanOrEqual(1);
        if (touch) await link.tap();
        else {
          await link.focus();
          await expect(link).toBeFocused();
          await page.keyboard.press('Enter');
        }
        await expect(page).toHaveURL(path);
        if (path === '/worlds') await page.goto('/');
      }
    });
  });
}
