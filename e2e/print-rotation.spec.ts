import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('a completed letter stroke survives viewport rotation', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await completeOnboarding(page, 'Teste');
  const { frame, iframe } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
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
    await page.screenshot({ path: info.outputPath(`print-${size.width}.png`) });
  }
  expect(errors).toEqual([]);
});

test('rotation cancels only the active stroke and a later trace can still be assessed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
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
  const check = state.targets.find((target) => target.kind === 'action' && target.value === 'Conferir')!;
  const traceAndCheck = async (strokes: number) => {
    await page.mouse.move(toPage(guide[0]!).x, toPage(guide[0]!).y);
    await page.mouse.down();
    for (const point of guide.slice(1)) await page.mouse.move(toPage(point).x, toPage(point).y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(strokes);
    await page.mouse.click(
      canvas.x + (check.x! * canvas.width) / state.viewport!.width,
      canvas.y + (check.y! * canvas.height) / state.viewport!.height,
    );
  };
  // The line kept from before the rotation crosses the I: on the board, this is another letter.
  await traceAndCheck(2);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Siga só as linhas da letra.');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  // What was refused does not count against the right letter.
  await traceAndCheck(3);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
  expect(errors).toEqual([]);
});

test('the two halves of a letter traced across rotation are assessed together', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const traceHalf = async (first: boolean) => {
    const state = await getGameState(frame);
    const points = await frame.evaluate(
      () => (window as any).__APRINCAR_GAME_STATE__.guidePoints[0] as { x: number; y: number }[],
    );
    const start = points[0]!;
    const end = points[points.length - 1]!;
    const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const screen = (point: { x: number; y: number }) => ({
      x: canvas.x + (point.x * canvas.width) / state.viewport!.width,
      y: canvas.y + (point.y * canvas.height) / state.viewport!.height,
    });
    const from = screen(first ? start : middle);
    const to = screen(first ? middle : end);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  };
  await traceHalf(true);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await traceHalf(false);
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
