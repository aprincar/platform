import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

test('progress tabs follow keyboard navigation and identify the current panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste', 7);
  await page.getByRole('link', { name: 'Progresso', exact: true }).last().click();
  const skills = page.getByRole('tab', { name: 'Habilidades' });
  const time = page.getByRole('tab', { name: 'Tempo' });
  const achievements = page.getByRole('tab', { name: 'Conquistas' });
  await expect(skills).toHaveAttribute('aria-selected', 'true');
  await skills.focus();
  await page.keyboard.press('ArrowRight');
  await expect(time).toBeFocused();
  await expect(time).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveAttribute(
    'aria-labelledby',
    (await time.getAttribute('id')) ?? '',
  );
  await page.keyboard.press('ArrowLeft');
  await expect(skills).toBeFocused();
  await page.keyboard.press('End');
  await expect(time).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(achievements).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(skills).toBeFocused();
  await page.keyboard.press('Home');
  await expect(achievements).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(time).toBeFocused();
  await expect(skills).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tabpanel')).toBeFocused();
});

for (const [width, height] of [
  [320, 720],
  [390, 844],
  [568, 320],
  [820, 1180],
  [1280, 800],
]) {
  test(`progress tabs remain visible and usable at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await completeOnboarding(page, 'Teste', 7);
    await page.getByRole('link', { name: 'Progresso', exact: true }).last().click();
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    const tablist = page.getByRole('tablist', { name: 'Visualização do progresso' });
    const tablistBox = (await tablist.boundingBox())!;
    for (const tab of await tabs.all()) {
      const box = (await tab.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(tablistBox.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(tablistBox.x + tablistBox.width + 1);
    }
    await page.getByRole('tab', { name: 'Tempo' }).click();
    await expect(page.getByRole('tabpanel')).toContainText('hoje');
    await page.screenshot({
      path: test.info().outputPath(`progress-${width}x${height}.png`),
      fullPage: true,
    });
  });
}
