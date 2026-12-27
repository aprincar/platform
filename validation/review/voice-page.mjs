import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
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
export { css, escape, code };
