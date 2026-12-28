import assert from 'node:assert/strict';

// These links identify where to inspect technical work, not which tests
// suffice for acceptance. In particular, a pilot and post-GO review have
// no local substitute. The stage status is always taken from the ledger.
const groups = [
  [
    [4, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 49, 50, 55],
    'view-chromium view-webkit',
  ],
  [[1], 'ci core types lint format build e2e-app e2e-hub'],
  [[2, 39, 40, 41, 42, 43, 44, 45], 'journeys-build journeys review'],
  [[3, 4, 5, 11, 49], 'core unit e2e-app privacy'],
  [[6, 7, 49], 'boundaries cf-e2e rollback'],
  [[8, 9], 'audit sbom snapshot official'],
  [[10, 12, 13, 14, 15, 16], 'core contracts'],
  [[12, 13, 15, 16], 'rewards e2e-app'],
  [[17, 18, 20, 50, 55], 'targets e2e-app'],
  [[19], 'voices contracts'],
  [[21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34], 'contracts content pwa e2e-app'],
  [[27, 28, 29, 30, 32, 33], 'targets'],
  [[34, 48], 'soak'],
  [[35, 36, 37, 38], 'contracts cf-e2e review'],
  [[45, 46, 47], 'pwa restart'],
  [[46, 47], 'rollback-chromium rollback-webkit'],
  [[48], 'performance vitals scale-chrome scale-webkit'],
  [[51], 'review'],
  [[53], 'incident rollback dryrun'],
  [[54], 'release native dryrun zip review e2e-app e2e-hub'],
];
export function relatedChecks(id) {
  assert(Number.isInteger(id) && id >= 1 && id <= 56);
  return groups.flatMap(([steps, names]) => (steps.includes(id) ? names.split(' ') : []));
}
