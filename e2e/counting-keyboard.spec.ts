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
  const evidence = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('aprincar');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise<
        Array<{ skillId: string; result: string; metadata?: Record<string, unknown> }>
      >((resolve, reject) => {
        const req = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  });
  expect(evidence).toHaveLength(2);
  for (const row of evidence) {
    expect(row.skillId).toBe('math.counting.1-10');
    expect(row.metadata).toMatchObject({
      assessment: 'counting-with-running-total',
      interactionCoverage: 'complete',
      countedAnimals: animalTargets.length,
      totalAnimals: animalTargets.length,
    });
  }
  expect(evidence.map((row) => row.result).sort()).toEqual(['failure', 'success']);
});
