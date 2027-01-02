import { expect, test } from '@playwright/test';
import {
  clickCanvasTarget,
  dragCanvasTarget,
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
} from './helpers';

test('dropping a fruit on an action does not confirm or remove it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  for (let i = 0; i < Number(state.challenge.answer); i++) {
    const fruit = state.targets.find((t) => t.kind === 'toggle' && t.value === 'fruit-' + (i + 1))!;
    await clickCanvasTarget(page, frame, fruit);
    await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(i + 1);
    state = await getGameState(frame);
  }
  for (const picked of [false, true])
    for (const action of ['Conferir', 'Retirar']) {
      const { fruitStates } = state as unknown as { fruitStates: { picked: boolean; id: string }[] };
      const source = state.targets.find(
        (t) => t.kind === 'toggle' && t.value === fruitStates.find((f) => f.picked === picked)!.id,
      )!;
      await dragCanvasTarget(
        page,
        frame,
        source,
        state.targets.find((t) => t.kind === 'action' && t.value === action)!,
      );
      await expect.poll(async () => (await getGameState(frame)).lastGesture).toBe('drag');
      const after = await getGameState(frame);
      expect(after.inputReady).toBe(true);
      expect(after.attempts).toBe(state.attempts);
      expect(after.selectedCount).toBe(state.selectedCount);
      expect(after.level).toBe(1);
    }
});
for (const inverse of [false, true])
  test(
    (inverse ? 'reversal: ' : 'direct: ') +
      'basket moves from collecting to joining and removing real fruit objects',
    async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 320, height: 568 });
      await completeOnboarding(page, 'Teste');
      const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
      for (let level = 1; level <= 7; level++) {
        await waitForGameInput(frame);
        let state = await getGameState(frame);
        expect(state.level).toBe(level);
        const op = state.challenge.operation;
        expect(op).toBe(level <= 4 ? 'collect' : level < 7 ? 'add' : 'subtract');
        expect(state.selectedCount).toBe(state.challenge.startCount);
        const countLabel = frame.locator('.aprincar-basket-counter');
        await expect(countLabel).toHaveText('Na cesta: ' + state.selectedCount);
        const countRect = (await countLabel.boundingBox())!;
        const canvasRect = (await frame.locator('canvas').boundingBox())!;
        const countBottom =
          ((countRect.y + countRect.height - canvasRect.y) * state.viewport!.height) / canvasRect.height;
        const picked = (
          state as unknown as { fruitStates: { picked: boolean; y: number; visualHeight: number }[] }
        ).fruitStates.filter((fruit) => fruit.picked);
        for (const fruit of picked)
          expect(fruit.y - fruit.visualHeight / 2).toBeGreaterThanOrEqual(countBottom - 1);
        const prompt = frame.locator('.aprincar-game-prompt');
        await expect(prompt).not.toBeEmpty();
        expect(await prompt.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        if (op === 'add') await expect(prompt).toContainText('Coloque mais');
        if (op === 'subtract') await expect(prompt).toContainText('Retire');
        const answer = Number(state.challenge.answer);
        if (inverse && op !== 'collect') {
          const fruits = (state as unknown as { fruitStates: { picked: boolean; id: string }[] }).fruitStates;
          const selected = fruits.find((f) => f.picked === (op === 'add'))!;
          await clickCanvasTarget(
            page,
            frame,
            state.targets.find((t) => t.kind === 'toggle' && t.value === selected.id)!,
          );
          await expect
            .poll(async () => (await getGameState(frame)).selectedCount)
            .toBe(Number(state.selectedCount) + (op === 'add' ? -1 : 1));
          state = await getGameState(frame);
        }
        while (state.selectedCount !== answer) {
          const add = Number(state.selectedCount) < answer;
          const fruits = (state as unknown as { fruitStates: unknown }).fruitStates as {
            id: string;
            picked: boolean;
          }[];
          const fruit = fruits.find((f) => f.picked !== add)!;
          const target = state.targets.find((t) => t.kind === 'toggle' && t.value === fruit.id)!;
          const next = Number(state.selectedCount) + (add ? 1 : -1);
          await clickCanvasTarget(page, frame, target);
          await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(next);
          await expect(countLabel).toHaveText('Na cesta: ' + next);
          state = await getGameState(frame);
        }
        await clickCanvasTarget(
          page,
          frame,
          state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!,
        );
        if (level % 3 === 0) {
          const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
          await expect(dialog).toBeVisible();
          expect((await getGameState(frame)).level).toBe(level);
          await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
        }
        await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
      }
      // Real host records, not just a displayed score: each concrete operation
      // must go to its own declared learning skill.
      const evidence = await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('aprincar');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          return await new Promise<
            Array<{ skillId: string; gameId: string; result: string; independent: boolean }>
          >((resolve, reject) => {
            const request = db.transaction('evidence', 'readonly').objectStore('evidence').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
        } finally {
          db.close();
        }
      });
      const operations = evidence.filter(
        (row) =>
          row.gameId === 'aprincar.fruit-basket' &&
          row.result === 'success' &&
          row.skillId !== 'math.counting.1-10',
      );
      expect(operations.map((row) => row.independent)).toEqual([!inverse, !inverse, !inverse]);
      expect(
        evidence
          .filter((row) => row.gameId === 'aprincar.fruit-basket' && row.result === 'success')
          .map((row) => row.skillId)
          .sort(),
      ).toEqual([
        'math.addition.concrete',
        'math.addition.concrete',
        'math.counting.1-10',
        'math.counting.1-10',
        'math.counting.1-10',
        'math.counting.1-10',
        'math.subtraction.concrete',
      ]);
    },
  );
