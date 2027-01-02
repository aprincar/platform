import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIframePermissionsPolicy, buildSandboxDocument } from '../extension-host/src/sandbox.ts';

const manifest: any = { permissions: [], optionalPermissions: [] };
test('injects a CSP that blocks network connections for normal games', () => {
  const html = buildSandboxDocument('<!doctype html><html><head></head><body>ok</body></html>', manifest);
  assert.match(html, /Content-Security-Policy/i);
  assert.match(html, /connect-src 'none'/i);
  assert.match(html, /default-src 'none'/i);
});

test('declaring optional network does not grant network access', () => {
  const html = buildSandboxDocument('<!doctype html><html><head></head><body>ok</body></html>', {
    permissions: [],
    optionalPermissions: ['network'],
  } as any);
  assert.match(html, /connect-src 'none'/i);
});

test('network CSP is enabled only after an explicit host grant', () => {
  const html = buildSandboxDocument(
    '<!doctype html><html><head></head><body>ok</body></html>',
    { permissions: [], optionalPermissions: ['network'] } as any,
    ['network'],
  );
  assert.match(html, /connect-src https:/i);
});

test('sensitive iframe features default to deny and require matching optional grants', () => {
  const declared = { permissions: [], optionalPermissions: ['camera', 'microphone', 'geolocation'] } as any;
  assert.equal(
    buildIframePermissionsPolicy(declared),
    "camera 'none'; microphone 'none'; geolocation 'none'",
  );
  assert.equal(
    buildIframePermissionsPolicy(declared, ['camera']),
    "camera *; microphone 'none'; geolocation 'none'",
  );
});

test('places CSP metadata inside a head even when the extension omits one', () => {
  const html = buildSandboxDocument('<!doctype html><html><body>ok</body></html>', manifest);
  assert.match(html, /<html[^>]*><head><meta http-equiv="Content-Security-Policy"/i);
});

test('sandbox tag parsing stays linear on adversarial malformed input', () => {
  const malformed = '<head='.repeat(20_000);
  const html = buildSandboxDocument(malformed, manifest);
  assert.match(html, /^<!doctype html><html><head>/i);
  assert.ok(html.endsWith(malformed));
});

test('markup that hides its own head cannot move the policy', () => {
  const html = buildSandboxDocument('<!-- <head> --><script>fetch("x")</script><head></head>', manifest);
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<!--'));
});

test('sandbox tag parsing does not mistake header for head', () => {
  const html = buildSandboxDocument('<html><header>title</header><body>ok</body></html>', manifest);
  assert.match(html, /<html><head><meta http-equiv="Content-Security-Policy"/i);
  assert.match(html, /<header>title<\/header>/i);
});

test('the policy comes before every byte of the game and keeps the game intact', () => {
  const game =
    '<!doctype html><html lang="pt-BR"><head data-example="a>b"><title>Jogo</title></head><body>ok</body></html>';
  const html = buildSandboxDocument(game, manifest);
  assert.match(html, /^<!doctype html><html><head><meta http-equiv="Content-Security-Policy"/);
  assert.ok(html.endsWith(game));
});

test('host exit bridge is opt-in and does not change the game CSP', () => {
  const input = '<html><head></head><body>ok</body></html>';
  const plain = buildSandboxDocument(input, manifest);
  const bridged = buildSandboxDocument(input, manifest, [], true);
  assert.doesNotMatch(plain, /APRINCAR_REQUEST_EXIT/);
  assert.match(bridged, /APRINCAR_REQUEST_EXIT/);
  assert.match(bridged, /event\.source === window\.parent/);
  assert.match(bridged, /!event\.isTrusted/);
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/;
  assert.equal(bridged.match(csp)?.[1], plain.match(csp)?.[1]);
});

test('app shell keeps an explicit frame content policy', () => {
  const html = readFileSync(new URL('../../apps/app/index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta http-equiv="Content-Security-Policy" content="frame-src 'none'"\s*\/>/);
});
