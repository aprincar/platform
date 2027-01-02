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

test('routes, assets, redirects, errors and HEAD use the same security boundary', async () => {
  for (const pathname of [
    '/app/',
    '/app/index.html',
    '/hub/',
    '/hub/index.html',
    '/app/play/aprincar.counting-animals',
    '/app/assets/app.js',
    '/extensions/example/game.html',
    '/missing',
    '/',
  ]) {
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(
        new Request('https://example.test' + pathname, { method, headers: { Accept: 'text/html' } }),
        env,
      );
      const policy = response.headers.get('Content-Security-Policy');
      assert.match(policy, /default-src 'none'/, pathname);
      assert.match(policy, /frame-ancestors 'none'/, pathname);
      assert.match(policy, /base-uri 'none'/, pathname);
      assert.match(policy, /form-action 'none'/, pathname);
      assert.match(policy, /object-src 'none'/, pathname);
      assert.doesNotMatch(policy, /unsafe-eval|https:|\*/, pathname);
      assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
      assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
      for (const device of ['camera', 'geolocation', 'microphone'])
        assert.ok(response.headers.get('Permissions-Policy').includes(device + '=()'));
      if (method === 'HEAD') assert.equal(await response.text(), '');
    }
  }
});

test('the host supports cached srcdoc games but standalone game files cannot run with app credentials', async () => {
  const shell = await get('/app/');
  const appPolicy = shell.headers.get('Content-Security-Policy');
  assert.match(appPolicy, /worker-src 'self'/);
  assert.match(appPolicy, /script-src-attr 'none'/);
  assert.match(appPolicy, /frame-src 'none'/);
  assert.equal((await get('/app/index.html')).headers.get('Content-Security-Policy'), appPolicy);
  assert.doesNotMatch(
    (await get('/hub/')).headers.get('Content-Security-Policy'),
    /script-src[^;]*unsafe-inline/,
  );
  const direct = await get('/extensions/example/game.html');
  const policy = direct.headers.get('Content-Security-Policy');
  assert.match(policy, /sandbox(?:;|$)/);
  assert.doesNotMatch(policy, /script-src[^;]*(unsafe-inline|self)/);
  assert.equal(await direct.text(), 'game');
});

test('mutable assets revalidate and immutable asset metadata survives the Worker', async () => {
  const staticEnv = {
    ASSETS: {
      fetch: () =>
        new Response('bytes', {
          headers: {
            ETag: '"digest"',
            'Content-Type': 'application/javascript',
            'Cache-Control': 'max-age=300',
          },
        }),
    },
  };
  for (const pathname of [
    '/app/index.html',
    '/app/sw.js',
    '/app/manifest.webmanifest',
    '/registry.json',
    '/app/registry.json',
    '/hub/registry.json',
    '/extensions/example/game.html',
    '/extensions/example/manifest.json',
    '/production-sha.txt',
    '/app/assets/app-123.js',
  ]) {
    const response = await worker.fetch(
      new Request('https://example.test' + pathname + '?sha=abc'),
      staticEnv,
    );
    assert.equal(
      response.headers.get('Cache-Control'),
      pathname.includes('/assets/') ? 'max-age=300' : 'no-cache',
      pathname,
    );
    assert.equal(response.headers.get('ETag'), '"digest"');
    assert.equal(response.headers.get('Content-Type'), 'application/javascript');
    assert.equal(await response.text(), 'bytes');
  }
});
