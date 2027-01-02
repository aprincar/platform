import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult, getGameState, openGame, waitForGameInput } from './helpers';

test('daily limit stops a running game rather than only checking at entry', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByLabel('Limite diário (minutos)').fill('1');
  await page.getByRole('button', { name: 'Salvar limite' }).click();
  await expect(page.getByText('Limite salvo.')).toBeVisible();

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

test('the daily limit keeps the drawing the child had not saved yet', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['settings', 'sessions'], 'readwrite');
      const settings = tx.objectStore('settings');
      const selected = settings.get('selectedProfile');
      selected.onsuccess = () => {
        const profileId = selected.result.value;
        settings.put({ key: `dailyLimit:${profileId}`, value: 1 });
        tx.objectStore('sessions').put({
          id: 'almost-at-the-limit',
          profileId,
          extensionId: 'aprincar.paint-free',
          startedAt: new Date(Date.now() - 42_000).toISOString(),
          endedAt: new Date().toISOString(),
          durationSeconds: 42,
          source: 'host',
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  const { frame, iframe } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const box = (await iframe.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(1);
  expect((await getGameState(frame)).paintSaved).toBe(false);
  await expect(page.getByText('Falta cerca de 1 minuto')).toBeVisible();
  // A second stroke is still under the finger when the time ends.
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
    timeout: 40_000,
  });
  await expect(page.getByText('O tempo combinado para hoje terminou: 1 minuto.')).toBeVisible();
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Array<{ key: string; value: any }>>((resolve, reject) => {
      const request = db.transaction('gameState').objectStore('gameState').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows.filter((row) => /^paint:[0-9a-f-]{36}$/.test(row.key)).map((row) => row.value.strokes.length);
  });
  expect(saved).toEqual([2]);
});

test('a limit half typed or erased is never saved', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  const open = async () => {
    await page.goto('/parent');
    await confirmAdult(page);
    return page.getByLabel('Limite diário (minutos)');
  };
  const save = page.getByRole('button', { name: 'Salvar limite' });
  let field = await open();
  await field.fill('45');
  await save.click();
  await expect(page.getByText('Limite atual: 45 minutos.')).toBeVisible();
  await field.press('End');
  await field.press('Backspace');
  await expect(field).toHaveValue('4');
  await expect(page.getByText('Limite atual: 45 minutos.')).toBeVisible();
  field = await open();
  await expect(field).toHaveValue('45');
  for (const value of ['', '0', '301', '12.5', '12,5', '1e2']) {
    await field.fill(value);
    await expect(save).toBeDisabled();
  }
  await page.getByRole('button', { name: 'Retirar o limite diário' }).click();
  await expect(page.getByText('Hoje não há limite de tempo.')).toBeVisible();
  field = await open();
  await expect(field).toHaveValue('');
});
