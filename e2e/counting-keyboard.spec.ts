import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput, clickCanvasTarget } from './helpers';

test('counts animals and answers using keyboard without duplicating pointer counts', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const animals = frame.getByRole('button', { name: 'Contar bicho', exact: true });
  const animalTargets = initial.targets.filter((target) => target.kind === 'animal');
  const choices = initial.targets.filter((target) => target.kind === 'choice');
  await expect(animals).toHaveCount(animalTargets.length);
  await animals.first().focus();
  await expect(animals.first()).toBeFocused();
  await page.keyboard.press('Space');
  await expect(animals.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('status')).toContainText('Bichos contados: 1');
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Bichos contados: 1');
  // The existing canvas target and the semantic button must share one count.
  await clickCanvasTarget(page, frame, animalTargets[0]!);
  await expect(frame.getByRole('status')).toContainText('Bichos contados: 1');

  await animals.first().focus();
  for (let i = 1; i < animalTargets.length; i++) {
    await page.keyboard.press('Tab');
    await expect(animals.nth(i)).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(frame.getByRole('status')).toContainText(`Bichos contados: ${animalTargets.length}`);
  const wrong = choices.find((choice) => choice.value !== initial.challenge.answer)!;
  const correct = choices.find((choice) => choice.value === initial.challenge.answer)!;
  await frame.getByRole('button', { name: `Resposta: ${wrong.value}`, exact: true }).focus();
  await page.keyboard.press('Enter');
  await waitForGameInput(frame);
  await expect(frame.getByRole('status')).toContainText('Tente outra vez');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  await frame.getByRole('button', { name: `Resposta: ${correct.value}`, exact: true }).focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(initial.level);
  await expect(animals.first()).toBeFocused();
  await expect(animals.first()).toHaveAttribute('aria-pressed', 'false');
  await expect(frame.getByRole('status')).toContainText('Bichos contados: 0');
});
