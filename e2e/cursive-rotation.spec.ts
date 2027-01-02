import { expect, test } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  drawCanvasStroke,
  strokeRoute,
} from './helpers';

test('a completed cursive stroke survives viewport rotation', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame, iframe } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const zone = state.targets.find((t) => t.kind === 'draw-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = (x: number) => ({
    x: canvas.x + ((zone.x! + x * zone.w!) * canvas.width) / state.viewport!.width,
    y: canvas.y + (zone.y! * canvas.height) / state.viewport!.height,
  });
  await page.mouse.move(point(-0.3).x, point(-0.3).y);
  await page.mouse.down();
  await page.mouse.move(point(0).x, point(0).y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  const exit = page.getByRole('button', { name: 'Sair do jogo' });
  await exit.focus();
  for (const size of [
    { width: 568, height: 320 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
    { width: 320, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () =>
        Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
      )
      .toBeLessThan(2);
    expect((await getGameState(frame)).strokeCount).toBe(1);
    expect((await getGameState(frame)).challenge).toEqual(state.challenge);
    const current = await getGameState(frame);
    const zone = current.targets.find((target) => target.kind === 'draw-zone')!;
    expect(zone.h!).toBeGreaterThanOrEqual(96);
    for (const action of current.targets.filter((target) => target.kind === 'action')) {
      expect(
        Math.abs(zone.x! - action.x!) >= (zone.w! + action.w!) / 2 ||
          Math.abs(zone.y! - action.y!) >= (zone.h! + action.h!) / 2,
      ).toBe(true);
    }
    await expect(exit).toBeFocused();
    await frame.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await page.screenshot({ path: info.outputPath(`cursive-${size.width}.png`) });
  }
  expect(errors).toEqual([]);
});

test('rotation cancels only the active stroke and a later trace can still be assessed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  const position = async (x: number, y: number) => {
    const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    return {
      x: canvas.x + ((zone.x! + x * zone.w!) * canvas.width) / state.viewport!.width,
      y: canvas.y + ((zone.y! + y * zone.h!) * canvas.height) / state.viewport!.height,
    };
  };
  const start = await position(-0.2, 0);
  const end = await position(0.2, 0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await page.mouse.up();
  state = await getGameState(frame);
  expect(state.strokeCount).toBe(1);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Continue o desenho.');
  const guide = await frame.evaluate(
    () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
  );
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const toPage = (point: { x: number; y: number }) => ({
    x: canvas.x + (point.x * canvas.width) / state.viewport!.width,
    y: canvas.y + (point.y * canvas.height) / state.viewport!.height,
  });
  await page.mouse.move(toPage(guide[0]!).x, toPage(guide[0]!).y);
  await page.mouse.down();
  for (const next of strokeRoute(guide.map(toPage)).slice(1)) await page.mouse.move(next.x, next.y);
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(2);
  const check = state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!;
  await page.mouse.click(
    canvas.x + (check.x! * canvas.width) / state.viewport!.width,
    canvas.y + (check.y! * canvas.height) / state.viewport!.height,
  );
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
  expect(errors).toEqual([]);
});

test('both portions of a cursive path remain valid across rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  const drawPart = async (first: boolean) => {
    const state = await getGameState(frame);
    const guide = await frame.evaluate(
      () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
    );
    const split = Math.floor(guide.length / 2);
    const points = first ? guide.slice(0, split + 1) : guide.slice(split);
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const screen = (point: { x: number; y: number }) => ({
      x: canvas.x + (point.x * canvas.width) / state.viewport!.width,
      y: canvas.y + (point.y * canvas.height) / state.viewport!.height,
    });
    const initial = screen(points[0]!);
    await page.mouse.move(initial.x, initial.y);
    await page.mouse.down();
    for (const next of strokeRoute(points.map(screen)).slice(1)) await page.mouse.move(next.x, next.y);
    await page.mouse.up();
  };
  await drawPart(true);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await drawPart(false);
  const state = await getGameState(frame);
  expect(state.strokeCount).toBe(2);
  const check = state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  await page.mouse.click(
    canvas.x + (check.x! * canvas.width) / state.viewport!.width,
    canvas.y + (check.y! * canvas.height) / state.viewport!.height,
  );
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
});

test('a circle near the guide is not accepted as the letter', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  const guide = await frame.evaluate(
    () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
  );
  const [left, right] = [Math.min(...guide.map((p) => p.x)), Math.max(...guide.map((p) => p.x))];
  const [top, bottom] = [Math.min(...guide.map((p) => p.y)), Math.max(...guide.map((p) => p.y))];
  await drawCanvasStroke(
    page,
    frame,
    Array.from({ length: 41 }, (_, i) => ({
      x: (left + right) / 2 + ((right - left) / 2) * Math.cos((i * Math.PI) / 20),
      y: (top + bottom) / 2 + ((bottom - top) / 2) * Math.sin((i * Math.PI) / 20),
    })),
  );
  await frame.getByRole('button', { name: 'Conferir' }).press('Enter');
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Siga a linha da bolinha até o fim.');
  expect((await getGameState(frame)).level).toBe(1);
});
