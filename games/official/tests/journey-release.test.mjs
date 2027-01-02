import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { games } from '../src/config/games.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';
import { buildJourney } from '../scripts/build-journeys.mjs';
import {
  artifactHashes, assertOfficialCatalog, expectedOfficialGames, journeyApprovalDirectory,
  readJourneyApprovals, validateJourneyApproval, verifyApprovedArtifacts,
} from '../scripts/release-catalog.mjs';

const game = journeyGames[0];
const temporary = (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-journey-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
};
const sheet = (artifact = { id: game.id, htmlSha256: 'a'.repeat(64), manifestSha256: 'b'.repeat(64) }) => ({
  version: 1, status: 'approved', reviewedBy: 'fixture-pedagogy', technicalReviewer: 'fixture-technical',
  reviewedAt: '2026-12-02', artifact,
});
const entries = (list) => list.map((item) => ({ id: item.id, trust: 'official', skills: [item.skillId] }));

test('a journey without a committed approval never reaches the official catalog', () => {
  const committed = fs.existsSync(journeyApprovalDirectory) ? fs.readdirSync(journeyApprovalDirectory) : [];
  const approvals = readJourneyApprovals();
  assert.equal(approvals.size, committed.filter((name) => name.endsWith('.json')).length);
  const closed = expectedOfficialGames(null, new Map());
  assert.deepEqual(closed, games);
  assert.throws(() => assertOfficialCatalog(entries([...games, game]), closed), /differs/);
});

test('approval needs two different people, a valid date and exact hashes', () => {
  assert.doesNotThrow(() => validateJourneyApproval(sheet(), game));
  for (const change of [
    { status: 'pending' }, { reviewedBy: null }, { technicalReviewer: ' ' },
    { technicalReviewer: 'Fixture-Pedagogy ' }, { reviewedAt: '2026-02-30' }, { version: 2 },
    { artifact: null }, { artifact: { ...sheet().artifact, htmlSha256: 'x' } },
    { artifact: { ...sheet().artifact, id: 'aprincar.other' } },
  ]) assert.throws(() => validateJourneyApproval({ ...sheet(), ...change }, game), JSON.stringify(change));
});

test('an approval opens only its own journey and only for the reviewed bytes', async (t) => {
  const directory = temporary(t);
  const approvals = path.join(directory, 'approvals');
  const output = path.join(directory, 'games');
  fs.mkdirSync(approvals);
  await buildJourney(game, output);
  const artifact = artifactHashes(output, game);
  await buildJourney(game, output);
  assert.deepEqual(artifactHashes(output, game), artifact, 'the candidate build is reproducible');

  fs.writeFileSync(path.join(approvals, game.slug + '.json'), JSON.stringify(sheet(artifact)));
  const approved = readJourneyApprovals(approvals);
  assert.deepEqual(expectedOfficialGames(null, approved).map((item) => item.id), [...games, game].map((item) => item.id));
  assert.doesNotThrow(() => verifyApprovedArtifacts(output, null, approved));
  fs.appendFileSync(path.join(output, game.slug, 'game.html'), ' ');
  assert.throws(() => verifyApprovedArtifacts(output, null, approved), /changed/);

  fs.writeFileSync(path.join(approvals, 'unknown.json'), '{}');
  assert.throws(() => readJourneyApprovals(approvals), /unknown journey/);
});
