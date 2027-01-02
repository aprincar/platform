import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test.describe('Child Mode Community Games Filtering', () => {
  test('hides community games and explains the curation gate in protected settings', async ({ page }) => {
    await completeOnboarding(page, 'Clara');
    await page.getByRole('link', { name: 'Jogos', exact: true }).click();
    await expect(page.locator('[data-game-id]').getByText('Comunidade')).toHaveCount(0);

    await page.getByLabel('Menu de perfis').click();
    await page.getByRole('menuitem', { name: 'Configurações' }).click();
    await confirmAdult(page);
    await expect(
      page.getByText('Jogos da comunidade estão indisponíveis enquanto aguardam curadoria.'),
    ).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Mostrar jogos da comunidade' })).toHaveCount(0);
  });

  test('saved community opt-in cannot contact external catalogs', async ({ page }) => {
    await completeOnboarding(page, 'Clara');
    await page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('settings', 'readwrite');
        transaction.objectStore('settings').put({ key: 'allowCommunity', value: true });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    });
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith('https://community.invalid/')) requests.push(request.url());
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(requests).toEqual([]);
  });
});
