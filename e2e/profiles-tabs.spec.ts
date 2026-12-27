import { expect, test, type Page } from '@playwright/test';
import { exportData } from './profile-backup';
import { completeOnboarding, confirmAdult, openGame, waitForGameInput } from './helpers';

const menu = (page: Page) => page.getByRole('button', { name: 'Menu de perfis' });

async function addProfile(page: Page, name: string) {
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill(name);
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  await expect(menu(page)).toContainText(name);
}

async function removeProfile(page: Page, name: string) {
  await page.goto('/settings');
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Excluir perfil ' + name }).click();
  await page.getByLabel('Digite o nome do perfil para confirmar').fill(name);
  await page.getByRole('button', { name: 'Excluir definitivamente' }).click();
}

test('an adult changing the active child in another tab ends play instead of transferring the game', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana', 5);
  await addProfile(page, 'Bia');
  const child = await context.newPage();
  await child.bringToFront();
  await child.goto('/');
  await expect(menu(child)).toContainText('Bia');
  const { frame, iframe } = await openGame(child, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  await page.bringToFront();
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Ana' }).click();
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(menu(page)).toContainText('Ana');
  await expect(iframe).toHaveCount(0);
  await expect(menu(child)).toContainText('Ana');
  await expect(child).toHaveURL(/\/$/);
  await child.reload();
  await expect(menu(child)).toContainText('Ana');
  await page.goto('/settings');
  await confirmAdult(page);
  const { profiles, sessions } = await exportData(page);
  const player = profiles.find((profile: { name: string }) => profile.name === 'Bia');
  const segments = sessions.filter((session: { source?: string }) => session.source === 'host');
  expect(segments.length).toBeGreaterThan(0);
  for (const segment of segments) {
    expect(segment.profileId).toBe(player.id);
    expect(segment.endedAt).toBeTruthy();
  }
});

test('a removed profile vanishes from the other tab and cancels its pending switch', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana', 5);
  await addProfile(page, 'Bia');
  const other = await context.newPage();
  await other.goto('/');
  await menu(other).click();
  await other.getByRole('menuitem', { name: 'Ana' }).click();
  const dialog = other.getByRole('dialog', { name: 'Trocar perfil' });
  await expect(dialog.getByLabel('PIN do responsável')).toBeVisible();
  await page.bringToFront();
  await removeProfile(page, 'Ana');
  await expect(page.getByRole('button', { name: 'Excluir perfil Ana' })).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(menu(other)).toContainText('Bia');
  await menu(other).click();
  await expect(other.getByRole('menuitem', { name: 'Bia' })).toBeVisible();
  await expect(other.getByRole('menuitem', { name: 'Ana' })).toHaveCount(0);
});

test('after removal both tabs require the existing PIN and see only the replacement profile', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana', 5);
  const other = await context.newPage();
  await other.goto('/');
  await expect(menu(other)).toContainText('Ana');
  await other.bringToFront();
  const { frame, iframe } = await openGame(other, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  await page.bringToFront();
  await removeProfile(page, 'Ana');
  for (const tab of [page, other]) {
    await expect(tab.getByRole('heading', { name: 'Acesso do responsável' })).toBeVisible();
    await expect(tab.getByLabel('Nome ou apelido')).toHaveCount(0);
  }
  await expect(iframe).toHaveCount(0);
  await expect(other).toHaveURL(/\/$/);
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Bia');
  for (let step = 0; step < 4; step++) await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByLabel('Confirme o PIN')).toHaveCount(0);
  await page.getByRole('button', { name: 'Criar meu espaço' }).click();
  await expect(menu(page)).toContainText('Bia');
  await expect(page).toHaveURL(/\/$/);
  await expect(menu(other)).toContainText('Bia');
  await expect(iframe).toHaveCount(0);
  await expect(other).toHaveURL(/\/$/);
  await other.goto('/parent');
  await expect(other.getByLabel('PIN do responsável')).toBeVisible();
  await confirmAdult(other);
  await expect(other.getByText('Painel do responsável')).toBeVisible();
  await page.goto('/settings');
  await confirmAdult(page);
  const { profiles, sessions } = await exportData(page);
  expect(profiles).toEqual([expect.objectContaining({ name: 'Bia' })]);
  expect(sessions).toHaveLength(0);
});

test('first setup completed in another tab retires an unfinished setup form', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await other.getByLabel('Nome ou apelido').fill('Rascunho');
  await page.bringToFront();
  await completeOnboarding(page, 'Ana', 5);
  await expect(menu(other)).toContainText('Ana');
  await expect(other.getByLabel('Nome ou apelido')).toHaveCount(0);
  await other.goto('/onboarding');
  await expect(other.getByLabel('PIN do responsável')).toBeVisible();
  await expect(other.getByLabel('Nome ou apelido')).toHaveCount(0);
});

test('library follows the selected child after another tab adds and then removes a profile', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Ana', 5);
  const other = await context.newPage();
  await other.goto('/library');
  const colors = other.locator('[data-game-id="aprincar.color-match"]');
  await expect(other.getByText('Sua biblioteca está pronta para crescer')).toBeVisible();
  await page.bringToFront();
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await page
    .locator('[data-game-id="aprincar.color-match"]')
    .getByRole('button', { name: 'Biblioteca' })
    .click();
  await expect(colors).toBeVisible();
  await addProfile(page, 'Bia');
  await expect(menu(other)).toContainText('Bia');
  await expect(colors).toHaveCount(0);
  await expect(other.getByText('Sua biblioteca está pronta para crescer')).toBeVisible();
  await removeProfile(page, 'Bia');
  await expect(menu(other)).toContainText('Ana');
  await expect(colors).toBeVisible();
});
