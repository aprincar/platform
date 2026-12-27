import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('writing actions are keyboard reachable, preserve focus on rotation and work in both sheets', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame, iframe } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const clear = frame.getByRole('button', { name: 'Limpar', exact: true });
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  const available = (await clear.count()) > 0;
  for (const [width, height] of [
    [320, 720],
    [568, 320],
    [820, 1180],
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () =>
        Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
      )
      .toBeLessThan(2);
    await frame.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    if (available) {
      const state = await getGameState(frame);
      const canvas = (await frame.locator('canvas').boundingBox())!;
      for (const [label, control] of [
        ['Limpar', clear],
        ['Conferir', check],
      ] as const) {
        const target = state.targets.find((item) => item.kind === 'action' && item.value === label)!;
        const bounds = (await control.boundingBox())!;
        expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
        expect(
          Math.abs(
            bounds.x + bounds.width / 2 - (canvas.x + (target.x! * canvas.width) / state.viewport!.width),
          ),
        ).toBeLessThan(2);
        expect(
          Math.abs(
            bounds.y + bounds.height / 2 - (canvas.y + (target.y! * canvas.height) / state.viewport!.height),
          ),
        ).toBeLessThan(2);
      }
    }
    await page.screenshot({ path: info.outputPath(`writing-${width}.png`) });
  }
  await expect(clear).toBeVisible();
  await expect(check).toBeVisible();
  const mode = frame.getByRole('button', { name: 'Explorar', exact: true });
  await mode.focus();
  await page.keyboard.press('Tab');
  await expect(clear).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(check).toBeFocused();
  const state = await getGameState(frame);
  const target = state.targets.find((item) => item.kind === 'draw-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const x = (fraction: number) =>
    canvas.x + ((target.x! + fraction * target.w!) * canvas.width) / state.viewport!.width;
  const y = canvas.y + (target.y! * canvas.height) / state.viewport!.height;
  await page.mouse.move(x(-0.3), y);
  await page.mouse.down();
  await page.mouse.move(x(0.3), y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(1);
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);
  await expect(clear).toBeFocused();
  await check.focus();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect
    .poll(async () =>
      Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
    )
    .toBeLessThan(2);
  await expect(check).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Continue o traço e confira.');
  await expect.poll(async () => (await getGameState(frame)).inputReady).toBe(true);
  await mode.focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('button', { name: 'Desfazer', exact: true })).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Conferir', exact: true })).toHaveCount(0);
});
