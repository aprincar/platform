import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baselineDigest, verifyBaseline } from './verify-baseline.mjs';

test('baseline binds bytes and paths, refuses unpinned trees and links', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'baseline-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const a = join(root, 'a'),
    b = join(root, 'b');
  writeFileSync(a, 'x');
  const initial = baselineDigest(root);
  renameSync(a, b);
  assert.notEqual(baselineDigest(root), initial);
  renameSync(b, a);
  writeFileSync(a, 'y');
  assert.notEqual(baselineDigest(root), initial);
  assert.throws(() => verifyBaseline(root), /Unexpected baseline/);
  symlinkSync(a, b);
  assert.throws(() => baselineDigest(root), /non-file/);
});
