import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

test('painting retains ink, selection, feedback and accessible actions through both rotations', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame, iframe } = await openGame(page, 'aprincar.guided-painting', 'Pintura por Cores');
  await waitForGameInput(frame);
  const palette = (color: string) => frame.getByRole('button', { name: 'Tinta ' + color });
  const garden = frame.getByRole('button', { name: /Região jardim.*pintada de verde/ });
  const check = frame.getByRole('button', { name: 'Conferir pintura' });
  const feedback = frame.locator('.aprincar-game-feedback');
  const tap = async (kind: string, value: string) => {
    const state = await getGameState(frame);
    const target = state.targets.find((t) => t.kind === kind && t.value === value)!;
    const box = (await frame.locator('canvas').boundingBox())!;
    await page.touchscreen.tap(
      box.x + (target.x! * box.width) / state.viewport!.width,
      box.y + (target.y! * box.height) / state.viewport!.height,
    );
  };

  await tap('palette-choice', 'verde');
  await tap('paint-region', 'jardim');
  await expect(garden).toBeAttached();
  await check.press('Enter');
  await expect(feedback).toContainText('Tente outra vez');
  await garden.focus();
  const rotate = async (width: number, height: number, selectedColor: string) => {
    await page.setViewportSize({ width, height });
    const box = (await iframe.boundingBox())!;
    await expect
      .poll(() => getGameState(frame))
      .toMatchObject({
        viewport: { width: box.width, height: box.height },
        selectedColor,
        painted: { jardim: 'verde' },
        level: 1,
        attempts: 1,
        lastResult: 'failure',
        inputReady: true,
      });
    await expect(palette(selectedColor)).toHaveAttribute('aria-pressed', 'true');
    await expect(garden).toBeAttached();
    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText('Tente outra vez');
    await expect(check).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath(`painting-${width}x${height}.png`) });
  };
  await rotate(568, 320, 'verde');
  await expect(garden).toBeFocused();
  await tap('palette-choice', 'azul');
  await tap('paint-region', 'circulo');
  await tap('palette-choice', 'amarelo');
  await expect(palette('amarelo')).toHaveAttribute('aria-pressed', 'true');
  await rotate(320, 568, 'amarelo');
  await expect(frame.getByRole('button', { name: /Região círculo.*pintada de azul/ })).toBeAttached();
  await tap('paint-region', 'quadrado');
  await tap('action', 'Conferir pintura');
  await expect(frame.locator('.aprincar-game-phase')).toHaveText('Fase 2');
  await waitForGameInput(frame);
  await expect(palette('azul')).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('button', { name: /não pintada/ })).toHaveCount(3);
});
