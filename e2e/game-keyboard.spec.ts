import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState } from './helpers';

test('Escape within the game sandbox opens safe exit confirmation and restores focus', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame, iframe } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const help = page.getByRole('button', { name: 'Como brincar' });
  await help.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Como brincar' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Voltar à brincadeira' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(help).toBeFocused();

  await iframe.focus();
  await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
  await expect.poll(() => iframe.evaluate((el) => document.activeElement === el)).toBe(true);
  const exit = page.getByRole('dialog', { name: 'Quer sair do jogo agora?' });
  await frame.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.parent.postMessage({ type: 'APRINCAR_REQUEST_EXIT' }, '*');
  });
  await expect(exit).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(exit).toBeVisible();
  await expect(exit.getByRole('button', { name: 'Continuar jogando' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(exit).toBeHidden();
  await expect.poll(() => iframe.evaluate((el) => document.activeElement === el)).toBe(true);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level);

  await page.keyboard.press('Escape');
  await expect(exit).toBeVisible();
  await exit.getByRole('button', { name: 'Sair e voltar' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('canceling exit returns the keyboard to the focused challenge reader', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame, iframe } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const level = (await getGameState(frame)).level;
  const reader = frame.getByRole('button', { name: 'Ouvir desafio', exact: true });
  await reader.focus();
  await expect(reader).toBeFocused();
  const dialog = page.getByRole('dialog', { name: 'Quer sair do jogo agora?' });
  for (const key of ['Enter', 'Escape']) {
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: 'Continuar jogando' })).toBeFocused();
    await page.keyboard.press(key);
    await expect(dialog).toBeHidden();
    await expect(iframe).toBeFocused();
    await expect(reader).toBeFocused();
    expect((await getGameState(frame)).level).toBe(level);
  }
});
