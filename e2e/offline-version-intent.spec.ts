import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test('explicit download survives version changes and removal wins over an in-flight update', async ({
  page,
  context,
  request,
}) => {
  await page.goto('/');
  const entries = await (await request.get('/registry.json')).json();
  const old = entries.find((entry: { id: string }) => entry.id === 'aprincar.counting-animals');
  const manifest = await (await request.get(old.manifestUrl)).json();
  const html = await (await request.get(old.entryUrl)).text();
  const next = { ...old, version: '9.9.9' };
  manifest.version = next.version;
  next.manifestIntegrity = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  await page.evaluate(async (entry) => {
    const { requestOfflineDownload } = await import('/src/offline-download.ts');
    await requestOfflineDownload(entry);
  }, old);
  let release!: () => void;
  let started!: () => void;
  const startedPromise = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  await page.route('**/manifest.json', async (route) => {
    if (new URL(route.request().url()).pathname === next.manifestUrl) {
      if (++reads === 2) started();
      await held;
      await route.fulfill({ json: manifest });
    } else await route.continue();
  });
  const update = page.evaluate(async (entry) => {
    const { refreshRequestedDownload } = await import('/src/offline-download.ts');
    const { extensionManager } = await import('/src/app-store.tsx');
    const [refresh] = await Promise.all([
      refreshRequestedDownload(entry).catch(() => false),
      extensionManager.resolve(entry),
    ]);
    return refresh;
  }, next);
  await startedPromise;
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(async (entry) => {
    const { removeOfflineDownload } = await import('/src/offline-download.ts');
    await removeOfflineDownload(entry);
  }, old);
  release();
  expect(await update).toBe(false);
  expect(
    await other.evaluate(async (entry) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('aprincar');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(['settings', 'extensionCache'], 'readonly');
      const read = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const intent = await read(
        transaction.objectStore('settings').get(`offlineDownloadIntentV1:${entry.id}`),
      );
      const rows = await read(transaction.objectStore('extensionCache').index('manifest.id').count(entry.id));
      database.close();
      return { intent, rows };
    }, old),
  ).toEqual({ intent: { key: `offlineDownloadIntentV1:${old.id}`, value: false }, rows: 0 });
  // Explicit re-download can subsequently update to a new version and roll back.
  await page.unrouteAll();
  expect(
    await page.evaluate(async (entry) => {
      const { refreshRequestedDownload } = await import('/src/offline-download.ts');
      return refreshRequestedDownload(entry);
    }, next),
  ).toBe(false);
  await page.evaluate(async (entry) => {
    const { requestOfflineDownload } = await import('/src/offline-download.ts');
    await requestOfflineDownload(entry);
  }, old);
  await page.route('**/manifest.json', (route) =>
    new URL(route.request().url()).pathname === next.manifestUrl
      ? route.fulfill({ json: manifest })
      : route.continue(),
  );
  expect(
    await page.evaluate(async (entry) => {
      const { refreshRequestedDownload } = await import('/src/offline-download.ts');
      return refreshRequestedDownload(entry);
    }, next),
  ).toBe(true);
  await page.unrouteAll();
  expect(
    await page.evaluate(async (entry) => {
      const { refreshRequestedDownload } = await import('/src/offline-download.ts');
      return refreshRequestedDownload(entry);
    }, old),
  ).toBe(true);
  expect(html.length).toBeGreaterThan(0);
});
