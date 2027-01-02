import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult, getGameState, openGame, waitForGameInput } from './helpers';
import { withoutReleases } from './journeys';

test.use({ serviceWorkers: 'block' });

test('a counting round without touching the animals shows up as explored', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const { challenge, level } = await getGameState(frame);
  await frame
    .getByRole('button', { name: new RegExp(`(^|\\D)${challenge.answer}(\\D|$)`) })
    .last()
    .press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);

  await page.goto('/progress');
  const numbers = page.locator('.approved-progress-row').filter({ hasText: 'Números e Quantidades' });
  await expect(numbers).toContainText('1 tentativa');
  await expect(numbers).toContainText('Descobrindo');
  await expect(page.getByRole('tabpanel')).not.toContainText('%');

  await page.goto('/world/quantities');
  const step = page.locator('.learning-trail-steps .approved-trail-step').first();
  await expect(step).toContainText('Você já explorou');
  await expect(step.getByRole('link', { name: 'Continuar' })).toBeVisible();
});

test('a teenager is told games are on the way instead of being sent to clear filters', async ({ page }) => {
  await withoutReleases(page);
  await completeOnboarding(page, 'Teste', 13);
  await expect(page.getByText('Os jogos para esta idade estão em preparação.')).toBeVisible();
  await expect(page.locator('.approved-home-hero').getByRole('link')).toHaveText('Ver missões');
  await page.goto('/discover');
  await expect(page.getByText('Jogos para a sua idade em preparação')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Limpar filtros' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Ver missões' }).click();
  await expect(page).toHaveURL(/missions/);
});

test('older children only see filters that lead to a game', async ({ page }) => {
  await withoutReleases(page);
  await completeOnboarding(page, 'Teste', 9);
  await page.goto('/discover');
  const filters = page.getByRole('group', { name: 'Filtrar jogos por categoria' }).getByRole('button');
  await expect(page.locator('.approved-game-list')).toHaveAttribute('aria-busy', 'false');
  const names = await filters.allTextContents();
  expect(names).toContain('Todos');
  expect(names).not.toContain('Números');
  for (const name of names) {
    await filters.filter({ hasText: name }).click();
    await expect(page.locator('[data-game-id]').first()).toBeVisible();
  }
});

test('a game can be kept in the library and taken out again', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/discover');
  const card = page.locator('[data-game-id="aprincar.fruit-basket"]');
  await card.getByRole('button', { name: 'Guardar Cesta de Frutas na biblioteca' }).click();
  const saved = card.getByRole('button', { name: 'Guardado: tirar Cesta de Frutas da biblioteca' });
  await expect(saved).toBeVisible();
  await page.goto('/library');
  await expect(saved).toBeVisible();
  await saved.click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Sua biblioteca está pronta para crescer')).toBeVisible();
});

test('the age step covers 2 to 14 and explains an age outside it', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Nome ou apelido').fill('Teste');
  const next = page.getByRole('button', { name: 'Continuar' });
  await next.click();
  await page.getByRole('button', { name: '14 anos' }).click();
  await expect(page.getByLabel('Idade aproximada')).toHaveValue('14');
  await expect(next).toBeEnabled();
  await page.getByLabel('Idade aproximada').fill('15');
  await expect(page.getByText('O Aprincar atende crianças de 2 a 14 anos.')).toBeVisible();
  await expect(next).toBeDisabled();
});

test('unknown addresses offer the way back in Portuguese', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  for (const path of ['/endereco-que-nao-existe', '/world/mundo-que-nao-existe']) {
    await page.goto(path);
    await expect(page.getByText('Não encontramos esta página')).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL(/\/$/);
  }
});

test('a game that cannot be opened says what to do', async ({ page, context }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.goto('/discover');
  const play = page.getByRole('link', { name: 'Jogar Torre de Blocos' });
  await expect(play).toBeVisible();
  await context.setOffline(true);
  await play.click();
  await expect(
    page.getByText('Esta brincadeira ainda não está neste aparelho.', { exact: false }),
  ).toBeVisible();
  await context.setOffline(false);
  // A new release replaced the game while this app was still open.
  await page.route('**/extensions/block-tower/game.html', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\n<!-- next release -->' });
  });
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Esta brincadeira mudou. Atualize o Aprincar para continuar.')).toBeVisible();
  await page.unroute('**/extensions/block-tower/game.html');
  await page.getByRole('button', { name: 'Atualizar o Aprincar' }).click();
  await expect(page.locator('iframe[title="Torre de Blocos"]')).toBeVisible({ timeout: 20_000 });
});

test('switching profiles names the child who will play', async ({ page }) => {
  await completeOnboarding(page, 'Sofia', 5);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite');
      tx.objectStore('profiles').put({
        id: 'segundo-perfil',
        name: 'Davi',
        age: 6,
        avatar: '🚀',
        createdAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Menu de perfis: Sofia' }).click();
  await page.getByRole('menuitem', { name: 'Davi' }).click();
  await confirmAdult(page);
  await expect(page.getByText('Brincar com o perfil de Davi?')).toBeVisible();
});

test('a start that fails offers another try instead of a blank page', async ({ page }) => {
  await page.route('**/src/main.tsx*', (route) => route.abort());
  await page.goto('/');
  const again = page.getByRole('link', { name: 'Tentar de novo' });
  await expect(again).toBeVisible();
  await page.unroute('**/src/main.tsx*');
  await again.click();
  await expect(page.getByLabel('Nome ou apelido')).toBeVisible();
  await expect(again).toHaveCount(0);
});

test('a page that breaks says so in Portuguese and can be opened again', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.route('**/guided.json', (route) => route.fulfill({ json: { version: 1, collections: null } }));
  await page.goto('/missions');
  await expect(page.getByText('Esta página não abriu direito')).toBeVisible();
  await page.unroute('**/guided.json');
  await page.getByRole('button', { name: 'Abrir de novo' }).click();
  await expect(page.getByRole('heading', { name: 'Missões fora da tela' })).toBeVisible();
});
