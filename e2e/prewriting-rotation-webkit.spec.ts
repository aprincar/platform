import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('a completed path survives viewport rotation in WebKit', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'WebKit-specific rotation regression.');
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await completeOnboarding(page, 'Teste');
  const { frame, iframe } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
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
    await expect(exit).toBeFocused();
    await page.screenshot({ path: info.outputPath(`webkit-${size.width}.png`) });
  }
  expect(errors).toEqual([]);
});
