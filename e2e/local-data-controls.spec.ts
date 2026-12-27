import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { completeOnboarding, confirmAdult } from './helpers';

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

  const exportData = async () => {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar backup' }).click();
    const file = await (await download).path();
    expect(file).toBeTruthy();
    return JSON.parse(await readFile(file!, 'utf8'));
  };
  const before = await exportData();
  expect(before.profiles.map((profile: { name: string }) => profile.name).sort()).toEqual(['Lucas', 'Sofia']);
  expect(before.missionHistory).toHaveLength(1);
  expect(before).not.toHaveProperty('settings');
  const sofia = before.profiles.find((profile: { name: string }) => profile.name === 'Sofia');

  await page.getByRole('button', { name: 'Excluir perfil Sofia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir perfil definitivamente' });
  const remove = dialog.getByRole('button', { name: 'Excluir definitivamente' });
  await expect(remove).toBeDisabled();
  await dialog.getByLabel('Digite o nome do perfil para confirmar').fill('Sofia');
  await remove.click();
  await expect(page.getByRole('button', { name: 'Excluir perfil Sofia' })).toHaveCount(0);
  const after = await exportData();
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
  expect(after.dailyLimits.some((row: { key: string }) => row.key === `dailyLimit:${sofia.id}`)).toBe(false);
  await page.reload();
  await confirmAdult(page);
  await expect(page.getByRole('button', { name: 'Excluir perfil Lucas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Excluir perfil Sofia' })).toHaveCount(0);
});
