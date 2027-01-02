import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Only these adult-facing drafts are eligible. Never discover activities automatically.
export const drafts = Object.freeze([
  'brincar-juntos',
  'exploracoes',
  'jornadas-iniciais',
  'oficina-matematica',
  'oficina-leitura-espaco',
  'laboratorio-matematica-logica',
  'laboratorio-leitura',
]);
function hash(value) {
  return "'sha256-" + createHash('sha256').update(value).digest('base64') + "'";
}
export function renderPreview(id) {
  if (!drafts.includes(id)) throw Error('Unexpected draft');
  const exploration = id === 'exploracoes';
  const resolveDir = resolve('docs/product/drafts', exploration ? 'brincar-juntos/exploracoes' : id);
  const read = (file) => readFileSync(resolve(resolveDir, file), 'utf8');
  const bundle = (contents, loader) => {
    const { outputFiles } = buildSync({
      stdin: { contents, resolveDir, loader },
      bundle: true,
      write: false,
      loader: { '.woff2': 'dataurl' },
      format: 'esm',
      target: 'es2022',
      minify: true,
      legalComments: 'inline',
      platform: 'browser',
    });
    if (outputFiles.length !== 1) throw Error('External asset in ' + id);
    return outputFiles[0].text;
  };
  const template = read(exploration ? 'index.html' : 'preview.html');
  let code = read(exploration ? 'exploracoes.mjs' : 'preview.mjs');
  if (id === 'jornadas-iniciais') {
    const request = "fetch('./jornadas.json')";
    if (!code.includes(request)) throw Error('Review changed data source');
    code = code.replace(request, () => 'new Response(' + JSON.stringify(read('jornadas.json')) + ')');
  }
  const js = bundle(code, 'js');
  const links = [...template.matchAll(/<link rel="stylesheet" href="([^"]+)"\s*\/>/g)];
  if (
    !links.length ||
    !links.every(([, url]) =>
      ['preview.css', 'exploracoes.css', './preview.css', '../oficina-matematica/preview.css'].includes(url),
    )
  )
    throw Error('Review changed draft styles');
  const css = bundle(links.map(([, url]) => '@import "' + url + '";').join('\n'), 'css');
  if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw Error('Embedded end tag in ' + id);
  const policy =
    "default-src 'none'; script-src " +
    hash(js) +
    '; style-src ' +
    hash(css) +
    "; font-src data:; form-action 'none'; base-uri 'none'; connect-src 'none'";
  let html = template
    .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/g, '')
    .replace(/<script type="module" src="(?:\.\/)?(?:preview|exploracoes)\.mjs"><\/script>/, '');
  for (const [tag] of links) html = html.replace(tag, '');
  if (/<(?:script|link)\b/i.test(html)) throw Error('Unexpected resource');
  return html
    .replace(
      '</head>',
      () =>
        '<meta http-equiv="Content-Security-Policy" content="' +
        policy +
        '"><style>' +
        css +
        '</style></head>',
    )
    .replace('</body>', () => '<script type="module">' + js + '</script></body>');
}
