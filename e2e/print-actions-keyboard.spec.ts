import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('print letter actions support keyboard, rotation, and pending assessment', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 4);
  const { frame, iframe } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const clear = frame.getByRole('button', { name: 'Limpar', exact: true });
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await expect(clear).toBeVisible();
  await expect(check).toBeVisible();
  await frame.getByRole('button', { name: 'Ouvir desafio' }).focus();
  await page.keyboard.press('Tab');
  await expect(clear).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(check).toBeFocused();
  const state = await getGameState(frame);
  const zone = state.targets.find((target) => target.kind === 'draw-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const x = (f: number) => canvas.x + ((zone.x! + f * zone.w!) * canvas.width) / state.viewport!.width;
  const y = canvas.y + (zone.y! * canvas.height) / state.viewport!.height;
  await page.mouse.move(x(-0.3), y);
  await page.mouse.down();
  await page.mouse.move(x(0.3), y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
  await check.focus();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  await expect(check).toBeFocused();
  await page.screenshot({ path: info.outputPath('focused-landscape.png') });
  await frame.evaluate(() => {
    const evidence = (window as any).aprincar.evidence;
    const original = evidence.submit;
    (window as any).__calls = 0;
    evidence.submit = function (...args: unknown[]) {
      (window as any).__calls++;
      return new Promise((resolve, reject) => {
        (window as any).__release = () => original.call(this, ...args).then(resolve, reject);
      });
    };
  });
  await page.keyboard.press('Space');
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await expect(clear).toHaveAttribute('aria-disabled', 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  await expect(check).toBeFocused();
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Space');
  expect(await frame.evaluate(() => (window as any).__calls)).toBe(1);
  await frame.evaluate(() => (window as any).__release());
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  await expect(check).not.toHaveAttribute('aria-disabled', 'true');
  await expect(check).toBeFocused();
  expect((await getGameState(frame)).lastResult).toBe('inconclusive');
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () =>
        Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
      )
      .toBeLessThan(2);
    await expect(check).toBeFocused();
    const result = await frame.evaluate(() => {
      const state = (window as any).__APRINCAR_GAME_STATE__;
      const canvas = document.querySelector('canvas')!.getBoundingClientRect();
      return ['Limpar', 'Conferir'].map((label) => {
        const target = state.targets.find((item: any) => item.kind === 'action' && item.value === label);
        const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
        const rect = button.getBoundingClientRect();
        return {
          dx: Math.abs(
            rect.x + rect.width / 2 - (canvas.x + (target.x * canvas.width) / state.viewport.width),
          ),
          dy: Math.abs(
            rect.y + rect.height / 2 - (canvas.y + (target.y * canvas.height) / state.viewport.height),
          ),
          size: Math.min(rect.width, rect.height),
        };
      });
    });
    for (const item of result) {
      expect(item.dx).toBeLessThan(2);
      expect(item.dy).toBeLessThan(2);
      expect(item.size).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({ path: info.outputPath(`focus-${width}.png`) });
  }
});

test('copy sheet exposes keyboard actions without changing the assessment', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const mode = frame.locator('.aprincar-writing-mode');
  await expect(mode).toHaveText('Copiar');
  await mode.focus();
  await page.keyboard.press('Enter');
  await expect(mode).toHaveAccessibleName('Com guia');
  await page.keyboard.press('Tab');
  const clear = frame.getByRole('button', { name: 'Limpar', exact: true });
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  await expect(clear).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(check).toBeFocused();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('inconclusive');
  await expect(check).toBeFocused();
});
