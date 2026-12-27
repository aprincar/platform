import { test, expect } from '@playwright/test';
import {
  clickCanvasTarget,
  completeOnboarding,
  confirmAdult,
  getGameState,
  waitForGameInput,
} from './helpers';

test('a trail launches a real game, resumes after exit and isolates profile progress', async ({ page }) => {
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
  await waitForGameInput(frame!);
  const initial = await getGameState(frame!);
  const answer = initial.targets.find(
    (target) => target.kind === 'choice' && target.value === initial.challenge.answer,
  );
  expect(answer).toBeTruthy();
  await clickCanvasTarget(page, frame!, answer!);
  await expect.poll(async () => (await getGameState(frame!)).level).toBeGreaterThan(initial.level);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page).toHaveURL(/\/world\/quantities$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(trail.getByText('0 de 3 atividades praticadas')).toBeVisible();
  await trail.getByRole('link', { name: 'Continuar' }).click();
  await expect(iframe).toBeVisible();
  const countingFrame = await (await iframe.elementHandle())?.contentFrame();
  if (!countingFrame) throw new Error('counting iframe missing');
  await expect
    .poll(async () => Boolean(await countingFrame.evaluate(() => window.__APRINCAR_GAME_STATE__)), {
      timeout: 15000,
    })
    .toBe(true);
  await waitForGameInput(countingFrame);
  const countingState = await getGameState(countingFrame);
  expect(countingState.level).toBe(initial.level + 1);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const canvas = (await countingFrame.locator('canvas').boundingBox())!;
  const selectCountingTarget = async (target: (typeof countingState.targets)[number]) => {
    if (!touch) return clickCanvasTarget(page, countingFrame, target);
    const viewport = countingState.viewport!;
    await page.touchscreen.tap(
      canvas.x + (target.x! / viewport.width) * canvas.width,
      canvas.y + (target.y! / viewport.height) * canvas.height,
    );
  };
  for (const target of countingState.targets.filter((target) => target.kind === 'animal')) {
    await selectCountingTarget(target);
  }
  await expect(countingFrame.getByRole('status')).toContainText(
    `Bichos contados: ${countingState.challenge.answer}`,
  );
  await selectCountingTarget(
    countingState.targets.find(
      (target) => target.kind === 'choice' && target.value === countingState.challenge.answer,
    )!,
  );
  await expect
    .poll(async () => (await getGameState(countingFrame)).level)
    .toBeGreaterThan(countingState.level);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(page).toHaveURL(/\/world\/quantities$/);
  await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();
  const next = trail.locator('.approved-trail-step').filter({ hasText: 'Encha a cesta' });
  await expect(next.getByRole('link', { name: 'Continuar' })).toBeVisible();
  await page.reload();
  await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();

  const profileMenu = page.getByRole('button', { name: /Menu de perfis|Abrir perfil e controles/ });
  await profileMenu.click();
  await page.getByRole('menuitem', { name: 'Adicionar perfil' }).click();
  await confirmAdult(page);
  await page.getByLabel('Nome ou apelido').fill('Rui');
  await page.getByRole('button', { name: 'Criar perfil' }).click();
  const desktopProfile = page.getByRole('button', { name: 'Menu de perfis' });
  if (await desktopProfile.isVisible()) await expect(desktopProfile).toContainText('Rui');
  await page.goto('/world/quantities');
  await expect(trail.getByText('0 de 3 atividades praticadas')).toBeVisible();
  await profileMenu.click();
  await page.getByRole('menuitem', { name: 'Trilha' }).click();
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Confirmar troca' }).click();
  await expect(trail.getByText('1 de 3 atividades praticadas')).toBeVisible();

  await page.goto('/parent');
  await confirmAdult(page);
  const summary = page.getByRole('region', { name: 'Trilhas de aprendizagem' });
  const counting = summary.locator('.skill-row').filter({ hasText: 'Vamos contar' });
  await expect(counting.getByText('1 de 3 atividades praticadas')).toBeVisible();
  const selector = page.getByRole('combobox', { name: 'Perfil acompanhado', exact: true });
  await selector.click();
  await page.getByRole('option', { name: /Rui/ }).click();
  await expect(counting.getByText('0 de 3 atividades praticadas')).toBeVisible();
  await expect(counting.getByText('1 de 3 atividades praticadas')).toHaveCount(0);
  await selector.click();
  await page.getByRole('option', { name: /Trilha/ }).click();
  await expect(counting.getByText('1 de 3 atividades praticadas')).toBeVisible();
});
