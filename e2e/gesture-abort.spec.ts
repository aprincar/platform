import { test, expect } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
for (const [id, title] of [
  ['letter-hunt', 'Caça às Letras'],
  ['counting-animals', 'Conte os Bichos'],
  ['pattern-play', 'Trem dos Padrões'],
  ['color-match', 'Mundo das Cores'],
  ['block-tower', 'Torre de Blocos'],
  ['fruit-basket', 'Cesta de Frutas'],
] as const) {
  test(
    id + ' ignores a native touch cancellation and still accepts a deliberate tap',
    async ({ page, browserName }, info) => {
      test.skip(browserName !== 'chromium', 'Native touchCancel requires Chromium CDP.');
      await completeOnboarding(page, 'Teste');
      const { frame } = await openGame(page, 'aprincar.' + id, title);
      await waitForGameInput(frame);
      const initial = await getGameState(frame);
      const canvas = (await frame.locator('canvas').boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      type Target = (typeof initial.targets)[number];
      const point = (t: Target) => ({
        x: canvas.x + (t.x! * canvas.width) / initial.viewport!.width,
        y: canvas.y + (t.y! * canvas.height) / initial.viewport!.height,
        id: 1,
      });
      const tap = async (t: Target) => {
        const { x, y } = point(t);
        await page.touchscreen.tap(x, y);
      };
      const cancel = async (t: Target, destination?: Target) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(t)] });
        if (destination) {
          const a = point(t),
            b = point(destination);
          for (const f of [0.35, 0.7, 1])
            await cdp.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [{ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, id: 1 }],
            });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await frame.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
      };
      const state = async () => {
        const s = await getGameState(frame);
        return [s.level, s.attempts, s.selectedCount, s.lastResult, s.inputReady];
      };
      const before = await state();
      const targets = initial.targets;
      const source = targets.find((t) => t.kind === 'drag-source')!;
      const choice = targets.find((t) => t.kind === 'choice' && t.value === initial.challenge.answer)!;
      if (id === 'counting-animals') {
        const animal = targets.find((t) => t.kind === 'animal')!;
        await cancel(animal);
        await expect
          .soft(frame.getByRole('button', { name: 'Contar bicho' }).first())
          .toHaveAttribute('aria-pressed', 'false', { timeout: 1000 });
      }
      if (id === 'letter-hunt' || id === 'counting-animals' || id === 'pattern-play') {
        await cancel(choice);
        expect.soft(await state(), 'cancel tap').toEqual(before);
        if (id === 'pattern-play')
          await cancel(
            choice,
            targets.find((t) => t.kind === 'drop-zone')!,
          );
      } else if (id === 'color-match') {
        const slot = targets.find((t) => t.kind === 'drop-zone' && t.value === initial.challenge.answer)!;
        await cancel(source, slot);
      } else {
        await cancel(source);
        expect.soft(await state(), 'cancel tap').toEqual(before);
        await cancel(
          source,
          targets.find((t) => t.kind === 'stack-zone' || t.kind === 'drop-zone')!,
        );
      }
      await page.screenshot({ path: info.outputPath('cancelled.png') });
      expect(await state(), 'canceled input must keep the round intact').toEqual(before);
      if (id === 'block-tower' || id === 'fruit-basket') {
        await tap(source);
        await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
        const remove = targets.find((t) => t.value === 'Remover' || t.value === 'Retirar')!;
        const placed = await state();
        await cancel(remove);
        expect.soft(await state(), 'cancel undo').toEqual(placed);
        await cancel(targets.find((t) => t.value === 'Conferir')!);
        expect(await state(), 'cancel check').toEqual(placed);
        await tap(remove);
        await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
      } else {
        if (id === 'color-match') {
          await tap(source);
          const slot = targets.find((t) => t.kind === 'drop-zone' && t.value === initial.challenge.answer)!;
          await cancel(slot);
          expect(await state(), 'cancel destination').toEqual(before);
          await tap(slot);
        } else await tap(choice);
        await expect.poll(async () => (await getGameState(frame)).level).toBeGreaterThan(initial.level);
      }
    },
  );
}
