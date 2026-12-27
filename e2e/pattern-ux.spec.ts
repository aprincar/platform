import { test, expect } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('the ABC pattern and final wagon stay reachable in later rounds on small screens', async ({ page }) => {
  test.setTimeout(80_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  for (let level = 1; level <= 9; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.level).toBe(level);
    const slot = state.targets.find((t) => t.kind === 'drop-zone')!;
    expect(slot.x! - slot.w! / 2).toBeGreaterThanOrEqual(0);
    expect(slot.x! + slot.w! / 2).toBeLessThanOrEqual(state.viewport!.width + 1);
    const correct = state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!;
    await clickCanvasTarget(page, frame, correct);
    if (level % 3 === 0) {
      const pause = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(pause).toBeVisible();
      await pause.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
});
