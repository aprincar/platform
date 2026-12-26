import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult, openGame, waitForGameInput } from './helpers';
test.use({ actionTimeout: 12000 });

test('offline download recovers from a full extension cache without losing another download', async ({
  page,
  context,
}) => {
  await completeOnboarding(page, 'Teste offline');
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();

  const prepared = page.locator('[data-game-id="aprincar.color-match"]');
  await prepared.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(prepared.getByText('Offline pronto')).toBeVisible();
  const target = page.locator('[data-game-id="aprincar.counting-animals"]');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    const originalAdd = IDBObjectStore.prototype.add;
    Object.defineProperty(window, '__restoreAprincarQuotaFixture', {
      configurable: true,
      value: () => {
        IDBObjectStore.prototype.put = original;
        IDBObjectStore.prototype.add = originalAdd;
      },
    });
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'extensionCache')
        throw new DOMException('Fixture: browser quota full', 'QuotaExceededError');
      return Reflect.apply(original, this, args);
    };
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'extensionCache')
        throw new DOMException('Fixture: browser quota full', 'QuotaExceededError');
      return Reflect.apply(originalAdd, this, args);
    };
  });
  const quotaMessage = 'Espaço insuficiente neste dispositivo. Libere downloads pelo gerenciador offline.';
  await target.getByRole('button', { name: 'Disponibilizar offline' }).click();
  await expect(target.getByRole('status')).toHaveText(quotaMessage);
  await expect(target.getByText('Offline pronto')).toHaveCount(0);
  await expect(prepared.getByText('Offline pronto')).toBeVisible();

  // The protected manager must report the same failure, then let the adult retry.
  await page.getByRole('link', { name: 'Perfil', exact: true }).click();
  await page.getByRole('link', { name: /Área do responsável/ }).click();
  await confirmAdult(page);
  await page.getByRole('link', { name: /Gerenciador Offline/ }).click();
  const adultGate = page.getByRole('textbox', { name: /Quanto é/ });
  if (await adultGate.isVisible()) await confirmAdult(page);
  await expect(page.getByRole('heading', { name: 'Gerenciador Offline' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Conte os Bichos' });
  await row.getByRole('button', { name: 'Baixar offline' }).click();
  await expect(page.getByRole('alert')).toHaveText(quotaMessage);
  await expect(row.getByText('Offline pronto')).toHaveCount(0);
  await page.evaluate(() => {
    const restore = (window as unknown as { __restoreAprincarQuotaFixture: () => void })
      .__restoreAprincarQuotaFixture;
    restore();
  });
  await row.getByRole('button', { name: 'Baixar offline' }).click();
  await expect(row.getByText('Offline pronto')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(
    page.getByRole('row').filter({ hasText: 'Mundo das Cores' }).getByText('Offline pronto'),
  ).toBeVisible();
  await page.reload();
  await confirmAdult(page);
  await expect(row.getByText('Offline pronto')).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Mundo das Cores' }).getByText('Offline pronto'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Jogos', exact: true }).click();
  await context.setOffline(true);
  const { frame } = await openGame(page, 'aprincar.counting-animals', 'Conte os Bichos');
  await waitForGameInput(frame);
});
