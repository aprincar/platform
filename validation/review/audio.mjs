import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { games } from '../../games/official/src/config/games.mjs';
import { instructionReviewRows } from '../../games/official/scripts/instruction-inventory.mjs';
import { validateInstructionMp3 } from '../../games/official/scripts/instruction-recordings.mjs';
import { literacyDraft } from '../../games/official/src/challenges/literacy.mjs';
import { recordingChecklist } from '../../games/official/scripts/literacy-recordings.mjs';

const [, , input, target] = process.argv;
if (!input || !target) throw Error('Use node validation/review/audio.mjs INPUT NEW_DIRECTORY');
const root = resolve(input);
const read = (file) => {
  const path = join(root, file);
  assert(lstatSync(path).isFile());
  return readFileSync(path);
};
const digest = (bytes, enc = 'hex') => createHash('sha256').update(bytes).digest(enc);
const rows = instructionReviewRows();
assert.deepEqual(JSON.parse(read('recordings.json')), { version: 1, locale: 'pt-BR', recordings: rows });
const origin = JSON.parse(read('origem.json'));
const { gravacoes, modelo, piper } = origin;
assert.equal(modelo, 'd5a662e3f606d5a49dd29ba9ce90c304ae45dd9543f8b0c773bcb0de282499de');
assert.equal(piper, '1.9.2');
assert.equal(rows.length, 131);
assert.equal(gravacoes.length, rows.length);
const sources = new Map();
const files = new Set();
const sizes = {};
const reviews = rows.map((r, i) => {
  const source = gravacoes[i];
  assert.equal(source.id, r.id);
  assert.equal(source.texto, r.text);
  assert.equal(source.status, 'pending');
  assert.ok(typeof source.leitura === 'string' && source.leitura.trim());
  const bytes = read(r.file);
  const sha256 = digest(bytes);
  assert.equal(sha256, source.sha256);
  assert(!files.has(sha256), 'Duplicate audio file ' + r.file);
  files.add(sha256);
  const audio = validateInstructionMp3(bytes);
  sizes[r.slug] = (sizes[r.slug] ?? 0) + bytes.length;
  assert(sizes[r.slug] <= 2 * 1024 * 1024);
  sources.set(r.id, bytes.toString('base64'));
  return {
    ...r,
    sha256,
    ...audio,
    bytes: bytes.length,
    leitura: source.leitura,
    pronuncia: null,
    ritmo: null,
    observacoes: null,
  };
});
const total = Object.values(sizes).reduce((sum, n) => sum + n, 0);
assert(total <= 16 * 1024 * 1024);
const escape = (t) =>
  t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fonts = [400, 700]
  .flatMap((weight) =>
    ['latin-ext', 'latin'].map((part) => {
      const name = 'poppins-' + weight + '-' + part + '.woff2';
      const data = readFileSync('apps/app/src/assets/fonts/' + name);
      assert(readFileSync('apps/app/src/assets/fonts/README.md', 'utf8').includes(digest(data) + ' ' + name));
      const range = part === 'latin' ? 'U+0000-00FF,U+2000-206F' : 'U+0100-024F';
      return (
        '@font-face{font-family:Poppins;font-weight:' +
        weight +
        ';src:url(data:font/woff2;base64,' +
        data.toString('base64') +
        ');unicode-range:' +
        range +
        '}'
      );
    }),
  )
  .join('');
const css =
  fonts +
  `
*{box-sizing:border-box}body{margin:0 auto;max-width:68rem;padding:clamp(1rem,4vw,3rem);font:1rem/1.55 Poppins,system-ui,sans-serif;color:#0f172a;background:#f8fbff}
h1,h2{line-height:1.2}h1{font-size:clamp(1.7rem,4vw,2.65rem);margin:.6rem 0}p{max-width:72ch}header>strong{color:#1d4ed8}
details{border:1px solid #cddcf0;border-radius:1rem;background:white;margin:.8rem 0}summary{color:#163675;font-weight:bold;cursor:pointer;padding:1rem}summary small{float:right}
ul{padding:0;margin:0}li{list-style:none;border-top:1px solid #dce8f7;padding:1rem;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,22rem);align-items:center;gap:1rem}
small{color:#485874;display:block;font-size:.85rem;overflow-wrap:anywhere}audio{width:100%;min-height:54px}:focus-visible{outline:3px solid #1d4ed8;outline-offset:3px}
@media(max-width:700px){li{grid-template-columns:1fr}summary small{float:none}}
`;
const code =
  "document.addEventListener('play',e=>{if(e.target instanceof HTMLAudioElement) for(const item of document.querySelectorAll('audio')) if(item!==e.target && !item.paused)item.pause()},true);";
const policy =
  "default-src 'none'; style-src 'sha256-" +
  digest(css, 'base64') +
  "'; script-src 'sha256-" +
  digest(code, 'base64') +
  "'; media-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const groups = games
  .map((g) => {
    const clips = reviews.filter((r) => r.slug === g.slug);
    assert(clips.length);
    return (
      '<details><summary>' +
      escape(g.name) +
      ' <small>' +
      clips.length +
      ' ' +
      (clips.length === 1 ? 'frase' : 'frases') +
      '</small></summary><ul>' +
      clips
        .map(
          (r) =>
            '<li><div><strong id="i' +
            r.id +
            '">' +
            escape(r.text) +
            '</strong><small>Leitura proposta · ' +
            escape(r.leitura) +
            ' · ' +
            r.duration.toFixed(1).replace('.', ',') +
            ' s</small><small>Ficha ' +
            r.id +
            '</small></div><audio controls preload="none" aria-labelledby="i' +
            r.id +
            '" src="data:audio/mpeg;base64,' +
            sources.get(r.id) +
            '"></audio></li>',
        )
        .join('') +
      '</ul></details>'
    );
  })
  .join('');
const html =
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="' +
  policy +
  '"><title>Aprincar • Revisão de voz</title><style>' +
  css +
  '</style></head><body><header><strong>Aprincar · Revisão privada para adultos</strong><h1>Instruções faladas</h1><p>' +
  rows.length +
  ' amostras sintéticas em português do Brasil aguardam revisão. Nenhuma está aprovada. Abra um jogo e ouça uma frase de cada vez.</p><p>Compare a fala com o texto. Confira nomes das letras, quantidades, naturalidade e pausas. Registre o parecer em uma cópia privada de instrucoes.json. A página não salva respostas.</p></header><main>' +
  groups +
  '</main><script>' +
  code +
  '</script></body></html>';
mkdirSync(target);
const hashes = [];
for (const [name, bytes] of Object.entries({
  'OUVIR.html': html,
  'instrucoes.json': JSON.stringify(
    { piper, modelo, locale: 'pt-BR', status: 'pending', recordings: reviews },
    null,
    2,
  ),
  'alfabetizacao.json': JSON.stringify(
    { version: 1, locale: 'pt-BR', recordings: recordingChecklist(literacyDraft) },
    null,
    2,
  ),
  'OFL.txt': readFileSync('apps/app/src/assets/fonts/OFL.txt'),
  'LEIA-ME.md': readFileSync('games/official/content/instruction-recordings/README.md'),
})) {
  writeFileSync(join(target, name), bytes, { flag: 'wx' });
  hashes.push(digest(bytes) + '  ' + name);
}
writeFileSync(join(target, 'SHA256SUMS'), hashes.join('\n') + '\n', { flag: 'wx' });
console.log(JSON.stringify({ count: reviews.length, approved: 0, total, sizes }));
