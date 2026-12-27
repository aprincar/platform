import assert from 'node:assert/strict';

export function cases(report, completed = false) {
  assert.deepEqual(report.errors, []);
  const ids = new Map();
  function collect(suite) {
    for (const spec of suite.specs ?? []) {
      const title = spec.file + ' — ' + spec.title;
      assert(spec.id && !ids.has(spec.id), 'Duplicate or missing test ID in ' + title);
      assert.equal(spec.tests.length, 1, 'Use the single-project App and Hub config');
      if (completed) {
        const test = spec.tests[0];
        assert.equal(test.expectedStatus, 'passed', title);
        assert.equal(test.status, 'expected', title);
        assert.deepEqual(
          test.results.map((r) => r.status),
          ['passed'],
          title,
        );
      }
      ids.set(spec.id, title);
    }
    for (const child of suite.suites ?? []) collect(child);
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
