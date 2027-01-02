import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('closed cards announce the comparison lock until acknowledgement, including after rotation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let heldId: string | undefined;
    MessagePort.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      const response = message as {
        type?: string;
        requestId?: string;
        ok?: boolean;
        payload?: { accepted?: boolean };
      };
      if (
        response?.type === 'host.response' &&
        response.ok &&
        response.payload?.accepted === true &&
        (!heldId || heldId === response.requestId)
      ) {
        heldId = response.requestId;
        (window as any).__releaseMemoryAck ||= () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste', 5);
  const { frame, iframe } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const cards = initial.challenge.cards!;
  const mismatch = cards.findIndex((card) => card.pairId !== cards[0]!.pairId);
  const remaining = cards.findIndex((_, index) => index !== 0 && index !== mismatch);
  expect(mismatch).toBeGreaterThan(0);
  expect(remaining).toBeGreaterThan(0);
  const card = (index: number) => frame.getByRole('button', { name: new RegExp(`^Carta ${index + 1},`) });
  await card(0).focus();
  await page.keyboard.press('Enter');
  await card(mismatch).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(false);
  await expect(card(remaining)).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__releaseMemoryAck))).toBe(true);
  await expect(card(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(card(0)).toHaveAttribute('aria-disabled', 'true');
  await card(remaining).focus();
  await expect(card(remaining)).toBeFocused();
  const locked = await getGameState(frame);
  await page.keyboard.press('Enter');
  expect((await getGameState(frame)).moves).toBe(locked.moves);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  await expect(card(remaining)).toBeFocused();
  await expect(card(remaining)).toHaveAttribute('aria-disabled', 'true');
  await page.screenshot({ path: test.info().outputPath('pending-rotated.png') });
  await page.evaluate(() => (window as any).__releaseMemoryAck());
  await waitForGameInput(frame);
  await expect(card(remaining)).not.toHaveAttribute('aria-disabled');
  await expect(card(0)).not.toHaveAttribute('aria-disabled');
  await expect(card(remaining)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(remaining)).toHaveAttribute('aria-pressed', 'true');
  await expect(card(remaining)).toHaveAttribute('aria-disabled', 'true');
  const partner = cards.findIndex(
    (value, index) => index !== remaining && value.pairId === cards[remaining]!.pairId,
  );
  const stillClosed = cards.findIndex((_, index) => index !== remaining && index !== partner);
  await card(partner).focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).matchedPairs).toBe(1);
  await waitForGameInput(frame);
  await expect(card(remaining)).toHaveAttribute('aria-disabled', 'true');
  await expect(card(partner)).toHaveAttribute('aria-disabled', 'true');
  await expect(card(stillClosed)).not.toHaveAttribute('aria-disabled');
});

test('a rejected observation keeps every card unavailable and does not duplicate it', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let replaced = false;
    MessagePort.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      const response = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (
        !replaced &&
        response?.type === 'host.response' &&
        response.ok &&
        response.payload?.accepted === true
      ) {
        replaced = true;
        return Reflect.apply(original, this, [{ ...response, ok: false, error: 'ack unavailable' }, ...args]);
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.memory-animals', 'Memória dos Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const cards = initial.challenge.cards!;
  const mismatch = cards.findIndex((value) => value.pairId !== cards[0]!.pairId);
  const remaining = cards.findIndex((_, index) => index !== 0 && index !== mismatch);
  const card = (index: number) => frame.getByRole('button', { name: new RegExp(`^Carta ${index + 1},`) });
  await card(0).focus();
  await page.keyboard.press('Enter');
  await card(mismatch).focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Registro não confirmado');
  const failed = await getGameState(frame);
  expect(failed.inputReady).toBe(false);
  expect(failed.moves).toBe(1);
  for (let index = 0; index < cards.length; index++)
    await expect(card(index)).toHaveAttribute('aria-disabled', 'true');
  await card(remaining).focus();
  await page.keyboard.press('Enter');
  expect((await getGameState(frame)).moves).toBe(1);
  await expect(card(remaining)).toHaveAttribute('aria-pressed', 'false');
  await expect(card(remaining)).toBeFocused();
  const counts = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const read = (name: string) =>
      new Promise<any[]>((resolve, reject) => {
        const r = db.transaction(name).objectStore(name).getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const [evidence, rewards] = await Promise.all(['evidence', 'rewards'].map(read));
    db.close();
    return {
      evidence: evidence.filter((row) => row.gameId === 'aprincar.memory-animals').length,
      rewards: rewards.length,
    };
  });
  expect(counts).toEqual({ evidence: 1, rewards: 0 });
});
