import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('open cards announce that they cannot be selected again, then re-enable after mismatch', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const cards = state.challenge.cards!;
  const first = frame.getByRole('button', { name: /^Carta 1,/ });
  const mismatchIndex = cards.findIndex((card) => card.pairId !== cards[0]!.pairId);
  const matchIndex = cards.findIndex((card, i) => i !== 0 && card.pairId === cards[0]!.pairId);
  expect(mismatchIndex).toBeGreaterThan(0);
  expect(matchIndex).toBeGreaterThan(0);
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toHaveAttribute('aria-disabled', 'true');
  await expect(first).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('open-focused.png') });
  await page.keyboard.press('Enter');
  expect((await getGameState(frame)).moves).toBe(0);
  const mismatch = frame.getByRole('button', { name: new RegExp(`^Carta ${mismatchIndex + 1},`) });
  await mismatch.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(first).not.toHaveAttribute('aria-disabled');
  await first.focus();
  await page.keyboard.press('Enter');
  const matching = frame.getByRole('button', { name: new RegExp(`^Carta ${matchIndex + 1},`) });
  await matching.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
  await expect(first).toHaveAttribute('aria-disabled', 'true');
  await expect(matching).toHaveAttribute('aria-disabled', 'true');
  await expect(matching).toBeFocused();
});
