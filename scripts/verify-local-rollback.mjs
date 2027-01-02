import { baselineSha, verifyBaseline } from './verify-baseline.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyCloudflarePackage } from './verify-cloudflare-package.mjs';
import { verifyPublishedSite } from './verify-published-site.mjs';

const mime = {
  '.html': 'text/html',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.txt': 'text/plain',
  '.css': 'text/css',
};
const origin = 'https://aprincar.invalid/';

async function load(root, sha, previousPackage = false) {
  assert.match(sha, /^[a-f0-9]{40}$/, 'Expected full package SHA');
  const assetRoot = path.resolve(root, 'dist/cloudflare');
  const registry =
    previousPackage && sha === baselineSha ? verifyBaseline(root) : verifyCloudflarePackage(assetRoot, sha);
  const worker = (await import(pathToFileURL(path.resolve(root, 'deploy/cloudflare/native-worker.mjs'))))
    .default;
  const assets = {
    async fetch(request) {
      const url = new URL(request.url);
      if (url.origin !== new URL(origin).origin) throw new Error('Unexpected asset origin');
      const file = path.resolve(assetRoot, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(assetRoot + path.sep)) return new Response(null, { status: 404 });
      try {
        if (!fs.statSync(file).isFile()) return new Response(null, { status: 404 });
        return new Response(request.method === 'HEAD' ? null : fs.readFileSync(file), {
          headers: { 'content-type': mime[path.extname(file)] ?? 'application/octet-stream' },
        });
      } catch (error) {
        if (['ENOENT', 'ENOTDIR'].includes(error.code)) return new Response(null, { status: 404 });
        throw error;
      }
    },
  };
  return {
    sha,
    registry,
    registryBytes: fs.readFileSync(path.join(assetRoot, 'registry.json')),
    readManifest: (entry) => fs.readFileSync(path.join(assetRoot, entry.manifestUrl.slice(1))),
    request: (url, options) => worker.fetch(new Request(url, options), { ASSETS: assets }),
  };
}

const [candidateDir, candidateSha, previousDir, previousSha, ...extra] = process.argv.slice(2);
if (
  !candidateDir ||
  !candidateSha ||
  !previousDir ||
  !previousSha ||
  extra.length ||
  candidateSha === previousSha
) {
  throw new Error(
    'Usage: node scripts/verify-local-rollback.mjs CANDIDATE_DIR CANDIDATE_SHA PREVIOUS_DIR PREVIOUS_SHA',
  );
}

// Use only trusted, previously downloaded and SHA-256-verified CI packages.
// The Worker is exercised in-process with a local ASSETS binding; no deploy,
// network fetch, real profile, service-worker activation or migration is performed.
const candidate = await load(candidateDir, candidateSha);
const previous = await load(previousDir, previousSha, true);
for (const [phase, bundle] of [
  ['candidate', candidate],
  ['rollback', previous],
  ['restore-candidate', candidate],
]) {
  const result = await verifyPublishedSite({ ...bundle, site: origin });
  const route = await bundle.request(origin + 'app/play/aprincar.counting-animals', {
    headers: { Accept: 'text/html' },
  });
  assert.equal(route.status, 200, 'Missing app deep-link');
  assert.match(route.headers.get('content-type') ?? '', /text\/html/);
  const missing = await bundle.request(origin + 'app/assets/nonexistent-rollback-test.js', {
    headers: { Accept: 'text/html' },
  });
  assert.equal(missing.status, 404, 'Missing static files must not return the shell');
  const sw = await bundle.request(origin + 'app/sw.js');
  assert.equal(sw.status, 200, 'Missing service worker');
  assert.ok((await sw.text()).length > 0);
  console.log(JSON.stringify({ phase, sha: result.sha, games: result.games, registries: result.registries }));
}
