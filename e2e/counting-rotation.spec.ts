import { expect, test, type Frame, type Page } from '@playwright/test';
import { completeOnboarding, confirmAdult, getGameState, openGame, waitForGameInput } from './helpers';
import { exportData } from './profile-backup';

test.use({ hasTouch: true });

async function resize(page: Page, frame: Frame, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const area = await page
    .locator('iframe')
    .evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight }));
  await expect.poll(async () => (await getGameState(frame)).viewport).toMatchObject(area);
  const rectangles = await frame
    .getByRole('group')
    .getByRole('button')
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
        return { left, right, top, bottom, width, height };
      }),
    );
  const state = await getGameState(frame);
  expect(rectangles).toHaveLength(state.targets.length);
  for (const [index, a] of rectangles.entries()) {
    expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(48);
    expect(Math.min(a.left, a.top)).toBeGreaterThanOrEqual(0);
    expect(a.bottom).toBeLessThanOrEqual(area.height);
    expect(a.right).toBeLessThanOrEqual(area.width);
    for (const b of rectangles.slice(index + 1))
      expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
  }
  return state;
}

test('rotating keeps the same count, choices, feedback and keyboard focus', async ({ page }, info) => {
  await completeOnboarding(page, 'Teste', 5);
  // The first round has three animals at seed 1112, without changing the host clock.
  await page.addInitScript(() => {
    if (window !== window.top) Date.now = () => 1015;
  });
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const animals = frame.getByRole('button', { name: 'Contar bicho' });
  const status = frame.getByRole('status');
  await expect(animals).toHaveCount(3);
  await animals.last().press('Space');
  await animals.first().press('Space');
  await expect(status).toHaveText('Bichos contados: 2');
  const wrong = frame.getByRole('button', { name: 'Resposta: 2', exact: true });
  await wrong.press('Enter');
  await expect(status).toContainText('Tente outra vez');
  for (const [step, [width, height]] of (
    [
      [320, 568],
      [568, 320],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1440, 900],
      [320, 568],
    ] as const
  ).entries()) {
    const state = await resize(page, frame, width, height);
    await waitForGameInput(frame);
    expect(state).toMatchObject({
      level: 1,
      challenge: initial.challenge,
      lastResult: 'failure',
      attempts: 1,
      tappedAnimals: 2,
    });
    await expect(wrong).toBeFocused();
    await expect(status).toContainText('Tente outra vez');
    await expect(animals.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(animals.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(animals.nth(1)).toHaveAttribute('aria-pressed', 'false');
    await page.screenshot({ path: info.outputPath('count-' + step + '-' + width + '.png'), scale: 'css' });
  }
  for (const [animal, total] of [
    [animals.last(), 2],
    [animals.nth(1), 3],
  ] as const) {
    const box = (await animal.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => getGameState(frame)).toMatchObject({ tappedAnimals: total });
  }
  await frame.getByRole('button', { name: 'Resposta: 3' }).press('Space');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await expect(status).toHaveText('Bichos contados: 0');
  await expect(animals.first()).toHaveAttribute('aria-pressed', 'false');
});

test('a pending answer stays locked during rotation and is recorded once', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
  // Delay only delivery of the actual persisted acknowledgement to the scene.
  await frame.evaluate(() => {
    const local = window as unknown as {
      aprincar: { evidence: { submit: (payload: unknown) => Promise<unknown> } };
      releaseCountingEvidence?: () => void;
    };
    const submit = local.aprincar.evidence.submit;
    local.aprincar.evidence.submit = async (payload) => {
      const result = await submit(payload);
      await new Promise<void>((resolve) => {
        local.releaseCountingEvidence = resolve;
      });
      return result;
    };
  });
  const initial = await getGameState(frame);
  const choice = frame.getByRole('button', { name: 'Resposta: ' + initial.challenge.answer, exact: true });
  await choice.press('Enter');
  await expect
    .poll(() =>
      frame.evaluate(() =>
        Boolean((window as unknown as { releaseCountingEvidence?: () => void }).releaseCountingEvidence),
      ),
    )
    .toBe(true);
  const state = await resize(page, frame, 568, 320);
  expect(state).toMatchObject({
    level: 1,
    challenge: initial.challenge,
    evidenceStatus: 'pending',
    inputReady: false,
  });
  await expect(frame.locator('.aprincar-game-feedback')).toContainText('Guardando resposta');
  await choice.press('Enter');
  await frame.evaluate(() =>
    (window as unknown as { releaseCountingEvidence: () => void }).releaseCountingEvidence(),
  );
  await expect.poll(async () => (await getGameState(frame)).level).toBe(2);
  await page.goto('/settings');
  await confirmAdult(page);
  const { evidence, rewards } = await exportData(page);
  expect(evidence).toHaveLength(1);
  expect(rewards).toHaveLength(1);
});

test('comparison retains the pairs, assistance and selected group across landscape and back', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  for (let level = 1; level <= 6; level++) {
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    await frame
      .getByRole('button', { name: 'Resposta: ' + state.challenge.answer, exact: true })
      .press('Enter');
    if (level % 3 === 0) {
      const choice = frame.getByRole('dialog', { name: 'Vamos parar por aqui?' });
      await expect(choice).toBeVisible();
      expect((await getGameState(frame)).level).toBe(level);
      await choice.getByRole('button', { name: 'Continuar', exact: true }).click();
    }
    await expect.poll(async () => (await getGameState(frame)).level).toBe(level + 1);
  }
  await waitForGameInput(frame);
  const start = await getGameState(frame);
  const choices = frame.getByRole('group', { name: /Compare os grupos/ }).getByRole('button');
  const answer = ['left', 'right', 'equal'].indexOf(String(start.challenge.answer));
  const wrong = choices.nth((answer + 1) % 3);
  for (let attempt = 1; attempt <= 2; attempt++) {
    await wrong.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).attempts).toBe(attempt);
    await waitForGameInput(frame);
  }
  const badges = frame.locator('[data-comparison-pair]');
  const pairs = await badges.allTextContents();
  expect(pairs.length).toBeGreaterThan(0);
  for (const [width, height] of [
    [568, 320],
    [320, 568],
  ] as const) {
    const state = await resize(page, frame, width, height);
    await waitForGameInput(frame);
    expect(state).toMatchObject({ level: 7, challenge: start.challenge, lastResult: 'failure', attempts: 2 });
    await expect(wrong).toBeFocused();
    expect(await badges.allTextContents()).toEqual(pairs);
    await expect(frame.locator('.aprincar-game-feedback')).toContainText('pares');
    await page.screenshot({ path: info.outputPath('pairs-' + width + '.png'), scale: 'css' });
  }
  await choices.nth(answer).tap();
  await expect.poll(async () => (await getGameState(frame)).level).toBe(8);
  await page.goto('/settings');
  await confirmAdult(page);
  const { evidence } = await exportData(page);
  expect(evidence).toHaveLength(9);
  expect(evidence).toContainEqual(
    expect.objectContaining({
      skillId: 'math.compare.quantities',
      result: 'success',
      attempts: 3,
      assistance: 'hint',
      independent: false,
      metadata: expect.objectContaining({ scaffold: true }),
    }),
  );
});
