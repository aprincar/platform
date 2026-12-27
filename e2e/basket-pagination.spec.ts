import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test.use({ hasTouch: true, viewport: { width: 568, height: 320 } });

test('compact collections keep every fruit reachable by touch and keyboard', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    if (window !== window.top) Date.now = () => 1;
  });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
  async function tap(target: { x?: number; y?: number }, currentFrame: Frame = frame) {
    const state = await getGameState(currentFrame);
    const box = (await currentFrame.locator('canvas').boundingBox())!;
    await page.touchscreen.tap(
      box.x + (target.x! * box.width) / state.viewport!.width,
      box.y + (target.y! * box.height) / state.viewport!.height,
    );
  }
  async function geometry() {
    const state = await getGameState(frame);
    const canvas = (await frame.locator('canvas').boundingBox())!;
    const targets = state.targets.filter((t) => ['toggle', 'page', 'action'].includes(t.kind!));
    for (const target of targets) {
      expect((target.w! * canvas.width) / state.viewport!.width).toBeGreaterThanOrEqual(48);
      expect((target.h! * canvas.height) / state.viewport!.height).toBeGreaterThanOrEqual(48);
    }
    for (let i = 0; i < targets.length; i++)
      for (let j = i + 1; j < targets.length; j++) {
        const a = targets[i]!,
          b = targets[j]!;
        expect(
          Math.abs(a.x! - b.x!) >= (a.w! + b.w!) / 2 - 0.01 ||
            Math.abs(a.y! - b.y!) >= (a.h! + b.h!) / 2 - 0.01,
        ).toBe(true);
      }
  }
  for (let level = 1; level <= 7; level++) {
    await waitForGameInput(frame);
    let state = await getGameState(frame);
    expect(state.level).toBe(level);
    await geometry();
    if (level === 1) {
      await page.screenshot({ path: test.info().outputPath('compact-before.png') });
      const before = state.targets.filter((t) => t.kind === 'toggle').map((t) => t.value);
      const next = frame.getByRole('button', { name: /Frutas disponíveis: página seguinte/ });
      await next.focus();
      await page.keyboard.press('Enter');
      state = await getGameState(frame);
      expect(state.targets.filter((t) => t.kind === 'toggle').map((t) => t.value)).not.toEqual(before);
      await frame.getByRole('button', { name: /Frutas disponíveis: página anterior/ }).focus();
      await page.keyboard.press('Enter');
      const fruit = frame.getByRole('button', { name: /Colocar fruta/ }).first();
      await fruit.focus();
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(1);
      await geometry();
      await page.screenshot({ path: test.info().outputPath('compact-selected.png') });
      await frame.getByRole('button', { name: 'Retirar', exact: true }).focus();
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(0);
    }
    state = await getGameState(frame);
    if (level === 7) {
      const all = (state as any).fruitStates.length;
      expect(all).toBe(10);
      while (Number(state.selectedCount) < all) {
        const fruit = state.targets.find(
          (t) => t.kind === 'toggle' && !(state as any).fruitStates.find((f: any) => f.id === t.value).picked,
        )!;
        expect(fruit).toBeTruthy();
        await tap(fruit);
        state = await getGameState(frame);
        await geometry();
      }
      expect(Number(state.selectedCount)).toBe(all);
      const seen = new Set<string>();
      while (true) {
        state = await getGameState(frame);
        for (const target of state.targets.filter((t) => t.kind === 'toggle')) seen.add(String(target.value));
        const next = frame.getByRole('button', { name: /Frutas na cesta: página seguinte/ });
        if (await next.isDisabled()) break;
        await next.focus();
        await page.keyboard.press('Enter');
      }
      expect(seen.size).toBe(all);
      await page.screenshot({ path: test.info().outputPath('compact-all-selected.png') });
    }
    state = await getGameState(frame);
    while (state.selectedCount !== Number(state.challenge.answer)) {
      const add = Number(state.selectedCount) < Number(state.challenge.answer);
      const fruit = state.targets.find(
        (t) =>
          t.kind === 'toggle' && (state as any).fruitStates.find((f: any) => f.id === t.value).picked !== add,
      )!;
      expect(fruit).toBeTruthy();
      const expected = Number(state.selectedCount) + (add ? 1 : -1);
      await tap(fruit);
      await expect.poll(async () => (await getGameState(frame)).selectedCount).toBe(expected);
      state = await getGameState(frame);
      await geometry();
    }
    if (level === 1) {
      await frame.getByRole('button', { name: 'Conferir', exact: true }).focus();
      await page.keyboard.press('Enter');
    } else {
      await tap(state.targets.find((t) => t.kind === 'action' && t.value === 'Conferir')!);
    }
    if (level % 3 === 0) await frame.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
});
