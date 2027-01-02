// Builds one journey and writes a blank approval sheet bound to its exact bytes.
// People fill it in. Only then is it copied to content/journey-releases/<slug>.json.
import fs from 'node:fs';
import path from 'node:path';
import { journeyGames } from '../src/config/journey-games.mjs';
import { buildJourney, journeyCandidates } from './build-journeys.mjs';
import { artifactHashes } from './release-catalog.mjs';

const game = journeyGames.find((item) => item.slug === process.argv[2]);
if (!game) throw new Error('Use one of: ' + journeyGames.map((item) => item.slug).join(', '));
await buildJourney(game);
const sheet = {
  version: 1, status: 'pending', reviewedBy: null, technicalReviewer: null, reviewedAt: null,
  artifact: artifactHashes(journeyCandidates, game),
};
const output = path.join(journeyCandidates, game.slug + '.release.json');
fs.writeFileSync(output, JSON.stringify(sheet, null, 2) + '\n', { flag: 'wx' });
console.log('Blank approval sheet: ' + output);
