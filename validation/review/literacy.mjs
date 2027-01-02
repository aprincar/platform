import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { css, escape, code } from './voice-page.mjs';
import { literacyDraft as catalog } from '../../games/official/src/challenges/literacy.mjs';
import { literacyIllustration } from '../../games/official/src/challenges/literacy-illustrations.mjs';
import { recordingChecklist, validateWav } from '../../games/official/scripts/literacy-recordings.mjs';

const [, , input, output] = process.argv;
if (!input || !output) throw Error('Use node validation/review/literacy.mjs INPUT NEW_DIRECTORY');
const digest = (bytes, enc = 'hex') => createHash('sha256').update(bytes).digest(enc);
const read = (name) => {
  const file = join(input, name);
  assert(lstatSync(file).isFile());
  return readFileSync(file);
};
const checklist = recordingChecklist(catalog);
assert.deepEqual(JSON.parse(read('recordings.json')), { version: 1, locale: 'pt-BR', recordings: checklist });
const review = JSON.parse(read('content-review.json'));
assert.equal(review.status, 'pending');
assert.equal(review.reviewedBy, null);
const words = catalog.words.map((word) => ({
  id: word.id,
  label: word.label,
  family: word.family,
  syllables: word.syllables,
  audioId: word.audioId,
  imageSha256: digest(literacyIllustration(word.id)),
}));
const { version, locale, families, letters, phonemes, syllables } = catalog;
assert.equal(
  review.catalogSha256,
  digest(JSON.stringify({ version, locale, families, letters, phonemes, syllables, words })),
);
assert.deepEqual(
  review.words,
  words.map(({ id, imageSha256 }) => ({
    id,
    imageSha256,
    status: 'pending',
    reviewedBy: null,
    license: null,
  })),
);
const source = JSON.parse(read('source.json'));
assert.equal(source.model, 'd5a662e3f606d5a49dd29ba9ce90c304ae45dd9543f8b0c773bcb0de282499de');
assert.equal(source.piper, '1.9.2');
const clips = new Map();
const readings = new Map(source.items.map((item) => [item.id, item]));
const hashes = new Set();
let bytes = 0;
const report = checklist.map((row) => {
  if (row.kind === 'phoneme-in-context') {
    assert(!readings.has(row.id));
    return row;
  }
  const item = readings.get(row.id);
  const wav = read(row.file);
  const { duration } = validateWav(wav);
  assert.equal(item.sha256, digest(wav));
  assert(!hashes.has(item.sha256));
  hashes.add(item.sha256);
  bytes += wav.length;
  clips.set(row.id, wav.toString('base64'));
  return {
    ...row,
    sha256: item.sha256,
    recordedBy: 'Síntese local · Piper 1.9.2 · Cadu Medium',
    duration,
    leitura: item.text,
  };
});
assert(bytes <= 8 * 1024 * 1024);
assert.deepEqual(
  [checklist.length, source.items.length, clips.size, words.length, phonemes.length],
  [60, 54, 54, 18, 6],
);
const style =
  css +
  `
h2{margin:1.4rem 0 .7rem;font-size:1.14rem}summary{min-height:56px}
section{padding:0 1rem 1rem}li{padding:.85rem 0}img{display:block;width:7rem;max-width:100%;height:auto}
aside{background:#eef4ff;padding:1rem;border-radius:.75rem}aside p{margin:0}
@media(max-width:380px){section{padding:0 .7rem .75rem}audio{min-width:0}}
`;
const policy =
  "default-src 'none'; style-src 'sha256-" +
  digest(style, 'base64') +
  "'; script-src 'sha256-" +
  digest(code, 'base64') +
  "'; font-src data:; media-src data:; img-src data:; base-uri 'none'; form-action 'none'";
function list(title, items) {
  return (
    '<h2>' +
    title +
    '</h2><ul>' +
    items
      .map((item) => {
        const { audioId: id, label } = item;
        const image = item.syllables
          ? '<img width="160" height="130" alt="Ilustração proposta para ' +
            escape(label) +
            '" src="' +
            escape(literacyIllustration(item.id)) +
            '">'
          : '';
        const detail = item.syllables ? item.syllables.join(' · ') : readings.get(id).text;
        return (
          '<li><div>' +
          image +
          '<strong id="' +
          id +
          '">' +
          escape(label) +
          '</strong><small>' +
          escape(detail) +
          '</small><small>' +
          id +
          '</small></div><audio preload="none" controls aria-labelledby="' +
          id +
          '" src="data:audio/wav;base64,' +
          clips.get(id) +
          '"></audio></li>'
        );
      })
      .join('') +
    '</ul>'
  );
}
const body = letters
  .map((letter, i) => {
    const family = letter.family;
    const match = (item) => item.family === family;
    const sound = phonemes.find(match);
    return (
      '<details' +
      (i ? '' : ' open') +
      '><summary>Letra ' +
      family +
      '</summary><section>' +
      list('Nome da letra', [letter]) +
      '<aside><strong>Falta gravar o som ' +
      escape(sound.label) +
      '</strong><p>Contexto proposto · ' +
      escape(sound.context) +
      '. A equipe de alfabetização precisa demonstrar o som na palavra e conferir a pronúncia.</p></aside>' +
      list('Sílabas', syllables.filter(match)) +
      list('Palavras e imagens', words.filter(match)) +
      '</section></details>'
    );
  })
  .join('');
const html =
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="' +
  policy +
  '"><title>Aprincar • Revisão de alfabetização</title><style>' +
  style +
  '</style></head><body><header><strong>Aprincar · Revisão privada para adultos</strong><h1>Sons, sílabas e palavras</h1><p>Confira 54 amostras sintéticas e 18 ilustrações. Todo o material aguarda revisão. Os seis sons em contexto ainda precisam de gravação.</p><p>Ouça uma família por vez. Confira vogais, ritmo e divisão silábica. Anote na ficha se a imagem sugere outra palavra.</p></header><main>' +
  body +
  '</main><script>' +
  code +
  '</script></body></html>';
mkdirSync(output);
const sums = [];
for (const [name, data] of Object.entries({
  'ALFABETIZACAO.html': html,
  'content-review.json': read('content-review.json'),
  'recordings.json': JSON.stringify({ version: 1, locale: 'pt-BR', recordings: report }, null, 2),
  'source.json': read('source.json'),
  'OFL.txt': readFileSync('apps/app/src/assets/fonts/OFL.txt'),
  'LEIA-ME.md': readFileSync('validation/review/LITERACY.md'),
})) {
  writeFileSync(join(output, name), data, { flag: 'wx' });
  sums.push(digest(data) + '  ' + name);
}
writeFileSync(join(output, 'SHA256SUMS'), sums.join('\n') + '\n', { flag: 'wx' });
console.log({ bytes, clips: clips.size, images: words.length, missing: phonemes.length, approved: 0 });
