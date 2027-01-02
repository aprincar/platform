import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { resolvePolling, resolvePorts, runtimeConfigSource } from './ports.mjs';

test('checkpoint runner keeps the default ports and accepts a distinct CLI pair', () => {
  assert.deepEqual(resolvePorts(), { appPort: 4173, hubPort: 4174 });
  assert.deepEqual(resolvePorts(['43173', '43174']), { appPort: 43173, hubPort: 43174 });
});

test('environment ports are supported and explicit CLI ports take precedence', () => {
  assert.deepEqual(resolvePorts([], { APRINCAR_E2E_APP_PORT: '44001', APRINCAR_E2E_HUB_PORT: '44002' }), {
    appPort: 44001,
    hubPort: 44002,
  });
  assert.deepEqual(resolvePorts(['45001', '45002'], { APRINCAR_E2E_APP_PORT: '44001' }), {
    appPort: 45001,
    hubPort: 45002,
  });
});

test('polling is explicit and rejects ambiguous values', () => {
  assert.equal(resolvePolling(), false);
  assert.equal(resolvePolling({ APRINCAR_E2E_POLLING: '0' }), false);
  assert.equal(resolvePolling({ APRINCAR_E2E_POLLING: '1' }), true);
  assert.throws(() => resolvePolling({ APRINCAR_E2E_POLLING: 'true' }));
});

test('port selection rejects malformed, privileged, duplicate and extra ports', () => {
  for (const args of [
    ['abc', '43000'],
    ['80', '43000'],
    ['43000', '43000'],
    ['43000', '43001', '43002'],
  ])
    assert.throws(() => resolvePorts(args));
  assert.throws(() => resolvePorts([], { APRINCAR_E2E_HUB_PORT: '70000' }));
});

test('runtime Playwright config binds both servers and App URL to the selected pair', () => {
  const source = runtimeConfigSource('/repo/aprincar', { appPort: 43173, hubPort: 43174 });
  assert.match(source, /--port=43173/);
  assert.match(source, /--port=43174/);
  assert.match(source, /url: "http:\/\/localhost:43173"/);
  assert.match(source, /url: "http:\/\/localhost:43174"/);
  assert.match(source, /cwd: "\/repo\/aprincar"/);
  assert.match(source, /http:\/\/localhost:43173/);
  assert.match(source, /testDir: "\/repo\/aprincar\/e2e"/);
  const polling = runtimeConfigSource(
    '/repo/aprincar',
    { appPort: 43173, hubPort: 43174 },
    { polling: true },
  );
  assert.equal((polling.match(/CHOKIDAR_USEPOLLING/g) ?? []).length, 2);
  assert.equal((source.match(/CHOKIDAR_USEPOLLING/g) ?? []).length, 0);
});

test('each runtime server declares a URL and no inherited port, as Playwright requires', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'checkpoint-ports-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // Same shape as the repository config, without its dependencies.
  writeFileSync(
    join(root, 'base.mjs'),
    'export default { use: {}, webServer: [{ port: 4173, timeout: 1 }, { port: 4174, timeout: 2 }] };',
  );
  const source = runtimeConfigSource(root, { appPort: 43173, hubPort: 43174 });
  const file = join(root, 'runtime.mjs');
  writeFileSync(file, source.replace('playwright.config.ts', 'base.mjs'));
  const { default: config } = await import(pathToFileURL(file).href);
  assert.deepEqual(
    config.webServer.map(({ port, url, timeout }) => ({ port, url, timeout })),
    [
      { port: undefined, url: 'http://localhost:43173', timeout: 1 },
      { port: undefined, url: 'http://localhost:43174', timeout: 2 },
    ],
  );
});
