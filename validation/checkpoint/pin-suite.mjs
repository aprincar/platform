// Run from the trusted, clean candidate checkout. Never execute a path given by a receipt.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
const frozen = () => {
  assert.equal(git('rev-parse', 'HEAD'), sha);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean checkout');
};
frozen();
const require = createRequire(resolve('package.json'));
const binary =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? require('@playwright/test').chromium.executablePath();
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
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
const list = JSON.parse(
  execFileSync(process.execPath, [cli, 'test', '--list', '--reporter=json'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  }),
);
assert.deepEqual(list.errors, []);
assert(list.suites.length);
const reference = {
  sha,
  appPort,
  hubPort,
  node: process.version,
  playwright: require('@playwright/test/package.json').version,
  binary,
  sha256: sha256(readFileSync(binary)),
  browserVersion: execFileSync(binary, ['--version'], { encoding: 'utf8' }).trim(),
  inventory: sha256(JSON.stringify(list.suites)),
};
frozen();
console.log(JSON.stringify([reference], null, 2));
