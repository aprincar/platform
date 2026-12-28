import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { cases, coverage } from './suite.mjs';

const [, , destination, count = '16', jobs = '1'] = process.argv;
if (!destination) throw Error('Use node validation/checkpoint/run-e2e.mjs OUTSIDE_REPO [SHARDS] [WORKERS]');
const total = Number(count);
assert(Number.isInteger(total) && total > 0 && total <= 128 && ['1', '2'].includes(jobs));
const root = resolve(destination);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
function frozen() {
  assert.equal(git('rev-parse', 'HEAD'), sha, 'Commit changed');
  assert.equal(git('status', '--porcelain'), '', 'Use a clean worktree');
}
const require = createRequire(import.meta.url);
const cli = require.resolve('@playwright/test/cli');
const appPort = Number(process.env.APRINCAR_E2E_APP_PORT ?? 4173);
const hubPort = Number(process.env.APRINCAR_E2E_HUB_PORT ?? 4174);
assert(
  Number.isInteger(appPort) &&
    appPort >= 1024 &&
    appPort <= 65535 &&
    Number.isInteger(hubPort) &&
    hubPort >= 1024 &&
    hubPort <= 65535 &&
    appPort !== hubPort,
  'Aprincar E2E ports must be distinct TCP ports between 1024 and 65535',
);
const binary =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? require('@playwright/test').chromium.executablePath();
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const config = {
  sha,
  appPort,
  hubPort,
  total,
  jobs,
  node: process.version,
  playwright: require('@playwright/test/package.json').version,
  binary,
  sha256: hash(binary),
  browserVersion: execFileSync(binary, ['--version'], { encoding: 'utf8' }).trim(),
};
frozen();
mkdirSync(root, { recursive: true });
const manifest = join(root, 'manifest.json');
if (existsSync(manifest)) assert.deepEqual(read(manifest), config);
else writeFileSync(manifest, JSON.stringify(config, null, 2), { flag: 'wx' });
const inventory = cases(
  JSON.parse(
    execFileSync(process.execPath, [cli, 'test', '--list', '--reporter=json'], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    }),
  ),
);
console.log(sha, inventory.size, 'tests');
const batches = [];
for (let i = 1; i <= total; i++) {
  frozen();
  const receipt = join(root, 'passed-' + i + '.json');
  if (!existsSync(receipt)) {
    const folder = mkdtempSync(join(root, 'shard-' + i + '-'));
    const result = join(folder, 'result.json');
    const log = join(folder, 'run.log');
    const fd = openSync(log, 'wx');
    const args = [
      cli,
      'test',
      '--fully-parallel',
      '--shard=' + i + '/' + total,
      '--workers=' + jobs,
      '--retries=0',
      '--reporter=list,json',
      '--output=' + join(folder, 'artifacts'),
    ];
    let processResult;
    try {
      processResult = spawnSync(process.execPath, args, {
        env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: result },
        stdio: ['ignore', fd, fd],
      });
    } finally {
      closeSync(fd);
    }
    const { status, signal, error } = processResult;
    writeFileSync(join(folder, 'exit.json'), JSON.stringify({ args, status, signal, error: error?.message }));
    console.log(i, status, signal, log);
    if (status !== 0) continue;
    frozen();
    cases(read(result), true);
    writeFileSync(
      receipt,
      JSON.stringify({ config, i, result, hash: hash(result), log, logHash: hash(log) }),
      { flag: 'wx' },
    );
  }
  const proof = read(receipt);
  assert.deepEqual(proof.config, config);
  assert.equal(proof.i, i);
  const exit = read(join(proof.result, '..', 'exit.json'));
  assert.equal(exit.status, 0);
  assert.equal(exit.signal, null);
  assert(exit.args.includes('--shard=' + i + '/' + total));
  assert.equal(hash(proof.result), proof.hash);
  assert.equal(hash(proof.log), proof.logHash);
  batches.push(read(proof.result));
}
frozen();
const missing = coverage(inventory, batches);
console.log(JSON.stringify({ sha, passed: inventory.size - missing.length, missing }));
if (missing.length || batches.length !== total) process.exitCode = 1;
