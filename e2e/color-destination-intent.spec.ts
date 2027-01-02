import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('a destination ignores a drag that started elsewhere after piece selection', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const piece = frame.getByRole('button', { name: 'Selecionar peça', exact: true });
  await piece.focus();
  await page.keyboard.press('Enter');
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  const wrong = state.targets.find(
    (target) => target.kind === 'drop-zone' && target.value !== state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const candidates = [
    [0.04, 0.2],
    [0.96, 0.2],
    [0.04, 0.8],
    [0.96, 0.8],
    [0.5, 0.5],
  ];
  const empty = candidates
    .map(([x, y]) => ({ x: x! * state.viewport!.width, y: y! * state.viewport!.height }))
    .find((point) =>
      state.targets.every(
        (target) =>
          Math.hypot(point.x - target.x!, point.y - target.y!) > Math.max(target.w!, target.h!) / 2 + 20,
      ),
    );
  expect(empty).toBeTruthy();
  const screen = (point: { x: number; y: number }) => ({
    x: canvas.x + (point.x * canvas.width) / state.viewport!.width,
    y: canvas.y + (point.y * canvas.height) / state.viewport!.height,
  });
  const start = screen(empty!);
  const end = screen({ x: wrong.x!, y: wrong.y! });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(end.x, end.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y, { steps: 8 });
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.mouse.click(end.x, end.y, { button: 'right' });
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(end.x, end.y);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
});

test('a deliberate drag also works in the shapes alternative', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  await expect.poll(async () => (await getGameState(frame)).variant).toBe('symbols');
  const state = await getGameState(frame);
  const source = state.targets.find((target) => target.kind === 'drag-source')!;
  const correct = state.targets.find(
    (target) => target.kind === 'drop-zone' && target.value === state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = (target: typeof source) => ({
    x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
  });
  const start = point(source),
    end = point(correct);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
});

test('a deliberate drag from piece to matching destination advances', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const source = state.targets.find((target) => target.kind === 'drag-source')!;
  const correct = state.targets.find(
    (target) => target.kind === 'drop-zone' && target.value === state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const screen = (target: typeof source) => ({
    x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
  });
  const start = screen(source),
    end = screen(correct);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
});

test('touch dragging from outside the destination remains neutral', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch drag is only available in Chromium.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const source = state.targets.find((target) => target.kind === 'drag-source')!;
  const wrong = state.targets.find(
    (target) => target.kind === 'drop-zone' && target.value !== state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = (target: { x?: number; y?: number }) => ({
    x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
  });
  const piece = frame.getByRole('button', { name: 'Selecionar peça', exact: true });
  const sourcePoint = point(source);
  await page.touchscreen.tap(sourcePoint.x, sourcePoint.y);
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  const candidates = [
    [0.04, 0.2],
    [0.96, 0.2],
    [0.04, 0.8],
    [0.96, 0.8],
    [0.5, 0.5],
  ];
  const empty = candidates
    .map(([x, y]) => ({ x: x! * state.viewport!.width, y: y! * state.viewport!.height }))
    .find((p) =>
      state.targets.every(
        (target) => Math.hypot(p.x - target.x!, p.y - target.y!) > Math.max(target.w!, target.h!) / 2 + 20,
      ),
    );
  expect(empty).toBeTruthy();
  const cdp = await page.context().newCDPSession(page);
  const start = point(empty!),
    end = point(wrong);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  await page.touchscreen.tap(end.x, end.y);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  await cdp.detach();
});
