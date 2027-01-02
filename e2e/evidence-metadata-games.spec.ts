import { expect, test } from '@playwright/test';
import {
  clickCanvasTarget,
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  strokeSteps,
} from './helpers';

for (const [id, title] of [
  ['aprincar.prewriting-trails', 'Caminhos da Escrita'],
  ['aprincar.print-letters', 'Letras de Forma'],
  ['aprincar.cursive-letters', 'Oficina de Cursiva'],
] as const) {
  test(`${title} stores the guided trace summary without raw points`, async ({ page }) => {
    await completeOnboarding(page, 'Teste', 6);
    if (id === 'aprincar.cursive-letters') await allowCursivePractice(page);
    const { frame } = await openGame(page, id, title);
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const paths = await frame.evaluate(
      () => (window.__APRINCAR_GAME_STATE__ as any).guidePoints as Array<Array<{ x: number; y: number }>>,
    );
    const bounds = (await frame.locator('canvas').boundingBox())!;
    const map = (p: { x: number; y: number }) => ({
      x: bounds.x + (p.x * bounds.width) / state.viewport!.width,
      y: bounds.y + (p.y * bounds.height) / state.viewport!.height,
    });
    for (const path of paths) {
      const first = map(path[0]!);
      let last = first;
      await page.mouse.move(first.x, first.y);
      await page.mouse.down();
      for (const point of path.slice(1)) {
        const next = map(point);
        await page.mouse.move(next.x, next.y, { steps: strokeSteps(last, next) });
        last = next;
      }
      await page.mouse.up();
    }
    const check = (await getGameState(frame)).targets.find(
      (target) => target.kind === 'action' && target.value === 'Conferir',
    );
    expect(check).toBeTruthy();
    await clickCanvasTarget(page, frame, check!);
    await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
    const events = await page.evaluate(
      () =>
        new Promise<any[]>((resolve, reject) => {
          const request = indexedDB.open('aprincar');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const all = db.transaction('evidence').objectStore('evidence').getAll();
            all.onerror = () => {
              db.close();
              reject(all.error);
            };
            all.onsuccess = () => {
              db.close();
              resolve(all.result);
            };
          };
        }),
    );
    const event = events.find(
      (item: any) =>
        item.gameId === id && item.result === (id === 'aprincar.prewriting-trails' ? 'observed' : 'success'),
    );
    expect(event.metadata).toEqual(
      expect.objectContaining({ traceKey: expect.any(String), coverage: expect.any(Number) }),
    );
    expect(JSON.stringify(event.metadata)).not.toMatch(/strokes|points|sourceX/i);
  });
}

test('guided painting stores only the reviewed outcome counters', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  const requirements = await frame.evaluate(
    () => (window.__APRINCAR_GAME_STATE__ as any).regionRequirements as Array<{ color: string; id: string }>,
  );
  for (const item of requirements) {
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'palette-choice' && target.value === item.color)!,
    );
    state = await getGameState(frame);
    await clickCanvasTarget(
      page,
      frame,
      state.targets.find((target) => target.kind === 'paint-region' && target.value === item.id)!,
    );
    state = await getGameState(frame);
  }
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir pintura')!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  const events = await page.evaluate(
    () =>
      new Promise<any[]>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction('evidence').objectStore('evidence').getAll();
          all.onerror = () => {
            db.close();
            reject(all.error);
          };
          all.onsuccess = () => {
            db.close();
            resolve(all.result);
          };
        };
      }),
  );
  const event = events.find(
    (item: any) => item.gameId === 'aprincar.guided-painting' && item.result === 'success',
  );
  expect(event.metadata).toEqual(
    expect.objectContaining({ correctRegions: 3, totalRegions: 3, paintedRegions: 3 }),
  );
});
