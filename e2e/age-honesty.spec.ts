import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';

test.use({ serviceWorkers: 'block' });

test('a teenager is told what exists today and never lands on an empty world', async ({ page }) => {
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
});

test('the first setup says what an age receives before the profile exists', async ({ page }) => {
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
