import { build } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const draft = 'validation/journeys';
const fonts = 'apps/app/src/assets/fonts';
const output = 'dist/journeys';
const read = (name) => readFileSync(name, 'utf8');
const b64 = (name) => readFileSync(name).toString('base64');
const logo = b64('apps/app/public/brand/logo-horizontal-approved-v6.svg');
const typography = [400, 700]
  .map(
    (weight) =>
      '@font-face{font-family:Poppins;font-weight:' +
      weight +
      ';src:url(data:font/woff2;base64,' +
      b64(fonts + '/poppins-' + weight + '-latin.woff2') +
      ') format("woff2")}',
  )
  .join('');
const [{ output: chunks }] = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    lib: { entry: resolve(draft, 'index.js'), name: 'JourneyReview', formats: ['iife'] },
  },
});
if (chunks.length !== 1 || chunks[0].type !== 'chunk')
  throw Error('A prévia deve funcionar em arquivo único.');
const code = chunks[0].code.replace(/<\/script/gi, '<\\/script');
const sha = (s, format) => createHash('sha256').update(s).digest(format);
const html = `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${sha(code, 'base64')}'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<title>Jornadas em revisão • Aprincar</title>
<style>${typography}${read(draft + '/style.css')}</style></head>
<body><header><div><img alt="Aprincar" src="data:image/svg+xml;base64,${logo}"><strong>Revisão interna</strong></div></header><main></main>
<footer>Material experimental para adultos. Sem aprovação pedagógica. As escolhas são descartadas ao sair da atividade.</footer>
<script>${code}</script><template id="poppins-license">${read(fonts + '/OFL.txt')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')}</template></body></html>`;
mkdirSync(output, { recursive: true });
writeFileSync(output + '/index.html', html);
console.log('SHA-256', sha(html, 'hex'), output + '/index.html');
