import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Runs the actual compiled worker with a local marker appended to distinguish
// synthetic releases. This is not a test of two separately built releases.
test('compiled worker waits for explicit activation across two tabs and returns offline after A→B→A', async ({
  browser,
}) => {
  const root = path.resolve('apps/app/dist');
  let revision = 'A';
  const server: Server = createServer(async (request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(400).end();
      return;
    }
    try {
      let bytes = await readFile(file);
      if (relative === 'sw.js')
        bytes = Buffer.concat([bytes, Buffer.from(`\n/* synthetic-release:${revision} */\n`)]);
      const ext = path.extname(file);
      const mime: Record<string, string> = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.webmanifest': 'application/manifest+json',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.woff2': 'font/woff2',
      };
      response.writeHead(200, {
        'Content-Type': mime[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Local server unavailable');
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    const first = await context.newPage();
    await first.goto(`http://127.0.0.1:${address.port}/`);
    await first.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => first.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const second = await context.newPage();
    await second.goto(first.url());
    await expect.poll(() => second.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    for (const next of ['B', 'A']) {
      await second.evaluate(() => {
        (window as any).__oldController = navigator.serviceWorker.controller;
        (window as any).__sentinel = 'tab-was-not-reloaded';
      });
      revision = next;
      await first.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        (window as any).__oldController = navigator.serviceWorker.controller;
        await registration.update();
      });
      await expect
        .poll(() => first.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting)))
        .toBe(true);
      expect(
        await first.evaluate(() => navigator.serviceWorker.controller === (window as any).__oldController),
      ).toBe(true);
      await first.evaluate(async () =>
        (await navigator.serviceWorker.ready).waiting?.postMessage({ type: 'SKIP_WAITING' }),
      );
      await expect
        .poll(() =>
          first.evaluate(() => navigator.serviceWorker.controller !== (window as any).__oldController),
        )
        .toBe(true);
      await expect
        .poll(() => first.evaluate(() => navigator.serviceWorker.controller?.state))
        .toBe('activated');
      await expect
        .poll(() =>
          second.evaluate(() => navigator.serviceWorker.controller !== (window as any).__oldController),
        )
        .toBe(true);
      await expect
        .poll(() => second.evaluate(() => navigator.serviceWorker.controller?.state))
        .toBe('activated');
      expect(await second.evaluate(() => (window as any).__sentinel)).toBe('tab-was-not-reloaded');
    }
    await context.setOffline(true);
    await first.reload();
    await expect(first.locator('#root')).not.toBeEmpty();
  } finally {
    await context.close();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
