import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function setup(page: Page) {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  return frame;
}

async function dragFromEmpty(page: Page, frame: Frame, target: { x?: number; y?: number }) {
  const state = await getGameState(frame);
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
      state.targets.every((t) => Math.hypot(point.x - t.x!, point.y - t.y!) > Math.max(t.w!, t.h!) / 2 + 20),
    );
  expect(empty).toBeTruthy();
  const x = (v: number) => canvas.x + (v * canvas.width) / state.viewport!.width;
  const y = (v: number) => canvas.y + (v * canvas.height) / state.viewport!.height;
  await page.mouse.move(x(empty!.x), y(empty!.y));
  await page.mouse.down();
  await page.mouse.move(x(target.x!), y(target.y!), { steps: 8 });
  await page.mouse.up();
  return { x: x(target.x!), y: y(target.y!) };
}

test('dragging onto an animal does not mark it as counted', async ({ page }) => {
  const frame = await setup(page);
  const initial = await getGameState(frame);
  const animal = initial.targets.find((target) => target.kind === 'animal')!;
  const endpoint = await dragFromEmpty(page, frame, animal);
  await page.waitForTimeout(300);
  expect(((await getGameState(frame)) as any).tappedAnimals).toBe(0);
  await expect(frame.getByRole('button', { name: 'Contar bicho', exact: true }).first()).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.mouse.click(endpoint.x, endpoint.y, { button: 'right' });
  expect(((await getGameState(frame)) as any).tappedAnimals).toBe(0);
  await page.mouse.click(endpoint.x, endpoint.y);
  await expect.poll(async () => ((await getGameState(frame)) as any).tappedAnimals).toBe(1);
});

test('dragging onto a numerical answer does not create an attempt', async ({ page }) => {
  const frame = await setup(page);
  const initial = await getGameState(frame);
  const wrong = initial.targets.find(
    (target) => target.kind === 'choice' && target.value !== initial.challenge.answer,
  )!;
  const endpoint = await dragFromEmpty(page, frame, wrong);
  await page.waitForTimeout(300);
  expect((await getGameState(frame)).attempts).toBe(initial.attempts);
  await page.mouse.click(endpoint.x, endpoint.y, { button: 'right' });
  expect((await getGameState(frame)).attempts).toBe(initial.attempts);
  await page.mouse.click(endpoint.x, endpoint.y);
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(1);
});

test('a deliberate touch still counts one animal', async ({ page }) => {
  const frame = await setup(page);
  const state = await getGameState(frame);
  const animal = state.targets.find((target) => target.kind === 'animal')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    canvas.x + (animal.x! * canvas.width) / state.viewport!.width,
    canvas.y + (animal.y! * canvas.height) / state.viewport!.height,
  );
  await expect.poll(async () => ((await getGameState(frame)) as any).tappedAnimals).toBe(1);
});

test('canceled touch and a touch dragged onto an animal remain neutral', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touchCancel requires Chromium.');
  const frame = await setup(page);
  const state = await getGameState(frame);
  const animal = state.targets.find((target) => target.kind === 'animal')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const end = {
    x: canvas.x + (animal.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (animal.y! * canvas.height) / state.viewport!.height,
  };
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
      state.targets.every((t) => Math.hypot(p.x - t.x!, p.y - t.y!) > Math.max(t.w!, t.h!) / 2 + 20),
    );
  expect(empty).toBeTruthy();
  const start = {
    x: canvas.x + (empty!.x * canvas.width) / state.viewport!.width,
    y: canvas.y + (empty!.y * canvas.height) / state.viewport!.height,
  };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [end] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForTimeout(300);
  expect(((await getGameState(frame)) as any).tappedAnimals).toBe(0);
  await page.touchscreen.tap(end.x, end.y);
  await expect.poll(async () => ((await getGameState(frame)) as any).tappedAnimals).toBe(1);
  await cdp.detach();
});
