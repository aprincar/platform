import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, confirmAdult, waitForGameInput } from './helpers';

test('official game audio preference persists and exiting closes its session', async ({ page }) => {
  await completeOnboarding(page, 'Nina');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const mute = page.getByRole('button', { name: 'Silenciar jogo' });
  await expect(mute).toBeEnabled();
  await mute.click();
  await expect(page.getByRole('button', { name: 'Ativar som do jogo' })).toBeVisible();
  await expect.poll(() => frame.evaluate(() => (window as any).AprincarAudio.isMuted())).toBe(true);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeVisible();
  const second = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(second.frame);
  await expect(page.getByRole('button', { name: 'Ativar som do jogo' })).toBeVisible();
  await expect.poll(() => second.frame.evaluate(() => (window as any).AprincarAudio.isMuted())).toBe(true);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page.getByRole('heading', { name: 'Descobrir é uma grande aventura!' })).toBeVisible();
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Linha do Tempo' }).click();
  const rows = page.getByRole('row').filter({ hasText: 'aprincar.counting-animals' });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Em andamento' })).toHaveCount(0);
});
