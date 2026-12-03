import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { literacyGames } from '../src/config/literacy-games.mjs';
import { artifactHashes } from './release-catalog.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
// Use only recordings in the repository so subsequent builds reproduce the exact bytes.
const env = { ...process.env };
delete env.APRINCAR_RECORDINGS_DIR;
execFileSync(process.execPath, [path.join(root, 'scripts/build-literacy-preview.mjs'), '--candidate'], {
  env, stdio: 'inherit',
});
const directory = path.join(root, 'dist', 'release-candidate');
const sheet = {
  version: 1, status: 'pending', reviewedBy: null, technicalReviewer: null, reviewedAt: null,
  games: literacyGames.map(game => artifactHashes(directory, game)),
};
const output = path.join(directory, 'literacy-release.json');
fs.writeFileSync(output, JSON.stringify(sheet, null, 2) + '\n', { flag: 'wx' });
console.log('Review exact candidate artifacts before copying the approved sheet to content/literacy-release.json');
