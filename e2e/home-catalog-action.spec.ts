import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';

for (const [width, height] of [
  [320, 720],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
] as const) {
  test(`home catalog action is fully visible and usable at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const section = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Jogos educativos', exact: true }) });
    const action = section.getByRole('link', { name: /Ver catálogo/i });
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`catalog-action-${width}.png`) });
    const bounds = await action.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const label = element.querySelector('.mantine-Button-label');
      if (!(label instanceof HTMLElement)) throw new Error('Missing action label');
      const labelRect = label.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        labelLeft: labelRect.left,
        labelRight: labelRect.right,
        labelClientWidth: label.clientWidth,
        labelScrollWidth: label.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: document.documentElement.clientHeight,
      };
    });
    console.log(`Geometry ${width}: ${JSON.stringify(bounds)}`);
    expect(bounds.labelClientWidth + 1).toBeGreaterThanOrEqual(bounds.labelScrollWidth);
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewportHeight);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.labelLeft).toBeGreaterThanOrEqual(bounds.left);
    expect(bounds.labelRight).toBeLessThanOrEqual(bounds.right);
    await action.click();
    await expect(page).toHaveURL(/\/discover$/);
  });
}

test('catalog action remains keyboard-operable and visibly focused on a narrow screen', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste', 5);
  const section = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Jogos educativos', exact: true }) });
  const action = section.getByRole('link', { name: /Ver catálogo/i });
  for (let i = 0; i < 80 && !(await action.evaluate((element) => document.activeElement === element)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(action).toBeFocused();
  expect(await action.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('catalog-action-focus-320.png') });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/discover$/);
});
