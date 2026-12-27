import { setInitialPin } from './helpers';
import { test, expect } from '@playwright/test';

async function createProfile(page: import('@playwright/test').Page, age: string) {
  await page.goto('/');
  await page.getByLabel('Nome ou apelido').fill('Perfil de teste');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Idade aproximada').fill(age);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continuar' }).click();
  await setInitialPin(page);
  await page.getByRole('button', { name: 'Criar meu espaço' }).click();
  await expect(page.getByRole('heading', { name: 'Jogos educativos', exact: true })).toBeVisible();
}

test('age eligibility is enforced across discovery, trails and direct links', async ({ page }) => {
  await createProfile(page, '2');
  const letters = '[data-game-id="aprincar.letter-hunt"]';
  await expect(page.locator(letters)).toHaveCount(0);
  await page.goto('/discover');
  await expect(page.locator(letters)).toHaveCount(0);
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await expect(
    page.getByText(
      'As explorações digitais para esta idade estão em preparação. Um adulto pode escolher brincadeiras fora da tela.',
    ),
  ).toBeVisible();
  // A previously saved game remains in storage but cannot be opened through the child library.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction(['settings', 'library'], 'readwrite');
    const profile = await new Promise<string>((resolve, reject) => {
      const request = transaction.objectStore('settings').get('selectedProfile');
      request.onsuccess = () => resolve(request.result.value);
      request.onerror = () => reject(request.error);
    });
    transaction.objectStore('library').put({
      id: `${profile}:aprincar.letter-hunt`,
      profileId: profile,
      extensionId: 'aprincar.letter-hunt',
      version: '1.1.1',
      favorite: true,
      addedAt: new Date().toISOString(),
    });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  await page.goto('/library');
  await expect(page.locator(letters)).toHaveCount(0);
  await page.goto('/world/literacy');
  await expect(page.locator(letters)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Continuar' })).toHaveCount(0);
  await page.goto('/play/aprincar.letter-hunt');
  await expect(
    page.getByText('Esta brincadeira ainda não está disponível para este perfil. Que tal escolher outra?'),
  ).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('ages two and three keep digital games blocked while physical missions remain available', async ({
  page,
}) => {
  await createProfile(page, '3');
  await page.goto('/discover');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Ver brincadeiras fora da tela' }).click();
  await expect(page).toHaveURL(/\/missions$/);
  await page.goto('/play/aprincar.color-match');
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(
    page.getByText('Esta brincadeira ainda não está disponível para este perfil. Que tal escolher outra?'),
  ).toBeVisible();
});

test('profiles with no games in their age range do not see fallback games', async ({ page }) => {
  await createProfile(page, '14');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await page.goto('/discover');
  await expect(page.locator('[data-game-id]')).toHaveCount(0);
  await page.goto('/play/aprincar.paint-free');
  await expect(
    page.getByText('Esta brincadeira ainda não está disponível para este perfil. Que tal escolher outra?'),
  ).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});
