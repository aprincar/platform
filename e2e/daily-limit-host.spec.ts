import { test, expect } from '@playwright/test';
import { completeOnboarding, confirmAdult } from './helpers';

for (const behavior of ['omits', 'closes'] as const) {
  test(`host enforces the daily limit when a game ${behavior} its SDK session`, async ({ page }) => {
    await page.addInitScript((behavior) => {
      const descriptor = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage')!;
      Object.defineProperty(MessagePort.prototype, 'onmessage', {
        ...descriptor,
        set(handler: ((event: MessageEvent) => void) | null) {
          descriptor.set!.call(
            this,
            handler &&
              ((event: MessageEvent) => {
                if (event.data?.type === 'session.start') {
                  if (behavior === 'closes') {
                    handler.call(this, event);
                    handler.call(
                      this,
                      new MessageEvent('message', {
                        data: { type: 'session.complete', requestId: 'fixture-complete', payload: {} },
                      }),
                    );
                  }
                } else handler.call(this, event);
              }),
          );
        },
      });
    }, behavior);
    await completeOnboarding(page, 'Teste');
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['settings', 'sessions'], 'readwrite');
        const settings = tx.objectStore('settings');
        const selected = settings.get('selectedProfile');
        selected.onsuccess = () => {
          const profileId = selected.result.value;
          settings.put({ key: `dailyLimit:${profileId}`, value: 1 });
          tx.objectStore('sessions').put({
            id: 'host-limit-previous',
            profileId,
            extensionId: 'aprincar.counting-animals',
            startedAt: new Date(Date.now() - 58_000).toISOString(),
            durationSeconds: 58,
            endedAt: new Date().toISOString(),
          });
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    await page.goto('/play/aprincar.counting-animals');
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
      timeout: 12_000,
    });
    await expect(page.locator('iframe')).toHaveCount(0);
  });
}

test('background and help pause host time without deleting earlier segments', async ({ page }) => {
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  const hostRows = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const rows = await new Promise<Array<{ source?: string; endedAt?: string; durationSeconds?: number }>>(
        (resolve, reject) => {
          const request = db.transaction('sessions').objectStore('sessions').getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        },
      );
      db.close();
      return rows.filter((row) => row.source === 'host');
    });
  await expect.poll(async () => (await hostRows()).length).toBe(1);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await hostRows())[0]?.endedAt).toBeTruthy();
  const before = await hostRows();
  await page.waitForTimeout(1500);
  expect(await hostRows()).toEqual(before);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await hostRows()).length).toBe(2);
  await page.getByRole('button', { name: 'Como brincar' }).click();
  await expect.poll(async () => (await hostRows()).filter((row) => row.endedAt).length).toBe(2);
  await page.getByRole('button', { name: 'Voltar à brincadeira' }).click();
  await expect.poll(async () => (await hostRows()).length).toBe(3);
});

test('overlapping tabs count elapsed time once and both stop at the limit', async ({ page, context }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
  await completeOnboarding(page, 'Teste');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['settings', 'sessions'], 'readwrite');
      const settings = tx.objectStore('settings');
      const selected = settings.get('selectedProfile');
      selected.onsuccess = () => {
        const profileId = selected.result.value;
        settings.put({ key: `dailyLimit:${profileId}`, value: 1 });
        tx.objectStore('sessions').put({
          id: 'overlap-previous',
          profileId,
          extensionId: 'aprincar.counting-animals',
          startedAt: new Date(Date.now() - 40_000).toISOString(),
          durationSeconds: 40,
          endedAt: new Date().toISOString(),
        });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  const other = await context.newPage();
  await other.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  await other.goto('/play/aprincar.counting-animals');
  await expect(other.locator('iframe')).toHaveCount(1);
  await page.waitForTimeout(5200);
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect(other.locator('iframe')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(other.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
    timeout: 30_000,
  });
  await other.close();
});

test('parent history does not duplicate host time and remains reachable on mobile', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await completeOnboarding(page, 'Teste');
  await page.goto('/play/aprincar.counting-animals');
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('aprincar');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const rows = await new Promise<Array<{ source?: string }>>((resolve, reject) => {
            const request = db.transaction('sessions').objectStore('sessions').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          db.close();
          return rows.filter((row) => row.source === 'sdk').length;
        }),
      { timeout: 20_000 },
    )
    .toBe(1);
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await page.goto('/parent');
  await confirmAdult(page);
  await page.getByRole('button', { name: 'Linha do Tempo' }).click();
  const region = page.getByRole('region', { name: 'Histórico de brincadeiras' });
  await expect(region.locator('tbody tr')).toHaveCount(1);
  await expect(region).toBeVisible();
  await expect(page.getByText('Deslize para ver todas as colunas.')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('history-initial.png'), fullPage: true });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await region.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expect(region.getByRole('columnheader', { name: 'Situação' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('history-scrolled.png'), fullPage: true });
});
