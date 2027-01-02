import { expect, test } from '@playwright/test';

test('Poppins loads locally without requests to Google Fonts', async ({ page }) => {
  const thirdPartyRequests: string[] = [];
  const fontResponses: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      thirdPartyRequests.push(url.href);
    }
  });
  page.on('response', (response) => {
    if (response.url().includes('.woff2') && response.ok()) fontResponses.push(response.url());
  });

  await page.goto('/onboarding');
  await page.evaluate(async () => {
    await Promise.all(
      [400, 500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 16px Poppins`, 'Ação')),
    );
    await document.fonts.ready;
  });

  expect(thirdPartyRequests).toEqual([]);
  expect(fontResponses.length).toBeGreaterThanOrEqual(5);
  expect(fontResponses.every((url) => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
  expect(
    await page.evaluate(() =>
      [400, 500, 600, 700, 800].every((weight) => document.fonts.check(`${weight} 16px Poppins`, 'Ação')),
    ),
  ).toBe(true);
});
