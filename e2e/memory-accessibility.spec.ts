import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

const sizes = [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
];
for (const viewport of sizes) {
  test(`memory cards support keyboard at ${viewport.width}x${viewport.height}`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
    await waitForGameInput(frame);
    await page.screenshot({ path: info.outputPath('before-interaction.png') });
    const buttons = frame.getByRole('button', { name: /^Carta \d+, fechada$/ });
    const state = await getGameState(frame);
    expect(await buttons.count()).toBe(state.challenge.cards!.length);
    const boxes = [];
    for (const button of await buttons.all()) {
      const label = await button.getAttribute('aria-label');
      expect(label).toMatch(/^Carta \d+, fechada$/);
      const box = await button.boundingBox();
      expect(box).toBeTruthy();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
      boxes.push(box!);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        expect(
          a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        ).toBe(true);
      }
    const first = state.challenge.cards![0]!;
    const pairIndex = state.challenge.cards!.findIndex(
      (card) => card.id !== first.id && card.pairId === first.pairId,
    );
    const firstButton = buttons.nth(0);
    await firstButton.focus();
    await expect(firstButton).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(buttons.nth(1)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(firstButton).toBeFocused();
    await page.screenshot({ path: info.outputPath('focused.png') });
    await expect(frame.locator('[data-memory-announcement]')).toBeEmpty();
    await page.keyboard.press('Enter');
    await expect(frame.getByRole('button', { name: /^Carta 1, aberta, / })).toBeVisible();
    await expect(frame.locator('[data-memory-announcement]')).toContainText('Carta 1:');
    expect((await getGameState(frame)).moves).toBe(0);
    await page.keyboard.press('Enter');
    expect((await getGameState(frame)).moves).toBe(0);
    const pair = frame.getByRole('button', { name: `Carta ${pairIndex + 1}, fechada` });
    await pair.focus();
    await page.keyboard.press('Space');
    await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
    await expect(frame.getByRole('button', { name: /^Carta 1, par encontrado, / })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const matched = frame.getByRole('button', { name: /^Carta 1, par encontrado, / });
    await matched.focus();
    await page.keyboard.press('Enter');
    expect((await getGameState(frame)).moves).toBe(1);
    await page.screenshot({ path: info.outputPath('matched.png') });
  });
}

test.describe('touch interaction', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('revealed mismatches close again without exposing hidden identities', async ({ page }, info) => {
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
    await waitForGameInput(frame);
    const cards = (await getGameState(frame)).challenge.cards!;
    const first = cards[0]!;
    const otherIndex = cards.findIndex((card) => card.pairId !== first.pairId);
    const firstButton = frame.getByRole('button', { name: 'Carta 1, fechada' });
    const secondButton = frame.getByRole('button', { name: `Carta ${otherIndex + 1}, fechada` });
    const tap = async (button: typeof firstButton) => {
      const box = await button.boundingBox();
      expect(box).toBeTruthy();
      await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
    };
    await tap(firstButton);
    await expect(frame.getByRole('button', { name: /^Carta 1, aberta, / })).toBeVisible();
    await tap(secondButton);
    await expect.poll(async () => (await getGameState(frame)).moves).toBe(1);
    await expect(frame.getByRole('button', { name: 'Carta 1, fechada' })).toBeVisible();
    await expect(frame.getByRole('button', { name: `Carta ${otherIndex + 1}, fechada` })).toBeVisible();
    expect((await getGameState(frame)).matchedPairs).toBe(0);
    await page.screenshot({ path: info.outputPath('mismatch-closed.png') });
  });
});
