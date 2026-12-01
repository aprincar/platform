import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './native-worker.mjs';

const assets = new Map([
  ['/app/index.html', 'app'],
  ['/hub/index.html', 'hub'],
  ['/app/assets/app.js', 'js'],
  ['/extensions/example/game.html', 'game'],
]);
const env = {
  ASSETS: {
    async fetch(request) {
      const body = assets.get(new URL(request.url).pathname);
      return new Response(request.method === 'HEAD' ? null : (body ?? 'missing'), {
        status: body === undefined ? 404 : 200,
      });
    },
  },
};
const get = (path, headers = {}) =>
  worker.fetch(new Request('https://example.test' + path, { headers }), env);

test('native worker redirects root and resolves scoped SPA navigation', async () => {
  const root = await get('/?ref=demo');
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('Location'), 'https://example.test/app/?ref=demo');
  assert.equal(await (await get('/app/')).text(), 'app');
  assert.equal(await (await get('/hub/')).text(), 'hub');
  const deep = await get('/app/play/aprincar.counting-animals', { Accept: 'text/html' });
  // Game IDs contain dots; the route must be treated as a navigation, not an asset.
  assert.equal(await deep.text(), 'app');
  const skill = await get('/app/parent/skills/literacy.letter.recognition', { Accept: 'text/html' });
  assert.equal(await skill.text(), 'app');
});

test('native worker serves bundles and does not mask missing files or unsafe requests', async () => {
  assert.equal(await (await get('/app/assets/app.js')).text(), 'js');
  assert.equal(await (await get('/extensions/example/game.html')).text(), 'game');
  assert.equal((await get('/app/assets/missing.js', { Accept: 'text/html' })).status, 404);
  assert.equal((await get('/app/missing.js')).status, 404);
  assert.equal((await get('/app/assets/missing', { Accept: 'text/html' })).status, 404);
  assert.equal((await get('/outside', { Accept: 'text/html' })).status, 404);
  const post = new Request('https://example.test/app/', { method: 'POST' });
  assert.equal((await worker.fetch(post, env)).status, 405);
});
