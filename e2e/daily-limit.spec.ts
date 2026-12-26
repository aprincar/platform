import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult, openGame, waitForGameInput } from './helpers';

test('daily limit stops a running game rather than only checking at entry', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByLabel('Limite diário (minutos)').fill('1');

  // Seed a completed session using the same IndexedDB schema, leaving two
  // seconds of quota. No production data or clock manipulation is required.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['settings', 'sessions'], 'readwrite');
        const settings = tx.objectStore('settings');
        const selected = settings.get('selectedProfile');
        selected.onsuccess = () => {
          const profileId = selected.result.value;
          settings.put({ key: `dailyLimit:${profileId}`, value: 1 });
          const start = new Date(Date.now() - 58_000).toISOString();
          tx.objectStore('sessions').put({
            id: 'fixture-session',
            profileId,
            extensionId: 'aprincar.counting-animals',
            startedAt: start,
            endedAt: new Date().toISOString(),
            durationSeconds: 58,
          });
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  });
  await page.getByRole('link', { name: 'Início', exact: true }).click();
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('link', { name: 'Voltar ao início' }).last().click();
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.counting-animals"]')
    .getByRole('link', { name: 'Jogar Conte os Bichos' })
    .click();
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});
