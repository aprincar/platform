import { expect, test } from '@playwright/test';
import type { Frame, Page } from '@playwright/test';
import {
  allowCursivePractice,
  completeOnboarding,
  drawCanvasStroke,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

type Point = { x: number; y: number };
const guides = (frame: Frame) =>
  frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.guidePoints as Point[][]);
const check = (frame: Frame) => frame.getByRole('button', { name: 'Conferir' }).press('Enter');
const draw = async (page: Page, frame: Frame, shape: [number, number][]) => {
  const board = await frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__.drawingBounds);
  await drawCanvasStroke(
    page,
    frame,
    shape.map(([x, y]) => ({ x: board.left + x * board.width, y: board.top + y * board.height })),
  );
};

test('a T is not an I, and the right letter over it is accepted without clearing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const feedback = frame.locator('.aprincar-game-feedback');
  for (const stroke of await guides(frame)) await drawCanvasStroke(page, frame, stroke);
  await draw(page, frame, [
    [0.22, 0.2],
    [0.78, 0.2],
  ]);
  await check(frame);
  await expect(feedback).toContainText('Siga só as linhas da letra.');
  await check(frame);
  await expect(feedback).toContainText('Toque em Limpar e tente de novo.');
  expect((await getGameState(frame)).level).toBe(1);
  // A stroke that slips off the game is dropped, and what was refused is still set aside.
  const canvas = (await frame.locator('canvas').boundingBox())!;
  await page.mouse.move(canvas.x + canvas.width * 0.3, canvas.y + canvas.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * 0.3, canvas.y + canvas.height * 0.4, { steps: 4 });
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await page.mouse.move(canvas.x + canvas.width * 0.3, 4, { steps: 4 });
  await page.mouse.up();
  for (const stroke of await guides(frame)) await drawCanvasStroke(page, frame, stroke);
  await expect.poll(async () => (await getGameState(frame)).strokeCount).toBe(3);
  await check(frame);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});

test('a zigzag over the line is not accepted as the line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.prewriting-trails', 'Caminhos da Escrita');
  await waitForGameInput(frame);
  await draw(page, frame, [
    [0.1, 0.72],
    [0.28, 0.28],
    [0.46, 0.72],
    [0.64, 0.28],
    [0.86, 0.72],
  ]);
  await check(frame);
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Siga a linha da bolinha até o fim.');
  expect((await getGameState(frame)).level).toBe(1);
});

test('a right cursive letter over three refused attempts is accepted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 6);
  await allowCursivePractice(page);
  const { frame } = await openGame(page, 'aprincar.cursive-letters', 'Oficina de Cursiva');
  await waitForGameInput(frame);
  const feedback = frame.locator('.aprincar-game-feedback');
  for (const x of [0.3, 0.5, 0.7]) {
    await draw(page, frame, [
      [x, 0.2],
      [x, 0.8],
    ]);
    await check(frame);
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await waitForGameInput(frame);
  }
  await expect(feedback).toContainText('Toque em Limpar e tente de novo.');
  for (const stroke of await guides(frame)) await drawCanvasStroke(page, frame, stroke);
  await check(frame);
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
});
