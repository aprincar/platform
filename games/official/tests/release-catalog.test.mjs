import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../src/config/games.mjs';
import { literacyGames } from '../src/config/literacy-games.mjs';
import { validateReleaseApproval, expectedOfficialGames, assertOfficialCatalog, assertArtifactApproval } from '../scripts/release-catalog.mjs';

const entries = expected => expected.map(game => ({ id: game.id, trust: 'official', skills: [game.skillId] }));
const sheet = () => ({
  version: 1, status: 'approved', reviewedBy: 'fixture-pedagogy', technicalReviewer: 'fixture-technical',
  reviewedAt: '2026-12-02', games: literacyGames.map(game => ({
    id: game.id, htmlSha256: 'a'.repeat(64), manifestSha256: 'b'.repeat(64),
  })),
});
test('default catalog has exact baseline and rejects unknown or experimental entries', () => {
  const baseline = expectedOfficialGames(null, new Map());
  assert.equal(baseline.length, 14);
  assert.doesNotThrow(() => assertOfficialCatalog(entries(baseline), baseline));
  assert.throws(() => assertOfficialCatalog([...entries(baseline), ...entries(literacyGames)], baseline));
  const bad = entries(baseline); bad[0].trust = 'experimental';
  assert.throws(() => assertOfficialCatalog(bad, baseline));
  const wrong = entries(baseline); wrong[0].id = 'aprincar.unknown';
  assert.throws(() => assertOfficialCatalog(wrong, baseline));
});
test('all three literacy artifacts require explicit exact hash approval', () => {
  const pending = sheet(); pending.status = 'pending';
  assert.throws(() => validateReleaseApproval(pending));
  const alone = sheet(); alone.technicalReviewer = ' Fixture-Pedagogy ';
  assert.throws(() => validateReleaseApproval(alone));
  const duplicate = sheet(); duplicate.games[1] = duplicate.games[0];
  assert.throws(() => validateReleaseApproval(duplicate));
  const broken = sheet(); broken.games[0].htmlSha256 = 'invalid';
  assert.throws(() => validateReleaseApproval(broken));
  const approved = validateReleaseApproval(sheet());
  const expected = expectedOfficialGames(approved, new Map());
  assert.equal(expected.length, games.length + 3);
  assert.doesNotThrow(() => assertOfficialCatalog(entries(expected), expected));
  const wrong = entries(expected); wrong.at(-1).skills = ['reading.decode-word'];
  assert.throws(() => assertOfficialCatalog(wrong, expected));
});

test('an approved manifest or HTML cannot be silently replaced', () => {
  const expected = sheet().games[0];
  assert.doesNotThrow(() => assertArtifactApproval({ ...expected }, expected));
  assert.throws(() => assertArtifactApproval({ ...expected, htmlSha256: 'c'.repeat(64) }, expected));
  assert.throws(() => assertArtifactApproval({ ...expected, manifestSha256: 'd'.repeat(64) }, expected));
  assert.throws(() => assertArtifactApproval(expected, undefined));
});

test('release approval rejects impossible and future review dates', () => {
  const invalid = sheet(); invalid.reviewedAt = '2026-02-30';
  assert.throws(() => validateReleaseApproval(invalid));
  const future = sheet(); future.reviewedAt = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  assert.throws(() => validateReleaseApproval(future));
});
