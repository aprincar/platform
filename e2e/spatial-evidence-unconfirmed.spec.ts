import { expect, test } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('3D does not duplicate persisted evidence when its acknowledgement is lost', async ({ page }) => {
  test.setTimeout(90000);
  // The host writes the evidence but no acknowledgement for this request
  // reaches the game, including the retry. IndexedDB is not suppressed.
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let droppedRequestId: string | undefined;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const m = message as {
        type?: string;
        ok?: boolean;
        requestId?: string;
        payload?: { accepted?: boolean };
      };
      if (m?.type === 'host.response' && m.ok && m.payload?.accepted === true && m.requestId) {
        droppedRequestId ??= m.requestId;
        if (m.requestId === droppedRequestId) return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const s = await getGameState(frame);
  const answer = s.targets.find((t) => t.value === s.challenge.answer)!;
  await clickCanvasTarget(page, frame, answer);
  await expect(frame.getByRole('status')).toContainText('Registro não confirmado', { timeout: 20000 });
  expect((await getGameState(frame)).level).toBe(1);
  expect((await getGameState(frame)).inputReady).toBe(false);
  await clickCanvasTarget(page, frame, answer);
  const counts = async () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('aprincar');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        const result: Record<string, number> = {};
        for (const store of ['evidence', 'rewards']) {
          result[store] = await new Promise<number>((resolve, reject) => {
            const r = db.transaction(store, 'readonly').objectStore(store).count();
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
          });
        }
        return result;
      } finally {
        db.close();
      }
    });
  await expect.poll(counts).toEqual({ evidence: 1, rewards: 0 });
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair e voltar', exact: true }).click();
  const next = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(next.frame);
  const state = await getGameState(next.frame);
  await clickCanvasTarget(
    page,
    next.frame,
    state.targets.find((t) => t.value === state.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(next.frame)).level).toBeGreaterThan(1);
  await expect.poll(counts).toEqual({ evidence: 2, rewards: 1 });
  expect(errors).toEqual([]);
});

test('3D recovers one lost acknowledgement by retrying without duplicate evidence', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let dropped = false;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const m = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (!dropped && m?.type === 'host.response' && m.ok && m.payload?.accepted === true) {
        dropped = true;
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.value === state.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level, { timeout: 20000 }).toBe(2);
  const counts = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = (name: string) =>
      new Promise<number>((resolve, reject) => {
        const request = db.transaction(name, 'readonly').objectStore(name).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const result = { evidence: await count('evidence'), rewards: await count('rewards') };
    db.close();
    return result;
  });
  expect(counts).toEqual({ evidence: 1, rewards: 1 });
});

test('3D does not claim success when an older host acknowledgement has no evidence proof', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: unknown, ...args: unknown[]) {
      const value = message as {
        type?: string;
        ok?: boolean;
        payload?: { accepted?: boolean; evidenceId?: string };
      };
      if (value?.type === 'host.response' && value.ok && value.payload?.accepted === true) {
        const payload = { ...value.payload };
        delete payload.evidenceId;
        return Reflect.apply(original, this, [{ ...value, payload }, ...args]);
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.space-shapes-3d', 'Formas no Espaço 3D');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.value === state.challenge.answer)!,
  );
  await expect(frame.getByRole('status')).toContainText('Registro não confirmado');
  expect((await getGameState(frame)).level).toBe(1);
  expect((await getGameState(frame)).inputReady).toBe(false);
  const counts = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = (name: string) =>
      new Promise<number>((resolve, reject) => {
        const request = db.transaction(name, 'readonly').objectStore(name).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const result = { evidence: await count('evidence'), rewards: await count('rewards') };
    db.close();
    return result;
  });
  expect(counts).toEqual({ evidence: 1, rewards: 0 });
});
