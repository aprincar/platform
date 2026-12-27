import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true });
for (const [width, height] of [
  [320, 720],
  [568, 320],
  [390, 844],
  [820, 1180],
  [1280, 800],
] as const) {
  test('matching by shape keeps color evidence separate at ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 4);
    const { frame } = await openGame(page, 'aprincar.color-match', 'Mundo das Cores');
    await waitForGameInput(frame);
    await page.screenshot({ path: info.outputPath('colors.png') });
    const change = frame.getByRole('button', { name: 'Usar formas' });
    await expect(change).toBeVisible();
    const bounds = await change.boundingBox();
    expect(Math.min(bounds!.width, bounds!.height)).toBeGreaterThanOrEqual(48);
    await change.tap();
    await expect(change).toHaveAttribute('aria-pressed', 'true');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.challenge).toMatchObject({ criterion: 'shape' });
    const options = state.targets.filter((t) => t.kind === 'drop-zone');
    const piece = frame.getByRole('button', { name: 'Selecionar peça' });
    const slots = frame.getByRole('group', { name: 'Destinos da peça' }).getByRole('button');
    const right = options.findIndex((t) => t.value === state.challenge.answer);
    expect(right).toBeGreaterThanOrEqual(0);
    expect(options).toHaveLength(3);
    await piece.press('Space');
    await slots.nth((right + 1) % options.length).press('Enter');
    await expect.poll(async () => (await getGameState(frame)).lastResult).toBe('failure');
    await waitForGameInput(frame);
    await page.screenshot({ path: info.outputPath('shapes.png') });
    await change.click();
    await expect(change).toHaveAttribute('aria-pressed', 'false');
    expect((await getGameState(frame)).attempts).toBe(0);
    await change.click();
    await expect(change).toHaveAttribute('aria-pressed', 'true');
    expect((await getGameState(frame)).challenge).toEqual(state.challenge);
    expect((await getGameState(frame)).attempts).toBe(1);
    if (width === 390) {
      await piece.focus();
      await page.setViewportSize({ width: 568, height: 320 });
      await expect.poll(async () => (await getGameState(frame)).viewport?.width).toBe(568);
      expect((await getGameState(frame)).attempts).toBe(1);
      expect((await getGameState(frame)).challenge).toEqual(state.challenge);
      await expect(piece).toBeFocused();
      await page.screenshot({ path: info.outputPath('rotation.png') });
    }
    await piece.press('Enter');
    await slots.nth(right).press('Space');
    await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
    await waitForGameInput(frame);
    expect((await getGameState(frame)).challenge).toMatchObject({ criterion: 'shape' });
    const saved = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('aprincar');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        return await new Promise<
          {
            skillId: string;
            result: string;
            attempts: number;
            metadata: { selected: string; target: string };
          }[]
        >((resolve, reject) => {
          const req = db.transaction('evidence').objectStore('evidence').getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      } finally {
        db.close();
      }
    });
    expect(saved).toHaveLength(2);
    expect(saved.every((row) => row.skillId === 'perception.shapes.match')).toBe(true);
    const failure = saved.find((row) => row.result === 'failure')!;
    expect(failure.metadata.selected).not.toBe(failure.metadata.target);
    const success = saved.find((row) => row.result === 'success')!;
    expect(success.attempts).toBe(2);
    expect(success.metadata).toMatchObject({
      target: state.challenge.answer,
      selected: state.challenge.answer,
    });
    await change.tap();
    await expect(change).toHaveAttribute('aria-pressed', 'false');
    expect((await getGameState(frame)).level).toBe(1);
    expect((await getGameState(frame)).challenge).toMatchObject({ criterion: 'color' });
  });
}
