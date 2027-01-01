// Signs every pending sheet with fictional names in a throwaway copy, then
// builds and tests the result. It proves that a real approval can be published.
// Nothing leaves the copy, and no sheet is ever written to this checkout.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const copy = mkdtempSync(join(tmpdir(), 'aprincar-rehearsal-'));
const run = (...args) => execFileSync(args[0], args.slice(1), { cwd: copy, stdio: 'inherit' });
try {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
  for (const file of files.split('\0').filter((name) => name && existsSync(name))) {
    mkdirSync(join(copy, dirname(file)), { recursive: true });
    cpSync(file, join(copy, file));
  }
  symlinkSync(join(process.cwd(), 'node_modules'), join(copy, 'node_modules'));
  // The package is bound to a commit, so the copy gets its own.
  run('git', 'init', '-q');

  const load = (file) => import(pathToFileURL(join(copy, file)).href);
  const { journeyGames } = await load('games/official/src/config/journey-games.mjs');
  const { buildJourney, journeyCandidates } = await load('games/official/scripts/build-journeys.mjs');
  const { artifactHashes, journeyApprovalDirectory } = await load(
    'games/official/scripts/release-catalog.mjs',
  );
  const { guidedApprovalDirectory, guidedCollections, pendingGuidedSheet } = await load(
    'games/official/scripts/guided-play.mjs',
  );
  const people = {
    status: 'approved',
    reviewedBy: 'Ensaio A',
    technicalReviewer: 'Ensaio B',
    reviewedAt: '2026-01-01',
  };
  const sign = (directory, slug, sheet) => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, slug + '.json'),
      JSON.stringify({ version: 1, ...sheet, ...people }, null, 2),
    );
  };
  for (const game of journeyGames) {
    await buildJourney(game);
    sign(journeyApprovalDirectory, game.slug, { artifact: artifactHashes(journeyCandidates, game) });
  }
  for (const collection of guidedCollections)
    sign(guidedApprovalDirectory, collection.slug, pendingGuidedSheet(collection));

  run('git', 'add', '-A');
  run(
    'git',
    '-c',
    'user.name=rehearsal',
    '-c',
    'user.email=rehearsal@example.invalid',
    'commit',
    '-qm',
    'rehearsal',
  );
  run('npm', 'run', 'build:cloudflare');
  const ids = JSON.parse(readFileSync(join(copy, 'dist/cloudflare/registry.json'), 'utf8')).map(
    ({ id }) => id,
  );
  for (const { id } of journeyGames)
    if (!ids.includes(id)) throw new Error('Signed but not published: ' + id);
  const { collections } = JSON.parse(readFileSync(join(copy, 'dist/cloudflare/app/guided.json'), 'utf8'));
  if (collections.length !== guidedCollections.length) throw new Error('Signed cards were not published');
  run('npm', 'run', 'test');
  run('npm', 'run', 'test', '-w', 'games/official');
  run('node', '--test', 'scripts/verify-cloudflare-package.test.mjs', 'validation/review/matrix.test.mjs');
  console.log(`Release rehearsal OK: ${ids.length} games and ${collections.length} card collections`);
} finally {
  rmSync(copy, { recursive: true, force: true });
}
