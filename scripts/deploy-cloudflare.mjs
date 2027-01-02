import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { verifyCloudflarePackage, verifyServedAsset } from './verify-cloudflare-package.mjs';

const worker = 'aprincar-platform';
const site = 'https://aprincar-platform.kivervinicius.workers.dev';
const directory = 'dist/cloudflare';
const approvedSha = process.env.APPROVED_SHA;
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid Git SHA');
const registry = verifyCloudflarePackage(directory, sha);

const mime = {
  html: 'text/html',
  js: 'application/javascript',
  css: 'text/css',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  txt: 'text/plain',
  md: 'text/markdown',
};
const manifest = {};
const blobs = new Map();
function scan(relative = '') {
  for (const entry of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
    const name = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) {
      scan(name);
      continue;
    }
    if (!entry.isFile()) throw new Error('Non-regular asset: ' + name);
    const bytes = fs.readFileSync(path.join(directory, name));
    if (bytes.length > 25 * 1024 * 1024) throw new Error('Asset exceeds limit: ' + name);
    const ext = path.extname(name).slice(1);
    const base64 = bytes.toString('base64');
    const hash = createHash('sha256')
      .update(base64 + ext)
      .digest('hex')
      .slice(0, 32);
    manifest['/' + name] = { hash, size: bytes.length };
    blobs.set(hash, { base64, type: mime[ext] ?? 'application/octet-stream' });
  }
}
scan();
console.log(`Validated ${Object.keys(manifest).length} native assets for ${sha}`);
if (!process.argv.includes('--apply')) process.exit(0);
if (approvedSha !== sha) throw new Error('APPROVED_SHA must equal the checkout and bundle SHA');
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !/^[a-f0-9]{32}$/.test(account) || !token) {
  throw new Error('Missing scoped Cloudflare credentials');
}
const api = 'https://api.cloudflare.com/client/v4/accounts/' + account;
async function call(endpoint, method, body, bearer = token) {
  const headers = { Authorization: 'Bearer ' + bearer };
  if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(api + endpoint, {
    method,
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(120_000),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(`Cloudflare ${method} ${endpoint} failed: ${response.status}`);
  }
  return result.result;
}
const script = '/workers/scripts/' + worker;
const session = await call(script + '/assets-upload-session', 'POST', { manifest });
if (!session?.jwt || !Array.isArray(session.buckets)) throw new Error('Invalid asset session');
let completion = session.buckets.length === 0 ? session.jwt : null;
for (const bucket of session.buckets) {
  const form = new FormData();
  for (const hash of bucket) {
    const asset = blobs.get(hash);
    if (!asset) throw new Error('Cloudflare requested an unknown hash');
    form.append(hash, new Blob([asset.base64], { type: asset.type }), hash);
  }
  const result = await call('/workers/assets/upload?base64=true', 'POST', form, session.jwt);
  if (result?.jwt) completion = result.jwt;
}
if (!completion) throw new Error('Asset upload did not return a completion token');
const form = new FormData();
const metadata = {
  main_module: 'native-worker.mjs',
  compatibility_date: '2026-12-01',
  bindings: [{ name: 'ASSETS', type: 'assets' }],
  assets: {
    jwt: completion,
    // Static assets need the same response policy as SPA navigations.
    config: { html_handling: 'none', not_found_handling: 'none', run_worker_first: true },
  },
};
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
form.append(
  'native-worker.mjs',
  new Blob([fs.readFileSync('deploy/cloudflare/native-worker.mjs')], {
    type: 'application/javascript+module',
  }),
  'native-worker.mjs',
);
await call(script, 'PUT', form);
await call(script + '/subdomain', 'POST', { enabled: true, previews_enabled: false });

async function smoke() {
  const response = await fetch(site + '/production-sha.txt?sha=' + sha, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || (await response.text()).trim() !== sha) throw new Error('Published SHA mismatch');
  for (const route of ['/app/', '/hub/', '/app/play/aprincar.counting-animals']) {
    const page = await fetch(site + route, {
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!page.ok || !page.headers.get('Content-Type')?.includes('text/html')) {
      throw new Error('Smoke route failed: ' + route);
    }
  }
  for (const url of ['/registry.json', '/app/registry.json', '/hub/registry.json']) {
    const response = await fetch(site + url + '?sha=' + sha, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error('Published registry unavailable: ' + url);
    verifyServedAsset(await response.arrayBuffer(), fs.readFileSync(path.join(directory, url.slice(1))));
  }
  for (const entry of registry) {
    const manifest = await fetch(site + entry.manifestUrl, { signal: AbortSignal.timeout(15_000) });
    if (!manifest.ok) throw new Error('Published manifest unavailable: ' + entry.id);
    verifyServedAsset(
      await manifest.arrayBuffer(),
      fs.readFileSync(path.join(directory, entry.manifestUrl.slice(1))),
    );
    const game = await fetch(site + entry.entryUrl, { signal: AbortSignal.timeout(30_000) });
    const hash = createHash('sha256')
      .update(Buffer.from(await game.arrayBuffer()))
      .digest('hex');
    if (!game.ok || hash !== entry.integrity) {
      throw new Error('Published game integrity mismatch: ' + entry.id);
    }
  }
}
for (let attempt = 1; ; attempt++) {
  try {
    await smoke();
    break;
  } catch (error) {
    if (attempt === 12) throw error;
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}
console.log(`Worker smoke passed for ${sha}: ${site}`);
