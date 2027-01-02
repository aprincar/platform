import { expect, test } from '@playwright/test';
import {
  completeOnboarding,
  drawCanvasStrokeInTarget,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

test('the letter workshop says what to do next and ignores a resting hand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  const message = frame.getByRole('status');
  const check = async () => {
    await frame.getByRole('button', { name: 'Conferir', exact: true }).press('Enter');
    await waitForGameInput(frame);
  };
  const draw = async (points: [number, number][]) => {
    const before = (await getGameState(frame)).strokeCount!;
    const zone = (await getGameState(frame)).targets.find((target) => target.kind === 'draw-zone')!;
    await drawCanvasStrokeInTarget(
      page,
      frame,
      zone,
      points.map(([x, y]) => ({ x, y })),
    );
    await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(before + 1);
  };
  expect((await getGameState(frame)).challenge.answer).toBe('A');

  await check();
  await expect(message).toHaveText('Desenhe a letra primeiro.');

  // A zigzag is not an A. Drawing over it cannot help, and the game says so.
  await draw([
    [0.1, 0.1],
    [0.9, 0.2],
    [0.1, 0.5],
    [0.9, 0.7],
    [0.1, 0.9],
  ]);
  await check();
  await expect(message).toHaveText('Veja os lados e a barra do A.');
  await check();
  await expect(message).toHaveText('Toque em Limpar e tente de novo.');
  await frame.getByRole('button', { name: 'Limpar', exact: true }).press('Enter');
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(0);

  await draw([
    [0.04, 0.95],
    [0.08, 0.94],
  ]);
  await draw([
    [0.25, 0.75],
    [0.5, 0.25],
    [0.75, 0.75],
  ]);
  await draw([
    [0.37, 0.56],
    [0.63, 0.56],
  ]);
  await frame.getByRole('button', { name: 'Conferir', exact: true }).press('Enter');
  await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
});
