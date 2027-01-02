import { test, expect } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput, getGameState } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 } });

test('touch places a block and removes it; drag places another block', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The emulated touch drag uses Chromium CDP.');
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.block-tower', 'Torre de Blocos');
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const source = state.targets.filter((t) => t.kind === 'drag-source');
  const zone = state.targets.find((t) => t.kind === 'stack-zone')!;
  const remove = state.targets.find((t) => t.value === 'Remover' && t.kind === 'action')!;
  const canvas = await frame.locator('canvas').boundingBox();
  expect(canvas).toBeTruthy();
  const tap = async (target: typeof zone) =>
    page.touchscreen.tap(
      canvas!.x + (target.x! * canvas!.width) / state.viewport!.width,
      canvas!.y + (target.y! * canvas!.height) / state.viewport!.height,
    );
  await tap(source[0]!);
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
  await tap(remove);
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
  const point = (target: typeof zone) => ({
    x: canvas!.x + (target.x! * canvas!.width) / state.viewport!.width,
    y: canvas!.y + (target.y! * canvas!.height) / state.viewport!.height,
  });
  const start = point(source[1]!);
  const end = point(zone);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + ((end.x - start.x) * i) / 12, y: start.y + ((end.y - start.y) * i) / 12 }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
  await tap(remove);
  await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
  await page.screenshot({ path: test.info().outputPath('touch-drag-568x320.png') });
});
