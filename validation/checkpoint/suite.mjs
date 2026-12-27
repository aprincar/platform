import assert from 'node:assert/strict';

export function cases(report, completed = false, visit) {
  assert.deepEqual(report.errors, []);
  const ids = new Map();
  function collect(suite, parents = []) {
    for (const spec of suite.specs ?? []) {
      const title = spec.file + ' — ' + spec.title;
      assert(spec.id && !ids.has(spec.id), 'Duplicate or missing test ID in ' + title);
      assert.equal(spec.tests.length, 1, 'Use the single-project App and Hub config');
      if (completed) {
        const test = spec.tests[0];
        assert.equal(test.expectedStatus, 'passed', title);
        assert.equal(test.status, 'expected', title);
        assert.equal(spec.ok, true, title);
        assert.deepEqual(
          test.results.map((r) => r.status),
          ['passed'],
          title,
        );
        const [result] = test.results;
        assert.equal(result.retry, 0, title);
        assert.deepEqual(result.errors, [], title);
        assert.equal(result.error, undefined, title);
      }
      visit?.(spec, parents);
      ids.set(spec.id, title);
    }
    for (const child of suite.suites ?? []) collect(child, [...parents, child.title]);
  }
  collect(report);
  assert(ids.size > 0);
  return ids;
}

export function coverage(inventory, batches) {
  const seen = new Set();
  for (const report of batches) {
    for (const [id, title] of cases(report, true)) {
      assert.equal(inventory.get(id), title, 'Unexpected case ' + id);
      assert(!seen.has(id), 'Repeated case ' + id);
      seen.add(id);
    }
  }
  return Array.from(inventory, ([id, title]) => ({ id, title })).filter((item) => !seen.has(item.id));
}
