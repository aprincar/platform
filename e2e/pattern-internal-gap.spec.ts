import { expect, test } from '@playwright/test';
import {
  completeOnboarding,
  getGameState,
  openGame,
  waitForGameInput,
  clickCanvasTarget,
  dragCanvasTarget,
} from './helpers';

const names: Record<string, string> = {
  '●': 'círculo',
  '▲': 'triângulo',
  '■': 'quadrado',
  '◆': 'losango',
  '★': 'estrela',
};
test.use({ hasTouch: true });
for (const [width, height] of [
  [320, 720],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
]) {
  test(`internal gap stays clear and can be completed at ${width}x${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Padrão');
    const { frame, iframe } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
    await waitForGameInput(frame);
    const first = await getGameState(frame);
    const firstAnswer = frame.getByRole('button', { name: `Escolher ${names[first.challenge.answer]}` });
    await firstAnswer.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const c = state.challenge;
    expect(c.missingIndex).toBeGreaterThanOrEqual(c.motif.length);
    expect(c.missingIndex).toBeLessThan(c.sequence.length);
    const expected = c.sequence.map((token: string) => names[token]);
    expected.splice(c.missingIndex, 0, 'espaço vazio');
    await expect(frame.getByLabel('Peças do trem')).toHaveText(
      `Peças do trem: ${expected.join(', ')}. Falta uma peça.`,
    );
    const slot = state.targets.find((target) => target.kind === 'drop-zone')!;
    const geometry = await frame.evaluate(() => (window.__APRINCAR_GAME_STATE__ as any).patternGeometry);
    expect(slot.w).toBeGreaterThanOrEqual(48);
    expect(slot.x! - slot.w! / 2).toBeGreaterThanOrEqual(0);
    expect(slot.x! + slot.w! / 2).toBeLessThanOrEqual(state.viewport!.width);
    for (let i = 0; i < geometry.positions.length; i++) {
      if (i === c.missingIndex) continue;
      const x = geometry.positions[i];
      expect(
        x + geometry.carWidth / 2 <= slot.x! - slot.w! / 2 + 0.01 ||
          x - geometry.carWidth / 2 >= slot.x! + slot.w! / 2 - 0.01,
      ).toBe(true);
    }
    // A clipped iframe screenshot can leave Chromium's touch coordinates in
    // the outer viewport space. Capture the full screen without changing the
    // touch interaction or its assertions.
    await expect(iframe).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath(`internal-${width}x${height}.png`) });
    if (width === 568) {
      const target = state.targets.find((item) => item.kind === 'choice' && item.value === c.answer)!;
      const canvas = (await frame.locator('canvas').boundingBox())!;
      await page.touchscreen.tap(
        canvas.x + (target.x! * canvas.width) / state.viewport!.width,
        canvas.y + (target.y! * canvas.height) / state.viewport!.height,
      );
    } else {
      const answer = frame.getByRole('button', { name: `Escolher ${names[c.answer]}` });
      await answer.focus();
      await page.keyboard.press('Space');
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(3);
  });
}

test('internal gap supports drag and a hint does not cover the empty wagon', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Padrão');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  let state = await getGameState(frame);
  await clickCanvasTarget(
    page,
    frame,
    state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await waitForGameInput(frame);
  state = await getGameState(frame);
  const wrong = state.targets.find((t) => t.kind === 'choice' && t.value !== state.challenge.answer)!;
  for (let i = 1; i <= 2; i++) {
    await clickCanvasTarget(page, frame, wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(i);
    await waitForGameInput(frame);
  }
  const slot = state.targets.find((t) => t.kind === 'drop-zone')!;
  const canvas = (await frame.locator('canvas').boundingBox())!;
  const left = canvas.x + ((slot.x! - slot.w! / 2) * canvas.width) / state.viewport!.width;
  const right = canvas.x + ((slot.x! + slot.w! / 2) * canvas.width) / state.viewport!.width;
  const bars = frame.locator('[data-pattern-unit]');
  expect(await bars.count()).toBeGreaterThan(0);
  for (const box of await bars.evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left, right: r.right };
    }),
  )) {
    const frameBox = (await frame.frameElement()).boundingBox();
    const offset = (await frameBox)!.x;
    expect(box.right + offset <= left + 1 || box.left + offset >= right - 1).toBe(true);
  }
  await dragCanvasTarget(
    page,
    frame,
    state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!,
    slot,
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(3);
});

test('ABC internal gap retains its rule and hint after a retry', async ({ page }, testInfo) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Padrão');
  const { frame, iframe } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  for (let level = 1; level <= 5; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const answer = state.targets.find((t) => t.kind === 'choice' && t.value === state.challenge.answer)!;
    await clickCanvasTarget(page, frame, answer);
    if (level === 3) {
      const dialog = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  await waitForGameInput(frame);
  const state = await getGameState(frame);
  const challenge = state.challenge as {
    motif: string[];
    sequence: string[];
    missingIndex: number;
    answer: string;
  };
  expect(challenge.motif).toHaveLength(3);
  expect(challenge.missingIndex).toBeLessThan(challenge.sequence.length);
  const full = [...challenge.sequence];
  full.splice(challenge.missingIndex, 0, challenge.answer);
  full.forEach((token, index) => expect(token).toBe(challenge.motif[index % 3]));
  const wrong = state.targets.find((t) => t.kind === 'choice' && t.value !== challenge.answer)!;
  for (let i = 1; i <= 2; i++) {
    await clickCanvasTarget(page, frame, wrong);
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(i);
    await waitForGameInput(frame);
  }
  await expect(frame.locator('[data-pattern-unit]')).not.toHaveCount(0);
  // A clipped capture can shift the next drag by the height of the host header.
  await expect(iframe).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath('internal-abc.png') });
  const answer = state.targets.find((t) => t.kind === 'choice' && t.value === challenge.answer)!;
  await dragCanvasTarget(
    page,
    frame,
    answer,
    state.targets.find((t) => t.kind === 'drop-zone')!,
  );
  const pause = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect.poll(async () => (await getGameState(frame)).level).toBe(7);
});
