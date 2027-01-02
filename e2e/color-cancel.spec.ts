import { test, expect } from '@playwright/test';
import { completeOnboarding, dragCanvasTarget, getGameState, openGame } from './helpers';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`dropping outside a target is neutral at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    const initial = await getGameState(frame);
    await page.screenshot({ path: testInfo.outputPath('before.png') });
    const source = initial.targets.find((target) => target.kind === 'drag-source');
    expect(source).toBeTruthy();
    await dragCanvasTarget(page, frame, source!, { value: 'outside', x: 20, y: source!.y! + 10 });
    await expect(frame.getByText('Peça devolvida. Escolha uma cor para continuar.')).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: testInfo.outputPath('after.png') });
    const state = await getGameState(frame);
    expect(state.attempts).toBe(0);
    expect(state.lastResult).not.toBe('failure');
    const evidenceCount = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return await new Promise<number>((resolve, reject) => {
        const request = db.transaction('evidence').objectStore('evidence').count();
        request.onsuccess = () => {
          db.close();
          resolve(request.result);
        };
        request.onerror = () => {
          db.close();
          reject(request.error);
        };
      });
    });
    expect(evidenceCount).toBe(0);
    const correct = initial.targets.find(
      (target) => target.kind === 'drop-zone' && target.value === initial.challenge.answer,
    );
    expect(correct).toBeTruthy();
    await dragCanvasTarget(page, frame, source!, correct!);
    await expect
      .poll(async () => (await getGameState(frame)).level, { timeout: 10000 })
      .toBeGreaterThan(initial.level);
  });
}
