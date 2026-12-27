import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

const symbols: Record<string, string> = {
  violet: 'círculo',
  coral: 'triângulo',
  sun: 'quadrado',
  leaf: 'losango',
  sky: 'estrela',
};
for (const [width, height] of [
  [320, 720],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
]) {
  test(`symbol matching remains distinct and operable at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await waitForGameInput(frame);
    await expect(frame.getByText(/Leve a peça até a cor/)).toBeVisible();
    const toggle = frame.getByRole('button', { name: 'Usar formas' });
    await expect(toggle).toBeVisible();
    const bb = (await toggle.boundingBox())!;
    expect(bb.width).toBeGreaterThanOrEqual(48);
    expect(bb.height).toBeGreaterThanOrEqual(48);
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(frame.getByText('Leve a peça até o símbolo igual')).toBeVisible();
    await expect(frame.getByRole('button', { name: 'Usar formas' })).toBeFocused();
    await expect(frame.getByRole('button', { name: 'Usar formas' })).toHaveAttribute('aria-pressed', 'true');
    const state = await getGameState(frame);
    const answer = String(state.challenge.answer);
    const piece = frame.getByRole('button', { name: `Selecionar peça, ${symbols[answer]}` });
    const correct = frame.getByRole('button', { name: `Destino ${symbols[answer]}` });
    const wrong = state.challenge.options!.find((x) => x !== answer)!;
    await page.screenshot({ path: info.outputPath(`symbol-${width}x${height}.png`) });
    await piece.focus();
    await page.keyboard.press('Space');
    await frame.getByRole('button', { name: `Destino ${symbols[String(wrong)]}` }).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await piece.focus();
    await page.keyboard.press('Enter');
    await correct.focus();
    await page.keyboard.press('Space');
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
    const evidence = await page.evaluate(async () => {
      const d = await new Promise<IDBDatabase>((r, j) => {
        const q = indexedDB.open('aprincar');
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const rows = await new Promise<any[]>((r, j) => {
        const q = d.transaction('evidence').objectStore('evidence').getAll();
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      d.close();
      return rows;
    });
    const rows = evidence.filter((e: any) => e.gameId === 'aprincar.color-match');
    expect(rows.map((r: any) => r.result).sort()).toEqual(['failure', 'success']);
    expect(rows.every((r: any) => r.skillId === 'logic.classification.one-attribute')).toBe(true);
  });
}

test.describe('touch and switching', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('canceled source and destination remain neutral; the original colors mode returns', async ({
    page,
  }) => {
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await waitForGameInput(frame);
    const toggle = frame.getByRole('button', { name: 'Usar formas' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const state = await getGameState(frame);
    const piece = state.targets.find((t) => t.kind === 'drag-source')!;
    const wrong = state.targets.find((t) => t.kind === 'drop-zone' && t.value !== state.challenge.answer)!;
    const correct = state.targets.find((t) => t.kind === 'drop-zone' && t.value === state.challenge.answer)!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const pos = (target: typeof piece) => ({
      x: canvas.x + (target.x! * canvas.width) / state.viewport!.width,
      y: canvas.y + (target.y! * canvas.height) / state.viewport!.height,
    });
    const cdp = await page.context().newCDPSession(page);
    const cancel = async (target: typeof piece) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pos(target)] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    };
    await cancel(piece);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await page.touchscreen.tap(pos(piece).x, pos(piece).y);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await cancel(wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(0);
    await expect(frame.getByRole('button', { name: /Selecionar peça,/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.touchscreen.tap(pos(correct).x, pos(correct).y);
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
    await expect(toggle).toBeEnabled();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(frame.getByText(/Leve a peça até a cor/)).toBeVisible();
    const originalPiece = frame.getByRole('button', { name: 'Selecionar peça', exact: true });
    await expect(originalPiece).toBeVisible();
    const original = await getGameState(frame);
    const index = original.challenge.options!.indexOf(original.challenge.answer!);
    await originalPiece.focus();
    await page.keyboard.press('Enter');
    await frame.getByRole('group', { name: 'Destinos da peça' }).getByRole('button').nth(index).focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(original.level);
    const skills = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((r, j) => {
        const q = indexedDB.open('aprincar');
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      const rows = await new Promise<any[]>((r, j) => {
        const q = db.transaction('evidence').objectStore('evidence').getAll();
        q.onsuccess = () => r(q.result);
        q.onerror = () => j(q.error);
      });
      db.close();
      return rows
        .filter((row: any) => row.gameId === 'aprincar.color-match')
        .map((row: any) => row.skillId)
        .sort();
    });
    expect(skills).toEqual(['logic.classification.one-attribute', 'perception.colors.match']);
    await cdp.detach();
  });
});

test('symbol matching accepts a touch drag, with canceled drag neutral', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
  await frame.getByRole('button', { name: 'Usar formas' }).click();
  const state = await getGameState(frame);
  const source = state.targets.find((t) => t.kind === 'drag-source')!;
  const target = state.targets.find((t) => t.kind === 'drop-zone' && t.value === state.challenge.answer)!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const pos = (t: typeof source) => ({
    x: canvas.x + (t.x! * canvas.width) / state.viewport!.width,
    y: canvas.y + (t.y! * canvas.height) / state.viewport!.height,
  });
  const a = pos(source),
    b = pos(target);
  const cdp = await page.context().newCDPSession(page);
  const begin = async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
    for (let i = 1; i <= 12; i++)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 12, y: a.y + ((b.y - a.y) * i) / 12 }],
      });
  };
  await begin();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(0);
  await begin();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(state.level);
  await cdp.detach();
});
