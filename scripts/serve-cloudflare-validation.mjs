import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import worker from '../deploy/cloudflare/native-worker.mjs';

const root = path.resolve('dist/cloudflare');
const preview = path.resolve('games/official/dist/internal-preview/literacy.html');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
// Test-only revision marker. The production Worker and bundle remain unchanged.
let revision = 'baseline';
const ASSETS = {
  async fetch(request) {
    const pathname = new URL(request.url).pathname;
    const file = path.resolve(root, '.' + decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) return new Response(null, { status: 404 });
    try {
      let bytes = await fs.readFile(file);
      if (pathname === '/app/sw.js') {
        const marker = `\nself.addEventListener('message',event=>{if(event.data==='APRINCAR_VALIDATION_REVISION')event.ports[0]?.postMessage(${JSON.stringify(revision)});});\n`;
        bytes = Buffer.concat([bytes, Buffer.from(marker)]);
      }
      return new Response(request.method === 'HEAD' ? null : bytes, {
        headers: {
          'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
          ...(pathname === '/app/sw.js' ? { 'Cache-Control': 'no-store' } : {}),
        },
      });
    } catch (error) {
      if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) return new Response(null, { status: 404 });
      throw error;
    }
  },
};
http
  .createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, 'http://127.0.0.1:4185');
      if (url.pathname === '/__validation/revision' && incoming.method === 'POST') {
        const next = url.searchParams.get('value');
        if (next !== 'baseline' && next !== 'candidate') {
          outgoing.writeHead(400).end();
          return;
        }
        revision = next;
        outgoing.writeHead(204).end();
        return;
      }
      const request = new Request(url, { method: incoming.method, headers: incoming.headers });
      // Only this loopback validation server exposes the draft, never the deployed Worker.
      const draftPattern =
        /^\/__validation\/(letter-sound-explorer|syllable-listening|word-builder)\/game\.html$/;
      const draft = draftPattern.exec(url.pathname);
      const previewFile = draft ? path.join(path.dirname(preview), draft[1], 'game.html') : preview;
      const response =
        (draft || url.pathname === '/__validation/literacy.html') && incoming.method === 'GET'
          ? new Response(await fs.readFile(previewFile), { headers: { 'Content-Type': types['.html'] } })
          : await worker.fetch(request, { ASSETS });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error);
      outgoing.writeHead(500).end();
    }
  })
  .listen(4185, '127.0.0.1', () => console.log('Native bundle validation server ready'));
