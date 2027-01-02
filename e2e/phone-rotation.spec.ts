import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput, type GameTarget } from './helpers';

// A real phone also fires the orientation event, which a resized window does not.
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });

const state = (frame: Frame) => getGameState(frame) as Promise<any>;

async function tap(page: Page, frame: Frame, target: GameTarget) {
  const { viewport } = await state(frame);
  const box = (await frame.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(
    box.x + (target.x! * box.width) / viewport.width,
    box.y + (target.y! * box.height) / viewport.height,
  );
}

async function turn(page: Page, frame: Frame, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await expect
    .poll(async () => {
      const { viewport, inputReady } = await state(frame);
      const inner = await frame.evaluate(() => [innerWidth, innerHeight] as const);
      return (
        inputReady &&
        viewport.portrait === height >= width &&
        Math.abs(viewport.width - inner[0]) < 2 &&
        Math.abs(viewport.height - inner[1]) < 2
      );
    })
    .toBe(true);
  const { viewport, targets } = await state(frame);
  for (const target of targets as GameTarget[]) {
    expect(target.x! - target.w! / 2, String(target.value)).toBeGreaterThanOrEqual(-1);
    expect(target.x! + target.w! / 2, String(target.value)).toBeLessThanOrEqual(viewport.width + 1);
    expect(target.y! - target.h! / 2, String(target.value)).toBeGreaterThanOrEqual(-1);
    expect(target.y! + target.h! / 2, String(target.value)).toBeLessThanOrEqual(viewport.height + 1);
  }
}

const action = (current: any, value: string) =>
  current.targets.find((target: GameTarget) => target.kind === 'action' && target.value === value);
const picked = (current: any) =>
  current.fruitStates
    .filter((fruit: any) => fruit.picked)
    .sort((a: any, b: any) => a.basketIndex - b.basketIndex);

test('the basket keeps the round when the phone turns, and it can be finished', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
  await waitForGameInput(frame);
  const start = await state(frame);
  const answer = Number(start.challenge.answer);
  // One fruit too many: the mistake, its message and the order must survive.
  const order = start.fruitStates
    .slice(0, answer + 1)
    .map((fruit: any) => fruit.id)
    .reverse();
  for (const [index, id] of order.entries()) {
    const current = await state(frame);
    await tap(
      page,
      frame,
      current.targets.find((target: GameTarget) => target.kind === 'toggle' && target.value === id),
    );
    await expect.poll(async () => (await state(frame)).selectedCount).toBe(index + 1);
  }
  await tap(page, frame, action(await state(frame), 'Conferir'));
  await expect.poll(async () => (await state(frame)).lastResult).toBe('failure');
  await waitForGameInput(frame);
  const last = frame.getByRole('button', { name: 'Retirar', exact: true });
  await last.focus();

  for (const [width, height] of [
    [844, 340],
    [390, 780],
    [568, 320],
    [820, 1180],
    [1180, 820],
    [390, 780],
    [844, 340],
  ] as const) {
    await turn(page, frame, width, height);
    const current = await state(frame);
    expect(current).toMatchObject({
      level: start.level,
      challenge: start.challenge,
      attempts: 1,
      selectedCount: answer + 1,
      lastResult: 'failure',
    });
    expect(picked(current).map((fruit: any) => fruit.id)).toEqual(order);
    await expect(frame.getByRole('status')).toHaveText('Conte de novo as frutas da cesta.');
    await expect(frame.locator('.aprincar-basket-counter')).toHaveText(`Na cesta: ${answer + 1}`);
    await expect(last).toBeFocused();
    await page.screenshot({ path: info.outputPath(`basket-${width}x${height}.png`) });
  }
  await tap(page, frame, action(await state(frame), 'Retirar'));
  await expect.poll(async () => (await state(frame)).selectedCount).toBe(answer);
  await tap(page, frame, action(await state(frame), 'Conferir'));
  await expect.poll(async () => (await state(frame)).level).toBe(start.level + 1);
});

test('turning during an addition does not count the moves twice', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
  for (let level = 1; level <= 5; level++) {
    await expect.poll(async () => (await state(frame)).level).toBe(level);
    await waitForGameInput(frame);
    const { challenge } = await state(frame);
    if (level === 5) expect(challenge.operation).toBe('add');
    const size = level % 2 ? ([844, 340] as const) : ([390, 780] as const);
    for (let count = Number(challenge.startCount); count < Number(challenge.answer); count++) {
      const current = await state(frame);
      const free = current.fruitStates.find((fruit: any) => !fruit.picked).id;
      const target = current.targets.find(
        (item: GameTarget) => item.kind === 'toggle' && item.value === free,
      );
      await tap(page, frame, target);
      await expect.poll(async () => (await state(frame)).selectedCount).toBe(count + 1);
      if (count === Number(challenge.startCount)) await turn(page, frame, ...size);
    }
    await tap(page, frame, action(await state(frame), 'Conferir'));
    await expect.poll(async () => (await state(frame)).lastResult).toBe('success');
    if (level % 3 === 0)
      await frame
        .getByRole('dialog', { name: 'Vamos parar por aqui?' })
        .getByRole('button', { name: 'Continuar', exact: true })
        .click();
  }
});

test('every turn redraws the painting studio with its tools in reach', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.paint-free', 'Pintura Livre');
  await waitForGameInput(frame);
  for (const [index, [width, height]] of (
    [
      [844, 340],
      [390, 780],
      [640, 320],
      [390, 780],
      [1180, 820],
      [820, 1180],
    ] as const
  ).entries()) {
    await turn(page, frame, width, height);
    await page.screenshot({ path: info.outputPath(`paint-${index}-${width}x${height}.png`) });
  }
});
