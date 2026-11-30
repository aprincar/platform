import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sources = [
  'src/challenges/literacy.mjs',
  'src/common/pedagogical-audio.mjs',
  'src/challenges/literacy-session.mjs',
].map(file => read(file).replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, ''));
sources.push(read('src/previews/literacy-runtime.js'));
const bundle = sources.join('\n');
if (/<\/script/i.test(bundle)) throw new Error('Unsafe script terminator in preview bundle');
const template = read('src/previews/literacy.html');
const html = template.replace('/*__APRINCAR_LITERACY_BUNDLE__*/', () => bundle);
if (html === template) throw new Error('Preview bundle marker is missing');
// Never write to games/, registry or published app assets.
const directory = path.join(root, 'dist', 'internal-preview');
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'literacy.html'), html);
console.log('Internal preview built: dist/internal-preview/literacy.html');
