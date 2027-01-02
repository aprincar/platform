import { expect, test } from '@playwright/test';
import { completeOnboarding, drawCanvasStroke, getGameState, openGame, waitForGameInput } from './helpers';

test('four-year-olds only see guided print practice', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 4);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  await expect(frame.getByRole('button', { name: 'Copiar' })).toHaveCount(0);
});

test('copy uses a separate model, preserves ink on rotation and records only the copy skill', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame, iframe } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  const toggle = frame.locator('.aprincar-writing-mode');
  await expect(toggle).toHaveText('Copiar');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveText('Com guia');
  await expect(toggle).toBeFocused();
  const state = () => frame.evaluate(() => (window as any).__APRINCAR_GAME_STATE__);
  expect((await state()).guidePoints).toEqual([]);
  expect((await state()).challenge.copy).toBe(true);
  const board = await state();
  const rect = (await frame.locator('canvas').boundingBox())!;
  const box = board.drawingBounds;
  const x = rect.x + ((box.left + box.width * 0.42) * rect.width) / board.viewport.width;
  const y = (n: number) => rect.y + ((box.top + box.height * n) * rect.height) / board.viewport.height;
  await page.mouse.move(x, y(0.26));
  await page.mouse.down();
  await page.mouse.move(x, y(0.76), { steps: 18 });
  await page.mouse.up();
  await expect.poll(async () => (await state()).strokeCount).toBe(1);
  await expect(toggle).toBeDisabled();
  for (const size of [
    { width: 320, height: 720 },
    { width: 568, height: 320 },
    { width: 820, height: 1180 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await expect
      .poll(async () =>
        Math.abs((await getGameState(frame)).viewport!.width - (await iframe.boundingBox())!.width),
      )
      .toBeLessThan(2);
    const current = await state();
    expect(current.challenge.copy).toBe(true);
    expect(current.strokeCount).toBe(1);
    expect(current.guidePoints).toEqual([]);
    const prompt = (await frame.locator('.aprincar-game-prompt').boundingBox())!;
    const button = (await toggle.boundingBox())!;
    expect(button.width).toBeGreaterThanOrEqual(48);
    expect(button.height).toBeGreaterThanOrEqual(48);
    expect(prompt.x + prompt.width).toBeLessThanOrEqual(button.x);
    await page.screenshot({ path: info.outputPath('copy-' + size.width + '.png') });
  }
  const current = await getGameState(frame);
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const check = current.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!;
  await page.mouse.click(
    canvas.x + (check.x! * canvas.width) / current.viewport!.width,
    canvas.y + (check.y! * canvas.height) / current.viewport!.height,
  );
  await expect.poll(async () => (await state()).lastResult).toBe('success');
  const events = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((yes, no) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => yes(request.result);
      request.onerror = () => no(request.error);
    });
    try {
      return await new Promise<any[]>((yes, no) => {
        const query = db.transaction('evidence').objectStore('evidence').getAll();
        query.onsuccess = () => yes(query.result);
        query.onerror = () => no(query.error);
      });
    } finally {
      db.close();
    }
  });
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    skillId: 'writing.copy-letter',
    independent: false,
    assistance: 'guided',
    metadata: { traceKey: 'I', assessment: 'matched' },
  });
});

test('a copy as square as the model is right on a phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 340 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.print-letters', 'Letras de Forma');
  await waitForGameInput(frame);
  await frame.getByRole('button', { name: 'Copiar' }).press('Enter');
  const letters: Record<string, [number, number][][]> = {
    I: [
      [
        [0.5, 0.18],
        [0.5, 0.82],
      ],
    ],
    L: [
      [
        [0.34, 0.18],
        [0.34, 0.8],
        [0.76, 0.8],
      ],
    ],
  };
  for (const [index, [letter, strokes]] of Object.entries(letters).entries()) {
    await expect.poll(async () => (await getGameState(frame)).level).toBe(index + 1);
    await waitForGameInput(frame);
    const { challenge, drawingBounds: board } = (await getGameState(frame)) as any;
    expect(challenge).toMatchObject({ answer: letter, copy: true });
    expect(board.width / board.height).toBeGreaterThan(2);
    const side = board.height * 0.9;
    for (const stroke of strokes)
      await drawCanvasStroke(
        page,
        frame,
        stroke.map(([x, y]) => ({
          x: board.left + board.width / 2 + (x - 0.5) * side,
          y: board.top + board.height / 2 + (y - 0.5) * side,
        })),
      );
    await frame.getByRole('button', { name: 'Conferir' }).press('Enter');
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('success');
  }
});
