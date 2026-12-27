import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  clickCanvasTarget,
  drawCanvasStrokeInTarget,
  waitForGameInput,
} from './helpers';

test('opening gallery sees a drawing saved by another session without discarding the current draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  await drawCanvasStrokeInTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'paint-zone')!,
    [
      { x: 0.2, y: 0.2 },
      { x: 0.7, y: 0.2 },
    ],
  );
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Guardar desenho')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
  state = await getGameState(frame);
  await drawCanvasStrokeInTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'paint-zone')!,
    [
      { x: 0.2, y: 0.4 },
      { x: 0.7, y: 0.4 },
    ],
  );
  const original = await getGameState(frame);
  await page.evaluate(
    async ({ root }) => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
      const { createGameServices } = await load('/src/game-services.ts');
      const [profile] = await db.profiles.toArray();
      const gameId = 'aprincar.paint-free';
      const manifest = {
        id: gameId,
        version: '1.1.44',
        permissions: ['storage'],
        contributes: { skills: [] },
      };
      const service = createGameServices(profile.id, gameId, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      await service.handle(
        {
          type: 'storage.paintCommit',
          requestId: 'other-gallery-save',
          payload: {
            action: 'save',
            id: '00000000-0000-4000-8000-000000000066',
            existing: false,
            expectedRevision: null,
            value: { version: 3, strokes: [] },
          },
        },
        manifest,
      );
    },
    { root: process.cwd() },
  );
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Galeria')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintCount).toBe(2);
  state = await getGameState(frame);
  expect(state.paintId).toBe(original.paintId);
  expect(state.paintStrokeCount).toBe(2);
  expect(state.paintSaved).toBe(false);
  // A deletion in another session must remain a conflict after the next refresh.
  await page.evaluate(
    async ({ root, id }) => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
      const { createGameServices } = await load('/src/game-services.ts');
      const [profile] = await db.profiles.toArray();
      const gameId = 'aprincar.paint-free';
      const manifest = {
        id: gameId,
        version: '1.1.44',
        permissions: ['storage'],
        contributes: { skills: [] },
      };
      const service = createGameServices(profile.id, gameId, 'official');
      await service.handle({ type: 'session.start' }, manifest);
      const revision = (await db.gameState.get(`${profile.id}:${gameId}:paint:${id}`)).value.revision;
      await service.handle(
        {
          type: 'storage.paintCommit',
          requestId: 'other-gallery-delete',
          payload: { action: 'delete', id, expectedRevision: revision },
        },
        manifest,
      );
    },
    { root: process.cwd(), id: original.paintId },
  );
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Voltar')!,
  );
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Galeria')!,
  );
  await expect.poll(async () => (await getGameState(frame)).paintCount).toBe(1);
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Voltar')!,
  );
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Guardar desenho')!,
  );
  await expect(frame.getByRole('button', { name: 'Salvar cópia', exact: true })).toBeVisible();
  expect((await getGameState(frame)).paintStrokeCount).toBe(2);
});

test('an interrupted gallery operation leaves the current draft untouched', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  await drawCanvasStrokeInTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'paint-zone')!,
    [
      { x: 0.2, y: 0.2 },
      { x: 0.7, y: 0.2 },
    ],
  );
  await frame.evaluate(() => {
    const storage = (window as any).aprincar.storage;
    const get = storage.get.bind(storage);
    storage.get = (key: string) =>
      key === 'paint:index' ? Promise.resolve({ version: 1, ids: [], pendingSave: 'interrupted' }) : get(key);
  });
  state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'Galeria')!,
  );
  await expect(frame.locator('.aprincar-game-feedback')).toContainText(
    'Galeria indisponível. Tente de novo.',
  );
  state = await getGameState(frame);
  expect(state.paintStrokeCount).toBe(1);
  expect(state.paintSaved).toBe(false);
  expect(state.inputReady).toBe(true);
  await expect(frame.getByRole('button', { name: 'Guardar', exact: true })).toBeVisible();
});

for (const viewport of [
  { width: 320, height: 720 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`gallery refresh error remains usable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
    await waitForGameInput(frame);
    const initial = await getGameState(frame);
    await drawCanvasStrokeInTarget(
      page,
      frame,
      initial.targets.find((item) => item.value === 'paint-zone')!,
      [
        { x: 0.2, y: 0.2 },
        { x: 0.7, y: 0.2 },
      ],
    );
    await frame.evaluate(() => {
      const storage = (window as any).aprincar.storage;
      const get = storage.get.bind(storage);
      storage.get = (key: string) =>
        key === 'paint:index' ? Promise.reject(new Error('test read failure')) : get(key);
    });
    const gallery = frame.getByRole('button', { name: 'Galeria', exact: true });
    await gallery.focus();
    await expect(gallery).toBeFocused();
    await page.keyboard.press('Enter');
    const feedback = frame.locator('.aprincar-game-feedback');
    await expect(feedback).toContainText('Galeria indisponível. Tente de novo.');
    await expect(gallery).toBeFocused();
    expect((await getGameState(frame)).paintStrokeCount).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('gallery-error.png'), fullPage: true });
    const feedbackBox = await feedback.boundingBox();
    for (const label of ['Desfazer', 'Novo', 'Galeria', 'Guardar']) {
      const box = await frame.getByRole('button', { name: label, exact: true }).boundingBox();
      expect(
        box &&
          feedbackBox &&
          (box.y + box.height <= feedbackBox.y + 1 || feedbackBox.y + feedbackBox.height <= box.y + 1),
        label,
      ).toBe(true);
    }
  });
}
