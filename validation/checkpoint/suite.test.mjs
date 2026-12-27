import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cases, coverage } from './suite.mjs';
const report = (...ids) => ({
  errors: [],
  suites: [
    {
      suites: [
        {
          specs: ids.map((id) => ({
            id,
            ok: true,
            file: 'nested.spec.ts',
            title: id,
            tests: [
              {
                expectedStatus: 'passed',
                status: 'expected',
                results: [{ status: 'passed', retry: 0, errors: [] }],
              },
            ],
          })),
        },
      ],
    },
  ],
});
test('accept only a disjoint complete partition of the discovered browser cases', () => {
  const inventory = cases(report('a', 'b'));
  assert.deepEqual(coverage(inventory, [report('b'), report('a')]), []);
  assert.equal(coverage(inventory, [report('b')])[0].id, 'a');
  assert.throws(() => coverage(inventory, [report('b'), report('b')]));
  assert.throws(() => coverage(inventory, [report('c')]));
  assert.throws(() => cases(report()));
});
test('errors, skipped cases, retries and expected failures cannot count as clean passes', () => {
  for (const patch of [
    { status: 'skipped' },
    { expectedStatus: 'failed' },
    { results: [] },
    { results: [{ status: 'passed', retry: 1, errors: [] }] },
    { results: [{ status: 'passed', retry: 0, errors: [{ message: 'error' }] }] },
    { results: [{ status: 'failed' }, { status: 'passed' }] },
    { results: [{ status: 'interrupted' }] },
  ]) {
    const sample = report('a');
    Object.assign(sample.suites[0].suites[0].specs[0].tests[0], patch);
    assert.throws(() => cases(sample, true));
  }
  assert.throws(() => cases({ ...report('a'), errors: [{ message: 'unknown' }] }));
});
