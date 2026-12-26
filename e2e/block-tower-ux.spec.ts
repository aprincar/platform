import { test, expect } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

for (const width of [320, 390]) {
  test(`tower separates block bank, drop zone and actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 650 });
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const sources = state.targets.filter((t) => t.kind === 'drag-source');
    const zone = state.targets.find((t) => t.kind === 'stack-zone')!;
    const check = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
    expect(Math.max(...sources.map((t) => t.y! + t.h! / 2))).toBeLessThanOrEqual(zone.y! - zone.h! / 2 - 2);
    expect(zone.y! + zone.h! / 2).toBeLessThanOrEqual(check.y! - check.h! / 2 - 2);
    const remove = state.targets.find((t) => t.kind === 'action' && t.value === 'Remover');
    expect(remove).toBeTruthy();
    await clickCanvasTarget(page, frame, sources[0]!);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
    await clickCanvasTarget(page, frame, remove!);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
    for (let i = 0; i < Number(state.challenge.answer); i++) {
      await clickCanvasTarget(page, frame, sources[i]!);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(i + 1);
    }
    await clickCanvasTarget(page, frame, check);
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
  });
}
