import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 650 } });

test('a rapid repeat tap cannot match a memory card with itself', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const first = state.targets[0]!;
  const cards = state.challenge.cards!;
  const card = cards.find((c) => c.id === first.value)!;
  const other = state.targets.find(
    (t) => t.value !== first.value && cards.find((c) => c.id === t.value)?.pairId === card.pairId,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const tap = async (target: typeof first) => {
    await page.touchscreen.tap(
      canvas.x + (target.x! / state.viewport!.width) * canvas.width,
      canvas.y + (target.y! / state.viewport!.height) * canvas.height,
    );
  };
  await tap(first);
  await tap(first);
  // Wait through the original 450ms pairing delay and flip animation.
  await page.waitForTimeout(850);
  const repeated = await getGameState(frame);
  expect(repeated.matchedPairs).toBe(0);
  expect(repeated.moves).toBe(0);
  await tap(other);
  await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
  await expect(frame.locator('.aprincar-game-feedback')).toHaveText('Par encontrado!');
});
