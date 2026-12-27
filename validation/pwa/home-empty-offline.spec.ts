import { expect, test } from '@playwright/test';
import { completeOnboarding } from '../../e2e/helpers';

// Only the production build registers a service worker. Exercise the real
// offline reload in the PWA suite, with no downloads or HTTP fallback.
test('offline home still explains when no game is prepared', async ({ page, context }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByText('Nenhum jogo preparado para uso offline.', { exact: false })).toBeVisible();
    await expect(page.locator('.approved-featured-grid [data-game-id]')).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
});
