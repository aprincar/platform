import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { games } from '../src/config/games.mjs';

const game = games.find(item => item.slug === 'guided-painting');
function paintingScene() {
  let Scene;
  vm.runInNewContext(readFileSync(new URL('../src/games/guided-painting.js', import.meta.url), 'utf8'), {
    Phaser: { Game: class {} },
    window: {
      APRINCAR_GAME_CONFIG: game,
      AprincarConstants: { C: { blue: 0x2563eb, sun: 0xfbbf24 } },
      AprincarBaseScene: class {},
      createAprincarPhaserConfig(scene) { Scene = scene; }
    }
  });
  const scene = new Scene();
  // Browser tests cover interactive geometry, actual storage and the pause after three rounds.
  scene.clearRound = () => { scene.roundVisualCueShown = false; };
  scene.renderPainting = () => {};
  scene.recordOutcome = (result, metadata, options) => ({ result, ...options });
  return scene;
}

test('guided painting has separate symbol practice and never emits creative expression', () => {
  assert.equal(game.skillId, 'perception.colors.match');
  assert.deepEqual(game.secondarySkills, ['perception.shapes.match']);
  const scene = paintingScene();
  const layouts = new Set();
  const symbols = new Set();
  const colors = new Set();
  for (let level = 1; level <= 12; level++) {
    scene.level = level;
    scene.nextRound();
    const { palette, regions, symbolOnly } = scene.painting;
    assert.equal(symbolOnly, level % 3 === 0);
    assert.equal(new Set(palette.map(item => item.symbol)).size, 4);
    assert.equal(new Set(palette.map(item => item.color)).size, symbolOnly ? 1 : 4);
    assert.equal(new Set(regions.map(item => item.id)).size, 3);
    assert.equal(new Set(regions.map(item => item.target.name)).size, 3);
    assert.ok(regions.every(item => palette.includes(item.target)));
    layouts.add(regions.map(item => item.type).join('/'));
    for (const { target } of regions) {
      if (symbolOnly) {
        assert.equal(target.name, target.symbol);
        symbols.add(target.symbol);
      } else {
        colors.add(target.name);
      }
    }
    for (const success of [false, true]) {
      const outcome = scene.recordEvidence(success, {});
      assert.equal(outcome.result, success ? 'success' : 'failure');
      assert.equal(outcome.skillId, symbolOnly ? 'perception.shapes.match' : 'perception.colors.match');
      if (!symbolOnly) {
        assert.equal(outcome.independent, false);
        assert.equal(outcome.assistance, 'guided');
      }
    }
    scene.roundVisualCueShown = true;
    scene.needsReview.add(regions[0].id);
    scene.painted[regions[1].id] = palette[0].name;
    if (!symbolOnly) assert.equal(scene.recordEvidence(true, {}).assistance, 'visual-cue');
    scene.nextRound();
    assert.equal(scene.needsReview.size, 0);
    assert.equal(Object.keys(scene.painted).length, 0);
  }
  assert.equal(layouts.size, 3);
  assert.equal(symbols.size, 4);
  assert.equal(colors.size, 4);
});
