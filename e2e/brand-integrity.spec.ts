import { test, expect, type Locator } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

const hubPort = Number(process.env.APRINCAR_E2E_HUB_PORT ?? 4174);

async function assertBrand(container: Locator, variant = 'logo-horizontal-approved-v6.svg') {
  const logo = container.locator('img.aprincar-brand-logo');
  await expect(logo).toHaveCount(1);
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute('src', new RegExp('/brand/' + variant.replaceAll('.', '\\.') + '$'));
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
    .toBe(true);
  const box = await logo.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(745 / 195, 1);
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1366, height: 768 },
]) {
  test(`one intact onboarding and shell logo at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const onboarding = page.locator(
      viewport.width < 768 ? '.approved-onboarding-logo' : '.approved-onboarding-visual',
    );
    await assertBrand(onboarding);
    await completeOnboarding(page, 'Teste');
    const topbar = page.locator(viewport.width < 768 ? '.approved-mobile-topbar' : '.approved-topbar');
    await assertBrand(topbar);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width + 1,
    );
  });
}

test('the visible logo follows the selected app theme and survives reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  await page.goto('/settings');
  await confirmAdult(page);
  const topbar = page.locator('.approved-mobile-topbar');
  for (const [label, variant] of [
    ['Escuro', 'logo-horizontal-approved-dark-v6.svg'],
    ['Alto contraste', 'logo-horizontal-approved-dark-v6.svg'],
    ['Claro', 'logo-horizontal-approved-v6.svg'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await assertBrand(topbar, variant);
  }
  await page.reload();
  await assertBrand(topbar);
});

test('Hub has a single readable brand logo on mobile and desktop', async ({ page }) => {
  await page.goto(`http://localhost:${hubPort}/`);
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    await page.setViewportSize(viewport);
    await assertBrand(page.locator('.hub-top'));
  }
});
