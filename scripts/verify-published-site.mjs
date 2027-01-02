import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { approvedGuidedPlay } from '../games/official/scripts/guided-play.mjs';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export async function verifyPublishedSite({
  site,
  sha,
  registryBytes,
  guidedBytes,
  readManifest,
  request = fetch,
}) {
  const base = new URL(site.endsWith('/') ? site : site + '/');
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
    throw new Error('Expected an HTTPS site base URL without credentials or query');
  }
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected a full release SHA');
  const registry = JSON.parse(registryBytes.toString('utf8'));
  if (!Array.isArray(registry) || !registry.length) throw new Error('Empty expected registry');
  const seen = new Set();
  const root = base.pathname;
  for (const entry of registry) {
    const slug = entry.entryUrl?.slice(root.length).match(/^extensions\/([a-z0-9-]+)\/game\.html$/)?.[1];
    if (
      !slug ||
      entry.entryUrl !== root + 'extensions/' + slug + '/game.html' ||
      entry.manifestUrl !== root + 'extensions/' + slug + '/manifest.json' ||
      entry.id !== 'aprincar.' + slug ||
      entry.trust !== 'official' ||
      seen.has(entry.id) ||
      !/^[a-f0-9]{64}$/.test(entry.integrity)
    ) {
      throw new Error('Invalid expected registration: ' + entry.id);
    }
    seen.add(entry.id);
  }

  async function get(relative, accept) {
    const url = new URL(relative, base);
    if (url.origin !== base.origin || !url.pathname.startsWith(root)) {
      throw new Error('Published asset escapes site base');
    }
    url.searchParams.set('sha', sha);
    const response = await request(url.href, {
      headers: { Accept: accept },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status + ' at ' + url.pathname);
    return response;
  }

  async function checkSha() {
    const marker = await get('production-sha.txt', 'text/plain');
    if ((await marker.text()).trim() !== sha) throw new Error('Published SHA mismatch');
  }

  await checkSha();
  for (const route of ['app/', 'hub/']) {
    const response = await get(route, 'text/html');
    if (!response.headers.get('content-type')?.includes('text/html')) {
      throw new Error('Expected HTML shell: ' + route);
    }
  }
  for (const file of ['registry.json', 'app/registry.json', 'hub/registry.json']) {
    const response = await get(file, 'application/json');
    if (!Buffer.from(await response.arrayBuffer()).equals(registryBytes)) {
      throw new Error('Published registry mismatch: ' + file);
    }
  }
  const guided = await get('app/guided.json', 'application/json');
  if (!Buffer.from(await guided.arrayBuffer()).equals(guidedBytes)) {
    throw new Error('Published guided play mismatch');
  }
  for (const entry of registry) {
    const manifest = await get(entry.manifestUrl, 'application/json');
    if (!Buffer.from(await manifest.arrayBuffer()).equals(readManifest(entry))) {
      throw new Error('Published manifest mismatch: ' + entry.id);
    }
    const game = await get(entry.entryUrl, 'text/html');
    if (digest(Buffer.from(await game.arrayBuffer())) !== entry.integrity) {
      throw new Error('Published game hash mismatch: ' + entry.id);
    }
  }
  // A deployment changing halfway through the probe must not pass.
  await checkSha();
  return { sha, games: registry.length, registries: 3, site: base.href };
}

async function main() {
  const [site, expectedSha] = process.argv.slice(2);
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (!site || expectedSha !== sha) {
    throw new Error('Usage: node scripts/verify-published-site.mjs HTTPS_SITE CHECKOUT_SHA');
  }
  const base = new URL(site.endsWith('/') ? site : site + '/');
  const directory = 'apps/app/public';
  const originalBytes = fs.readFileSync(path.join(directory, 'registry.json'));
  const original = JSON.parse(originalBytes.toString('utf8'));
  const registry = original.map((entry) => ({
    ...entry,
    entryUrl: base.pathname + entry.entryUrl.replace(/^\//, ''),
    manifestUrl: base.pathname + entry.manifestUrl.replace(/^\//, ''),
  }));
  const registryBytes =
    base.pathname === '/' ? originalBytes : Buffer.from(JSON.stringify(registry, null, 2) + '\n');
  const result = await verifyPublishedSite({
    site,
    sha,
    registryBytes,
    guidedBytes: Buffer.from(approvedGuidedPlay()),
    readManifest: (entry) =>
      fs.readFileSync(path.join(directory, entry.manifestUrl.slice(base.pathname.length))),
  });
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
