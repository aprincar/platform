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
