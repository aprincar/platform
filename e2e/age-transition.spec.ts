import { expect, test, type Page } from '@playwright/test';
import {
  allowCursivePractice,
  clickCanvasTarget,
  completeOnboarding,
  confirmAdult,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';
import { withoutReleases } from './journeys';

const ageField = (page: Page) => page.getByRole('textbox', { name: 'Idade do perfil' });
const edit = (page: Page) => page.getByRole('button', { name: 'Idade e atividades' });
const save = (page: Page) => page.getByRole('button', { name: 'Salvar idade' });

async function openProfile(page: Page) {
  await page.goto('/parent');
  await expect(edit(page)).toHaveCount(0);
  await confirmAdult(page);
  await page.getByRole('button', { name: /^Perfis \(/ }).click();
  await expect(edit(page)).toBeVisible();
}

async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = [
      'profiles',
      'missionHistory',
      'gameState',
      'evidence',
      'sessions',
      'rewards',
      'library',
      'skillStates',
    ];
    const tx = db.transaction(stores);
    const values = await Promise.all(
      stores.map(
        (store) =>
          new Promise<[string, unknown[]]>((resolve, reject) => {
            const request = tx.objectStore(store).getAll();
            request.onsuccess = () => resolve([store, request.result]);
            request.onerror = () => reject(request.error);
          }),
      ),
    );
    db.close();
    return Object.fromEntries(values);
  });
}

test('changing age keeps the same profile, real play history, library and mission across age bands', async ({
  page,
  context,
}) => {
  await withoutReleases(page);
  await completeOnboarding(page, 'Histórico', 7);
  await page.goto('/missions');
  const mission = page.locator('[data-mission-id]').first();
  await mission.getByRole('button', { name: /Fizemos/ }).click();
  await expect(mission.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.goto('/discover');
  const counting = page.locator('[data-game-id="aprincar.counting-animals"]');
  await counting.getByRole('button', { name: /^Guardar / }).click();
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    initial.targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
  const child = await context.newPage();
  await child.goto('/library');
  await expect(child.locator('[data-game-id="aprincar.counting-animals"]')).toBeVisible();
  await openProfile(page);
  const before = await records(page);
  for (const key of ['missionHistory', 'evidence', 'gameState', 'sessions', 'library'])
    expect(before[key].length).toBeGreaterThan(0);
  await edit(page).click();
  await ageField(page).fill('15');
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Informe uma idade entre 2 e 14 anos.');
  await ageField(page).fill('11');
  await save(page).click();
  await expect(page.getByText('11 anos · Ativo agora')).toBeVisible();
  await expect(child.locator('[data-game-id]')).toHaveCount(0);
  await child.goto('/world/quantities');
  await expect(child.getByRole('link', { name: 'Explore as missões fora da tela' })).toBeVisible();
  await expect(child.locator('a[href^="/play/"]')).toHaveCount(0);
  await child.goto('/play/aprincar.counting-animals');
  await expect(child.getByText(/Esta brincadeira não está disponível/)).toBeVisible();
  await expect(child.locator('iframe')).toHaveCount(0);
  const { profiles, ...history } = before;
  expect(await records(page)).toEqual({ ...history, profiles: [{ ...(profiles[0] as object), age: 11 }] });
  await edit(page).click();
  await ageField(page).fill('7');
  await save(page).click();
  await expect(page.getByText('7 anos · Ativo agora')).toBeVisible();
  await expect(child.locator('iframe[title="Conte os Bichos"]')).toBeVisible();
  const resumed = await (await child.locator('iframe').elementHandle())!.contentFrame();
  // The newly eligible iframe can be attached before its game has initialized.
  await expect.poll(() => resumed!.evaluate(() => window.__APRINCAR_GAME_STATE__?.inputReady)).toBe(true);
  expect((await getGameState(resumed!)).level).toBe(initial.level + 1);
});

test('a stale age form cannot overwrite another adult’s update', async ({ page, context }) => {
  await completeOnboarding(page, 'Perfil', 5);
  const second = await context.newPage();
  await openProfile(page);
  await openProfile(second);
  await edit(page).click();
  await ageField(page).fill('8');
  await edit(second).click();
  await ageField(second).fill('7');
  await save(second).click();
  await expect(second.getByText('7 anos · Ativo agora')).toBeVisible();
  await save(page).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect((await records(page)).profiles[0]).toMatchObject({ age: 7 });
});

const cursive = '[data-game-id="aprincar.cursive-letters"]';
test('cursive requires explicit adult readiness even within the age range', async ({ page }) => {
  await completeOnboarding(page, 'Traçado', 6);
  await page.goto('/discover');
  await expect(page.locator('[data-game-id="aprincar.print-letters"]')).toBeVisible();
  await expect(page.locator(cursive)).toHaveCount(0);
  await page.goto('/play/aprincar.cursive-letters');
  await expect(page.getByText(/Esta brincadeira não está disponível/)).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('cursive permission is revocable while offline and a saved game cannot bypass it', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Cursiva', 6);
  await allowCursivePractice(page);
  const card = page.locator(cursive);
  await card.getByRole('button', { name: /^Guardar / }).click();
  await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(card.getByRole('button', { name: 'Disponibilizar offline' })).toHaveCount(0);
  await page.goto('/library');
  await expect(page.getByText('1 de 1 offline')).toBeVisible();
  const other = await context.newPage();
  await openProfile(other);
  await context.setOffline(true);
  await card.getByRole('link', { name: 'Jogar Oficina de Cursiva' }).click();
  const game = page.locator('iframe[title="Oficina de Cursiva"]');
  await expect(game).toBeVisible();
  await edit(other).click();
  const readiness = other.getByRole('checkbox', { name: /Permitir a Oficina de Cursiva/ });
  await expect(readiness).toBeChecked();
  await readiness.uncheck();
  await save(other).click();
  await expect(game).toHaveCount(0);
  await expect(page.getByText(/Esta brincadeira não está disponível/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText('0 de 0 offline')).toBeVisible();
  await expect(card).toHaveCount(0);
  await edit(other).click();
  await readiness.check();
  await save(other).click();
  await expect(page.getByText('1 de 1 offline')).toBeVisible();
  await expect(card).toBeVisible();
  await edit(other).click();
  await ageField(other).fill('7');
  await expect(readiness).not.toBeChecked();
  await save(other).click();
  await expect(card).toHaveCount(0);
  await context.setOffline(false);
  await page.goto('/world/literacy');
  await expect(page.locator('[data-game-id="aprincar.print-letters"]')).toBeVisible();
  await expect(card).toHaveCount(0);
});

test('readiness never transfers to another profile at the same age', async ({ page }) => {
  await completeOnboarding(page, 'Primeiro', 6);
  await allowCursivePractice(page);
  await openProfile(page);
  await page.getByRole('button', { name: 'Novo Perfil' }).click();
  await page.getByLabel('Nome ou apelido').fill('Segundo');
  await page.getByRole('textbox', { name: 'Idade', exact: true }).fill('6');
  await page.getByRole('button', { name: 'Salvar Perfil' }).click();
  await expect(
    page.getByRole('button', { name: /Segundo.*6 anos · Ativo agora/, pressed: true }),
  ).toBeVisible();
  await page.goto('/discover');
  await expect(page.locator('[data-game-id="aprincar.print-letters"]')).toBeVisible();
  await expect(page.locator(cursive)).toHaveCount(0);
});
