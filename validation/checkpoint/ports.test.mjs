import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolvePorts, runtimeConfigSource } from './ports.mjs';

test('checkpoint runner keeps the default ports and accepts a distinct CLI pair', () => {
  assert.deepEqual(resolvePorts(), { appPort: 4173, hubPort: 4174 });
  assert.deepEqual(resolvePorts(['43173', '43174']), { appPort: 43173, hubPort: 43174 });
});

test('environment ports are supported and explicit CLI ports take precedence', () => {
  assert.deepEqual(resolvePorts([], { APRINCAR_E2E_APP_PORT: '44001', APRINCAR_E2E_HUB_PORT: '44002' }), {
    appPort: 44001,
    hubPort: 44002,
  });
  assert.deepEqual(resolvePorts(['45001', '45002'], { APRINCAR_E2E_APP_PORT: '44001' }), {
    appPort: 45001,
    hubPort: 45002,
  });
});

test('port selection rejects malformed, privileged, duplicate and extra ports', () => {
  for (const args of [
    ['abc', '43000'],
    ['80', '43000'],
    ['43000', '43000'],
    ['43000', '43001', '43002'],
  ])
    assert.throws(() => resolvePorts(args));
  assert.throws(() => resolvePorts([], { APRINCAR_E2E_HUB_PORT: '70000' }));
});

test('runtime Playwright config binds both servers and App URL to the selected pair', () => {
  const source = runtimeConfigSource('/repo/aprincar', { appPort: 43173, hubPort: 43174 });
  assert.match(source, /--port=43173/);
  assert.match(source, /port: 43173/);
  assert.match(source, /--port=43174/);
  assert.match(source, /port: 43174/);
  assert.match(source, /cwd: "\/repo\/aprincar"/);
  assert.match(source, /http:\/\/localhost:43173/);
  assert.match(source, /testDir: "\/repo\/aprincar\/e2e"/);
});
