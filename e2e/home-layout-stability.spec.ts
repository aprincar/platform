import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test.use({ serviceWorkers: 'block' });
test('home text and controls stay in place as the mascot decodes', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    let release!: () => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const asset = '**/mascot-approved-v5.webp';
    await page.route(asset, async (route) => {
      await gate;
      await route.continue();
    });
    const hero = page.locator('.approved-home-hero');
    const mascot = hero.locator('img.approved-mascot');
    const positions = () =>
      hero.evaluate((element) =>
        [element, element.querySelector('h1')!, element.querySelector('a')!]
          .map((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height];
          })
          .flat(),
      );
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(hero).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await mascot.evaluate((img) => {
        if ((img as HTMLImageElement).naturalWidth) throw Error('Image was already decoded');
      });
      const before = await positions();
      release();
      await mascot.evaluate((img) => (img as HTMLImageElement).decode());
      await page.screenshot({ path: info.outputPath(width + '-home.png') });
      const after = await positions();
      const delta = Math.max(...before.map((v, i) => Math.abs(v - after[i]!)));
      console.log(width, { before, after, delta });
      expect.soft(delta).toBeLessThanOrEqual(1);
    } finally {
      release();
      await page.unroute(asset);
    }
  }
});
