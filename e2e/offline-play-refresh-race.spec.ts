import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
test('an older game launch cannot overwrite a newer requested download', async ({ page, context }) => {
  const manifest = {
    manifestVersion: 1,
    id: 'aprincar.refresh-fixture',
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
  const sha = (value: string) => createHash('sha256').update(value).digest('hex');
  const entry = (revision: string) => ({
    id: manifest.id,
    version: manifest.version,
    publisher: manifest.publisher,
    name: manifest.name,
    trust: 'official',
    skills: [],
    manifestUrl: `/refresh-fixture/${revision}/manifest.json`,
    entryUrl: `/refresh-fixture/${revision}/game.html`,
    integrity: sha(`<h1>${revision}</h1>`),
    manifestIntegrity: sha(JSON.stringify(manifest)),
  });
  const old = entry('old'),
    newer = entry('new');
  let release!: () => void, started!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const startedPromise = new Promise<void>((resolve) => {
    started = resolve;
  });
  await context.route('**/refresh-fixture/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/old/')) {
      started();
      await hold;
    }
    if (url.endsWith('manifest.json')) await route.fulfill({ json: manifest });
    else
      await route.fulfill({
        contentType: 'text/html',
        body: url.includes('/old/') ? '<h1>old</h1>' : '<h1>new</h1>',
      });
  });
  await page.goto('/');
  const second = await context.newPage();
  await second.goto('/');
  await page.evaluate(
    async ({ root, id }) => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
      await db.settings.put({ key: `offlineDownloadIntentV1:${id}`, value: 'fixture-intent' });
    },
    { root: process.cwd(), id: manifest.id },
  );
  const refresh = (target: typeof page, row: typeof old) =>
    target.evaluate(async (value) => {
      const { refreshRequestedDownload } = await import('/src/offline-download.ts');
      return refreshRequestedDownload(value as any).catch(() => false);
    }, row);
  const olderResult = page.evaluate(async (value) => {
    const { extensionManager } = await import('/src/app-store.tsx');
    return (await extensionManager.resolve(value as any)).html;
  }, old);
  await startedPromise;
  expect(await refresh(second, newer)).toBe(true);
  release();
  expect(await olderResult).toBe('<h1>old</h1>');
  const cached = await page.evaluate(
    async ({ root, id }) => {
      const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
      const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
      return (await db.extensionCache.get(`${id}@1.0.0`))?.html;
    },
    { root: process.cwd(), id: manifest.id },
  );
  expect(cached).toBe('<h1>new</h1>');
  await second.close();
});
