import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { guidedCollections, renderCollection } from '../games/official/scripts/guided-play.mjs';
import { completeOnboarding } from './helpers';
import { withoutReleases } from './journeys';

test.use({ serviceWorkers: 'block' });

// Serves the exact text under review as if its sheet had been signed.
const approve = (page: Page) =>
  page.route('**/guided.json', (route) =>
    route.fulfill({
      json: { version: 1, collections: guidedCollections.map((item) => JSON.parse(renderCollection(item))) },
    }),
  );

test('no card led by an adult appears before its review is signed', async ({ page, request }) => {
  const published = await (await request.get('/guided.json')).json();
  expect(published.collections.map((item: { id: string }) => item.id)).toEqual(
    guidedCollections
      .filter((item) => existsSync(`games/official/content/guided-releases/${item.slug}.json`))
      .map((item) => item.slug),
  );
  await withoutReleases(page);
  await completeOnboarding(page, 'Teste', 3);
  await page.goto('/missions');
  await expect(page.getByRole('heading', { name: 'Missões fora da tela' })).toBeVisible();
  await expect(page.getByText('Para o adulto ler')).toHaveCount(0);
});

for (const [age, title, first, count] of [
  [2, 'Brincar juntos', 'Cores perto de nós', 12],
  [5, 'Descobertas em família', 'Rimas e sons de palavras', 5],
  [7, 'Descobertas em família', null, 5],
] as const) {
  test(`an adult opens, reads and marks a card at age ${age}`, async ({ page }, testInfo) => {
    await approve(page);
    await completeOnboarding(page, 'Teste', age);
    await page.goto('/missions');
    const section = page.getByRole('region', { name: title });
    const cards = section.locator('details');
    await expect(cards).toHaveCount(count);
    if (first) await expect(cards.first().locator('summary')).toContainText(first);
    await cards.first().locator('summary').press('Enter');
    await expect(
      cards
        .first()
        .getByText(age < 4 ? 'Repare, sem avaliar:' : 'O que pode acontecer:')
        .first(),
    ).toBeVisible();
    for (const [width, height] of [
      [320, 568],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0);
      await section.screenshot({ path: testInfo.outputPath(`guided-${age}-${width}.png`) });
    }
    const done = cards.first().getByRole('button', { name: /rincamos juntos/ });
    await done.click();
    await expect(done).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(cards.first().locator('summary')).toContainText('Já brincaram');
    // Playing together is never an assessment, and it is not one of the missions.
    await expect(page.getByText(/^0 de \d+ concluídas$/)).toBeVisible();
    await page.goto('/progress');
    await expect(page.getByText(/\d+ tentativas?/)).toHaveCount(0);
  });
}

test('other ages do not receive cards made for younger children', async ({ page }) => {
  await approve(page);
  await completeOnboarding(page, 'Teste', 9);
  await page.goto('/missions');
  await expect(page.getByRole('heading', { name: 'Missões fora da tela' })).toBeVisible();
  await expect(page.getByText('Para o adulto ler')).toHaveCount(0);
});
