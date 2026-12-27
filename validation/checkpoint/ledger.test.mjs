import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ledger, inspectRun } from './ledger.mjs';
const source = readFileSync('docs/product/APRINCAR_EXECUTION_STATUS.md', 'utf8');
test('all 56 steps have earlier dependencies, evidence references and a next action', () => {
  const { steps, gates } = ledger(source);
  assert.equal(steps.length, 56);
  assert.equal(gates.length, 8);
  assert.deepEqual(steps[44].dependencies, [11, 39, 40, 41, 42, 43, 44]);
  assert.ok(steps[53].dependencies.length === 53);
  assert.throws(() => ledger(source.replace('39–44', '39–45')));
  assert.throws(() => ledger(source.replace(/\| 51 +\|/, '| 52 |')));
  assert.throws(() => ledger(source.replace(/\| G5 +\|/, '| G6 |')));
});
test('unfinished work and stale evidence are not carried over to a new revision', () => {
  const sha = 'b'.repeat(40);
  const prior = 'a'.repeat(40);
  assert.equal(inspectRun('core 0\n', sha, sha, 'core').state, 'PASS');
  assert.equal(inspectRun('core 0\n', sha, prior, 'core').state, 'NOT_VERIFIED');
  assert.equal(inspectRun('core 0\n', sha, sha, 'unit').state, 'NOT_VERIFIED');
  assert.equal(inspectRun('unit 1\n', sha, sha, 'unit').state, 'FAIL');
  assert.throws(() => inspectRun('unit 1\nunit 0\n', sha, sha, 'unit'));
  assert.throws(() => inspectRun('unit 0\n', sha, '', 'unit'));
});
