import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true });

test('dragging onto an option does not count as a deliberate letter selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.letter-hunt', 'Caça às Letras');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const wrong = initial.targets.find(
    (target) => target.kind === 'choice' && target.value !== initial.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const scaleX = canvas.width / initial.viewport!.width;
  const scaleY = canvas.height / initial.viewport!.height;
  const candidates = [
    [0.04, 0.2],
    [0.96, 0.2],
    [0.04, 0.8],
    [0.96, 0.8],
    [0.5, 0.5],
  ];
  const empty = candidates
    .map(([x, y]) => ({ x: x! * initial.viewport!.width, y: y! * initial.viewport!.height }))
    .find((point) =>
      initial.targets.every(
        (target) =>
          Math.hypot(point.x - target.x!, point.y - target.y!) > Math.max(target.w!, target.h!) / 2 + 20,
      ),
    );
  expect(empty).toBeTruthy();
  const start = { x: canvas.x + empty!.x * scaleX, y: canvas.y + empty!.y * scaleY };
  const end = { x: canvas.x + wrong.x! * scaleX, y: canvas.y + wrong.y! * scaleY };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const after = await getGameState(frame);
  expect(after.attempts).toBe(initial.attempts);
  expect(after.lastResult).toBe(initial.lastResult);
  const other = initial.targets.find((target) => target.kind === 'choice' && target.value !== wrong.value)!;
  const otherPoint = { x: canvas.x + other.x! * scaleX, y: canvas.y + other.y! * scaleY };
  await page.mouse.move(otherPoint.x, otherPoint.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.mouse.move(end.x, end.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y, { steps: 8 });
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.mouse.click(end.x, end.y, { button: 'right' });
  await page.waitForTimeout(500);
  expect((await getGameState(frame)).attempts).toBe(initial.attempts);
  const count = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const rows = await new Promise<any[]>((resolve, reject) => {
      const r = db.transaction('evidence').objectStore('evidence').getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return rows.filter((row) => row.gameId === 'aprincar.letter-hunt').length;
  });
  expect(count).toBe(0);
  await page.mouse.click(end.x, end.y);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
});

test('a deliberate touch still selects a letter', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.letter-hunt', 'Caça às Letras');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const wrong = state.targets.find(
    (target) => target.kind === 'choice' && target.value !== state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    canvas.x + (wrong.x! * canvas.width) / state.viewport!.width,
    canvas.y + (wrong.y! * canvas.height) / state.viewport!.height,
  );
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  expect((await getGameState(frame)).attempts).toBe(1);
});

test('a canceled or misplaced touch remains neutral', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP dispatches touchCancel only in Chromium.');
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.letter-hunt', 'Caça às Letras');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const wrong = state.targets.find(
    (target) => target.kind === 'choice' && target.value !== state.challenge.answer,
  )!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const point = {
    x: canvas.x + (wrong.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (wrong.y! * canvas.height) / state.viewport!.height,
  };
  const cdp = await page.context().newCDPSession(page);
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
  const start = {
    x: canvas.x + (empty!.x * canvas.width) / state.viewport!.width,
    y: canvas.y + (empty!.y * canvas.height) / state.viewport!.height,
  };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForTimeout(500);
  expect((await getGameState(frame)).attempts).toBe(state.attempts);
  await page.touchscreen.tap(point.x, point.y);
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
  await cdp.detach();
});
