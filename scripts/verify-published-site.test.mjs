import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyPublishedSite } from './verify-published-site.mjs';

const sha = 'a'.repeat(40);
const html = '<h1>Jogo de teste</h1>';
const manifest = Buffer.from('{"id":"aprincar.demo"}');
const registry = [
  {
    id: 'aprincar.demo',
    trust: 'official',
    entryUrl: '/platform/extensions/demo/game.html',
    manifestUrl: '/platform/extensions/demo/manifest.json',
    integrity: createHash('sha256').update(html).digest('hex'),
  },
];
const registryBytes = Buffer.from(JSON.stringify(registry));
const site = 'https://example.test/platform/';

function fixture(overrides = {}) {
  let shaReads = 0;
  return {
    site,
    sha,
    registryBytes,
    guidedBytes: Buffer.from('{"version":1,"collections":[]}'),
    readManifest: () => manifest,
    request: async (url) => {
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://example.test');
      assert.equal(parsed.searchParams.get('sha'), sha);
      const file = parsed.pathname.slice('/platform/'.length);
      if (file === 'production-sha.txt') {
        shaReads++;
        return new Response(shaReads === 2 && overrides.changedSha ? 'b'.repeat(40) : sha);
      }
      if (file === 'app/' || file === 'hub/') {
        return new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } });
      }
      if (file === 'app/guided.json') {
        return new Response(overrides.guidedMismatch ? '[]' : '{"version":1,"collections":[]}');
      }
      if (file.endsWith('registry.json')) {
        return new Response(overrides.registryMismatch ? '[]' : registryBytes);
      }
      if (file.endsWith('manifest.json')) {
        return new Response(overrides.manifestMismatch ? '{}' : manifest);
      }
      return new Response(overrides.gameMismatch ? 'corrupted' : html);
    },
  };
}

test('read-only smoke checks SHA, registries, manifests and game hashes', async () => {
  const report = await verifyPublishedSite(fixture());
  assert.equal(report.games, 1);
  assert.equal(report.registries, 3);
  assert.equal(report.sha, sha);
});

test('read-only smoke rejects drift and mixed deployments', async () => {
  await assert.rejects(verifyPublishedSite(fixture({ registryMismatch: true })), /registry mismatch/);
  await assert.rejects(verifyPublishedSite(fixture({ guidedMismatch: true })), /guided play mismatch/);
  await assert.rejects(verifyPublishedSite(fixture({ manifestMismatch: true })), /manifest mismatch/);
  await assert.rejects(verifyPublishedSite(fixture({ gameMismatch: true })), /game hash mismatch/);
  await assert.rejects(verifyPublishedSite(fixture({ changedSha: true })), /SHA mismatch/);
});

test('invalid expected paths are rejected before contacting a site', async () => {
  const invalid = [{ ...registry[0], entryUrl: 'https://outside.test/game.html' }];
  await assert.rejects(
    verifyPublishedSite({ ...fixture(), registryBytes: Buffer.from(JSON.stringify(invalid)) }),
    /Invalid expected registration/,
  );
});
