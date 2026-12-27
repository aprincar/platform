import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame } from './helpers';

for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
  { width: 844, height: 390 },
]) {
  test(`color matching can be completed with keyboard at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    const state = await getGameState(frame);
    await page.screenshot({ path: info.outputPath('before-interaction.png') });
    const piece = frame.getByRole('button', { name: 'Selecionar peça' });
    await expect(piece).toBeVisible();
    const slots = frame.getByRole('group', { name: 'Destinos da peça' }).getByRole('button');
    await expect(slots).toHaveCount(state.challenge.options!.length);
    const canvas = (await frame.locator('canvas').boundingBox())!;
    for (const control of [piece, ...(await slots.all())]) {
      const bounds = (await control.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(canvas.x - 1);
      expect(bounds.y).toBeGreaterThanOrEqual(canvas.y - 1);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(canvas.x + canvas.width + 1);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(canvas.y + canvas.height + 1);
    }
    await piece.focus();
    await page.keyboard.press('Tab');
    await expect(slots.first()).toBeFocused();
    const correctIndex = state.challenge.options!.indexOf(state.challenge.answer!);
    const wrongIndex = state.challenge.options!.findIndex((option) => option !== state.challenge.answer);
    await slots.nth(wrongIndex).focus();
    await page.keyboard.press('Enter');
    expect((await getGameState(frame)).attempts).toBe(0);
    await piece.focus();
    await page.keyboard.press('Enter');
    await expect(piece).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: info.outputPath('selected-focused.png') });
    await slots.nth(wrongIndex).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await expect(piece).toHaveAttribute('aria-pressed', 'false');
    await piece.focus();
    await page.keyboard.press('Space');
    await slots.nth(correctIndex).focus();
    await page.keyboard.press('Space');
    await expect
      .poll(async () => (await getGameState(frame)).level, { timeout: 10000 })
      .toBeGreaterThan(state.level);
    await page.screenshot({ path: info.outputPath('next-round.png') });
  });
}

test.describe('touch alternative', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('selects the piece and destination with separate touch taps', async ({ page }, info) => {
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    const initial = await getGameState(frame);
    const piece = initial.targets.find((target) => target.kind === 'drag-source')!;
    const wrong = initial.targets.find(
      (target) => target.kind === 'drop-zone' && target.value !== initial.challenge.answer,
    )!;
    const correct = initial.targets.find(
      (target) => target.kind === 'drop-zone' && target.value === initial.challenge.answer,
    )!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const tap = async (target: typeof piece) => {
      await page.touchscreen.tap(
        canvas.x + (target.x! / initial.viewport!.width) * canvas.width,
        canvas.y + (target.y! / initial.viewport!.height) * canvas.height,
      );
    };
    await tap(wrong);
    expect((await getGameState(frame)).attempts).toBe(0);
    await tap(piece);
    await expect(frame.getByRole('button', { name: 'Selecionar peça' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.screenshot({ path: info.outputPath('touch-selected.png') });
    await tap(wrong);
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await tap(piece);
    await tap(correct);
    await expect
      .poll(async () => (await getGameState(frame)).level, { timeout: 10000 })
      .toBeGreaterThan(initial.level);
  });
});
