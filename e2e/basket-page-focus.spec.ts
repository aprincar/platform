import { expect, test } from '@playwright/test';
import { completeOnboarding, getGameState, openGame, waitForGameInput } from './helpers';

test('pagination keeps keyboard focus at both ends without changing attempts', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.addInitScript(() => {
    if (window !== window.top) Date.now = () => 1;
  });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
  await waitForGameInput(frame);
  const initial = await getGameState(frame);
  const next = frame.getByRole('button', { name: /Frutas disponíveis: página seguinte/ });
  const previous = frame.getByRole('button', { name: /Frutas disponíveis: página anterior/ });
  await expect(next).toBeEnabled();
  await next.focus();
  for (let i = 0; i < 10 && (await next.isEnabled()); i++) {
    await page.keyboard.press('Enter');
  }
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  expect(
    await next.evaluate((button) => {
      const style = getComputedStyle(button);
      return {
        opacity: style.opacity,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineColor: style.outlineColor,
      };
    }),
  ).toEqual({ opacity: '1', outlineStyle: 'solid', outlineWidth: '3px', outlineColor: 'rgb(20, 33, 63)' });
  await page.screenshot({ path: test.info().outputPath('last-page-focused.png') });
  const atEnd = await getGameState(frame);
  await page.keyboard.press('Enter');
  expect(await getGameState(frame)).toEqual(atEnd);
  await previous.focus();
  for (let i = 0; i < 10 && (await previous.isEnabled()); i++) {
    await page.keyboard.press('Enter');
  }
  await expect(previous).toBeDisabled();
  await expect(previous).toBeFocused();
  await page.screenshot({ path: test.info().outputPath('first-page-focused.png') });
  expect((await getGameState(frame)).attempts).toBe(initial.attempts);
  expect((await getGameState(frame)).selectedCount).toBe(initial.selectedCount);
});

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const)
  test(`a basket round is solved by keyboard alone at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 5);
    const { frame } = await openGame(page, 'aprincar.fruit-basket', 'Cesta de Frutas');
    await waitForGameInput(frame);
    const controls = frame.getByRole('group', { name: 'Controles da cesta' });
    const before = await getGameState(frame);
    const { operation, startCount, answer } = before.challenge as unknown as {
      operation: string;
      startCount: number;
      answer: number;
    };
    const removing = operation === 'subtract';
    for (let count = startCount; count !== answer; count += removing ? -1 : 1) {
      await controls
        .getByRole('button', { name: removing ? /^Retirar fruta/ : /^Colocar fruta/ })
        .first()
        .focus();
      await page.keyboard.press(count % 2 ? 'Enter' : 'Space');
      await expect
        .poll(async () => (await getGameState(frame)).selectedCount)
        .toBe(count + (removing ? -1 : 1));
    }
    const check = controls.getByRole('button', { name: 'Conferir' });
    await check.focus();
    expect(await check.evaluate((button) => getComputedStyle(button).opacity)).toBe('1');
    await page.screenshot({ path: test.info().outputPath('check-focused.png') });
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await getGameState(frame)).level).toBe(before.level + 1);
    // The next round keeps the keyboard inside the game.
    await expect(controls.getByRole('button').first()).toBeFocused();
  });
