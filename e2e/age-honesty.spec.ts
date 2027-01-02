import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';
import { withoutReleases } from './journeys';

test.use({ serviceWorkers: 'block' });

test('a teenager is told what exists today and never lands on an empty world', async ({ page }) => {
  await withoutReleases(page);
  await completeOnboarding(page, 'Teste', 12);
  await expect(page.getByRole('link', { name: 'Ver missões', exact: true })).toBeVisible();
  await expect(page.getByText('Categorias em destaque')).toHaveCount(0);
  await page.goto('/worlds');
  await expect(page.getByText('Os jogos para esta idade estão em preparação.')).toBeVisible();
  await expect(page.locator('a[href*="/world/"]')).toHaveCount(0);
  await page.goto('/world/quantities');
  await expect(page.getByText('Ainda não há atividades disponíveis')).toBeVisible();
  await expect(page.getByText('Trilha de aprendizagem')).toHaveCount(0);
  await page.goto('/library');
  await expect(page.getByRole('link', { name: 'Ver missões', exact: true })).toBeVisible();
  // The missions were written for small children, and the page says so.
  await page.goto('/');
  await expect(page.getByText('Conduza uma missão')).toBeVisible();
  await page.goto('/missions');
  await expect(page.getByText('Estas missões foram feitas para crianças menores.')).toBeVisible();
  await page.goto('/progress');
  await expect(page.getByText('Quando você fizer uma missão fora da tela')).toBeVisible();
  await page.goto('/missions');
  await page
    .getByRole('button', { name: /Fizemos/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.goto('/progress');
  await expect(page.getByText('Você já fez 1 missão fora da tela.')).toBeVisible();
  await page.getByRole('tab', { name: 'Conquistas' }).click();
  await expect(page.getByText('0/0')).toHaveCount(0);
});

test('an age with few games is told that more are on the way', async ({ page }) => {
  await withoutReleases(page);
  await completeOnboarding(page, 'Teste', 10);
  await page.goto('/discover');
  await expect(page.getByText('Por enquanto há 1 jogo para esta idade.')).toBeVisible();
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: /^Perfis/ }).click();
  await page.getByRole('button', { name: 'Novo Perfil' }).click();
  const age = page.getByRole('dialog').getByLabel('Idade');
  await age.fill('13');
  await expect(page.getByText('ainda estão em preparação')).toBeVisible();
  await age.fill('6');
  await expect(page.getByText('em preparação')).toHaveCount(0);
});

test('the first setup says what an age receives before the profile exists', async ({ page }) => {
  await withoutReleases(page);
  await page.goto('/');
  await page.getByLabel('Nome ou apelido').fill('Teste');
  await page.getByRole('button', { name: 'Continuar' }).click();
  const age = page.getByLabel('Idade aproximada');
  await age.fill('3');
  await expect(page.getByText('guiadas por um adulto')).toBeVisible();
  await age.fill('5');
  await expect(page.getByText('guiadas por um adulto')).toHaveCount(0);
  await age.fill('13');
  await expect(page.getByText('ainda estão em preparação')).toBeVisible();
});

test('a three year old only receives missions that suit the age', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 3);
  await page.goto('/missions');
  await expect(page.locator('[data-mission-id]')).toHaveCount(3);
  await expect(page.getByText('um adulto escolhe objetos grandes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Letras e Escrita', exact: true })).toHaveCount(0);
});

test('a catalog that fails to load is not described as an age without games', async ({ page }) => {
  // Later visits reuse the last good list. Only the very first one has nothing to show.
  await page.route('**/registry.json*', (route) => route.abort());
  await completeOnboarding(page, 'Teste', 5);
  for (const path of ['/', '/discover', '/worlds', '/library']) {
    await page.goto(path);
    await expect(page.getByText('Não foi possível carregar os jogos.')).toBeVisible();
    await expect(page.getByText(/em preparação/)).toHaveCount(0);
  }
  await page.unroute('**/registry.json*');
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Não foi possível carregar os jogos.')).toHaveCount(0);
  await page.goto('/discover');
  await expect(page.locator('[data-game-id]').first()).toBeVisible();
});

test('a profile saved by the first beta with age 0 asks for the age instead of breaking', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite');
      const store = tx.objectStore('profiles');
      const all = store.getAll();
      all.onsuccess = () => store.put({ ...all.result[0], age: 0 });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Peça ajuda a um responsável' })).toBeVisible();
  for (const path of ['/worlds', '/library']) {
    await page.goto(path);
    await expect(page.getByText('Falta informar a idade deste perfil.')).toBeVisible();
  }
  await page.goto('/missions');
  await expect(page.locator('[data-mission-id]')).toHaveCount(3);
  await expect(page.getByText('um adulto escolhe objetos grandes')).toBeVisible();
  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Seu progresso' })).toBeVisible();
});

test('switching to a younger child drops a mission theme that child does not have', async ({ page }) => {
  await completeOnboarding(page, 'Ana', 3);
  await page.getByRole('button', { name: /Menu de perfis/ }).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Beto');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(page.getByRole('button', { name: /Menu de perfis/ })).toContainText('Beto');
  await page.getByRole('link', { name: 'Ver missões em família' }).click();
  await page.getByRole('button', { name: 'Letras e Escrita', exact: true }).click();
  await page.getByRole('button', { name: /Menu de perfis/ }).click();
  await page.getByRole('menuitem', { name: 'Ana' }).click();
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(page.locator('[data-mission-id]')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true');
});
