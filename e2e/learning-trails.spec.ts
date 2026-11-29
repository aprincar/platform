import { test, expect } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState } from './helpers';

test('a trail launches a real game, resumes after exit and keeps progress after reload', async ({ page }) => {
  await completeOnboarding(page, 'Trilha');
  await page.goto('/world/quantities');
  const trail = page.getByRole('region', { name: 'Vamos contar' });
  await expect(trail.getByText('0 de 3 atividades praticadas')).toBeVisible();
  await trail.getByRole('link', { name: 'Continuar' }).click();
  const iframe = page.locator('iframe[title="Conte os Bichos"]');
  await expect(iframe).toBeVisible({ timeout: 15000 });
  const frame = await (await iframe.elementHandle())?.contentFrame();
  expect(frame).toBeTruthy();
  await expect
    .poll(async () => Boolean(await frame!.evaluate(() => window.__APRINCAR_GAME_STATE__)), {
      timeout: 15000,
    })
    .toBe(true);
  const initial = await getGameState(frame!);
  const answer = initial.targets.find(
    (target) => target.kind === 'choice' && target.value === initial.challenge.answer,
  );
  expect(answer).toBeTruthy();
  await clickCanvasTarget(page, frame!, answer!);
  await expect.poll(async () => (await getGameState(frame!)).level).toBeGreaterThan(initial.level);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();
  await page.reload();
  await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();
});
