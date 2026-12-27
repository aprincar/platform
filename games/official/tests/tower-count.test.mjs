import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { createSeededRandom, generateCountingChallenge } from '../src/challenges/index.mjs';

// Use the shipped quantity generator, layout, stack and evaluator. The browser
// tests exercise real controls. Here only drawing, DOM and the SDK are replaced.
const load = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const window = {
  AprincarConstants: { C: {} },
  AprincarBaseScene: class {},
  createAprincarPhaserConfig(Scene) { window.Scene = Scene; }
};
vm.runInNewContext(load('../src/common/layout.js'), { window });
vm.runInNewContext(load('../src/games/block-tower.js'), { window, Phaser: { Game: class {} } });

function createScene(challenge) {
  const scene = new window.Scene();
  scene.challenge = challenge;
  scene.stack = [];
  scene.blocks = Array.from({ length: 10 }, (_, index) => ({
    id: 'block-' + (index + 1),
    homeX: index * 55, homeY: 32, visualWidth: 42, visualHeight: 34,
    control: { setAttribute() {} },
    slot: { marker: { setVisible() {} } },
    container: {
      setPosition(x, y) { this.x = x; this.y = y; return this; },
      setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; }
    }
  }));
  scene.towerBounds = { left: 20, top: 86, width: 100, height: 110 };
  scene.towerCounter = { setText() {} };
  scene.towerStatus = {};
  scene.roundGroup = { bringToTop() {} };
  scene.publishBlocks = () => {};
  const outcomes = [];
  scene.submitResult = (ok, { selected, target }) => outcomes.push({ ok, selected, target });
  return { scene, outcomes };
}

test('each quantity 1–10 accepts only exact stacks through excess, undo and reordered pieces', () => {
  const challenges = new Map();
  for (let seed = 1; seed <= 3000 && challenges.size < 10; seed++) {
    const challenge = generateCountingChallenge({ rng: createSeededRandom(seed), seed, level: 7, theme: 'blocks' });
    challenges.set(challenge.answer, challenge);
  }
  assert.equal(challenges.size, 10);
  for (const [target, challenge] of challenges) {
    const { scene, outcomes } = createScene(challenge);
    const order = [7, 2, 5, 8, 0, 9, 1, 4, 3, 6].map(i => scene.blocks[i]);
    for (const selected of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) {
      if (selected > scene.stack.length) scene.toggleBlock(order[selected - 1], 'keyboard');
      if (selected < scene.stack.length) scene.toggleBlock(scene.stack.at(-1), 'undo');
      assert.equal(outcomes.length, 0, 'moving a piece must never assess');
      assert.deepEqual(Array.from(scene.stack), order.slice(0, selected));
      const snapshot = scene.blockSnapshot();
      assert.equal(snapshot.filter(block => block.picked).length, selected);
      for (const block of scene.stack) {
        assert.equal(scene.stackBlockAt(block.container), block, 'each visual layer maps to a unique piece');
      }
      scene.checkTower();
      assert.deepEqual(outcomes.shift(), { ok: selected === target, selected, target });
    }
    if (target > 1) {
      scene.stack = Array(target).fill(order[0]);
      scene.checkTower();
      assert.equal(outcomes.shift().ok, false, 'duplicate pieces cannot satisfy the requested count');
    }
    scene.stack = [...order.slice(1, target), { id: 'unknown' }];
    scene.checkTower();
    assert.equal(outcomes.shift().ok, false, 'unknown pieces cannot satisfy the requested count');
    scene.stack = order.slice(0, target);
    scene.press = {};
    scene.checkTower();
    scene.press = null;
    scene.locked = true;
    scene.checkTower();
    scene.toggleBlock(order[0], 'keyboard');
    assert.deepEqual(scene.stack, order.slice(0, target));
    assert.equal(outcomes.length, 0, 'a drag or pending result blocks additional checks');
  }
});

test('the bank, tower, actions and feedback stay disjoint in both orientations', () => {
  for (const [short, long] of [[320, 568], [360, 640], [375, 667], [390, 650], [390, 844], [412, 915],
    [430, 932], [480, 720], [600, 800], [768, 1024], [820, 1180], [800, 1280]]) {
    for (const [width, fullHeight] of [[short, long], [long, short]]) {
      for (const embeddedHud of [true, false]) {
        const scene = new window.Scene();
        const height = embeddedHud ? fullHeight - (width < 600 ? 58 : 90) : fullHeight;
        const label = JSON.stringify({ width, height, embeddedHud });
        scene.embeddedHud = embeddedHud;
        scene.gameHud = { style: { setProperty() {} } };
        scene.scale = { width, height };
        scene.layout = window.AprincarLayout.metrics(scene);
        const { bank, towerX, towerY, towerWidth, towerHeight, undoX, undoY,
          actionX, actionY, actionWidth, buttonHeight } = scene.towerLayout();
        const targets = [
          ...window.AprincarLayout.grid(10, bank, { cols: 5, gapX: 6, gapY: 6 }).points,
          { x: towerX, y: towerY, width: towerWidth, height: towerHeight },
          { x: undoX, y: undoY, width: actionWidth, height: buttonHeight },
          { x: actionX, y: actionY, width: actionWidth, height: buttonHeight }
        ];
        for (const [index, a] of targets.entries()) {
          assert.ok(a.width >= 48 && a.height >= 48, label + ': target ' + index);
          assert.ok(a.x - a.width / 2 >= 0 && a.x + a.width / 2 <= width, label + ': x ' + index);
          const bottom = embeddedHud ? scene.layout.stage.bottom : height - 55;
          assert.ok(a.y - a.height / 2 >= 0 && a.y + a.height / 2 <= bottom, label + ': y ' + index);
          for (const b of targets.slice(index + 1)) {
            assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2, label + ': overlap ' + index);
          }
        }
      }
    }
  }
});
