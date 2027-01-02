import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

const names: Record<string, string> = {
  '●': 'círculo',
  '▲': 'triângulo',
  '■': 'quadrado',
  '◆': 'losango',
  '★': 'estrela',
};
for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 820, height: 1180 },
  { width: 1280, height: 800 },
]) {
  test(`pattern options work with keyboard at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await completeOnboarding(page, 'Teste');
    const { frame, iframe } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
    await waitForGameInput(frame);
    await iframe.screenshot({ path: testInfo.outputPath('before.png') });
    const initial = await getGameState(frame);
    const group = frame.getByRole('group', { name: 'Opções do padrão' });
    await expect(group).toBeVisible();
    await expect(frame.getByLabel('Peças do trem')).toContainText('Peças do trem:');
    const answer = group.getByRole('button', { name: `Escolher ${names[initial.challenge.answer]}` });
    await expect(answer).toBeVisible();
    const box = await answer.boundingBox();
    const frameBox = await iframe.boundingBox();
    expect(box).toBeTruthy();
    expect(frameBox).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(frameBox!.x);
    expect(box!.x + box!.width).toBeLessThanOrEqual(frameBox!.x + frameBox!.width + 1);
    await answer.focus();
    await expect(answer).toBeFocused();
    await iframe.screenshot({ path: testInfo.outputPath('focus.png') });
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
  });
}

test('keyboard retry and resize keep the same task and focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const wrong = initial.challenge.options.find((option: string) => option !== initial.challenge.answer)!;
  const wrongButton = frame.getByRole('button', { name: `Escolher ${names[wrong]}` });
  await wrongButton.focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await getGameState(frame)).attempts).toBe(1);
  await waitForGameInput(frame);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await getGameState(frame)).viewport?.portrait).toBe(false);
  await waitForGameInput(frame);
  const rotated = await getGameState(frame);
  expect(rotated.challenge).toEqual(initial.challenge);
  expect(rotated.attempts).toBe(1);
  await expect(frame.getByRole('button', { name: `Escolher ${names[wrong]}` })).toBeFocused();
  const answer = frame.getByRole('button', { name: `Escolher ${names[initial.challenge.answer]}` });
  await answer.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await getGameState(frame)).level).toBe(initial.level + 1);
});

test('tab navigation moves between neutral labels without identifying the answer', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await completeOnboarding(page, 'Teste');
  const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
  await waitForGameInput(frame);
  const buttons = frame.getByRole('group', { name: 'Opções do padrão' }).getByRole('button');
  expect(await buttons.count()).toBeGreaterThanOrEqual(2);
  const labels = await buttons.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
  expect(labels.every((label) => label?.startsWith('Escolher ') && !/corret|resposta/i.test(label))).toBe(
    true,
  );
  await buttons.nth(0).focus();
  await page.keyboard.press('Tab');
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(buttons.nth(0)).toBeFocused();
});

test.describe('touch selection', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('the canvas remains operable by touch with keyboard controls present', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await completeOnboarding(page, 'Teste');
    const { frame } = await openGame(page, 'aprincar.pattern-play', 'Trem dos Padrões');
    await waitForGameInput(frame);
    const state = await getGameState(frame);
    const target = state.targets.find(
      (item) => item.kind === 'choice' && item.value === state.challenge.answer,
    )!;
    const canvas = (await frame.locator('canvas').boundingBox())!;
    await page.touchscreen.tap(
      canvas.x + (target.x! / state.viewport!.width) * canvas.width,
      canvas.y + (target.y! / state.viewport!.height) * canvas.height,
    );
    await expect.poll(async () => (await getGameState(frame)).level).toBe(state.level + 1);
  });
});
