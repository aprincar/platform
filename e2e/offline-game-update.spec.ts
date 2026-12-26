import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { completeOnboarding, waitForGameInput } from './helpers';

test.use({ serviceWorkers: 'block' });

test('a previously downloaded official game refreshes after its integrity changes and stays playable offline', async ({
  page,
  context,
  request,
}) => {
  await completeOnboarding(page, 'Continuidade');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  const card = page.locator('[data-game-id="aprincar.counting-animals"]');
  await card.getByRole('button', { name: 'Biblioteca', exact: true }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline', exact: true }).click();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();

  const entries = (await (await request.get('/registry.json')).json()) as {
    id: string;
    entryUrl: string;
    integrity: string;
  }[];
  const entry = entries.find((e) => e.id === 'aprincar.counting-animals')!;
  const old = await (await request.get(entry.entryUrl)).text();
  const updated = old + '\n<!-- synthetic change to the official bundle -->';
  entry.integrity = createHash('sha256').update(updated).digest('hex');
  let downloads = 0;
  await page.route('**/registry.json', (route) => route.fulfill({ json: entries }));
  await page.route('**/extensions/*/game.html', async (route) => {
    downloads++;
    if (new URL(route.request().url()).pathname === entry.entryUrl) {
      await route.fulfill({ status: 200, contentType: 'text/html', body: updated });
    } else {
      await route.continue();
    }
  });
  await page.reload();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
  expect(downloads).toBe(1);
  await page.getByRole('link', { name: 'Perfil', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Continuidade', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Favoritos e biblioteca/ }).click();
  await expect(card.getByText('Offline pronto', { exact: true })).toBeVisible();
  await context.setOffline(true);
  try {
    await card.getByRole('link', { name: 'Jogar Conte os Bichos' }).click();
    const handle = await page.locator('iframe[title="Conte os Bichos"]').elementHandle();
    const frame = await handle?.contentFrame();
    expect(frame).toBeTruthy();
    await expect.poll(() => frame!.evaluate(() => Boolean(window.__APRINCAR_GAME_STATE__))).toBe(true);
    await waitForGameInput(frame!);
    expect(downloads).toBe(1);
  } finally {
    await context.setOffline(false);
  }
});
