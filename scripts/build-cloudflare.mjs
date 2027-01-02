import { verifyDistributionAssets } from './verify-distribution-assets.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyCloudflarePackage } from './verify-cloudflare-package.mjs';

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
fs.writeFileSync(path.join(output, 'registry.json'), registry);
fs.writeFileSync(path.join(output, 'production-sha.txt'), sha + '\n');
const entries = verifyCloudflarePackage(output, sha);
verifyDistributionAssets(output);
console.log(`Prepared native Worker assets for ${sha}: ${entries.length} games`);
