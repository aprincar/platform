import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { verifyCloudflarePackage } from '../../scripts/verify-cloudflare-package.mjs';
import { drafts, renderPreview } from './previews.mjs';
import { bands, reviewMatrix, withJourneys } from './matrix.mjs';
import { literacyGames } from '../../games/official/src/config/literacy-games.mjs';
import { journeyGames } from '../../games/official/src/config/journey-games.mjs';
import { buildJourney } from '../../games/official/scripts/build-journeys.mjs';
import { artifactHashes } from '../../games/official/scripts/release-catalog.mjs';
import {
  guidedCollections,
  pendingGuidedSheet,
  renderCollection,
} from '../../games/official/scripts/guided-play.mjs';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const candidate = resolve(process.argv[2] ?? '.');
const sha = git('-C', candidate, 'rev-parse', 'HEAD');
const head = git('rev-parse', 'HEAD');
if (git('-C', candidate, 'status', '--porcelain') || git('status', '--porcelain'))
  throw Error('Use clean checkouts');
const bundle = join(candidate, 'dist/cloudflare');
const registry = verifyCloudflarePackage(bundle, sha);
const curriculum = 'content/curriculum-bncc/draft-official-review.json';
const draft = JSON.parse(readFileSync(curriculum, 'utf8'));
const journeyDraft = JSON.parse(readFileSync('content/curriculum-bncc/draft-journey-review.json', 'utf8'));
const rows = reviewMatrix(registry, withJourneys(draft, journeyDraft));
git(
  'diff',
  '--exit-code',
  '--quiet',
  sha,
  head,
  '--',
  curriculum,
  'docs/product/drafts',
  'validation/journeys',
  'games/official/src/config',
  'games/official/src/journeys',
  'games/official/src/runtime/sdk-bridge.js',
  'games/official/scripts',
  'content/curriculum-bncc/draft-journey-review.json',
  'apps/app/src/assets/fonts',
  'apps/app/public/brand',
);
await import('../journeys/build.mjs');
const destination = resolve('dist/review', sha, head);
mkdirSync(resolve('dist/review', sha), { recursive: true });
mkdirSync(destination);
const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
/** The same words as the signed file, laid out for reading. */
const readableCards = ({ title, ages, care, activities }) =>
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${escape(title)}</title>
<style>body{font:18px/1.5 system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem}article{border-top:1px solid;margin-top:2rem}</style>
<h1>${escape(title)} • ${ages.join(' a ')} anos</h1><p><b>NO-GO. Revisão pendente.</b></p><p>${escape(care)}</p>
${activities
  .map(
    (card) => `<article><h2>${escape(card.id + ' • ' + card.title)}</h2>
${card.ideas
  .map(
    (idea) =>
      `<p>${escape(idea.text)}</p>${idea.help ? `<p><b>Mostre como:</b> ${escape(idea.help)}</p>` : ''}<p><b>Observar:</b> ${escape(idea.observe)}</p>`,
  )
  .join('\n')}
${card.help.map((text) => `<p><b>Ajuda:</b> ${escape(text)}</p>`).join('\n')}
${card.access ? `<p><b>Outras formas de participar:</b> ${escape(card.access)}</p>` : ''}
${card.mission ? `<h3>${escape(card.mission.title)}</h3><p>${escape(card.mission.text)}</p>` : ''}</article>`,
  )
  .join('\n')}</html>
`;
const hashes = [];
function write(name, bytes) {
  writeFileSync(join(destination, name), bytes, { flag: 'wx' });
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}
const forms = { status: 'pending', reviewer: null, date: null, conditions: null };
const dossier = {
  schema: 1,
  candidate: sha,
  reviewKit: head,
  release: 'NO-GO',
  scope: draft.scope,
  source: draft.source,
  sourceVersion: draft.sourceVersion,
  pageConvention: draft.pageConvention,
  rows,
  internalOnly: [...literacyGames, ...journeyGames]
    .filter((g) => !registry.some((entry) => entry.id === g.id))
    .map((g) => ({ slug: g.slug, objective: g.objective, ...forms })),
  previews: drafts.map((id) => ({ file: id + '.html', ...forms })),
  familyCards: guidedCollections.map(({ slug }) => ({ file: 'familia/' + slug + '.html', ...forms })),
  journeys: bands.map((b) => ({ band: b.join('–'), ...forms })),
  decisions: [
    'jurídico',
    'pedagogia',
    'linguagem',
    'direitos de uso',
    'acessibilidade',
    'aparelhos',
    'piloto',
    'operações',
    'publicação',
  ].map((role) => ({ role, ...forms })),
};
write('dossie.json', JSON.stringify(dossier, null, 2) + '\n');
const table = rows
  .map((r) =>
    [
      r.title,
      r.ages.join(', '),
      r.skill + (r.secondary ? ' (apoio)' : ''),
      r.code ? r.code + ' (PDF ' + r.page + ')' : 'Sem código',
      r.objective,
      r.limitation,
      r.transfer,
      'Pendente',
    ]
      .map((s) => s.replaceAll('|', '&#124;'))
      .join(' | '),
  )
  .join('\n');
write(
  'MATRIZ.md',
  [
    '# Aprincar • revisão independente',
    '',
    'Candidato ' + sha + ' • Kit ' + head,
    '',
    draft.scope,
    '',
    draft.source + ' • ' + draft.sourceVersion + '. ' + draft.pageConvention,
    '',
    'Idades de catálogo em avaliação, com mediação adulta aos 2 e 3 anos. Um acerto isolado não demonstra domínio. A adequação de cada código à idade e ao contexto deve ser julgada individualmente.',
    '',
    'Jogo | Idades | Habilidade | Proposta | Objetivo | Limite | Transferência com adulto | Parecer',
    '--- | --- | --- | --- | --- | --- | --- | ---',
    table,
    '',
  ].join('\n'),
);
for (const id of drafts) write(id + '.html', renderPreview(id));
// The exact files that a journey approval would release, with a blank sheet.
mkdirSync(join(destination, 'jornadas'));
for (const game of journeyGames) {
  const folder = resolve('dist/review/.journeys');
  const built = await buildJourney(game, folder);
  for (const [name, suffix] of [
    ['game.html', '.html'],
    ['manifest.json', '.manifest.json'],
  ])
    write('jornadas/' + game.slug + suffix, readFileSync(join(built, name)));
  const sheet = {
    version: 1,
    status: 'pending',
    reviewedBy: null,
    technicalReviewer: null,
    reviewedAt: null,
    artifact: artifactHashes(folder, game),
  };
  write('jornadas/' + game.slug + '.release.json', JSON.stringify(sheet, null, 2) + '\n');
}
mkdirSync(join(destination, 'familia'));
for (const collection of guidedCollections) {
  const text = renderCollection(collection);
  write('familia/' + collection.slug + '.json', text);
  write('familia/' + collection.slug + '.html', readableCards(JSON.parse(text)));
  write(
    'familia/' + collection.slug + '.release.json',
    JSON.stringify(pendingGuidedSheet(collection), null, 2) + '\n',
  );
}
// Keep relative links inside the private archive, including the entry point
// used by earlier review sheets.
mkdirSync(join(destination, 'docs'));
write('docs/OPERATIONS.md', readFileSync('docs/OPERATIONS.md'));
write('docs/CLOUDFLARE_DEPLOYMENT.md', readFileSync('docs/CLOUDFLARE_DEPLOYMENT.md'));
write(
  'OPERACAO.md',
  readFileSync('docs/OPERATIONS.md', 'utf8')
    .replaceAll('](../SUPPORT.md)', '](SUPPORT.md)')
    .replaceAll('](../SECURITY.md)', '](SECURITY.md)')
    .replaceAll('](CLOUDFLARE_DEPLOYMENT.md)', '](docs/CLOUDFLARE_DEPLOYMENT.md)'),
);
for (const [name, path] of Object.entries({
  'OFL.txt': 'apps/app/src/assets/fonts/OFL.txt',
  'ROTEIRO.md': 'validation/review/README.md',
  'JORNADAS.html': 'dist/journeys/index.html',
  'INVENTARIO.md': 'docs/privacy/INVENTARIO_TRATAMENTO.md',
  'DADOS.md': 'docs/privacy/LOCAL_DATA.md',
  'SUPPORT.md': 'SUPPORT.md',
  'SECURITY.md': 'SECURITY.md',
  'CHANGELOG.md': 'CHANGELOG.md',
  'LITERACY.md': 'validation/review/LITERACY.md',
  'CURRICULO-JORNADAS.json': 'content/curriculum-bncc/draft-journey-review.json',
  'CRITERIOS.md': 'docs/product/APRINCAR_PLANO_DIRETOR_2_A_14.md',
  'REGISTRY.json': join(bundle, 'registry.json'),
}))
  write(name, readFileSync(path));
writeFileSync(join(destination, 'SHA256SUMS'), hashes.join('\n') + '\n', { flag: 'wx' });
console.log(destination, rows.length, 'pending');
