import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ledger, inspectRun, acceptance, reconcile } from './ledger.mjs';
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

test('criteria remain tied to their planned numbers and review links never promote a step', () => {
  const { steps } = ledger(source);
  const plan = readFileSync('docs/product/APRINCAR_PLANO_DIRETOR_2_A_14.md', 'utf8');
  const enriched = acceptance(plan, steps);
  assert.match(enriched[20].expected, /30 seeds/);
  assert.match(enriched[47].expected + '.' + enriched[47].objective, /INP/);
  assert.throws(() => acceptance(plan.replace('| 01 P0', '| 02 P0'), steps));
  const result = reconcile(
    [{ id: 9, issues: '#102–109, #57' }],
    [
      { number: 57, state: 'CLOSED' },
      { number: 150, state: 'OPEN' },
    ],
    [{ number: 109 }],
  );
  assert.deepEqual(result.mapped[0].steps, [9]);
  assert.deepEqual(result.mapped[2].steps, [9]);
  assert.deepEqual(result.unmappedIssues, [150]);
  assert.deepEqual(result.missing, [102, 103, 104, 105, 106, 107, 108]);
  assert.deepEqual(
    steps.map((s) => s.state),
    enriched.map((s) => s.state),
  );
});
