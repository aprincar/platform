import { expect, test, type Frame, type Page } from '@playwright/test';
import { clickCanvasTarget, completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';
test.use({ hasTouch: true });
type Target = { value: string | number; x?: number; y?: number; w?: number; h?: number; kind?: string };
function overlap(a: Target, b: Target) {
  return Math.abs(a.x! - b.x!) < (a.w! + b.w!) / 2 - 0.5 && Math.abs(a.y! - b.y!) < (a.h! + b.h!) / 2 - 0.5;
}
async function tap(page: Page, frame: Frame, target: Target, touch: boolean) {
  if (!touch) return clickCanvasTarget(page, frame, target);
  const s = await getGameState(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    box.x + (target.x! * box.width) / s.viewport!.width,
    box.y + (target.y! * box.height) / s.viewport!.height,
  );
}
for (const viewport of [
  { width: 844, height: 390 },
  { width: 568, height: 320 },
]) {
  test(
    'basket separates fruit bank, collection and actions in landscape ' + viewport.width,
    async ({ page, browserName }) => {
      test.setTimeout(150000);
      await page.setViewportSize(viewport);
      const touch = browserName === 'chromium';
      await completeOnboarding(page, 'Cesta');
      const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
      for (let level = 1; level <= 7; level++) {
        await waitForGameInput(frame);
        let s = await getGameState(frame);
        expect(s.level).toBe(level);
        expect(s.viewport?.portrait).toBe(false);
        const verify = async () => {
          const state = await getGameState(frame);
          const toggles = state.targets.filter((t) => t.kind === 'toggle');
          const actions = state.targets.filter((t) => t.kind === 'action');
          const basket = state.targets.find((t) => t.kind === 'drop-zone')!;
          const fruits = (state as unknown as { fruitStates: { id: string; picked: boolean }[] }).fruitStates;
          // All targets belong to this same layout snapshot. Measure each DOM
          // box once per check, not once per target through the browser protocol.
          const canvas = await frame.locator('canvas').boundingBox();
          const footer = await frame.locator('.aprincar-game-feedback-area').boundingBox();
          expect(canvas).toBeTruthy();
          expect(footer).toBeTruthy();
          for (const t of [...toggles, ...actions, basket]) {
            expect(t.x! - t.w! / 2).toBeGreaterThanOrEqual(0);
            expect(t.x! + t.w! / 2).toBeLessThanOrEqual(state.viewport!.width + 1);
            expect(t.y! - t.h! / 2).toBeGreaterThanOrEqual(0);
            expect(
              canvas!.y + ((t.y! + t.h! / 2) * canvas!.height) / state.viewport!.height,
            ).toBeLessThanOrEqual(footer!.y + 1);
          }
          for (const a of actions) {
            expect(overlap(a, basket)).toBe(false);
            for (const t of toggles) expect(overlap(a, t)).toBe(false);
          }
          for (const t of toggles.filter((t) => !fruits.find((f) => f.id === t.value)!.picked))
            expect(overlap(t, basket)).toBe(false);
          for (let i = 0; i < toggles.length; i++)
            for (let j = i + 1; j < toggles.length; j++)
              expect(overlap(toggles[i]!, toggles[j]!)).toBe(false);
          expect(overlap(actions[0]!, actions[1]!)).toBe(false);
        };
        await verify();
        if (level === 1)
          await page.screenshot({ path: test.info().outputPath('landscape.png'), scale: 'css' });
        const answer = Number(s.challenge.answer);
        while (s.selectedCount !== answer) {
          const add = Number(s.selectedCount) < answer;
          const fruits = (s as unknown as { fruitStates: { id: string; picked: boolean }[] }).fruitStates;
          const fruit = fruits.find((f) => f.picked !== add)!;
          const target = s.targets.find((t) => t.kind === 'toggle' && t.value === fruit.id)!;
          const next = Number(s.selectedCount) + (add ? 1 : -1);
          await tap(page, frame, target, touch);
          await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(next);
          s = await getGameState(frame);
          await verify();
        }
        await tap(
          page,
          frame,
          s.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!,
          touch,
        );
        if (level % 3 === 0) {
          const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
          await expect(dialog).toBeVisible();
          expect((await getGameState(frame)).level).toBe(level);
          await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
        }
        await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
      }
    },
  );
}
