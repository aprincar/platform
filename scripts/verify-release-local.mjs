import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run npm run release:verify-local');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
const output = 'dist/local-release-verification.json';
fs.rmSync(output, { force: true });
if (git('status', '--porcelain', '--untracked-files=all')) {
  throw new Error('Use a clean checkout of the release commit');
}
const env = { ...process.env, CI: 'true' };
for (const key of Object.keys(env)) {
  if (key.startsWith('VITE_') || key === 'APRINCAR_RECORDINGS_DIR') delete env[key];
}
const steps = [
  [npm, 'ci'],
  [npm, 'exec', '--', 'playwright', 'install', 'chromium'],
  [npm, 'run', 'test'],
  ['--test', 'scripts/verify-published-site.test.mjs'],
  [npm, 'run', 'typecheck'],
  [npm, 'run', 'verify:release-version'],
  [npm, 'run', 'lint'],
  [npm, 'run', 'format:check'],
  [npm, 'run', 'check:content'],
  [npm, 'run', 'check:snapshot'],
  [npm, 'run', 'verify:official'],
  ['scripts/check-boundaries.mjs'],
  [npm, 'run', 'build'],
  [npm, 'exec', '--', 'playwright', 'test', '--config', 'playwright.pwa.config.ts'],
  [npm, 'run', 'test:e2e'],
  [npm, 'audit', '--audit-level=high'],
  ['--test', 'deploy/cloudflare/native-worker.test.mjs', 'scripts/verify-cloudflare-package.test.mjs'],
  [npm, 'run', 'build:cloudflare'],
  ['scripts/deploy-cloudflare.mjs'],
  [npm, 'run', 'build:literacy-preview', '-w', 'aprincar-games-official'],
  [npm, 'exec', '--', 'playwright', 'test', '--config', 'playwright.cloudflare.config.ts'],
];
const results = [];
for (const args of steps) {
  const name = args[0] === npm ? ['npm', ...args.slice(1)].join(' ') : ['node', ...args].join(' ');
  console.log('\n==> ' + name);
  const start = Date.now();
  execFileSync(process.execPath, args, { env, stdio: 'inherit' });
  results.push({ name, durationMs: Date.now() - start });
}
if (git('rev-parse', 'HEAD') !== sha || git('status', '--porcelain', '--untracked-files=all')) {
  throw new Error('Checkout changed during verification');
}
const registry = fs.readFileSync('dist/cloudflare/registry.json');
const report = {
  sha,
  verification: 'local',
  verifiedAt: new Date().toISOString(),
  node: process.version,
  registrySha256: createHash('sha256').update(registry).digest('hex'),
  steps: results,
  exclusions: ['CodeQL', 'manual device and pedagogical approval', 'remote deployment'],
};
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log('Local verification evidence: ' + output);
