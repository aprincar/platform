import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

test('rotation preserves a revealed card and the in-flight pair without replaying a move', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame, iframe } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const { challenge } = await getGameState(frame);
  const cards = challenge.cards!;
  const first = cards[0]!;
  const partner = cards.findIndex((card) => card.id !== first.id && card.pairId === first.pairId);
  expect(partner).toBeGreaterThan(0);
  const closed = (index: number) => frame.getByRole('button', { name: `Carta ${index + 1}, fechada` });
  const resize = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    const box = (await iframe.boundingBox())!;
    await expect
      .poll(() => getGameState(frame))
      .toMatchObject({ challenge, level: 1, viewport: { width: box.width, height: box.height } });
    const targets = frame.getByRole('button', { name: /^Carta \d+,/ });
    await expect(targets).toHaveCount(cards.length);
    for (const target of await targets.all()) {
      const card = (await target.boundingBox())!;
      expect(Math.min(card.width, card.height)).toBeGreaterThanOrEqual(44);
      expect(card.x).toBeGreaterThanOrEqual(box.x);
      expect(card.x + card.width).toBeLessThanOrEqual(box.x + box.width);
      expect(card.y).toBeGreaterThanOrEqual(box.y);
      expect(card.y + card.height).toBeLessThanOrEqual(box.y + box.height);
    }
  };
  await closed(0).press('Enter');
  const open = frame.getByRole('button', { name: /^Carta 1, aberta,/ });
  await expect(open).toBeFocused();
  await resize(568, 320);
  await expect(open).toBeFocused();
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Procure o par');
  await page.screenshot({ path: test.info().outputPath('memory-open.png') });
  await closed(partner).tap();
  await resize(320, 568);
  await waitForGameInput(frame);
  expect(await getGameState(frame)).toMatchObject({ moves: 1, matchedPairs: 1 });
  await expect(frame.getByRole('button', { name: /par encontrado,/ })).toHaveCount(2);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Par encontrado');
  await page.screenshot({ path: test.info().outputPath('memory-pair.png') });
  for (const [index, card] of cards.entries()) if (card.pairId !== first.pairId) await closed(index).tap();
  await expect(frame.locator('.aprincar-game-phase')).toHaveText('Fase 2');
});
