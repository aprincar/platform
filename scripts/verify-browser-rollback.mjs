// Browser counterpart to verify-local-rollback.mjs. Only the pinned CI baseline
// and the native build at the current checkout are served, unchanged, on loopback.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, expect as check } from '@playwright/test';
import { baselineSha, verifyBaseline } from './verify-baseline.mjs';
import { verifyCloudflarePackage } from './verify-cloudflare-package.mjs';

const [previousRoot, engine = 'chromium', ...extra] = process.argv.slice(2);
if (!previousRoot || !['chromium', 'webkit'].includes(engine) || extra.length) {
  throw new Error('Usage: node scripts/verify-browser-rollback.mjs BASELINE_DIR [chromium|webkit]');
}
const expect = check.configure({ timeout: 30000 });
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const gameId = 'aprincar.counting-animals';
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

async function load(root, revision, registry) {
  const assets = path.resolve(root, 'dist/cloudflare');
  const read = (name) => readFileSync(path.join(assets, name));
  assert.equal(read('production-sha.txt').toString().trim(), revision);
  const game = registry.find((item) => item.id === gameId);
  assert.ok(game, 'Counting game missing from package');
  const filename = 'deploy/cloudflare/native-worker.mjs';
  const workerPath = path.resolve(root, filename);
  const workerDigest = digest(readFileSync(workerPath));
  // The marker covers the package in dist, while its native Worker is separate.
  if (revision === sha) {
    assert.equal(
      workerDigest,
      digest(execFileSync('git', ['show', sha + ':' + filename])),
      'Native Worker differs from checkout',
    );
  }
  const worker = (await import(pathToFileURL(workerPath))).default;
  const info = {
    revision,
    nativeWorker: workerDigest,
    sw: digest(read('app/sw.js')),
    shell: digest(read('app/index.html')),
    registry: digest(read('app/registry.json')),
    game: game.version,
    html: game.integrity,
    manifest: digest(JSON.stringify(JSON.parse(read(game.manifestUrl)))),
  };
  console.log(JSON.stringify(info));
  return {
    info,
    game,
    worker,
    async fetch(request) {
      const file = path.resolve(assets, '.' + decodeURIComponent(new URL(request.url).pathname));
      if (!file.startsWith(assets + path.sep) || !statSync(file, { throwIfNoEntry: false })?.isFile())
        return new Response(null, { status: 404 });
      return new Response(request.method === 'HEAD' ? null : readFileSync(file), {
        headers: { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' },
      });
    },
  };
}

const a = await load(previousRoot, baselineSha, verifyBaseline(previousRoot));
const b = await load('.', sha, verifyCloudflarePackage('dist/cloudflare', sha));
assert.notEqual(a.info.sw, b.info.sw, 'Update requires distinct worker bytes');
assert.notEqual(a.info.shell, b.info.shell, 'Update requires distinct shells');
assert.notEqual(a.game.version, b.game.version, 'Update requires distinct immutable game versions');
let current = a;
let offline = false;
const servedWorkers = [];
const server = createServer(async (req, res) => {
  try {
    if (offline || req.headers.host !== new URL(origin).host || !req.url.startsWith('/')) {
      res.writeHead(503).end();
      return;
    }
    const url = new URL(req.url, origin);
    assert.equal(url.origin, origin);
    const bundle = current;
    const response = await bundle.worker.fetch(
      new Request(url, { method: req.method, headers: req.headers }),
      { ASSETS: bundle },
    );
    const bytes = Buffer.from(await response.arrayBuffer());
    if (url.pathname === '/app/sw.js' && req.method === 'GET') servedWorkers.push(digest(bytes));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(bytes);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
// The legacy stylesheet can request a remote font. Reject external traffic even
// from targets not intercepted by Playwright, including service worker requests.
server.on('connect', (_req, socket) => socket.destroy());
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(Number(process.env.APRINCAR_ROLLBACK_PORT ?? 0), '127.0.0.1', resolve);
});
const origin = 'http://127.0.0.1:' + server.address().port;

async function snapshot(page) {
  return page.evaluate(async (gameId) => {
    const read = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const hash = async (text) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('');
    const db = await read(indexedDB.open('aprincar'));
    try {
      const stores = ['profiles', 'library', 'missionHistory', 'evidence', 'rewards'];
      const tx = db.transaction([...stores, 'extensionCache', 'settings']);
      const rows = await Promise.all(stores.map((name) => read(tx.objectStore(name).getAll())));
      const games = await read(tx.objectStore('extensionCache').index('manifest.id').getAll(gameId));
      const catalog = await read(tx.objectStore('settings').get('bundledRegistryV1:/app/'));
      return {
        schema: db.version,
        history: Object.fromEntries(stores.map((name, i) => [name, rows[i]])),
        games: await Promise.all(
          games.map(async (row) => [
            row.key,
            { html: await hash(row.html), manifest: await hash(JSON.stringify(row.manifest)) },
          ]),
        ),
        version: catalog?.value.find((entry) => entry.id === gameId)?.version,
      };
    } finally {
      db.close();
    }
  }, gameId);
}

async function rejectFirstDownload(page, card) {
  const before = await snapshot(page);
  await page.evaluate(() => {
    const saved = new Map();
    for (const operation of ['put', 'add']) {
      const original = IDBObjectStore.prototype[operation];
      saved.set(operation, original);
      IDBObjectStore.prototype[operation] = function (...args) {
        if (this.name === 'extensionCache') throw new DOMException('Test only', 'QuotaExceededError');
        return Reflect.apply(original, this, args);
      };
    }
    window.restoreWrites = () => {
      for (const [name, original] of saved) IDBObjectStore.prototype[name] = original;
      delete window.restoreWrites;
    };
  });
  try {
    await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
    await expect(card.getByRole('status')).toContainText('Espaço insuficiente neste dispositivo');
    await expect(card.getByText('Offline pronto')).toBeHidden();
    assert.deepEqual(await snapshot(page), before, 'Quota failure changed the cache or player data');
    console.log('Simulated QuotaExceededError preserved baseline cache and history');
  } finally {
    await page.evaluate(() => window.restoreWrites());
  }
}

async function migrate(page, witness, next) {
  for (const tab of [page, witness]) {
    await tab.evaluate(() => {
      window.previousController = navigator.serviceWorker.controller;
    });
  }
  servedWorkers.length = 0;
  current = next;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state))
    .toBe('installed');
  assert.ok(servedWorkers.includes(next.info.sw), 'Exact worker bytes were not served');
  for (const tab of [page, witness])
    assert.equal(
      await tab.evaluate(
        () => !!window.previousController && window.previousController === navigator.serviceWorker.controller,
      ),
      true,
    );
  const update = page.getByRole('button', { name: 'Atualizar agora' });
  await expect(update).toBeHidden();
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await page.getByRole('button', { name: 'Sair e voltar' }).click();
  await expect(update).toBeVisible();
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), update.click()]);
  await expect
    .poll(() =>
      witness.evaluate(
        () =>
          !!window.previousController &&
          window.previousController !== navigator.serviceWorker.controller &&
          navigator.serviceWorker.controller?.state === 'activated',
      ),
    )
    .toBe(true);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
  await expect(update).toBeHidden();
}

async function run(browser) {
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  context.setDefaultTimeout(30000);
  const blocked = new Set();
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    blocked.add(url.hostname);
    return route.abort('blockedbyclient');
  });
  try {
    const page = await context.newPage();
    const errors = [];
    context.on('weberror', (event) => errors.push(event.error().message));
    await page.goto(origin + '/app/');
    await page.getByLabel('Nome ou apelido').fill('Teste local');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Criar meu espaço' }).click();
    await expect(page.locator('.approved-shell')).toBeVisible();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
    assert.ok(servedWorkers.includes(a.info.sw));
    const witness = await context.newPage();
    let history;
    for (const [phase, bundle, next] of [
      ['baseline', a, b],
      ['candidate', b, a],
      ['rollback', a, null],
    ]) {
      console.log('Starting', phase);
      await witness.goto(origin + '/app/missions');
      await expect
        .poll(() => witness.evaluate(() => navigator.serviceWorker.controller?.state))
        .toBe('activated');
      if (phase === 'baseline')
        await witness
          .locator('[data-mission-id]')
          .first()
          .getByRole('button', { name: /Fizemos/ })
          .click();
      await expect(witness.getByRole('button', { name: /Missão concluída/ })).toBeVisible();
      await page.goto(origin + '/app/discover');
      const card = page.locator('[data-game-id="' + gameId + '"]');
      await expect(card).toBeVisible();
      if (phase === 'baseline') await card.getByRole('button', { name: 'Biblioteca', exact: true }).click();
      // The pre-intent baseline did not persist an explicit download request.
      // Request each new version once; rollback must reuse the original bytes.
      if (phase === 'candidate') await rejectFirstDownload(page, card);
      if (phase !== 'rollback') await card.getByRole('button', { name: 'Disponibilizar offline' }).click();
      await expect(card.getByText('Offline pronto')).toBeVisible();
      offline = true;
      await context.setOffline(true);
      const response = await page.reload();
      assert.equal(digest(await response.body()), bundle.info.shell, 'Wrong shell after offline reload');
      const registry = await page.evaluate(async () => (await fetch('/app/registry.json')).text());
      assert.equal(digest(registry), bundle.info.registry, 'Wrong registry after offline reload');
      await expect(card.getByText('Offline pronto')).toBeVisible();
      const state = await snapshot(page);
      assert.equal(state.version, bundle.game.version);
      const cached = new Map(state.games);
      for (const { game, info } of phase === 'baseline' ? [a] : [a, b])
        assert.deepEqual(cached.get(game.id + '@' + game.version), {
          html: info.html,
          manifest: info.manifest,
        });
      if (history)
        assert.deepEqual(state.history, history, 'Profile, library or practice changed during migration');
      assert.equal(state.history.profiles.length, 1);
      assert.equal(state.history.library.length, 1);
      assert.equal(state.history.missionHistory.length, 1);
      await card.getByRole('link', { name: 'Jogar Conte os Bichos' }).click();
      const frame = page.frameLocator('iframe[title="Conte os Bichos"]');
      const animals = frame.getByRole('button', { name: 'Contar bicho', exact: true });
      await animals.first().focus();
      const count = await animals.count();
      for (let i = 0; i < count; i++) await animals.nth(i).press('Space');
      await expect(frame.getByRole('status')).toContainText('Bichos contados: ' + count);
      await frame.getByRole('button', { name: 'Resposta: ' + count, exact: true }).press('Space');
      await expect
        .poll(async () => (await snapshot(page)).history.evidence.length)
        .toBe(state.history.evidence.length + 1);
      await expect
        .poll(async () => (await snapshot(page)).history.rewards.length)
        .toBe(state.history.rewards.length + 1);
      history = (await snapshot(page)).history;
      console.log(
        JSON.stringify({
          phase,
          schema: state.schema,
          version: state.version,
          cached: [...cached.keys()],
          evidence: history.evidence.length,
          rewards: history.rewards.length,
          offline: true,
        }),
      );
      await context.setOffline(false);
      offline = false;
      if (next) await migrate(page, witness, next);
    }
    assert.deepEqual(errors, [], 'Uncaught page errors');
  } finally {
    console.log('Blocked external hosts:', [...blocked]);
    await context.close();
  }
}

let browser;
try {
  const type = engine === 'chromium' ? chromium : webkit;
  browser = await type.launch({
    ...(engine === 'chromium'
      ? { chromiumSandbox: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : {}),
    proxy: { server: origin, bypass: '127.0.0.1' },
  });
  console.log(engine, browser.version(), origin);
  await run(browser);
  console.log('Browser rollback passed', baselineSha, sha, baselineSha);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
