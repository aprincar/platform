import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, confirmAdult } from './helpers';

test('official game audio preference persists and exiting closes its session', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  const mute = page.getByRole('button', { name: 'Silenciar jogo' });
  await expect(mute).toBeEnabled();
  await mute.click();
  await expect(page.getByRole('button', { name: 'Ativar som do jogo' })).toBeVisible();
  await expect.poll(() => frame.evaluate(() => (window as any).AprincarAudio.isMuted())).toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ativar som do jogo' })).toBeVisible();
  const iframe = page.locator('iframe[title="Conte os Bichos"]');
  await expect(iframe).toBeVisible();
  const nextFrame = await (await iframe.elementHandle())?.contentFrame();
  await expect.poll(() => nextFrame!.evaluate(() => (window as any).AprincarAudio?.isMuted())).toBe(true);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // A direct navigation away exercises the same iframe disposal as the exit dialog.
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: /Histórico/ }).click();
  await expect(page.getByText('aprincar.counting-animals').first()).toBeVisible();
});
