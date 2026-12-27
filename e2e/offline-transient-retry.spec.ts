import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
test('a transient update failure can be retried while the device remains online', async ({ page }) => {
  const manifest = {
    manifestVersion: 1,
    id: 'aprincar.fixture-retry',
    kind: 'game',
    version: '1.0.0',
    publisher: 'aprincar',
    name: { 'pt-BR': 'Teste' },
    engines: { aprincar: '^1.0.0', sdkProtocol: 1 },
    entrypoints: { game: 'game.html' },
    permissions: [],
    optionalPermissions: [],
    contributes: { skills: [] },
    offline: true,
    bundleMode: 'single-html',
  };
  const html = '<h1>Offline fixture</h1>';
  const sha = (value: string) => createHash('sha256').update(value).digest('hex');
  const entry = {
    id: manifest.id,
    version: manifest.version,
    publisher: manifest.publisher,
    name: manifest.name,
    trust: 'official',
    skills: [],
    manifestUrl: '/fixture-offline/manifest.json',
    entryUrl: '/fixture-offline/game.html',
    integrity: sha(html),
    manifestIntegrity: sha(JSON.stringify(manifest)),
  };
  let unavailable = true;
  let requests = 0;
  await page.route('**/fixture-offline/**', (route) => {
    requests++;
    if (unavailable) return route.fulfill({ status: 503, body: 'temporarily unavailable' });
    if (route.request().url().endsWith('manifest.json')) return route.fulfill({ json: manifest });
    return route.fulfill({ status: 200, body: html, contentType: 'text/html' });
  });
  await page.goto('/');
  await page.evaluate(
    async ({ entry, root }) => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
      await db.settings.put({ key: `offlineDownloadIntentV1:${entry.id}`, value: 'fixture-intent' });
    },
    { entry, root: process.cwd() },
  );
  const ready = () =>
    page.evaluate(async (entry) => {
      const { isOfflineReady } = await import('/src/app-store.tsx');
      return isOfflineReady(entry as any);
    }, entry);
  expect(await Promise.all([ready(), ready()])).toEqual([false, false]);
  expect(requests).toBe(2);
  unavailable = false;
  expect(await ready()).toBe(true);
  expect(requests).toBe(4);
});
