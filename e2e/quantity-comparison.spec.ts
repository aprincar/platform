import { expect, test } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('numeral selection, partial counting and comparison persist distinct evidence', async ({ page }) => {
  test.setTimeout(120_000);
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  for (let level = 1; level <= 10; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    expect(state.level).toBe(level);
    const chosen = state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!;
    if (level <= 6 || level === 10) {
      expect(state.challenge.type).toBe('counting');
      if (level === 10) {
        const animals = frame.getByRole('button', { name: 'Contar bicho', exact: true });
        expect(await animals.count()).toBeGreaterThan(1);
        await animals.first().focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('Enter');
        await expect(frame.getByRole('status')).toContainText('Bichos contados: 1');
      }
      await frame.getByRole('button', { name: 'Resposta: ' + state.challenge.answer, exact: true }).focus();
      await page.keyboard.press('Enter');
    } else {
      expect(state.challenge.type).toBe('comparison');
      const groups = state.challenge.groups as { count: number; scale: number; spread: number }[];
      const prompt = frame.locator('.aprincar-game-prompt');
      await expect(prompt).toContainText(
        state.challenge.relation === 'more' ? 'mais bichos' : 'menos bichos',
      );
      expect(await prompt.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      expect(groups).toHaveLength(2);
      const hasTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);
      const controls = frame.getByRole('group', { name: /Compare os grupos/ });
      const buttons = controls.getByRole('button');
      await expect(buttons).toHaveCount(3);
      const snapshot = await controls.ariaSnapshot();
      for (const group of groups) {
        expect(snapshot).toContain(`${group.count} ${group.count === 1 ? 'bicho' : 'bichos'}`);
      }
      expect(snapshot).toContain('Mesma quantidade');
      const bounds = (await frame.locator('canvas').boundingBox())!;
      for (const button of await buttons.all()) {
        const r = (await button.boundingBox())!;
        expect(r.width).toBeGreaterThanOrEqual(44);
        expect(r.height).toBeGreaterThanOrEqual(44);
        expect(r.x).toBeGreaterThanOrEqual(bounds.x);
        expect(r.x + r.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      }
      const rects = await Promise.all((await buttons.all()).map((button) => button.boundingBox()));
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i]!,
            b = rects[j]!;
          expect(
            a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
          ).toBe(true);
        }
      const select = async (target: typeof chosen) => {
        if (hasTouch) await buttons.nth(['left', 'right', 'equal'].indexOf(String(target.value))).tap();
        else await clickCanvasTarget(page, frame, target);
      };
      if (level === 7) {
        const wrong = state.targets.find((t) => t.kind === 'choice' && t.value !== state.challenge.answer)!;
        await select(wrong);
        await waitForGameInput(frame);
        await expect(frame.locator('.aprincar-game-feedback')).toContainText('Conte os bichos');
        expect((await getGameState(frame)).level).toBe(7);
        await page.screenshot({ path: test.info().outputPath('comparacao.png') });
      }
      if (level === 9) {
        expect(groups[0]!.count).toBe(groups[1]!.count);
        expect(state.challenge.answer).toBe('equal');
        await page.screenshot({ path: test.info().outputPath('igual.png') });
        await frame.getByRole('button', { name: 'Mesma quantidade' }).focus();
        await page.keyboard.press('Space');
      } else await select(chosen);
    }
    if (level % 3 === 0) {
      const choice = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(choice).toBeVisible();
      expect((await getGameState(frame)).level).toBe(level);
      await choice.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('aprincar');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise<
        Array<{ skillId: string; gameId: string; result: string; metadata?: Record<string, unknown> }>
      >((resolve, reject) => {
        const r = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    } finally {
      db.close();
    }
  });
  const game = rows.filter((row) => row.gameId === 'aprincar.counting-animals');
  expect(game.filter((row) => row.skillId === 'math.counting.1-10')).toHaveLength(0);
  const numeral = game.filter((row) => row.skillId === 'math.number-symbol.1-10' && row.result === 'success');
  expect(numeral).toHaveLength(7);
  const none = numeral.filter((row) => row.metadata?.interactionCoverage === 'none');
  expect(none).toHaveLength(6);
  expect(
    none.every(
      (row) => row.metadata?.countedAnimals === 0 && row.metadata?.assessment === 'numeral-selection',
    ),
  ).toBe(true);
  expect(numeral.find((row) => row.metadata?.interactionCoverage === 'partial')?.metadata).toMatchObject({
    countedAnimals: 1,
    assessment: 'numeral-selection',
  });
  for (const row of game.filter((row) => row.skillId === 'math.compare.quantities')) {
    expect(row.metadata).toMatchObject({
      assessment: 'quantity-comparison',
      accessibleTotalsProvided: true,
      matchingObserved: false,
    });
  }
  expect(
    game.filter((row) => row.skillId === 'math.compare.quantities' && row.result === 'success'),
  ).toHaveLength(3);
  expect(
    game.filter((row) => row.skillId === 'math.compare.quantities' && row.result === 'failure'),
  ).toHaveLength(1);
});
