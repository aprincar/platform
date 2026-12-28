import test from 'node:test';
import assert from 'node:assert/strict';
import { relatedChecks } from './scope.mjs';

test('each stage points to test artifacts or an explicit external decision', () => {
  for (let id = 1; id <= 56; id++) {
    const checks = relatedChecks(id);
    assert.equal(new Set(checks).size, checks.length);
    if ([52, 56].includes(id)) assert.deepEqual(checks, []);
    else assert.ok(checks.length, String(id));
  }
  assert.throws(() => relatedChecks(57));
  assert.throws(() => relatedChecks(0));
});

test('a check never replaces a review or a missing run', () => {
  assert.ok(relatedChecks(34).includes('soak'));
  assert.ok(relatedChecks(48).includes('scale-webkit'));
  assert.ok(relatedChecks(48).includes('vitals'));
  assert.ok(relatedChecks(27).includes('targets'));
  assert.ok(relatedChecks(35).includes('review'));
  assert.ok(relatedChecks(44).includes('journeys'));
  assert.ok(relatedChecks(49).includes('privacy'));
  assert.ok(relatedChecks(53).includes('incident'));
  assert.ok(!relatedChecks(35).includes('voices'));
  assert.ok(!relatedChecks(52).length);
});

test('viewport runs remain distinct from the main E2E suite', () => {
  for (const stage of [4, 17, 20, 21, 34, 49, 50]) {
    for (const browser of ['chromium', 'webkit']) {
      assert.ok(relatedChecks(stage).includes('view-' + browser));
    }
  }
  assert.ok(!relatedChecks(52).length);
});
