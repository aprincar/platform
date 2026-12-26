import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput } from './helpers';

test('game instructions and exit confirmation are reachable by keyboard', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const help = page.getByRole('button', { name: 'Como brincar' });
  await help.focus();
  await help.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Como brincar' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Conte os bichos/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ouvir instruções' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Voltar à brincadeira' }).click();
  await expect(dialog).toBeHidden();
  const exit = page.getByRole('button', { name: 'Sair do jogo' });
  await exit.focus();
  await exit.press('Enter');
  const confirm = page.getByRole('dialog', { name: 'Quer sair do jogo agora?' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole('button', { name: 'Continuar jogando' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Continuar jogando' }).press('Escape');
  await expect(confirm).toBeHidden();
  await expect(exit).toBeFocused();
});
