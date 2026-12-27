import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function startPainting(page: Page) {
  await completeOnboarding(page, 'Teste', 6);
  const { frame, iframe } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  const { targets, viewport } = await getGameState(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  const point = (label: string, dx = 0) => {
    const target = targets.find((item) => item.value === label)!;
    return {
      x: box.x + ((target.x! + dx) * box.width) / viewport!.width,
      y: box.y + (target.y! * box.height) / viewport!.height,
    };
  };
  const ink = point('paint-zone', -40);
  await page.touchscreen.tap(ink.x, ink.y);
  const state = () => getGameState(frame);
  await expect.poll(async () => (await state()).paintStrokeCount).toBe(1);
  return { frame, iframe, state, box, point };
}

test('mouse release outside the frame cancels only the unfinished paint stroke', async ({ page }) => {
  const { state, point, box, iframe, frame } = await startPainting(page);
  const start = point('paint-zone');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y, { steps: 4 });
  await expect.poll(async () => (await state()).paintStrokeCount).toBe(2);
  await iframe.evaluate((element: HTMLIFrameElement) => {
    element.contentWindow?.postMessage({ type: 'host.mouseCancel' }, '*');
  });
  await frame.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
  expect((await state()).paintStrokeCount).toBe(2);
  await page.mouse.move(start.x, box.y - 5, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await state()).paintStrokeCount).toBe(1);
  await page.mouse.click(start.x, start.y);
  await expect.poll(async () => (await state()).paintStrokeCount).toBe(2);
});

test('native touch cancellation cannot leave ink, undo, select or save', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touchCancel requires Chromium CDP.');
  const { frame, point, state } = await startPainting(page);
  const cdp = await page.context().newCDPSession(page);
  for (const target of ['paint-zone', 'color-1', 'Desfazer', 'Guardar desenho']) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(target)] });
    if (target === 'paint-zone') {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(target, 35)] });
      await expect.poll(async () => (await state()).paintStrokeCount).toBe(2);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await frame.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    expect.soft((await state()).paintStrokeCount, target).toBe(1);
    await expect
      .soft(frame.getByRole('button', { name: 'Tinta azul' }))
      .toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    expect.soft((await state()).paintSaved, target).not.toBe(true);
  }
  await frame.getByRole('button', { name: 'Galeria' }).press('Enter');
  await expect(frame.getByRole('status')).toContainText('Nenhum desenho guardado.');
});

test('dragging onto a different paint control never activates its action', async ({ page }) => {
  const { frame, state, point } = await startPainting(page);
  for (const [source, destination] of [
    ['color-1', 'Desfazer'],
    ['Galeria', 'color-1'],
    ['color-2', 'Guardar desenho'],
    ['paint-zone', 'Guardar desenho'],
  ]) {
    const start = point(source!);
    const finish = point(destination!);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(finish.x, finish.y, { steps: 4 });
    await page.mouse.up();
    await frame.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    await expect
      .soft(frame.getByRole('button', { name: 'Tinta azul' }))
      .toHaveAttribute('aria-pressed', 'true', { timeout: 500 });
    if (source !== 'paint-zone') expect.soft((await state()).paintStrokeCount).toBe(1);
    expect.soft((await state()).paintSaved).not.toBe(true);
  }
  await frame.getByRole('button', { name: 'Galeria' }).press('Enter');
  await expect(frame.getByRole('status')).toContainText('Nenhum desenho guardado.');
});

test('rotation abandons the open paint stroke and keeps earlier ink', async ({ page }) => {
  const { iframe, state, point, frame } = await startPainting(page);
  const start = point('paint-zone');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 45, start.y, { steps: 4 });
  await expect.poll(async () => (await state()).paintStrokeCount).toBe(2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await state()).viewport?.width).toBeGreaterThan(600);
  await page.mouse.up();
  expect((await state()).viewport?.width).toBe((await iframe.boundingBox())!.width);
  expect((await state()).paintStrokeCount).toBe(1);
  await frame.getByRole('button', { name: 'Guardar' }).press('Enter');
  await expect.poll(async () => (await state()).paintSaved).toBe(true);
  await page.reload();
  await expect(page.frameLocator('iframe').locator('canvas')).toBeVisible();
  const restored = page.frames().find((item) => item !== page.mainFrame())!;
  await expect
    .poll(() => restored.evaluate(() => window.__APRINCAR_GAME_STATE__))
    .toMatchObject({ inputReady: true, paintStrokeCount: 1 });
});
