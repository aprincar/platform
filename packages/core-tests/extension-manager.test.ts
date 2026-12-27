import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { ExtensionManager, sha256 } from '../extension-manager/src/index.ts';

const manifest = {
  manifestVersion: 1,
  id: 'aprincar.demo',
  kind: 'game',
  version: '1.0.0',
  publisher: 'aprincar',
  name: { 'pt-BR': 'Demo' },
  engines: { aprincar: '^1.0.0', sdkProtocol: 1 },
  entrypoints: { game: 'game.html' },
  permissions: [],
  optionalPermissions: [],
  contributes: { skills: [] },
  offline: true,
  bundleMode: 'single-html',
};

async function entry(html: string) {
  return {
    id: manifest.id,
    version: manifest.version,
    publisher: manifest.publisher,
    name: manifest.name,
    skills: [],
    trust: 'official' as const,
    manifestUrl: '/m.json',
    entryUrl: '/game.html',
    integrity: await sha256(html),
    manifestIntegrity: await sha256(JSON.stringify(manifest)),
  };
}

class MemoryCache {
  map = new Map<string, any>();
  async get(key: string) {
    return this.map.get(key) ?? null;
  }
  async put(key: string, value: any) {
    this.map.set(key, value);
  }
  async remove(key: string) {
    this.map.delete(key);
  }
}

test('a stalled network download times out, releases its key and ignores late responses', async () => {
  const html = '<h1>Ready</h1>';
  const registration = await entry(html);
  const cache = new MemoryCache();
  const originalPut = cache.put.bind(cache);
  let writes = 0;
  cache.put = async (key, value) => {
    writes++;
    await originalPut(key, value);
  };
  let release!: () => void;
  let first = true;
  let sawAbort = false;
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  const manager = new ExtensionManager(
    cache,
    {
      fetch: async (_url, options) => {
        if (first) {
          options?.signal?.addEventListener('abort', () => {
            sawAbort = true;
          });
          await late; // A transport that ignores cancellation must not write later.
        }
        return { ok: true, json: async () => manifest, text: async () => html };
      },
    },
    { networkTimeoutMs: 20 },
  );
  const firstOutcome = manager.resolve(registration).then(
    () => 'resolved',
    () => 'rejected',
  );
  const removal = manager.unpin(registration);
  assert.equal(
    await Promise.race([firstOutcome, new Promise((resolve) => setTimeout(() => resolve('stalled'), 100))]),
    'rejected',
  );
  assert.equal(sawAbort, true);
  await removal;
  first = false;
  assert.equal((await manager.resolve(registration)).html, html);
  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal((await cache.get(manager.key(registration)))?.html, html);
  assert.equal(writes, 1);
});

test('a stalled response body times out without replacing the previous cached package', async () => {
  const html = '<h1>Updated</h1>';
  const registration = await entry(html);
  const cache = new MemoryCache();
  const old = { manifest, html: '<h1>Earlier</h1>', source: 'cache' };
  await cache.put('aprincar.demo@1.0.0', old);
  let release!: () => void;
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  const manager = new ExtensionManager(
    cache,
    {
      fetch: async () => ({
        ok: true,
        json: async () => {
          await late;
          return manifest;
        },
        text: async () => html,
      }),
    },
    { networkTimeoutMs: 20 },
  );
  const outcome = manager.resolve(registration).then(
    () => 'resolved',
    () => 'rejected',
  );
  assert.equal(
    await Promise.race([outcome, new Promise((resolve) => setTimeout(() => resolve('stalled'), 100))]),
    'rejected',
  );
  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(await cache.get(manager.key(registration)), old);
});

test('a slow cache write is awaited rather than abandoned at the network deadline', async () => {
  const html = '<h1>Persistent</h1>';
  const registration = await entry(html);
  const cache = new MemoryCache();
  const originalPut = cache.put.bind(cache);
  let release!: () => void;
  let entered!: () => void;
  const writing = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  cache.put = async (key, value) => {
    entered();
    await blocked;
    await originalPut(key, value);
  };
  const manager = new ExtensionManager(
    cache,
    {
      fetch: async () => ({ ok: true, json: async () => manifest, text: async () => html }),
    },
    { networkTimeoutMs: 20 },
  );
  const outcome = manager.resolve(registration);
  await writing;
  assert.equal(
    await Promise.race([
      outcome.then(
        () => 'resolved',
        () => 'rejected',
      ),
      new Promise((resolve) => setTimeout(() => resolve('pending'), 70)),
    ]),
    'pending',
  );
  release();
  assert.equal((await outcome).html, html);
  assert.equal((await cache.get(manager.key(registration)))?.html, html);
});

test('a real stalled HTTP response is aborted when the download deadline expires', async () => {
  const html = '<h1>HTTP fixture</h1>';
  const registration = await entry(html);
  const cache = new MemoryCache();
  let closed!: () => void;
  const requestClosed = new Promise<void>((resolve) => {
    closed = resolve;
  });
  const server = createServer((request, response) => {
    if (request.url === '/m.json') {
      request.once('close', closed);
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    const manager = new ExtensionManager(
      cache,
      {
        fetch: (url, options) => fetch(`http://127.0.0.1:${address.port}${url}`, options),
      },
      { networkTimeoutMs: 250 },
    );
    await assert.rejects(manager.resolve(registration), /timed out|abort/i);
    assert.equal(
      await Promise.race([
        requestClosed.then(() => 'closed'),
        new Promise((resolve) => setTimeout(() => resolve('open'), 1000)),
      ]),
      'closed',
    );
    assert.equal(await cache.get(manager.key(registration)), null);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('does not fetch a new official download without a manifest digest', async () => {
  const registration = { ...(await entry('<h1>New download</h1>')), manifestIntegrity: undefined };
  let calls = 0;
  const manager = new ExtensionManager(new MemoryCache(), {
    fetch: async () => {
      calls++;
      return { ok: true, text: async () => '<h1>New download</h1>', json: async () => manifest };
    },
  });
  await assert.rejects(manager.resolve(registration), /manifest integrity/i);
  assert.equal(calls, 0);
});

test('keeps a valid legacy official cache available offline without a manifest digest', async () => {
  const html = '<h1>Prepared before manifest digests</h1>';
  const registration = { ...(await entry(html)), manifestIntegrity: undefined };
  const cache = new MemoryCache();
  await cache.put('aprincar.demo@1.0.0', { manifest, html, source: 'cache' });
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      throw new Error('offline');
    },
  });
  assert.equal((await manager.resolve(registration)).html, html);
});

test('does not replace an invalid legacy cache without a manifest digest', async () => {
  const registration = { ...(await entry('<h1>Expected</h1>')), manifestIntegrity: undefined };
  const cache = new MemoryCache();
  const old = { manifest, html: '<h1>Old bytes</h1>', source: 'cache' };
  await cache.put('aprincar.demo@1.0.0', old);
  let calls = 0;
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      calls++;
      throw new Error('unexpected');
    },
  });
  await assert.rejects(manager.refreshPreviouslyCached(registration), /manifest integrity/i);
  assert.equal(calls, 0);
  assert.deepEqual(await cache.get('aprincar.demo@1.0.0'), old);
});

test('resolves a cached extension without remote access', async () => {
  const cache = new MemoryCache();
  await cache.put('aprincar.demo@1.0.0', {
    manifest,
    html: '<h1>cached</h1>',
    source: 'cache',
  });
  let remoteCalls = 0;
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      remoteCalls++;
      throw new Error('offline');
    },
  });
  const resolved = await manager.resolve(await entry('<h1>cached</h1>'));
  assert.equal(resolved.html, '<h1>cached</h1>');
  assert.equal(remoteCalls, 0);
});

test('fetches and caches an extension when not locally available', async () => {
  const cache = new MemoryCache();
  const responses: Record<string, string> = {
    '/m.json': JSON.stringify(manifest),
    '/game.html': '<h1>remote</h1>',
  };
  const manager = new ExtensionManager(cache, {
    fetch: async (url: string) =>
      ({ ok: true, text: async () => responses[url], json: async () => JSON.parse(responses[url]) }) as any,
  });
  const resolved = await manager.resolve(await entry('<h1>remote</h1>'));
  assert.equal(resolved.html, '<h1>remote</h1>');
  assert.ok(await cache.get('aprincar.demo@1.0.0'));
});

test('rejects stale or corrupted cache even when extension version is unchanged', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Expected</h1>';
  const registration = await entry(html);
  await cache.put('aprincar.demo@1.0.0', {
    manifest,
    html: '<h1>Wrong</h1>',
    source: 'cache',
  });
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(await manager.cached(registration), null);
  await assert.rejects(manager.resolve(registration), /offline/);
  await cache.put('aprincar.demo@1.0.0', {
    manifest,
    html,
    source: 'cache',
  });
  assert.equal((await manager.resolve(registration)).html, html);
});

test('rejects invalid cached manifest and refuses undeclared skills or missing integrity', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Demo</h1>';
  const registration = await entry(html);
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      throw new Error('offline');
    },
  });
  await cache.put(manager.key(registration), {
    manifest: { ...manifest, contributes: { skills: ['math.counting.1-10'] } },
    html,
    source: 'cache',
  });
  assert.equal(await manager.cached(registration), null);
  await cache.put(manager.key(registration), {
    manifest: { ...manifest, permissions: ['network'] },
    html,
    source: 'cache',
  });
  assert.equal(await manager.cached(registration), null);
  await assert.rejects(manager.resolve({ ...registration, integrity: '' }), /integrity/);
});

test('simultaneous requests for the same registration share one download', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Shared download</h1>';
  const registration = await entry(html);
  let calls = 0;
  const manager = new ExtensionManager(cache, {
    fetch: async (url) => {
      calls++;
      return {
        ok: true,
        text: async () => html,
        json: async () => manifest,
      };
    },
  });
  const first = manager.resolve(registration);
  const second = manager.resolve(registration);
  assert.equal(first, second);
  const results = await Promise.all([first, second]);
  assert.equal(results[0].html, html);
  assert.equal(results[1].html, html);
  assert.equal(calls, 2);
});

test('removal waits for the pending download and a later download is not lost', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Serialized download</h1>';
  const registration = await entry(html);
  let calls = 0;
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      calls++;
      return { ok: true, text: async () => html, json: async () => manifest };
    },
  });
  const first = manager.resolve(registration);
  const removal = manager.unpin(registration);
  await Promise.all([first, removal]);
  assert.equal(await manager.cached(registration), null);
  const second = manager.resolve(registration);
  const removeAgain = manager.unpin(registration);
  const third = manager.resolve(registration);
  assert.notEqual(second, third);
  await Promise.all([second, removeAgain, third]);
  assert.ok(await manager.cached(registration));
  assert.equal(calls, 6);
});

test('a failed download is not permanently memoized', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Retry</h1>';
  const registration = await entry(html);
  let online = false;
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      if (!online) throw new Error('offline');
      return { ok: true, text: async () => html, json: async () => manifest };
    },
  });
  await assert.rejects(manager.resolve(registration), /offline/);
  online = true;
  assert.equal((await manager.resolve(registration)).html, html);
});

test('quota exhaustion never reports a prepared game and allows retry after freeing space', async () => {
  const cache = new MemoryCache();
  const html = '<h1>Storage recovery</h1>';
  const registration = await entry(html);
  const originalPut = cache.put.bind(cache);
  let full = true;
  cache.put = async (key, value) => {
    if (full) {
      const error = new Error('Storage quota exhausted');
      error.name = 'QuotaExceededError';
      throw error;
    }
    await originalPut(key, value);
  };
  const manager = new ExtensionManager(cache, {
    fetch: async () => ({ ok: true, text: async () => html, json: async () => manifest }),
  });
  await assert.rejects(manager.resolve(registration), /Espaço insuficiente/);
  assert.equal(await manager.cached(registration), null);
  full = false;
  assert.equal((await manager.resolve(registration)).html, html);
  assert.ok(await manager.cached(registration));
});

test('refreshing an existing official download verifies updated bytes without downloading unprepared games', async () => {
  const cache = new MemoryCache();
  const oldHtml = '<h1>Old official game</h1>';
  const newHtml = '<h1>New official game</h1>';
  const registration = await entry(newHtml);
  const key = registration.id + '@' + registration.version;
  let remoteCalls = 0;
  const manager = new ExtensionManager(cache, {
    fetch: async (url: string) => {
      remoteCalls++;
      return {
        ok: true,
        text: async () => (url === '/game.html' ? newHtml : JSON.stringify(manifest)),
        json: async () => manifest,
      };
    },
  });
  assert.equal(await manager.refreshPreviouslyCached(registration), null);
  assert.equal(remoteCalls, 0);
  await cache.put(key, { manifest, html: oldHtml, source: 'cache' });
  const refreshed = await manager.refreshPreviouslyCached(registration);
  assert.equal(refreshed?.html, newHtml);
  assert.equal(remoteCalls, 2);
  assert.equal((await manager.cached(registration))?.html, newHtml);
  await manager.refreshPreviouslyCached(registration);
  assert.equal(remoteCalls, 2);
});

test('a failed update preserves the old downloaded bytes and rejects invalid integrity', async () => {
  const cache = new MemoryCache();
  const oldHtml = '<h1>Old version</h1>';
  const registration = await entry('<h1>Expected version</h1>');
  const key = registration.id + '@' + registration.version;
  await cache.put(key, { manifest, html: oldHtml, source: 'cache' });
  const manager = new ExtensionManager(cache, {
    fetch: async () => ({
      ok: true,
      text: async () => '<h1>Invalid response</h1>',
      json: async () => manifest,
    }),
  });
  await assert.rejects(manager.refreshPreviouslyCached(registration), /integrity mismatch/i);
  assert.equal((await cache.get(key))?.html, oldHtml);
  assert.equal(await manager.cached(registration), null);
});

test('manifest digest rejects metadata tampering even when HTML and skills match', async () => {
  const html = '<h1>Verified</h1>';
  const registration = { ...(await entry(html)), manifestIntegrity: await sha256(JSON.stringify(manifest)) };
  const tampered = { ...manifest, optionalPermissions: ['network'] };
  const cache = new MemoryCache();
  await cache.put('aprincar.demo@1.0.0', { manifest: tampered, html, source: 'cache' });
  const manager = new ExtensionManager(cache, {
    fetch: async () => ({ ok: true, text: async () => html, json: async () => tampered }),
  });
  assert.equal(await manager.cached(registration), null);
  await assert.rejects(manager.resolve(registration), /manifest integrity/i);
  assert.deepEqual((await cache.get('aprincar.demo@1.0.0')).manifest, tampered);
});

test('manifest-only updates invalidate a prepared cache without discarding prior bytes on failure', async () => {
  const html = '<h1>Same bytes</h1>';
  const updated = { ...manifest, optionalPermissions: ['fullscreen'] };
  const oldRegistration = {
    ...(await entry(html)),
    manifestIntegrity: await sha256(JSON.stringify(manifest)),
  };
  const newRegistration = { ...oldRegistration, manifestIntegrity: await sha256(JSON.stringify(updated)) };
  const cache = new MemoryCache();
  await cache.put('aprincar.demo@1.0.0', { manifest, html, source: 'cache' });
  let online = false;
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      if (!online) throw new Error('offline');
      return { ok: true, text: async () => html, json: async () => updated };
    },
  });
  assert.ok(await manager.cached(oldRegistration));
  assert.equal(await manager.cached(newRegistration), null);
  await assert.rejects(manager.refreshPreviouslyCached(newRegistration), /offline/);
  assert.ok(await manager.cached(oldRegistration));
  online = true;
  assert.deepEqual((await manager.refreshPreviouslyCached(newRegistration))?.manifest, updated);
  assert.ok(await manager.cached(newRegistration));
});

test('verified new catalog can reuse an unchanged legacy offline cache without downloading', async () => {
  const html = '<h1>Legacy</h1>';
  const registration = { ...(await entry(html)), manifestIntegrity: await sha256(JSON.stringify(manifest)) };
  const cache = new MemoryCache();
  await cache.put('aprincar.demo@1.0.0', { manifest, html, source: 'cache' });
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      throw new Error('offline');
    },
  });
  assert.equal((await manager.resolve(registration)).source, 'cache');
});

test('preserves the exact prepared official package across a failed and successful version change and offline rollback', async () => {
  // Package A is the canonical official output produced by build:games. B is a
  // synthetic, distinctly versioned update for this test, not a release.
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const output = path.resolve('games/official/dist');
  const entries = JSON.parse(await fs.readFile(path.join(output, 'registry.json'), 'utf8'));
  const a = entries.find((item: any) => item.id === 'aprincar.counting-animals');
  assert.ok(a, 'canonical counting game missing; run build:games');
  const originalManifest = JSON.parse(
    await fs.readFile(path.join(output, 'extensions/counting-animals/manifest.json'), 'utf8'),
  );
  const originalHtml = await fs.readFile(path.join(output, 'extensions/counting-animals/game.html'), 'utf8');
  assert.equal(await sha256(originalHtml), a.integrity);
  assert.equal(await sha256(JSON.stringify(originalManifest)), a.manifestIntegrity);

  const nextManifest = { ...originalManifest, version: '999.0.0' };
  const nextHtml = originalHtml + '\n<!-- synthetic rollback fixture -->';
  const b = {
    ...a,
    version: nextManifest.version,
    integrity: await sha256(nextHtml),
    manifestIntegrity: await sha256(JSON.stringify(nextManifest)),
  };
  const cache = new MemoryCache();
  let target = { manifest: originalManifest, html: originalHtml };
  let offline = false;
  let failWrite = false;
  const originalPut = cache.put.bind(cache);
  cache.put = async (key, value) => {
    if (failWrite) throw Object.assign(new Error('storage full'), { name: 'QuotaExceededError' });
    await originalPut(key, value);
  };
  const manager = new ExtensionManager(cache, {
    fetch: async () => {
      if (offline) throw new Error('offline');
      return { ok: true, json: async () => target.manifest, text: async () => target.html };
    },
  });

  assert.equal((await manager.resolve(a)).html, originalHtml);
  target = { manifest: nextManifest, html: nextHtml };
  failWrite = true;
  await assert.rejects(manager.resolve(b), { name: 'OfflineStorageQuotaError' });
  assert.equal(await cache.get(manager.key(b)), null);
  assert.equal((await manager.cached(a))?.html, originalHtml);
  failWrite = false;
  assert.equal((await manager.resolve(b)).html, nextHtml);
  offline = true;
  const rollback = await manager.resolve(a);
  const forward = await manager.resolve(b);
  assert.equal(rollback.source, 'cache');
  assert.equal(forward.source, 'cache');
  assert.equal(await sha256(rollback.html), a.integrity);
  assert.equal(await sha256(forward.html), b.integrity);
  assert.equal(await sha256(JSON.stringify(rollback.manifest)), a.manifestIntegrity);
  assert.equal(await sha256(JSON.stringify(forward.manifest)), b.manifestIntegrity);
  await manager.unpin(b);
  assert.equal(await cache.get(manager.key(b)), null);
  assert.equal((await manager.resolve(a)).html, originalHtml);
});

test('concurrent registrations with different trust must not share a network policy', async () => {
  const html = '<h1>Concurrent trust</h1>';
  const registration = await entry(html);
  const { manifestIntegrity: _digest, ...legacy } = registration;
  const community = { ...legacy, trust: 'community' as const };
  const official = { ...legacy, trust: 'official' as const };
  // An unpinned session may use fetched bytes without retaining them.
  const cache = { get: async () => null, put: async () => {}, remove: async () => {} };
  const manager = new ExtensionManager(cache, {
    fetch: async () => ({ ok: true, text: async () => html, json: async () => manifest }),
  });
  const communityResult = manager.resolve(community);
  const officialResult = manager.resolve(official);
  assert.notEqual(communityResult, officialResult);
  const officialFailure = assert.rejects(officialResult, /manifest integrity/);
  assert.equal((await communityResult).html, html);
  await officialFailure;
});
