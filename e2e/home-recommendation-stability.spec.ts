import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';

test('recommendation storage failure leaves an accessible fallback instead of an endless loading state', async ({
  page,
}) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.addInitScript(() => {
    for (const method of ['getAll', 'getAllKeys', 'openCursor', 'openKeyCursor'] as const) {
      const original = IDBIndex.prototype[method];
      (IDBIndex.prototype as any)[method] = function (this: IDBIndex, ...args: unknown[]) {
        if (this.objectStore.name === 'evidence') throw new Error('Synthetic evidence read failure');
        return Reflect.apply(original, this, args);
      };
    }
  });
  await page.reload();
  await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByRole('status').filter({ hasText: 'Preparando os jogos' })).toHaveCount(0);
  await expect(page.locator('.approved-featured-grid [data-game-id]').first()).toBeVisible();
  await expect(page.getByText('Para começar agora')).toBeVisible();
});

test('unknown and youngest ages do not expose game cards after recommendations settle', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  const changeAge = async (age: number | null) => {
    await page.evaluate(async (value) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction('profiles', 'readwrite');
      const request = tx.objectStore('profiles').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const profile = cursor.value;
        if (value === null) delete profile.age;
        else profile.age = value;
        cursor.update(profile);
      };
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, age);
    await page.reload();
    await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('.approved-featured-grid [data-game-id]')).toHaveCount(0);
  };
  await changeAge(null);
  await expect(page.getByText('Peça ajuda a um responsável')).toBeVisible();
  await changeAge(2);
  await expect(page.getByRole('heading', { name: 'Brincar juntos' })).toBeVisible();
  await changeAge(3);
  await expect(page.getByRole('heading', { name: 'Brincar juntos' })).toBeVisible();
});

test('home never shows a provisional card order while recommendations are loading', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('aprincar');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const profiles = await new Promise<Array<{ id: string }>>((resolve, reject) => {
      const request = db.transaction('profiles').objectStore('profiles').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('evidence', 'readwrite');
    const store = tx.objectStore('evidence');
    for (let i = 0; i < 10000; i++) {
      store.put({
        id: `synthetic-${i}`,
        profileId: profiles[0].id,
        gameId: 'aprincar.counting-animals',
        sessionId: `synthetic-session-${Math.floor(i / 3)}`,
        skillId: 'math.counting.1-10',
        result: i % 4 ? 'success' : 'failure',
        independent: true,
        assistance: 'none',
        difficulty: 0.5,
        confidence: 0.5,
        attempts: 1,
        trust: 'official',
        occurredAt: new Date(Date.now() - (i % 90) * 86400000).toISOString(),
      });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.addInitScript(() => {
    (window as any).__visibleCardOrders = [];
    const observe = () => {
      const grid = document.querySelector('.approved-featured-grid');
      if (grid && getComputedStyle(grid).visibility === 'visible') {
        const cards = [...grid.querySelectorAll('[data-game-id]')].map((card) =>
          card.getAttribute('data-game-id'),
        );
        if (cards.length) {
          const orders = (window as any).__visibleCardOrders as string[];
          const order = cards.join(',');
          if (orders[orders.length - 1] !== order) orders.push(order);
        }
      }
      requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.reload();
  await expect(page.locator('.approved-featured-grid [data-game-id]').first()).toBeVisible({
    timeout: 30000,
  });
  await page.waitForTimeout(2000);
  const orders = await page.evaluate(() => (window as any).__visibleCardOrders as string[]);
  expect(orders).toHaveLength(1);
});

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

test('Home refreshes requested downloads without treating a key as offline proof', async ({ page }) => {
  await completeOnboarding(page, 'Teste', 5);
  await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
  const wanted = 'aprincar.counting-animals';
  const removed = 'aprincar.color-match';
  const stored = async () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise<IDBValidKey[]>((resolve, reject) => {
          const query = db
            .transaction('extensionCache')
            .objectStore('extensionCache')
            .index('manifest.id')
            .getAllKeys();
          query.onsuccess = () => resolve(query.result);
          query.onerror = () => reject(query.error);
        });
      } finally {
        db.close();
      }
    });
  expect(await stored()).toEqual([]);
  await page.evaluate(
    async ({ wanted, removed }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction('settings', 'readwrite');
          tx.objectStore('settings').put({
            key: 'offlineDownloadIntentV1:' + wanted,
            value: crypto.randomUUID(),
          });
          tx.objectStore('settings').put({ key: 'offlineDownloadIntentV1:' + removed, value: false });
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    },
    { wanted, removed },
  );
  await page.reload();
  await expect(page.locator('.approved-featured-loading')).toHaveAttribute('aria-busy', 'false');
  const keys = await stored();
  expect(keys).toHaveLength(1);
  expect(String(keys[0])).toMatch(/^aprincar\.counting-animals@/);
});
