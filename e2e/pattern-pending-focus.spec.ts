import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('keyboard focus survives while the constructed pattern is being saved', async ({ page }) => {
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
        (window as any).__releasePatternAck ||= () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  await frame.getByRole('button', { name: 'Criar meu padrão' }).click();
  const buttons = frame.getByRole('group', { name: 'Peças para criar o padrão' }).getByRole('button');
  for (const i of [0, 1, 0, 1, 0, 1]) await buttons.nth(i).press('Space');
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await expect(check).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__releasePatternAck))).toBe(true);
  expect((await getGameState(frame)).inputReady).toBe(false);
  await expect(check).toBeDisabled();
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await expect(check).toBeFocused();
  expect(await check.evaluate((button) => getComputedStyle(button).outlineColor)).toBe('rgb(20, 33, 63)');
  await page.screenshot({ path: test.info().outputPath('pending-focused.png') });
  const state = await getGameState(frame);
  await page.keyboard.press('Enter');
  expect(await getGameState(frame)).toEqual(state);
  await page.evaluate(() => (window as any).__releasePatternAck());
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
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
      evidence: evidence.filter((row) => row.gameId === 'aprincar.pattern-play').length,
      rewards: rewards.length,
    };
  });
  expect(counts).toEqual({ evidence: 1, rewards: 1 });
});

test('a rejected save keeps focus and cannot be sent twice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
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
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  await frame.getByRole('button', { name: 'Criar meu padrão' }).click();
  const buttons = frame.getByRole('group', { name: 'Peças para criar o padrão' }).getByRole('button');
  for (const i of [0, 1, 0, 1, 0, 1]) await buttons.nth(i).press('Space');
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await expect(check).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Registro não confirmado');
  await expect(check).toBeFocused();
  await expect(check).toBeDisabled();
  const state = await getGameState(frame);
  expect(state.inputReady).toBe(false);
  expect(state.level).toBe(1);
  await page.keyboard.press('Enter');
  expect(await getGameState(frame)).toEqual(state);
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
      evidence: evidence.filter((row) => row.gameId === 'aprincar.pattern-play').length,
      rewards: rewards.length,
    };
  });
  expect(counts).toEqual({ evidence: 1, rewards: 0 });
});
