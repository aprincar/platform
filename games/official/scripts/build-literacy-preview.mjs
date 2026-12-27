import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { literacyDraft as draft, validateLiteracyCatalog } from '../src/challenges/literacy.mjs';
import { loadReviewedRecordings } from './literacy-recordings.mjs';
import { literacyGames } from '../src/config/literacy-games.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sources = [
  'src/challenges/literacy.mjs',
  'src/common/pedagogical-audio.mjs',
  'src/challenges/literacy-session.mjs',
  'src/challenges/context-assembly.mjs',
  'src/challenges/literacy-host.mjs',
  'src/challenges/literacy-illustrations.mjs',
  'src/challenges/literacy-evidence.mjs',
].map(file => read(file).replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, ''));
const recordingDirectory = process.env.APRINCAR_RECORDINGS_DIR
  ? path.resolve(process.env.APRINCAR_RECORDINGS_DIR)
  : path.join(root, 'content', 'literacy-recordings');
const candidate = process.argv.includes('--candidate');
if (candidate) {
  execFileSync(process.execPath, [path.join(root, 'scripts/literacy-review-kit.mjs'), '--require-approved'], {
    stdio: 'inherit', env: { ...process.env, APRINCAR_RECORDINGS_DIR: recordingDirectory },
  });
}
const reviewed = loadReviewedRecordings(draft, recordingDirectory);
const errors = validateLiteracyCatalog(reviewed);
if (errors.length) throw new Error(errors.join('; '));
// The draft catalog itself remains draft; only approved clips are embedded.
const embedded = JSON.stringify(reviewed.clips).replaceAll('<', '\\u003c');
sources.push('Object.assign(literacyDraft.clips, ' + embedded + ');');
sources.push(read('src/runtime/sdk-bridge.js'), read('src/previews/literacy-runtime.js'));
const bundle = sources.join('\n');
if (/<\/script/i.test(bundle)) throw new Error('Unsafe script terminator in preview bundle');
const template = read('src/previews/literacy.html');
const html = template.replace('/*__APRINCAR_LITERACY_BUNDLE__*/', () => bundle);
if (html === template) throw new Error('Preview bundle marker is missing');
// Never write to games/, registry or published app assets.
const directory = path.join(root, 'dist', candidate ? 'release-candidate' : 'internal-preview');
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'literacy.html'), html);
// Separate artifacts for contract testing only. Never copied to the public registry.
const registry = [];
for (const config of literacyGames) {
  const { slug, mode, name } = config;
  const target = path.join(directory, slug);
  fs.mkdirSync(target, { recursive: true });
  const game = html.replace('<main>', `<main data-fixed-mode="${mode}" data-assessment="${candidate}">`)
    .replace('Laboratório interno: conteúdo em revisão. Não registra progresso nem domínio.', candidate
      ? 'Pratique com calma. Cada brincadeira ajuda você a aprender.'
      : 'Laboratório interno: conteúdo em revisão. Não registra progresso nem domínio.');
  const skills = candidate ? [config.skillId] : [];
  fs.writeFileSync(path.join(target, 'game.html'), game);
  const manifest = {
    manifestVersion: 1, id: 'aprincar.' + slug, kind: 'game', version: candidate ? '1.0.0' : '0.1.0-alpha.1', publisher: 'aprincar',
    name: { 'pt-BR': name }, description: { 'pt-BR': config.description }, engines: { aprincar: '^1.0.0', sdkProtocol: 1 },
    entrypoints: { game: 'game.html' }, permissions: ['audio'], optionalPermissions: [],
    contributes: { skills, ageGuidance: { min: 5, max: 8 }, playType: 'practice', interests: ['literacy'] },
    experience: config.experience,
    offline: true, bundleMode: 'single-html',
  };
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  registry.push({
    id: manifest.id, version: manifest.version, trust: 'experimental', publisher: manifest.publisher,
    name: manifest.name, description: manifest.description, objective: { 'pt-BR': config.objective },
    ageGuidance: manifest.contributes.ageGuidance, skills, integrity: createHash('sha256').update(game).digest('hex'),
    manifestIntegrity: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    entryUrl: slug + '/game.html', manifestUrl: slug + '/manifest.json',
  });
}
fs.writeFileSync(path.join(directory, 'registry.json'), JSON.stringify(registry, null, 2) + '\n');
console.log('Literacy artifacts built: ' + directory);
