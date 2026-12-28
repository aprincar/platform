import { test, expect } from '@playwright/test';

const hubPort = Number(process.env.APRINCAR_E2E_HUB_PORT ?? 4174);

test('public Hub links to sibling App and never localhost', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${hubPort}/`);
  const link = page.locator('.hub-actions a').first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toBeTruthy();
  const target = new URL(href!, 'https://aprincar.invalid');
  expect(target.hostname.replace(/^\[|\]$/g, '')).not.toMatch(/^(?:localhost|127(?:\.\d{1,3}){3}|::1)$/i);
  expect(href).toMatch(/\/app\/play\//);
});
