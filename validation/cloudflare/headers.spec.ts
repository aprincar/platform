import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';

test('native shell, worker, registries and official assets retain MIME, security headers and game integrity', async ({
  request,
}) => {
  const read = async (path: string, mime: string) => {
    const response = await request.get(path, { headers: { Accept: mime } });
    expect(response.status(), path).toBe(200);
    const h = response.headers();
    expect(h['content-type'], path).toContain(mime);
    expect(h['x-content-type-options'], path).toBe('nosniff');
    expect(h['referrer-policy'], path).toBe('no-referrer');
    expect(h['permissions-policy'], path).toContain('camera=(), microphone=(), geolocation=()');
    expect(h['content-security-policy'], path).toContain("frame-ancestors 'none'");
    if (!path.includes('/assets/')) expect(h['cache-control'], path).toBe('no-cache');
    if (path.startsWith('/extensions/')) expect(h['content-security-policy'], path).toContain('; sandbox');
    return response;
  };
  const app = await read('/app/', 'text/html');
  const appPolicy = app.headers()['content-security-policy'];
  expect(appPolicy).toContain("worker-src 'self'");
  for (const path of ['/app/index.html', '/app/play/aprincar.counting-animals']) {
    expect((await read(path, 'text/html')).headers()['content-security-policy']).toBe(appPolicy);
  }
  const hub = await read('/hub/', 'text/html');
  for (const shell of [app, hub]) {
    const html = await shell.text();
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, src] of scripts) {
      expect(src).toMatch(/^\/(app|hub)\/assets\//);
      await read(src!, 'application/javascript');
    }
  }
  await read('/app/sw.js', 'application/javascript');
  await read('/app/manifest.webmanifest', 'application/manifest+json');
  const registry = await read('/registry.json', 'application/json');
  for (const path of ['/app/registry.json', '/hub/registry.json']) {
    expect(await (await read(path, 'application/json')).body()).toEqual(await registry.body());
  }
  const games = await registry.json();
  expect(games.length).toBeGreaterThan(0);
  for (const game of games) {
    expect(game.entryUrl).toMatch(/^\/extensions\/[a-z0-9-]+\/game\.html$/);
    expect(game.manifestUrl).toMatch(/^\/extensions\/[a-z0-9-]+\/manifest\.json$/);
    const manifest = await (await read(game.manifestUrl, 'application/json')).json();
    expect(createHash('sha256').update(JSON.stringify(manifest)).digest('hex')).toBe(game.manifestIntegrity);
    const bytes = await (await read(game.entryUrl, 'text/html')).body();
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(game.integrity);
  }
});
