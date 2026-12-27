import { test, expect } from '@playwright/test';
import { completeOnboarding } from './helpers';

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
          startedAt: new Date(Date.now() - 52_000).toISOString(),
          durationSeconds: 52,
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
    timeout: 15_000,
  });
  await expect(other.getByRole('heading', { name: 'Você já brincou bastante hoje.' })).toBeVisible({
    timeout: 15_000,
  });
  await other.close();
});
