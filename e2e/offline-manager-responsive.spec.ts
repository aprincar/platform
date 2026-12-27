import { expect, test } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

test('offline manager keeps status and actions usable at narrow and wide sizes', async ({ page }) => {
  await completeOnboarding(page, 'Visual');
  await page.getByRole('link', { name: 'Perfil', exact: true }).click();
  await page.getByRole('link', { name: /Área do responsável/ }).click();
  await confirmAdult(page);
  await page.getByRole('link', { name: /Gerenciador Offline/ }).click();
  if (await page.getByLabel('PIN do responsável').isVisible()) await confirmAdult(page);
  const row = page.getByRole('row').filter({ hasText: 'Conte os Bichos' });
  const refresh = page.getByRole('button', { name: 'Atualizar status' });
  for (const [width, height] of [
    [320, 720],
    [390, 844],
    [568, 320],
    [820, 1180],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const download = row.getByRole('button', { name: 'Baixar offline' });
    for (const control of [refresh, download]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.OFFLINE_MANAGER_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.OFFLINE_MANAGER_SCREENSHOTS}/manager-${width}x${height}.png`,
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 320, height: 720 });
  const download = row.getByRole('button', { name: 'Baixar offline' });
  await download.focus();
  await expect(download).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row.getByText('Offline pronto')).toBeVisible();
  const remove = row.getByRole('button', { name: 'Remover download' });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(row.getByRole('button', { name: 'Baixar offline' })).toBeVisible();
  await page.route('**/extensions/*/game.html', (route) => route.abort());
  await row.getByRole('button', { name: 'Baixar offline' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await refresh.click();
  const pendingRemove = row.getByRole('button', { name: 'Remover download' });
  const retry = row.getByRole('button', { name: 'Baixar offline' });
  await expect(pendingRemove).toBeVisible();
  for (const control of [pendingRemove, retry]) {
    const box = await control.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  if (process.env.OFFLINE_MANAGER_SCREENSHOTS) {
    await row.screenshot({ path: `${process.env.OFFLINE_MANAGER_SCREENSHOTS}/pending-320.png` });
  }
});
