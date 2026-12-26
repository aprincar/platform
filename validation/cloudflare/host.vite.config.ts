import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const root = path.resolve('games/official/dist/internal-preview');

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: { host: '127.0.0.1', strictPort: true },
  plugins: [
    {
      name: 'aprincar-raw-draft-fixture',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const url = request.url ?? '';
          if (!url.startsWith('/__draft/')) return next();
          const file = url.slice('/__draft/'.length).split('?')[0]!;
          const draftPath =
            /^(letter-sound-explorer|syllable-listening|word-builder)\/(game\.html|manifest\.json)$/;
          const allowed = file === 'registry.json' || draftPath.test(file);
          if (!allowed || request.method !== 'GET') {
            response.writeHead(404).end();
            return;
          }
          try {
            const bytes = fs.readFileSync(path.join(root, file));
            const mime = file.endsWith('.json') ? 'application/json' : 'text/html';
            response.writeHead(200, {
              'Content-Type': `${mime}; charset=utf-8`,
              'Cache-Control': 'no-store',
            });
            response.end(bytes);
          } catch {
            response.writeHead(404).end();
          }
        });
      },
    },
  ],
});
