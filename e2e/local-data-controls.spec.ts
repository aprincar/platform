import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { completeOnboarding, confirmAdult } from './helpers';

async function exportData(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const file = await (await download).path();
  expect(file).toBeTruthy();
  const data = JSON.parse(await readFile(file!, 'utf8'));
  for (const privateKey of ['settings', 'parentPin', 'parentPinLock', 'mutationReceipts', 'extensionCache'])
    expect(data).not.toHaveProperty(privateKey);
  expect(JSON.stringify(data)).not.toMatch(/PBKDF2|parentPin|usageClock:|fixture-private-receipt/);
  return data;
}

test('adult can export and erase one profile without affecting another', async ({ page }) => {
  await completeOnboarding(page, 'Sofia');
  await page.goto('/missions');
  await page
    .locator('[data-mission-id]')
    .first()
    .getByRole('button', { name: /Fizemos/ })
    .click();
  await expect(
    page
      .locator('[data-mission-id]')
      .first()
      .getByRole('button', { name: /Missão concluída/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Lucas');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Lucas');
  await page.goto('/settings');
  await confirmAdult(page);

  const before = await exportData(page);
  expect(before.profiles.map((profile: { name: string }) => profile.name).sort()).toEqual(['Lucas', 'Sofia']);
  expect(before.missionHistory).toHaveLength(1);
  const sofia = before.profiles.find((profile: { name: string }) => profile.name === 'Sofia');
  const lucas = before.profiles.find((profile: { name: string }) => profile.name === 'Lucas');
  await page.evaluate(
    async ([first, second]) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['settings', 'mutationReceipts', 'gameState'], 'readwrite');
        for (const id of [first, second]) {
          tx.objectStore('settings').put({ key: `usageClock:${id}`, value: { lastWall: Date.now() } });
          tx.objectStore('gameState').put({
            id: id + ':paint:last',
            profileId: id,
            extensionId: 'paint',
            key: 'last',
            value: { color: 'blue' },
          });
          tx.objectStore('mutationReceipts').put({
            profileId: id,
            gameId: 'paint',
            requestId: 'fixture-private-receipt',
            signature: 'fixture',
            response: {},
          });
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    [sofia.id, lucas.id],
  );

  const seeded = await exportData(page);
  expect(seeded.gameState).toHaveLength(2);
  await page.getByRole('button', { name: 'Excluir perfil Sofia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir perfil definitivamente' });
  const remove = dialog.getByRole('button', { name: 'Excluir definitivamente' });
  await expect(remove).toBeDisabled();
  await dialog.getByLabel('Digite o nome do perfil para confirmar').fill('Sofia');
  await remove.click();
  await expect(page.getByRole('button', { name: 'Excluir perfil Sofia' })).toHaveCount(0);
  const after = await exportData(page);
  expect(after.profiles.map((profile: { name: string }) => profile.name)).toEqual(['Lucas']);
  for (const collection of [
    'library',
    'evidence',
    'skillStates',
    'rewards',
    'gameState',
    'sessions',
    'missionHistory',
  ]) {
    expect(after[collection].some((row: { profileId: string }) => row.profileId === sofia.id)).toBe(false);
  }
  expect(after.gameState).toEqual(
    seeded.gameState.filter((row: { profileId: string }) => row.profileId === lucas.id),
  );
  const remaining = await storedData(page);
  expect(remaining.receiptProfiles).toEqual([lucas.id]);
  expect(after.dailyLimits.some((row: { key: string }) => row.key === `dailyLimit:${sofia.id}`)).toBe(false);
  const remainingClockKeys = remaining.settings;
  expect(remainingClockKeys).not.toContain(`usageClock:${sofia.id}`);
  expect(remainingClockKeys).toContain(`usageClock:${lucas.id}`);
  await page.reload();
  await confirmAdult(page);
  await expect(page.getByRole('button', { name: 'Excluir perfil Lucas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Excluir perfil Sofia' })).toHaveCount(0);
});

async function storedData(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const names = Array.from(db.objectStoreNames);
    const tx = db.transaction(names);
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [sizes, settings, receipts, downloads] = await Promise.all([
      Promise.all(
        names
          .filter((name) => !['settings', 'extensionCache'].includes(name))
          .map(async (name) => [name, await read(tx.objectStore(name).count())] as const),
      ),
      read(tx.objectStore('settings').getAllKeys()),
      read(tx.objectStore('mutationReceipts').getAll()),
      read(tx.objectStore('extensionCache').getAllKeys()),
    ]);
    db.close();
    return {
      counts: Object.fromEntries(sizes),
      settings,
      downloads,
      receiptProfiles: receipts.map((row) => row.profileId),
    };
  });
}

test('erasing the last profile keeps creation behind the existing PIN across reloads', async ({ page }) => {
  await completeOnboarding(page, 'Aurora');
  await page.goto('/settings');
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Excluir perfil Aurora' }).click();
  await page.getByLabel('Digite o nome do perfil para confirmar').fill('Aurora');
  await page.getByRole('button', { name: 'Excluir definitivamente' }).click();
  await expect(page.getByRole('heading', { name: 'Acesso do responsável' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Acesso do responsável' })).toBeVisible();
  await expect(page.getByLabel('Nome ou apelido')).toHaveCount(0);
  await confirmAdult(page);
  await expect(page.getByLabel('Nome ou apelido')).toBeVisible();
});

test('all profiles require a separate confirmation and a current list, then disappear across tabs', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Aurora');
  await page.getByRole('button', { name: 'Menu de perfis' }).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Luz');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(page.getByRole('button', { name: 'Menu de perfis' })).toContainText('Luz');
  const other = await context.newPage();
  await other.goto('/missions');
  await other
    .locator('[data-mission-id]')
    .first()
    .getByRole('button', { name: /Fizemos/ })
    .click();
  await expect(other.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.bringToFront();
  await page.goto('/settings');
  await confirmAdult(page);
  const all = page.getByRole('button', { name: 'Excluir todos os perfis' });
  await expect(all).toBeVisible();
  await all.click();
  const dialog = page.getByRole('dialog', { name: 'Excluir todos os perfis' });
  const erase = dialog.getByRole('button', { name: 'Excluir definitivamente' });
  const field = dialog.getByRole('textbox');
  await expect(erase).toBeDisabled();
  await field.fill('Aurora');
  await expect(erase).toBeDisabled();
  await field.fill('EXCLUIR');
  await expect(erase).toBeEnabled();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  const before = await exportData(page);
  expect(before.profiles).toHaveLength(2);
  expect(before.missionHistory).toHaveLength(1);
  await all.click();
  await expect(field).toHaveValue('');
  await field.fill('EXCLUIR');
  await other.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['profiles', 'mutationReceipts', 'settings', 'extensionCache'], 'readwrite');
      tx.objectStore('extensionCache').add({
        key: 'public-game@1.0.0',
        manifest: { id: 'public-game', version: '1.0.0' },
      });
      tx.objectStore('settings').put({ key: 'offlineDownloadIntentV1:public-game', value: true });
      tx.objectStore('profiles').add({
        id: 'another-tab',
        name: 'Sol',
        age: 6,
        avatar: '⭐',
        createdAt: new Date().toISOString(),
      });
      tx.objectStore('mutationReceipts').add({
        profileId: 'another-tab',
        gameId: 'fixture',
        requestId: 'fixture-private-receipt',
      });
      tx.objectStore('settings').put({ key: 'usageClock:another-tab', value: { lastWall: Date.now() } });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await erase.click();
  await expect(page.getByRole('alert')).toContainText('lista de perfis mudou');
  await expect(page.getByRole('button', { name: 'Excluir perfil Sol' })).toBeVisible();
  expect((await exportData(page)).profiles).toHaveLength(3);
  await all.click();
  await expect(field).toHaveValue('');
  await field.fill('EXCLUIR');
  // An interrupted transaction must not leave a partial deletion.
  const saved = await storedData(page);
  expect(saved.receiptProfiles).toEqual(['another-tab']);
  await page.evaluate(() => {
    const clear = IDBObjectStore.prototype.clear;
    IDBObjectStore.prototype.clear = function () {
      if (this.name === 'mutationReceipts') {
        IDBObjectStore.prototype.clear = clear;
        throw new DOMException('Simulated interruption', 'AbortError');
      }
      return clear.call(this);
    };
  });
  await erase.click();
  await expect(page.getByRole('alert')).toContainText('Não foi possível concluir');
  expect(await storedData(page)).toEqual(saved);
  await all.click();
  await field.fill('EXCLUIR');
  await context.setOffline(true);
  await erase.click();
  for (const tab of [page, other])
    await expect(tab.getByRole('heading', { name: 'Acesso do responsável' })).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await confirmAdult(page);
  await expect(page.getByLabel('Nome ou apelido')).toBeVisible();
  const final = await storedData(page);
  expect(Object.values(final.counts).every((n) => n === 0)).toBe(true);
  expect(final.settings).toContain('parentPin');
  expect(final.settings).toContain('theme');
  expect(final.settings).toContain('offlineDownloadIntentV1:public-game');
  expect(final.downloads).toContain('public-game@1.0.0');
  expect(final.settings).not.toContain('selectedProfile');
  expect(final.settings.some((key) => /^(dailyLimit|usageClock):/.test(String(key)))).toBe(false);
});
