import { expect, test, type Page } from '@playwright/test';
import {
  clickCanvasTarget,
  completeOnboarding,
  confirmAdult,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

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
  await completeOnboarding(page, 'Histórico', 7);
  await page.goto('/missions');
  const mission = page.locator('[data-mission-id]').first();
  await mission.getByRole('button', { name: /Fizemos/ }).click();
  await expect(mission.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
  await page.goto('/discover');
  const counting = page.locator('[data-game-id="aprincar.counting-animals"]');
  await counting.getByRole('button', { name: 'Biblioteca' }).click();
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
  await expect(child.getByText(/Esta brincadeira ainda não está disponível/)).toBeVisible();
  await expect(child.locator('iframe')).toHaveCount(0);
  const { profiles, ...history } = before;
  expect(await records(page)).toEqual({ ...history, profiles: [{ ...(profiles[0] as object), age: 11 }] });
  await edit(page).click();
  await ageField(page).fill('7');
  await save(page).click();
  await expect(page.getByText('7 anos · Ativo agora')).toBeVisible();
  await expect(child.locator('iframe[title="Conte os Bichos"]')).toBeVisible();
  const resumed = await (await child.locator('iframe').elementHandle())!.contentFrame();
  await waitForGameInput(resumed!);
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
