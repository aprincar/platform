import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { games } from '../src/config/games.mjs';
import { literacyGames } from '../src/config/literacy-games.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';
import { isReviewDate } from './literacy-recordings.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const approvalFile = path.join(root, 'content', 'literacy-release.json');
const sha = value => createHash('sha256').update(value).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

const separateReviewers = ({ reviewedBy, technicalReviewer }) =>
  nonempty(reviewedBy) && nonempty(technicalReviewer) &&
  reviewedBy.trim().toLowerCase() !== technicalReviewer.trim().toLowerCase();

export function validateReleaseApproval(approval) {
  if (!approval || approval.version !== 1 || approval.status !== 'approved' ||
      !separateReviewers(approval) ||
      !isReviewDate(approval.reviewedAt) ||
      !Array.isArray(approval.games) || approval.games.length !== literacyGames.length) {
    throw new Error('Literacy release requires explicit pedagogical and technical approval');
  }
  const rows = new Map(approval.games.map(row => [row.id, row]));
  if (rows.size !== literacyGames.length) throw new Error('Duplicate release approval');
  for (const game of literacyGames) {
    const row = rows.get(game.id);
    if (!row || !hex(row.htmlSha256) || !hex(row.manifestSha256)) {
      throw new Error('Missing approved artifact: ' + game.id);
    }
  }
  return rows;
}

export function readReleaseApproval() {
  if (!fs.existsSync(approvalFile)) return null;
  return validateReleaseApproval(JSON.parse(fs.readFileSync(approvalFile, 'utf8')));
}

export const journeyApprovalDirectory = path.join(root, 'content', 'journey-releases');

// Each journey is released on its own. The approval binds two named people, a
// past date and the exact bytes that they reviewed.
export function validateJourneyApproval(approval, game) {
  if (!approval || approval.version !== 1 || approval.status !== 'approved' ||
      !separateReviewers(approval) ||
      !isReviewDate(approval.reviewedAt)) {
    throw new Error('Journey release requires separate pedagogical and technical approval: ' + game.id);
  }
  const row = approval.artifact;
  if (row?.id !== game.id || !hex(row.htmlSha256) || !hex(row.manifestSha256)) {
    throw new Error('Missing approved artifact: ' + game.id);
  }
  return row;
}

export function readJourneyApprovals(directory = journeyApprovalDirectory) {
  const approvals = new Map();
  if (!fs.existsSync(directory)) return approvals;
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith('.json')) continue;
    const game = journeyGames.find(item => item.slug + '.json' === name);
    if (!game) throw new Error('Approval for an unknown journey: ' + name);
    const sheet = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
    approvals.set(game.id, validateJourneyApproval(sheet, game));
  }
  return approvals;
}

export function expectedOfficialGames(approval = readReleaseApproval(), journeys = readJourneyApprovals()) {
  return [
    ...games,
    ...(approval ? literacyGames : []),
    ...journeyGames.filter(game => journeys.has(game.id)),
  ];
}

export function assertOfficialCatalog(entries, expected = expectedOfficialGames()) {
  const ids = new Set(expected.map(game => game.id));
  if (!Array.isArray(entries) || entries.length !== ids.size ||
      new Set(entries.map(entry => entry.id)).size !== ids.size ||
      entries.some(entry => !ids.has(entry.id) || entry.trust !== 'official')) {
    throw new Error('Registry differs from the explicitly approved official catalog');
  }
  for (const entry of entries) {
    const game = expected.find(item => item.id === entry.id);
    if (!entry.skills?.includes(game.skillId)) throw new Error('Missing declared skill: ' + entry.id);
  }
}

export function artifactHashes(directory, game) {
  const html = fs.readFileSync(path.join(directory, game.slug, 'game.html'));
  const manifest = fs.readFileSync(path.join(directory, game.slug, 'manifest.json'));
  return { id: game.id, htmlSha256: sha(html), manifestSha256: sha(manifest) };
}

export function assertArtifactApproval(actual, expected) {
  if (!expected || actual.id !== expected.id || actual.htmlSha256 !== expected.htmlSha256 ||
      actual.manifestSha256 !== expected.manifestSha256) {
    throw new Error('Approved artifact changed: ' + actual.id);
  }
}

export function verifyApprovedArtifacts(directory, approval = readReleaseApproval(), journeys = readJourneyApprovals()) {
  for (const game of approval ? literacyGames : []) {
    assertArtifactApproval(artifactHashes(directory, game), approval.get(game.id));
  }
  for (const game of journeyGames) {
    if (journeys.has(game.id)) assertArtifactApproval(artifactHashes(directory, game), journeys.get(game.id));
  }
}
