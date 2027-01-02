import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

async function readSetting(page: import('@playwright/test').Page, key: string) {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const row = await new Promise<any>((resolve, reject) => {
      const request = db.transaction('settings').objectStore('settings').get(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return row?.value;
  }, key);
}

async function setSetting(page: import('@playwright/test').Page, key: string, value: unknown) {
  await page.evaluate(
    async ({ key, value }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('settings', 'readwrite');
        tx.objectStore('settings').put({ key, value });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { key, value },
  );
}

test('PIN gates profile creation, switching and direct onboarding after a limit', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana');
  const stored = await readSetting(page, 'parentPin');
  expect(stored).toMatchObject({ version: 1, algorithm: 'PBKDF2-SHA256' });
  expect(JSON.stringify(stored)).not.toContain('2468');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profileId = await new Promise<string>((resolve) => {
      const request = db.transaction('settings').objectStore('settings').get('selectedProfile');
      request.onsuccess = () => resolve(request.result.value);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['sessions', 'settings'], 'readwrite');
      tx.objectStore('settings').put({ key: `dailyLimit:${profileId}`, value: 1 });
      tx.objectStore('sessions').put({
        id: 'fixture',
        profileId,
        extensionId: 'aprincar.counting-animals',
        source: 'host',
        startedAt: new Date(Date.now() - 60000).toISOString(),
        endedAt: new Date().toISOString(),
        durationSeconds: 60,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible();
  await page.goBack();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await expect(page.getByLabel('Nome ou apelido')).toHaveCount(0);
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Bia');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Bia');
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Ana' }).click();
  await expect(page.getByLabel('PIN do responsável')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar troca' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/onboarding');
  await expect(page.getByLabel('PIN do responsável')).toBeVisible();
  await expect(page.getByLabel('Nome ou apelido')).toHaveCount(0);
  const other = await context.newPage();
  await other.goto('/onboarding');
  await expect(other.getByLabel('PIN do responsável')).toBeVisible();
  await other.close();
});

test('legacy PIN is migrated only after verification and attempts are limited across tabs', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana');
  await setSetting(page, 'parentPin', 'senha antiga');
  await page.goto('/parent');
  await page.getByLabel('PIN do responsável').fill('incorreto');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('PIN incorreto. Tente novamente.')).toBeVisible();
  expect(await readSetting(page, 'parentPin')).toBe('senha antiga');
  await page.getByLabel('PIN do responsável').fill('senha antiga');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  expect(await readSetting(page, 'parentPin')).toMatchObject({ version: 1, algorithm: 'PBKDF2-SHA256' });
  await page.goto('/settings');
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('PIN do responsável').fill('errado');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText(i === 4 ? /Muitas tentativas/ : /PIN incorreto/)).toBeVisible();
  }
  const other = await context.newPage();
  await other.goto('/parent');
  await other.getByLabel('PIN do responsável').fill('senha antiga');
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByText(/Muitas tentativas/)).toBeVisible();
  await other.reload();
  await other.getByLabel('PIN do responsável').fill('senha antiga');
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByText(/Muitas tentativas/)).toBeVisible();
  await other.close();
});

test('changing the PIN in another tab revokes an unlocked gate', async ({ page, context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
  await completeOnboarding(page, 'Ana');
  await page.goto('/parent');
  await confirmAdult(page);
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  const obsolete = JSON.stringify(await readSetting(page, 'parentPin'));
  const other = await context.newPage();
  await other.goto('/settings');
  await confirmAdult(other);
  await other.getByLabel('Novo PIN do responsável').fill('8642');
  await other.getByLabel('Confirme o novo PIN').fill('8642');
  await other.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByLabel('PIN do responsável')).toBeVisible({ timeout: 5000 });
  const staleRejected = await page.evaluate(async (fingerprint) => {
    const module = await import(/* @vite-ignore */ '/src/parent-pin.ts');
    try {
      await module.setParentPin('1111', false, fingerprint);
      return false;
    } catch {
      return true;
    }
  }, obsolete);
  expect(staleRejected).toBe(true);
  await page.getByLabel('PIN do responsável').fill('2468');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('PIN incorreto. Tente novamente.')).toBeVisible();
  await confirmAdult(page, '8642');
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  await other.close();
});

test('a legacy installation without PIN must create one before using adult controls', async ({ page }) => {
  await completeOnboarding(page, 'Ana');
  await setSetting(page, 'parentPin', '');
  await page.goto('/parent');
  await expect(page.getByRole('heading', { name: 'Crie o PIN do responsável' })).toBeVisible();
  await page.getByLabel('PIN do responsável').fill('1357');
  await page.getByLabel('Confirme o PIN').fill('1358');
  await page.getByRole('button', { name: 'Criar PIN' }).click();
  await expect(page.getByText('Os PINs não coincidem.')).toBeVisible();
  expect(await readSetting(page, 'parentPin')).toBe('');
  await page.getByLabel('PIN do responsável').fill('1357');
  await page.getByLabel('Confirme o PIN').fill('1357');
  await page.getByRole('button', { name: 'Criar PIN' }).click();
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  expect(await readSetting(page, 'parentPin')).toMatchObject({ version: 1 });
});

test('adult access locks after five minutes and after backgrounding', async ({ page }) => {
  await page.clock.install();
  await completeOnboarding(page, 'Ana');
  await page.goto('/parent');
  await confirmAdult(page);
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  await page.clock.fastForward(5 * 60_000);
  await expect(page.getByLabel('PIN do responsável')).toBeVisible();
  await confirmAdult(page);
  await expect(page.getByText('Painel do responsável')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByLabel('PIN do responsável')).toBeVisible();
});
