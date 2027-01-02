import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState } from './helpers';

test('keyboard builds ten distinct blocks, undoes excess and checks an inexact tower', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
  await waitForGameInput(frame);
  await expect(frame.getByRole('status')).toHaveCount(1);
  const countAnnouncement = frame.locator('[data-tower-count]');
  await expect(countAnnouncement).toHaveAttribute('aria-live', 'polite');
  for (let i = 1; i <= 10; i++) {
    const block = frame.getByRole('button', { name: `Adicionar bloco ${i} à torre` });
    await block.focus();
    await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(i);
    await expect(countAnnouncement).toHaveText(`${i} ${i === 1 ? 'bloco' : 'blocos'} na torre`);
  }
  await frame.getByRole('button', { name: 'Remover último bloco' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(9);
  await frame.getByRole('button', { name: 'Adicionar bloco 10 à torre' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(10);
  await frame.getByRole('button', { name: 'Conferir torre' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
});

for (const [width, height] of [
  [320, 568],
  [390, 650],
  [568, 320],
  [820, 1180],
  [1280, 800],
]) {
  test(`tower renders with distinct source targets at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const targets = state.targets.filter((t) => t.kind === 'drag-source');
    expect(targets).toHaveLength(10);
    for (let i = 0; i < targets.length; i++)
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i]!,
          b = targets[j]!;
        expect(
          Math.abs(a.x! - b.x!) >= (a.w! + b.w!) / 2 || Math.abs(a.y! - b.y!) >= (a.h! + b.h!) / 2,
        ).toBeTruthy();
      }
    const zone = state.targets.find((t) => t.kind === 'stack-zone')!;
    const actions = state.targets.filter((t) => t.kind === 'action');
    const overlaps = (a: typeof zone, b: typeof zone) =>
      Math.abs(a.x! - b.x!) < (a.w! + b.w!) / 2 && Math.abs(a.y! - b.y!) < (a.h! + b.h!) / 2;
    for (const source of targets) {
      expect(overlaps(source, zone)).toBe(false);
      for (const action of actions) expect(overlaps(source, action)).toBe(false);
    }
    for (const action of actions) expect(overlaps(zone, action)).toBe(false);
    expect(overlaps(actions[0]!, actions[1]!)).toBe(false);
    await page.screenshot({
      path: test.info().outputPath(`tower-${width}x${height}.png`),
      fullPage: true,
    });
  });
}
