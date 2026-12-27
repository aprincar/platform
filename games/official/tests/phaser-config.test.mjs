import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/common/phaser-config.js', import.meta.url), 'utf8');

test('mobile-first canvas uses actual initial short viewport dimensions', () => {
  const window = { innerWidth: 568, innerHeight: 320, APRINCAR_GAME_CONFIG: { mobileFirst: true } };
  const Phaser = { AUTO: 0, Scale: { RESIZE: 'resize' } };
  runInNewContext(source, { window, Phaser });
  const result = window.createAprincarPhaserConfig(function Scene() {});
  assert.equal(result.scale.mode, 'resize');
  assert.equal(result.scale.width, 568);
  assert.equal(result.scale.height, 320);
});
