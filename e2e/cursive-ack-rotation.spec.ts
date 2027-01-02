import { expect, test } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  strokeSteps,
} from './helpers';

test('pending evidence survives rotation without duplicate writes or lost focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const original = MessagePort.prototype.postMessage;
    let held = false;
    MessagePort.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      const response = message as { type?: string; ok?: boolean; payload?: { accepted?: boolean } };
      if (!held && response?.type === 'host.response' && response.ok && response.payload?.accepted === true) {
        held = true;
        (window as any).__releaseCursiveAck = () => Reflect.apply(original, this, [message, ...args]);
        return;
      }
      return Reflect.apply(original, this, [message, ...args]);
    } as typeof original;
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const path = await frame.evaluate(
    () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
  );
  let box = (await frame.locator('canvas').boundingBox())!;
  const screen = (p: { x: number; y: number }) => ({
    x: box.x + (p.x * box.width) / state.viewport!.width,
    y: box.y + (p.y * box.height) / state.viewport!.height,
  });
  const a = screen(path[0]!);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  let last = a;
  for (const point of path.slice(1)) {
    const next = screen(point);
    await page.mouse.move(next.x, next.y, { steps: strokeSteps(last, next) });
    last = next;
  }
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  const check = state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
  await page.mouse.click(
    box.x + (check.x! * box.width) / state.viewport!.width,
    box.y + (check.y! * box.height) / state.viewport!.height,
  );
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__releaseCursiveAck))).toBe(true);
  const exit = page.getByRole('button', { name: 'Sair do jogo' });
  await exit.focus();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  const rotated = await getGameState(frame);
  expect(rotated.challenge).toEqual(state.challenge);
  expect(rotated.strokeCount).toBe(1);
  expect(rotated.inputReady).toBe(false);
  await expect(exit).toBeFocused();
  const action = rotated.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
  box = (await frame.locator('canvas').boundingBox())!;
  await page.mouse.click(
    box.x + (action.x! * box.width) / rotated.viewport!.width,
    box.y + (action.y! * box.height) / rotated.viewport!.height,
  );
  expect((await getGameState(frame)).inputReady).toBe(false);
  await page.evaluate(() => (window as any).__releaseCursiveAck());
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
    const [evidence, rewards, progress] = await Promise.all(['evidence', 'rewards', 'gameState'].map(read));
    db.close();
    return {
      evidence: evidence.filter((row) => row.gameId === 'aprincar.cursive-letters').length,
      rewards: rewards.length,
      levels: progress
        .filter((row) => row.extensionId === 'aprincar.cursive-letters' && row.key === 'round-progress:v1')
        .map((row) => row.value.nextLevel),
    };
  });
  expect(counts).toEqual({ evidence: 1, rewards: 1, levels: [2] });
  expect(errors).toEqual([]);
});
