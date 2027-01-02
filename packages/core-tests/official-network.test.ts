import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { RegistryEntry, ResolvedExtension } from '../extension-contracts/src/types.ts';
import { ExtensionManager, sha256 } from '../extension-manager/src/index.ts';
import { officialNetwork, loadOfficialCatalog, loadHubCatalog } from '../extension-registry/src/index.ts';

const distribution = 'games/official/dist';
const content = (path: string) => readFileSync(distribution + path, 'utf8');
const registry: RegistryEntry[] = JSON.parse(content('/registry.json'));
const current = registry[0]!;
const html = content(current.entryUrl);
const manifest = content(current.manifestUrl);
const reply = (data: string, type = 'application/json', extra: Record<string, string> = {}) =>
  new Response(data, { headers: { 'content-type': type, ...extra } });
const json = (value: unknown) => reply(JSON.stringify(value));
const redirected = (response: Response) => Object.defineProperty(response, 'redirected', { value: true });
const signal = () => new AbortController().signal;

function fixture() {
  let value: ResolvedExtension | null = null;
  let writes = 0;
  const manager = new ExtensionManager(
    {
      get: async () => value,
      put: async (_key, entry) => {
        value = entry;
        writes++;
      },
      remove: async () => {
        value = null;
      },
    },
    officialNetwork,
  );
  return { manager, writes: () => writes, stored: () => value };
}

test('all official registry routes and every current package work with protected same-origin requests', async (t) => {
  const calls: RequestInit[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    calls.push(options);
    return url.endsWith('/registry.json')
      ? json(registry)
      : reply(
          content(url),
          url.endsWith('.html') ? 'Text/HTML; charset=UTF-8' : 'application/json; charset=utf-8',
        );
  });
  for (const base of ['/', '/app/', '/hub/', '/platform/app/']) {
    assert.deepEqual(await loadOfficialCatalog(base + 'registry.json', signal()), registry);
  }
  assert.ok(registry.length >= 14);
  for (const entry of registry) {
    const { manager, writes } = fixture();
    const resolved = await manager.resolve(entry);
    assert.equal(resolved.html, content(entry.entryUrl));
    assert.equal(writes(), 1);
    assert.equal((await manager.resolve(entry)).source, 'cache');
  }
  assert.equal(calls.length, 4 + 2 * registry.length);
  for (const options of calls) {
    assert.equal(options.redirect, 'error');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.ok(options.signal);
  }
});

for (const [reason, bad] of Object.entries({
  'manifest MIME': () => reply(manifest, 'text/html'),
  'manifest redirect': () => redirected(reply(manifest)),
  'manifest too large': () => reply(manifest + ' '.repeat(128 * 1024)),
  'game MIME': () => reply(html, 'text/plain'),
  'game redirect': () => redirected(reply(html, 'text/html')),
  'game declared size': () => reply(html, 'text/html', { 'content-length': '9000000' }),
  'game partial response': () =>
    new Response(html, { status: 206, headers: { 'content-type': 'text/html' } }),
})) {
  test('reject ' + reason + ' without updating an intact older download', async (t) => {
    const earlierHtml = html + '\n';
    const earlier = { ...current, integrity: await sha256(earlierHtml) };
    let update = false;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      const isManifest = url === current.manifestUrl;
      if (update && isManifest === reason.startsWith('manifest')) return bad();
      return isManifest ? reply(manifest) : reply(update ? html : earlierHtml, 'text/html');
    });
    const { manager, writes, stored } = fixture();
    await manager.resolve(earlier);
    update = true;
    await assert.rejects(manager.resolve(current));
    assert.equal(writes(), 1);
    assert.equal(stored()?.html, earlierHtml);
    assert.equal((await manager.resolve(earlier)).source, 'cache');
  });
}

test('a fresh catalog never replaces a prepared registry on missing digest, content-type, redirect or excessive body', async (t) => {
  const { manifestIntegrity: _, ...legacy } = current;
  const previous = [current];
  const invalid = [
    json([legacy]),
    json([{ ...current, manifestIntegrity: 'invalid' }]),
    reply(JSON.stringify(registry), 'text/plain'),
    redirected(json(registry)),
    reply(JSON.stringify(registry) + ' '.repeat(512 * 1024)),
    reply(JSON.stringify(registry), 'application/json', { 'content-length': '700000' }),
  ];
  t.mock.method(globalThis, 'fetch', async () => invalid.shift()!);
  const writes: RegistryEntry[][] = [];
  const saved = {
    get: async () => previous,
    put: async (entries: RegistryEntry[]) => {
      writes.push(entries);
    },
  };
  while (invalid.length) {
    const result = await loadOfficialCatalog('/app/registry.json', signal(), saved);
    assert.deepEqual(result, previous);
    assert.deepEqual(writes, []);
  }
});

test('legacy offline catalog and intact bytes remain readable but cannot authorize a new manifest download', async (t) => {
  const { manifestIntegrity: _, ...legacy } = current;
  let offline = false;
  const requests = t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (offline) throw new Error('offline');
    return url === current.manifestUrl ? reply(manifest) : reply(html, 'text/html');
  });
  const { manager } = fixture();
  await manager.resolve(current);
  offline = true;
  const saved = { get: async () => [legacy], put: async () => assert.fail() };
  assert.deepEqual(await loadOfficialCatalog('/registry.json', signal(), saved), [legacy]);
  assert.equal((await manager.resolve(legacy)).source, 'cache');
  await assert.rejects(fixture().manager.resolve(legacy), /manifest integrity/);
  assert.equal(requests.mock.callCount(), 3);
});

test('off-origin and malformed official routes never start a request', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => json(registry));
  for (const path of [
    'https://example.invalid/',
    '//example.invalid/',
    '/test/../',
    '/bad%2f/',
    '/path\\/',
  ]) {
    assert.deepEqual(await loadOfficialCatalog(path + 'registry.json', signal()), []);
    await assert.rejects(officialNetwork.fetch(path + 'manifest.json'));
    await assert.rejects(officialNetwork.fetch(path + 'game.html'));
  }
  assert.equal(network.mock.callCount(), 0);
});

test('bounded readers enforce actual bytes without Content-Length and cancel on the first oversized chunk', async (t) => {
  for (const [file, limit, type] of [
    ['manifest.json', 128 * 1024, 'application/json'],
    ['game.html', 8 * 1024 * 1024, 'text/html'],
  ] as const) {
    let canceled = false;
    let sent = 0;
    const block = new Uint8Array(64 * 1024).fill(97);
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(block);
        sent += block.length;
        if (sent > limit * 3) controller.close();
      },
      cancel() {
        canceled = true;
      },
    });
    const response = new Response(body, { headers: { 'content-type': type } });
    const mock = t.mock.method(globalThis, 'fetch', async () => response);
    await assert.rejects(officialNetwork.fetch('/fixture-offline/' + file), /too large/);
    assert.equal(canceled, true);
    assert(sent > limit && sent < limit * 3);
    mock.mock.restore();
  }
});

test('bounded streams count bytes rather than characters and preserve split UTF-8', async (t) => {
  const bytes = new TextEncoder().encode('{"nome":"Pão"}');
  const responses = [
    new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
      { headers: { 'content-type': 'application/json; charset=UTF-8' } },
    ),
    reply('ã'.repeat(64 * 1024), 'application/json'),
    reply('ã'.repeat(64 * 1024 + 1), 'application/json', { 'content-length': '15' }),
  ];
  t.mock.method(globalThis, 'fetch', async () => responses.shift()!);
  const url = '/refresh-fixture/current/manifest.json';
  assert.deepEqual(await (await officialNetwork.fetch(url)).json(), { nome: 'Pão' });
  assert.equal((await (await officialNetwork.fetch(url)).text()).length, 64 * 1024);
  await assert.rejects(officialNetwork.fetch(url), /too large/);
});

test('a cancelled registry request does not start another download or update the stored registry', async (t) => {
  const controller = new AbortController();
  controller.abort();
  const calls = t.mock.method(globalThis, 'fetch', async () => json(registry));
  const key = [current];
  assert.deepEqual(
    await loadOfficialCatalog('/registry.json', controller.signal, {
      get: async () => key,
      put: async () => assert.fail(),
    }),
    key,
  );
  assert.equal(calls.mock.callCount(), 0);
});

test('the Hub restricts optional listings to configured HTTPS origins without sharing credentials or official trust', async (t) => {
  const publicEntry = { ...current, id: 'community.demo' };
  const visited: [string, RequestInit][] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    visited.push([url, options]);
    if (url === '/hub/registry.json') return json([current]);
    if (url.includes('redirect')) return redirected(json([{ ...publicEntry, id: 'community.redirect' }]));
    if (url.includes('wrong-type'))
      return reply(JSON.stringify([{ ...publicEntry, id: 'community.wrong' }]), 'text/plain');
    return json([current, { ...publicEntry, id: 'community.invalid', tags: {} }, publicEntry]);
  });
  const catalog = await loadHubCatalog(
    '/hub/registry.json',
    [
      'http://public.invalid/registry.json',
      'https://u:p@public.invalid/registry.json',
      'https://public.invalid/redirect',
      'https://public.invalid/wrong-type',
      'https://public.invalid/index.json',
    ],
    signal(),
  );
  assert.deepEqual(
    visited.map(([url]) => url),
    [
      '/hub/registry.json',
      'https://public.invalid/redirect',
      'https://public.invalid/wrong-type',
      'https://public.invalid/index.json',
    ],
  );
  for (const [, options] of visited.slice(1)) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.mode, 'cors');
    assert.equal(options.redirect, 'error');
    assert.equal(options.referrerPolicy, 'no-referrer');
  }
  assert.deepEqual(
    catalog.map(({ id, trust }) => [id, trust]),
    [
      [current.id, 'official'],
      ['community.demo', 'community'],
    ],
  );
});

test('a stalled registry stream falls back to saved catalog even if transport ignores abort', async (t) => {
  let cancelled = false;
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        new ReadableStream({
          start() {},
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { 'content-type': 'application/json' } },
      ),
  );
  const saved = {
    get: async () => [current],
    put: async () => assert.fail('must not overwrite saved catalog'),
  };
  const outcome = await Promise.race([
    loadOfficialCatalog('/registry.json', signal(), saved),
    new Promise<'hung'>((resolve) => setTimeout(() => resolve('hung'), 6500)),
  ]);
  assert.deepEqual(outcome, [current]);
  assert.equal(cancelled, true);
});

test('cancelling a pending catalog request returns saved data and ignores a late response', async (t) => {
  let release!: (response: Response) => void;
  t.mock.method(
    globalThis,
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  );
  const controller = new AbortController();
  let writes = 0;
  const pending = loadOfficialCatalog('/registry.json', controller.signal, {
    get: async () => [current],
    put: async () => {
      writes++;
    },
  });
  controller.abort();
  assert.deepEqual(await pending, [current]);
  release(json(registry));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(writes, 0);
});
