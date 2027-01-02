import { test, expect, type Page } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 } });

async function openPainting(page: Page) {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  const { targets, viewport } = await getGameState(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  const point = (value: string, dx = 0, dy = 0) => {
    const target = targets.find((t) => t.value === value)!;
    return {
      x: box.x + ((target.x! + dx) * box.width) / viewport!.width,
      y: box.y + ((target.y! + dy) * box.height) / viewport!.height,
    };
  };
  const tap = async (value: string, dx = 0, dy = 0) => {
    const { x, y } = point(value, dx, dy);
    await page.touchscreen.tap(x, y);
  };
  return { frame, targets, point, tap };
}

test('painting accepts taps inside all four swatch edges but ignores the gap', async ({ page }) => {
  const { frame, targets, tap } = await openPainting(page);
  const swatch = targets.find((t) => t.value === 'verde')!;
  const selected = frame.getByRole('button', { name: 'Tinta verde' });
  const x = swatch.w! / 2;
  const y = swatch.h! / 2;
  expect(Math.min(x, y)).toBeGreaterThanOrEqual(26);
  for (const [dx, dy] of [
    [1 - x, 0],
    [x - 1, 0],
    [0, 1 - y],
    [0, y - 1],
  ] as const) {
    await tap('azul');
    await expect(selected).toHaveAttribute('aria-pressed', 'false');
    await tap('verde', dx, dy);
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
  }
  await tap('azul');
  await tap('verde', x + 2, 0);
  await expect(selected).toHaveAttribute('aria-pressed', 'false');
});

test('canceled touches never select, paint or submit an attempt', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Native touchCancel requires Chromium CDP.');
  const { frame, point, tap } = await openPainting(page);
  const cdp = await page.context().newCDPSession(page);
  await tap('verde');
  await expect(frame.getByRole('button', { name: 'Tinta verde' })).toHaveAttribute('aria-pressed', 'true');
  const before = await getGameState(frame);
  for (const target of ['amarelo', 'jardim', 'Conferir pintura']) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(target)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await frame.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect.soft(await getGameState(frame), target).toEqual(before);
  }
  await tap('jardim');
  await expect(frame.getByRole('button', { name: /Região jardim.*pintada de verde/ })).toBeAttached();
});

test('a release over another painting control never submits, paints or changes ink', async ({
  page,
  browserName,
}) => {
  const { frame, point, tap } = await openPainting(page);
  const check = point('Conferir pintura');
  const garden = point('jardim');
  const yellow = point('amarelo');
  const green = point('verde');
  const gap = { x: (green.x + point('coral').x) / 2, y: green.y };
  const before = await getGameState(frame);
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
  for (const mode of cdp ? ['touch', 'mouse'] : ['mouse']) {
    for (const [from, to] of [
      [garden, check],
      [check, gap],
      [gap, check],
      [yellow, garden],
      [garden, yellow],
    ] as const) {
      if (mode === 'touch' && cdp) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 4 });
        await page.mouse.up();
      }
      await frame.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
      expect(await getGameState(frame), mode).toEqual(before);
    }
  }
  await tap('Conferir pintura');
  await expect.poll(() => getGameState(frame)).toMatchObject({ attempts: 1, lastResult: 'failure' });
});
