import { test, expect } from '@playwright/test';
import {
  completeOnboarding,
  openGame,
  getGameState,
  clickCanvasTarget,
  drawCanvasStrokeInTarget,
  waitForGameInput,
} from './helpers';

test.use({ hasTouch: true });

for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
])
  test(`conflicting edit can be saved as a copy at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
    await waitForGameInput(frame);
    const draw = async (y: number) => {
      const state = await getGameState(frame);
      await drawCanvasStrokeInTarget(
        page,
        frame,
        state.targets.find((item) => item.value === 'paint-zone')!,
        [
          { x: 0.2, y },
          { x: 0.7, y },
        ],
      );
    };
    const save = async () => {
      const state = await getGameState(frame);
      await clickCanvasTarget(
        page,
        frame,
        state.targets.find((item) => item.value === 'Guardar desenho')!,
      );
    };
    await draw(0.2);
    await save();
    await expect.poll(async () => (await getGameState(frame)).paintSaved).toBe(true);
    const originalId = (await getGameState(frame)).paintId as string;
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
        const saved = (await db.gameState.get(`${profile.id}:${gameId}:paint:${id}`)).value;
        await service.handle(
          {
            type: 'storage.paintCommit',
            requestId: 'conflict-other-session',
            payload: {
              action: 'save',
              id,
              existing: true,
              expectedRevision: saved.revision,
              value: { ...saved, syntheticOtherSession: true },
            },
          },
          manifest,
        );
      },
      { root: process.cwd(), id: originalId },
    );
    await draw(0.4);
    await save();
    const copy = frame.getByRole('button', { name: 'Salvar cópia', exact: true });
    await expect(copy).toBeVisible();
    await expect(copy).toBeFocused();
    if (viewport.width === 390) {
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(copy).toBeVisible();
      await expect(frame.locator('.aprincar-game-feedback')).toContainText('Desenho mudou em outro acesso.');
      await expect.poll(async () => (await getGameState(frame)).paintStrokeCount).toBe(2);
      await page.setViewportSize(viewport);
      // The board is rebuilt after turning. Until then the button is still the old one.
      await expect
        .poll(async () => (await getGameState(frame)).viewport)
        .toMatchObject({ width: viewport.width, portrait: true });
      await expect(copy).toBeVisible();
      await copy.focus();
    }
    const box = await copy.boundingBox();
    expect(box && box.width >= 44 && box.height >= 44).toBe(true);
    const feedbackBox = await frame.locator('.aprincar-game-feedback').boundingBox();
    await page.screenshot({ path: testInfo.outputPath('conflict.png'), fullPage: true });
    expect(
      box && feedbackBox && box.y + box.height <= feedbackBox.y + 1,
      JSON.stringify({ box, feedbackBox }),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (viewport.width === 390 && box) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else {
      await copy.focus();
      await frame.page().keyboard.press('Enter');
    }
    await expect.poll(async () => (await getGameState(frame)).paintId).not.toBe(originalId);
    const state = await getGameState(frame);
    expect(state.paintCount).toBe(2);
    const saved = await page.evaluate(
      async ({ root, id }) => {
        const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
        const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
        const [profile] = await db.profiles.toArray();
        const prefix = `${profile.id}:aprincar.paint-free:`;
        const original = (await db.gameState.get(`${prefix}paint:${id}`)).value;
        const ids = (await db.gameState.get(`${prefix}paint:index`)).value.ids;
        const copied = (await db.gameState.get(`${prefix}paint:${ids.find((item: string) => item !== id)}`))
          .value;
        return { original, copied, ids };
      },
      { root: process.cwd(), id: originalId },
    );
    expect(saved.original.syntheticOtherSession).toBe(true);
    expect(saved.copied.strokes).toHaveLength(2);
    expect(saved.ids).toHaveLength(2);
    await page.screenshot({ path: testInfo.outputPath('copy-confirmed.png'), fullPage: true });
  });

test('an uncertain storage acknowledgement does not offer a duplicate copy', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  await drawCanvasStrokeInTarget(
    page,
    frame,
    state.targets.find((item) => item.value === 'paint-zone')!,
    [
      { x: 0.2, y: 0.3 },
      { x: 0.7, y: 0.3 },
    ],
  );
  await frame.evaluate(() => {
    (window as any).aprincar.storage.paintCommit = async () => {
      throw new Error('Game host request timed out');
    };
  });
  const ready = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    ready.targets.find((item) => item.value === 'Guardar desenho')!,
  );
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Registro não confirmado');
  await expect(frame.getByRole('button', { name: 'Salvar cópia', exact: true })).toHaveCount(0);
  const final = await getGameState(frame);
  expect(final.inputReady).toBe(false);
  expect(final.paintStrokeCount).toBe(1);
  expect(final.paintSaved).not.toBe(true);
});
