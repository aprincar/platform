// Signs every pending sheet with fictional names in a throwaway copy, with
// tones in place of the recorded voices, then
// builds and tests the result. It proves that a real approval can be published.
// Nothing leaves the copy, and no sheet is ever written to this checkout.
// Arguments go to Playwright, which then tests the App with that catalog:
//   node scripts/rehearse-release.mjs age- child-pages journeys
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
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// A Git hook exports these, and they would point the copy at this repository.
for (const name of Object.keys(process.env)) if (name.startsWith('GIT_')) delete process.env[name];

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
  /** One short tone per clip: enough for the checks, and impossible to take for a voice. */
  const tone = (index) => {
    const samples = 3200;
    const bytes = Buffer.alloc(44 + samples * 2);
    bytes.write('RIFF', 0);
    bytes.writeUInt32LE(bytes.length - 8, 4);
    bytes.write('WAVEfmt ', 8);
    bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(1, 20);
    bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(16_000, 24);
    bytes.writeUInt32LE(32_000, 28);
    bytes.writeUInt16LE(2, 32);
    bytes.writeUInt16LE(16, 34);
    bytes.write('data', 36);
    bytes.writeUInt32LE(samples * 2, 40);
    for (let i = 0; i < samples; i++)
      bytes.writeInt16LE(
        Math.round(3000 * Math.sin((i * (200 + index * 10) * 2 * Math.PI) / 16_000)),
        44 + i * 2,
      );
    return bytes;
  };
  async function signLiteracy(load) {
    const { literacyGames } = await load('games/official/src/config/literacy-games.mjs');
    const { literacyDraft } = await load('games/official/src/challenges/literacy.mjs');
    const { recordingChecklist } = await load('games/official/scripts/literacy-recordings.mjs');
    const review = {
      status: 'approved',
      reviewedBy: 'Ensaio A',
      reviewedAt: '2026-01-01',
      license: 'Ensaio',
    };
    const directory = join(copy, 'games/official/content/literacy-recordings');
    run('node', 'games/official/scripts/literacy-review-kit.mjs', '--export');
    const recordings = recordingChecklist(literacyDraft).map((row, index) => {
      const bytes = tone(index);
      writeFileSync(join(directory, row.file), bytes);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      return { ...row, ...review, recordedBy: 'Ensaio C', sha256 };
    });
    writeFileSync(
      join(directory, 'recordings.json'),
      JSON.stringify({ version: 1, locale: 'pt-BR', recordings }),
    );
    const sheetFile = join(directory, 'content-review.json');
    const sheet = JSON.parse(readFileSync(sheetFile, 'utf8'));
    const words = sheet.words.map((word) => ({ ...word, ...review }));
    writeFileSync(sheetFile, JSON.stringify({ ...sheet, ...review, words }));
    run('node', 'games/official/scripts/export-literacy-release.mjs');
    const pending = JSON.parse(
      readFileSync(join(copy, 'games/official/dist/release-candidate/literacy-release.json'), 'utf8'),
    );
    sign(join(copy, 'games/official/content'), 'literacy-release', pending);
    return literacyGames;
  }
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
  const literacy = await signLiteracy(load);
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
  for (const { id } of [...literacy, ...journeyGames])
    if (!ids.includes(id)) throw new Error('Signed but not published: ' + id);
  const { collections } = JSON.parse(readFileSync(join(copy, 'dist/cloudflare/app/guided.json'), 'utf8'));
  if (collections.length !== guidedCollections.length) throw new Error('Signed cards were not published');
  run('npm', 'run', 'test');
  run('npm', 'run', 'test', '-w', 'games/official');
  run('node', '--test', 'scripts/verify-cloudflare-package.test.mjs', 'validation/review/matrix.test.mjs');
  const browserTests = process.argv.slice(2);
  if (browserTests.length) run('npx', 'playwright', 'test', ...browserTests);
  // The next review starts from a catalog that already has signed activities.
  run('node', 'validation/review/prepare.mjs');
  console.log(`Release rehearsal OK: ${ids.length} games and ${collections.length} card collections`);
} finally {
  rmSync(copy, { recursive: true, force: true });
}
