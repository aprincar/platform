import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { verifyCloudflarePackage, verifyServedAsset } from '../../scripts/verify-cloudflare-package.mjs';

// Rehearse an interrupted local delivery. Only the in-memory response loses
// its last byte. The source package and all browser data stay untouched.
const [, , path, sha] = process.argv;
if (!path || !/^[0-9a-f]{40}$/.test(sha))
  throw Error('Use node validation/checkpoint/incident.mjs PACKAGE_DIRECTORY FULL_SHA');
const root = resolve(path);
const started = new Date().toISOString();
const digest = (b) => createHash('sha256').update(b).digest('hex');
const registry = verifyCloudflarePackage(root, sha);
const games = [];
for (const entry of registry) {
  const file = join(root, entry.entryUrl.slice(1));
  assert(lstatSync(file).isFile());
  const expected = readFileSync(file);
  assert.equal(digest(expected), entry.integrity);
  const partial = expected.subarray(0, -1);
  assert.notEqual(digest(partial), entry.integrity);
  assert.throws(() => verifyServedAsset(partial, expected), /Served asset differs from verified package/);
  const retry = readFileSync(file);
  verifyServedAsset(retry, expected);
  assert.equal(digest(retry), entry.integrity);
  games.push({
    id: entry.id,
    expected: entry.integrity,
    received: digest(partial),
    truncatedRejected: true,
    restored: retry.length,
  });
}
assert.deepEqual(verifyCloudflarePackage(root, sha), registry);
console.log(
  JSON.stringify(
    {
      simulation: true,
      started,
      finished: new Date().toISOString(),
      sha,
      registry: digest(readFileSync(join(root, 'registry.json'))),
      scenario: 'truncated-local-transfer',
      decision: 'HOLD',
      priority: 'high',
      externalContact: false,
      escalation: 'SECURITY.md',
      games,
    },
    null,
    2,
  ),
);
