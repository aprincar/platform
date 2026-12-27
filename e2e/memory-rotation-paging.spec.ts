import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test('rotation keeps the memory round, matched pair and paging in the real host', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profiles = await new Promise<Array<{ id: string }>>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('gameState', 'readwrite');
      const profileId = profiles[0]!.id;
      const extensionId = 'aprincar.memory-animals';
      transaction.objectStore('gameState').put({
        id: `${profileId}:${extensionId}:round-progress:v1`,
        profileId,
        extensionId,
        key: 'round-progress:v1',
        value: { nextLevel: 25 },
        updatedAt: new Date().toISOString(),
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const original = await getGameState(frame);
  expect(original.challenge.pairs).toBe(10);
  const cards = original.challenge.cards!;
  const first = cards.findIndex(
    (card, index) => index < 10 && cards.some((other, j) => j >= 10 && other.pairId === card.pairId),
  );
  // If all pairs happen to share a page, the ordinary open card still exercises rotation.
  const firstIndex = first >= 0 ? first : 0;
  const firstButton = frame.getByRole('button', { name: `Carta ${firstIndex + 1}, fechada` });
  await firstButton.focus();
  await page.keyboard.press('Enter');
  await expect(
    frame.getByRole('button', { name: new RegExp(`^Carta ${firstIndex + 1}, aberta, `) }),
  ).toBeVisible();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(568);
  const landscape = await getGameState(frame);
  expect(landscape.challenge.cards).toEqual(cards);
  expect(landscape.moves).toBe(0);
  const opened = frame.getByRole('button', { name: new RegExp(`^Carta ${firstIndex + 1}, aberta, `) });
  await expect(opened).toBeFocused();
  const pair = cards.findIndex(
    (card, index) => index !== firstIndex && card.pairId === cards[firstIndex]!.pairId,
  );
  const other = frame.getByRole('button', { name: `Carta ${pair + 1}, fechada` });
  while (!(await other.isVisible())) await frame.getByRole('button', { name: 'Próximas cartas' }).click();
  const box = (await other.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(48);
  expect(box.height).toBeGreaterThanOrEqual(48);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(390);
  const restored = await getGameState(frame);
  expect(restored.challenge.cards).toEqual(cards);
  expect(restored.moves).toBe(1);
  expect(restored.matchedPairs).toBe(1);
});
