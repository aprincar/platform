import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { games } from '../src/config/games.mjs';
import { literacyGames } from '../src/config/literacy-games.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const approvalFile = path.join(root, 'content', 'literacy-release.json');
const sha = value => createHash('sha256').update(value).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function validateReleaseApproval(approval) {
  if (!approval || approval.version !== 1 || approval.status !== 'approved' ||
      !nonempty(approval.reviewedBy) || !nonempty(approval.technicalReviewer) ||
      typeof approval.reviewedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(approval.reviewedAt) ||
      !Number.isFinite(Date.parse(approval.reviewedAt)) ||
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

export function expectedOfficialGames(approval = readReleaseApproval()) {
  return [...games, ...(approval ? literacyGames : [])];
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

export function verifyApprovedArtifacts(directory, approval = readReleaseApproval()) {
  if (!approval) return;
  for (const game of literacyGames) {
    const actual = artifactHashes(directory, game);
    const expected = approval.get(game.id);
    assertArtifactApproval(actual, expected);
  }
}
