import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

async function clearAge(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('profiles', 'readwrite');
    const store = tx.objectStore('profiles');
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const value = cursor.value;
        delete value.age;
        cursor.update(value);
        store.put({ ...value, id: 'other-profile', name: 'Outro perfil', age: 7 });
      }
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

test('a missing legacy age requires an adult and updates other tabs without losing profile data', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  await clearAge(page);
  await page.reload();
  await expect(page.getByText('Peça ajuda a um responsável')).toBeVisible();
  await page.goto('/discover');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await page.goto('/world/literacy');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Continuar' })).toHaveCount(0);
  await page.goto('/library');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  const child = await context.newPage();
  await child.goto('/discover');
  await expect(child.locator('[data-game-id]')).toHaveCount(0);
  await page.goto('/parent');
  await expect(page.getByLabel('PIN do responsável')).toBeVisible();
  await confirmAdult(page);
  await expect(page.getByText('Informe a idade deste perfil')).toBeVisible();
  await page.getByRole('button', { name: 'Informar idade' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(child.locator('[data-game-id]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Informar idade' }).click();
  await page.getByRole('button', { name: 'Salvar idade' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe uma idade entre 2 e 14 anos.');
  await page.getByRole('textbox', { name: 'Idade do perfil' }).fill('4');
  await page.getByRole('button', { name: 'Salvar idade' }).click();
  await expect(page.getByText('Informe a idade deste perfil')).toHaveCount(0);
  await expect(child.locator('[data-game-id="aprincar.color-match"]')).toBeVisible();
  await expect(child.locator('[data-game-id="aprincar.letter-hunt"]')).toBeVisible();
  await expect(child.locator('[data-game-id="aprincar.cursive-letters"]')).toHaveCount(0);
  const profiles = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<Array<{ name: string; age?: number }>>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  });
  expect(profiles.find((profile) => profile.name === 'Teste')?.age).toBe(4);
  expect(profiles.find((profile) => profile.name === 'Outro perfil')?.age).toBe(7);
  await child.goto('/play/aprincar.cursive-letters');
  await expect(child.locator('iframe')).toHaveCount(0);
  await child.goto('/discover');
  await child.reload();
  await expect(child.locator('[data-game-id="aprincar.color-match"]')).toBeVisible();
  await expect(child.locator('[data-game-id="aprincar.cursive-letters"]')).toHaveCount(0);
});

test('a legacy profile can be repaired when its saved selection points to a missing profile', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  await clearAge(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put({ key: 'selectedProfile', value: 'missing-profile' });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Informar idade' }).click();
  await page.getByRole('textbox', { name: 'Idade do perfil' }).fill('6');
  await page.getByRole('button', { name: 'Salvar idade' }).click();
  await expect(page.getByText('Informe a idade deste perfil')).toHaveCount(0);
  await expect(page.getByText('6 anos · foco personalizado')).toBeVisible();
});

test('an open game closes when an adult corrects the age in another tab', async ({ page, context }) => {
  await completeOnboarding(page, 'Teste', 4);
  await page.goto('/play/aprincar.color-match');
  await expect(page.locator('iframe[title="Mundo das Cores"]')).toBeVisible({ timeout: 15000 });
  const adult = await context.newPage();
  await adult.goto('/');
  // Simulate a legacy record becoming visible to the second tab. The repair
  // itself goes through the app's protected Dexie transaction.
  await clearAge(adult);
  await adult.reload();
  await adult.goto('/parent');
  await confirmAdult(adult);
  await adult.getByRole('button', { name: 'Informar idade' }).click();
  await adult.getByRole('textbox', { name: 'Idade do perfil' }).fill('2');
  await adult.getByRole('button', { name: 'Salvar idade' }).click();
  await expect(adult.getByText('Informe a idade deste perfil')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(
    page.getByText('Esta brincadeira ainda não está disponível para este perfil. Que tal escolher outra?'),
  ).toBeVisible();
});
