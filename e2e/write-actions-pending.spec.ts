import { expect, test } from '@playwright/test';
import { completeOnboarding, openGame, waitForGameInput } from './helpers';

test('writing actions announce pending assessment and retain focus through rotation', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 5);
  const { frame } = await openGame(page, 'aprincar.write-a', 'Ateliê de Letras');
  await waitForGameInput(frame);
  await frame.evaluate(() => {
    const sdk = (window as any).aprincar;
    const original = sdk.capability.request;
    (window as any).__calls = 0;
    sdk.capability.request = function (name: string, ...args: unknown[]) {
      if (name !== 'handwriting.evaluate') return original.call(this, name, ...args);
      (window as any).__calls++;
      return new Promise((resolve, reject) => {
        (window as any).__release = () => original.call(this, name, ...args).then(resolve, reject);
      });
    };
  });
  const check = frame.getByRole('button', { name: 'Conferir', exact: true });
  const clear = frame.getByRole('button', { name: 'Limpar', exact: true });
  await check.focus();
  await page.keyboard.press('Enter');
  await expect(check).toHaveAttribute('aria-disabled', 'true');
  await expect(clear).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  expect(await frame.evaluate(() => (window as any).__calls)).toBe(1);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(check).toBeFocused();
  await page.screenshot({ path: info.outputPath('pending-focus.png') });
  await frame.evaluate(() => (window as any).__release());
  await expect(check).not.toHaveAttribute('aria-disabled', 'true');
  await expect(check).toBeFocused();
  await expect(frame.getByRole('status')).toContainText('Continue o traço e confira.');
});
