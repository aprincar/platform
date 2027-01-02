import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { journeyGames } from '../src/config/journey-games.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const journeyCandidates = path.join(root, 'dist', 'journey-candidates');

// Writes the exact files that reviewers approve. Never touches games/ or the registry.
export async function buildJourney(game, directory = journeyCandidates) {
  const [{ output }] = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      write: false,
      // Readable and independent of minifier heuristics, so reviewers can inspect it.
      minify: false,
      lib: { entry: path.join(root, game.entry), name: 'AprincarJourney', formats: ['iife'] },
    },
  });
  if (output.length !== 1 || output[0].type !== 'chunk') throw new Error(game.slug + ': expected one bundle');
  const code = fs.readFileSync(path.join(root, 'src/runtime/sdk-bridge.js'), 'utf8') + '\n' + output[0].code;
  if (/<\/script/i.test(code)) throw new Error(game.slug + ': unsafe script terminator');
  let template = fs.readFileSync(path.join(root, game.template), 'utf8');
  if (game.styles) {
    const styles = fs.readFileSync(path.join(root, game.styles), 'utf8');
    if (/<\/style/i.test(styles)) throw new Error(game.slug + ': unsafe style terminator');
    template = template.replace('</style>', () => styles + '</style>');
  }
  let html = template;
  for (const [marker, value] of [['__APRINCAR_JOURNEY_TITLE__', game.name], ['/*__APRINCAR_JOURNEY_BUNDLE__*/', code]]) {
    if (html.split(marker).length !== 2) throw new Error(game.slug + ': expected one ' + marker);
    html = html.replace(marker, () => value);
  }
  const manifest = {
    manifestVersion: 1, id: game.id, kind: 'game', version: game.version, publisher: 'aprincar',
    name: { 'pt-BR': game.name }, description: { 'pt-BR': game.description },
    engines: { aprincar: '^1.0.0', sdkProtocol: 1 }, entrypoints: { game: 'game.html' },
    permissions: game.permissions ?? [], optionalPermissions: [],
    contributes: {
      skills: [game.skillId], secondarySkills: game.secondarySkills,
      ageGuidance: { min: game.ages[0], max: game.ages[1] },
      interests: game.interests, playType: game.playType,
    },
    experience: game.experience, offline: true, bundleMode: 'single-html',
  };
  const target = path.join(directory, game.slug);
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'game.html'), html);
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return target;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const game of journeyGames) console.log('Journey candidate: ' + (await buildJourney(game)));
}
