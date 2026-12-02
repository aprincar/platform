import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { assertOfficialCatalog, verifyApprovedArtifacts } from '../games/official/scripts/release-catalog.mjs';

const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const output = 'dist/cloudflare';
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run through npm run build:cloudflare');
function build(workspace, base, extra = {}) {
  execFileSync(process.execPath, [npmCli, 'run', 'build', '-w', workspace], {
    stdio: 'inherit',
    env: { ...process.env, VITE_BASE_PATH: base, ...extra },
  });
}
build('@aprincar/app', '/app/');
build('@aprincar/hub', '/hub/', { VITE_APRINCAR_APP_URL: '/app' });
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const name of ['app', 'hub']) {
  const destination = path.join(output, name);
  fs.cpSync(`apps/${name}/dist`, destination, { recursive: true });
  // One canonical copy of extension bundles, at their existing registry URLs.
  fs.rmSync(path.join(destination, 'extensions'), { recursive: true, force: true });
}
fs.cpSync('apps/app/public/extensions', path.join(output, 'extensions'), { recursive: true });
const registry = fs.readFileSync(path.join(output, 'app/registry.json'), 'utf8');
if (registry !== fs.readFileSync(path.join(output, 'hub/registry.json'), 'utf8')) {
  throw new Error('App/Hub registry drift');
}
const entries = JSON.parse(registry);
assertOfficialCatalog(entries);
verifyApprovedArtifacts(path.join(output, 'extensions'));
for (const entry of entries) {
  for (const url of [entry.entryUrl, entry.manifestUrl]) {
    if (!/^\/extensions\/[a-z0-9-]+\/(game\.html|manifest\.json)$/.test(url)) {
      throw new Error(`Unexpected registry URL: ${url}`);
    }
    if (!fs.existsSync(path.join(output, url.slice(1)))) throw new Error(`Missing asset: ${url}`);
  }
  const game = fs.readFileSync(path.join(output, entry.entryUrl.slice(1)));
  if (createHash('sha256').update(game).digest('hex') !== entry.integrity) {
    throw new Error(`Integrity mismatch: ${entry.id}`);
  }
}
fs.writeFileSync(path.join(output, 'registry.json'), registry);
fs.writeFileSync(path.join(output, 'production-sha.txt'), sha + '\n');
console.log(`Prepared native Worker assets for ${sha}: ${entries.length} games`);
