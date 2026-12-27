import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { games } from '../src/config/games.mjs';

// Exercise the real scene callbacks without a browser or simulated user records.
// Only Phaser's drawing surface, host and controls are replaced.
function fixture(slug, reply) {
  const events = [];
  const buttons = {};
  let Scene;
  const window = {
    APRINCAR_GAME_CONFIG: games.find((game) => game.slug === slug),
    APRINCAR_BRAND: {},
    createAprincarPhaserConfig(value) {
      Scene = value;
    },
    AprincarInstructions: { stop() {} },
    AprincarLayout: { clamp: (n, low, high) => Math.max(low, Math.min(high, n)) },
    AprincarAudio: {
      softError() {
        events.push('sound');
      },
    },
    setTimeout() {
      events.push('advance');
    },
  };
  const context = vm.createContext({
    window,
    console,
    Phaser: { Scene: class {}, Game: class {} },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    aprincar: {
      capability: { request: () => reply },
      evidence: {
        submit(payload) {
          events.push(payload);
          return { accepted: true, evidenceId: 'test' };
        },
      },
      rewards: {
        request() {
          events.push('reward');
          return { granted: true };
        },
      },
    },
  });
  for (const file of ['common/base-scene', 'common/trace-tools', 'games/' + slug]) {
    vm.runInContext(fs.readFileSync(new URL('../src/' + file + '.js', import.meta.url), 'utf8'), context);
  }
  const scene = new Scene();
  const surface = new Proxy({}, { get: () => () => surface });
  scene.add = surface;
  scene.roundGroup = surface;
  scene.input = surface;
  scene.events = new EventEmitter();
  scene.statusText = scene.promptText = scene.levelText = scene.starText = surface;
  scene.layout = {
    stage: { left: 0, top: 0, bottom: 600, width: 360, centerX: 180 },
    portrait: true,
    touchTarget: 52,
  };
  scene.addCardButton = (x, y, w, h, label) => {
    const button = (buttons[label] = {
      removeAllListeners() {},
      on(name, fn) {
        this[name] = fn;
      },
    });
    return button;
  };
  if (slug === 'write-a') {
    scene.challenge = { answer: 'A' };
    scene.strokes = [];
    scene.renderRound();
  } else {
    scene.mobileFirst = false;
    scene.nextRound();
  }
  return {
    scene,
    window,
    events,
    async check() {
      const button = buttons.Conferir;
      button.pointerdown?.({ id: 1 });
      await button.pointerup({ id: 1 });
    },
  };
}

const inconclusive = {
  outcome: 'inconclusive',
  result: { recognized: false, confidence: 0, shape: 0, coverage: 0, structure: 0 },
};
for (const slug of ['print-letters', 'cursive-letters', 'prewriting-trails', 'write-a']) {
  test(slug + ' incomplete input remains neutral and does not create a hint or failure', async () => {
    const { scene, window, events, check } = fixture(slug, inconclusive);
    scene.gameFeedback = { dataset: {}, removeAttribute() {} };
    await check();
    assert.equal(window.__APRINCAR_GAME_STATE__.lastResult, 'inconclusive');
    assert.equal(scene.gameFeedback.dataset.result, 'inconclusive');
    assert.equal(window.__APRINCAR_GAME_STATE__.inputReady, true);
    assert.equal(scene.level, 1);
    assert.equal(scene.locked, false);
    assert.equal(scene.stars, 0);
    assert.equal(scene.consecutiveFailures, 0);
    assert.equal(events.length, 1);
    assert.equal(events[0].result, 'observed');
    assert.equal(events[0].confidence, 0);
    assert.equal(events[0].independent, false);
    assert.equal(events[0].metadata.assessment, 'inconclusive');
    assert.equal(events[0].metadata.retry, false);
    assert.equal(events[0].metadata.visualCueShown, false);
    assert.doesNotMatch(JSON.stringify(events[0]), /strokes|points/);
    scene.consecutiveFailures = 1;
    scene.roundVisualCueShown = true;
    await check();
    assert.equal(scene.consecutiveFailures, 1);
    assert.equal(events.length, 2);
    assert.equal(events[1].metadata.retry, true);
    assert.equal(events[1].metadata.visualCueShown, true);
    assert.equal(events[1].assistance, 'visual-cue');
  });
}

test('old handwriting summaries remain compatible and a guide does not prove independence', async () => {
  for (const recognized of [true, false]) {
    const summary = { recognized, confidence: recognized ? 0.95 : 0.25 };
    const { events, check } = fixture('write-a', summary);
    await check();
    assert.equal(events[0].result, recognized ? 'success' : 'failure');
    assert.deepEqual(events[0].metadata.handwriting, summary);
    assert.equal(events[0].assistance, 'guided');
    assert.equal(events[0].independent, false);
    assert.equal(events[0].metadata.visualCueShown, false);
    assert.deepEqual(events.slice(1), recognized ? ['reward', 'advance'] : ['sound']);
  }
});

for (const slug of ['print-letters', 'cursive-letters', 'prewriting-trails']) {
  test(slug + ' keeps guidance, retries and partial strokes distinct', async () => {
    const { scene, window, events, check } = fixture(slug);
    const { guidePoints, drawingBounds } = window.__APRINCAR_GAME_STATE__;
    const guide = guidePoints.map((path) =>
      path.map(({ x, y }) => ({
        x: (x - drawingBounds.left) / drawingBounds.width,
        y: (y - drawingBounds.top) / drawingBounds.height,
      })),
    );
    const [a, b] = guide[0];
    await check();
    scene.strokes = [[a, { x: a.x + (b.x - a.x) * 0.2, y: a.y + (b.y - a.y) * 0.2 }]];
    await check();
    const tooShort = slug === 'cursive-letters';
    assert.equal(events[1].metadata.assessment, tooShort ? 'inconclusive' : 'retry');
    assert.equal(events[1].metadata.retry, false);
    assert.equal(scene.consecutiveFailures, tooShort ? 0 : 1);
    scene.strokes = [
      [
        { x: 0.05, y: 0.02 },
        { x: 0.95, y: 0.02 },
      ],
    ];
    await check();
    const wrong = events.filter((event) => typeof event === 'object').at(-1);
    assert.equal(wrong.result, 'failure');
    assert.equal(wrong.metadata.retry, !tooShort);
    assert.equal(wrong.metadata.visualCueShown, false);
    scene.strokes = guide;
    await check();
    const correct = events.filter((event) => typeof event === 'object').at(-1);
    assert.equal(correct.result, 'success');
    assert.equal(correct.metadata.assessment, 'matched');
    assert.equal(correct.metadata.retry, true);
    assert.equal(correct.metadata.visualCueShown, false);
    assert.equal(correct.independent, false);
    assert.equal(correct.assistance, 'guided');
    assert.deepEqual(events.slice(-2), ['reward', 'advance']);
  });
}

test('an old all-zero handwriting reply is also neutral', async () => {
  const { events, check } = fixture('write-a', inconclusive.result);
  await check();
  assert.equal(events.length, 1);
  assert.equal(events[0].result, 'observed');
  assert.equal(events[0].metadata.assessment, 'inconclusive');
});

for (const slug of ['prewriting-trails', 'print-letters', 'cursive-letters']) {
  test(slug + ' places the dot and caption above and clear of all guide segments', () => {
    const { scene, window } = fixture(slug);
    const ink = scene.add;
    const layers = [];
    const marker = {};
    const caption = {
      width: slug === 'prewriting-trails' ? 64 : 48,
      height: 20,
      setPosition(x, y) {
        this.x = x;
        this.y = y;
        return this;
      },
      setVisible(visible) {
        this.visible = visible;
        return this;
      },
    };
    scene.add = {
      container: () => ({ add: (items) => layers.push(...items), destroy() {} }),
      graphics: () => ink,
      rectangle: () => ink,
      circle: () => marker,
      text: (x, y) => caption.setPosition(x, y).setVisible(true),
    };
    // Stage sizes after the host, HUD and feedback area reserve their space.
    const levels = window.APRINCAR_GAME_CONFIG.answers?.length ?? 6;
    for (const [width, height] of [
      [268, 310],
      [338, 570],
      [784, 146],
      [660, 686],
      [1200, 476],
    ]) {
      scene.layout = {
        portrait: width < height,
        touchTarget: 52,
        stage: { left: 0, top: 0, right: width, bottom: height, width, centerX: width / 2 },
      };
      for (let level = 1; level <= levels; level++) {
        scene.level = level;
        layers.length = 0;
        scene.nextRound();
        const { guidePoints, drawingBounds: box } = window.__APRINCAR_GAME_STATE__;
        const { x, y, width: w, height: h } = caption;
        const label = slug + ' ' + level + ' at ' + width + 'x' + height;
        assert.ok(layers.indexOf(marker) >= 2 && layers.indexOf(caption) >= 2, label + ' paint order');
        assert.ok(
          caption.visible &&
            x >= box.left + 4 &&
            y >= box.top + 4 &&
            x + w <= box.left + box.width - 4 &&
            y + h <= box.top + box.height - 4,
          label + ' clipping',
        );
        for (const stroke of guidePoints) {
          for (let i = 1; i < stroke.length; i++) {
            const a = stroke[i - 1],
              b = stroke[i];
            const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
            for (let j = 0; j <= count; j++) {
              const px = a.x + ((b.x - a.x) * j) / count,
                py = a.y + ((b.y - a.y) * j) / count;
              const dx = Math.max(0, x - px, px - x - w),
                dy = Math.max(0, y - py, py - y - h);
              assert.ok(Math.hypot(dx, dy) > 8, label + ' guide hits caption');
            }
          }
        }
      }
    }
  });
}

test('Ateliê captures only primary mouse input and detaches listeners after the visit', () => {
  const { scene } = fixture('write-a');
  const captures = [];
  const cancelled = [];
  const lifecycle = new Map();
  const canvas = Object.assign(new EventTarget(), {
    parentElement: {},
    setPointerCapture(id) {
      captures.push(id);
    },
  });
  scene.game = { canvas };
  scene.events = {
    once(name, fn) {
      lifecycle.set(name, fn);
    },
  };
  scene.input = { mousePointer: { id: 0 }, off() {} };
  scene.writingPointerUpOutside = (pointer) => cancelled.push(pointer.id);
  scene.observeWritingViewport();
  scene.observeWritingViewport();
  const send = (type, pointerType, button = 0) =>
    canvas.dispatchEvent(Object.assign(new Event(type), { pointerType, pointerId: 8, button }));
  send('pointerdown', 'touch');
  send('pointerdown', 'mouse', 2);
  send('pointercancel', 'touch');
  assert.deepEqual(captures, []);
  assert.deepEqual(cancelled, []);
  send('pointerdown', 'mouse');
  send('pointercancel', 'mouse');
  lifecycle.get('shutdown')();
  send('pointerdown', 'mouse');
  send('pointercancel', 'mouse');
  assert.deepEqual(captures, [8]);
  assert.deepEqual(cancelled, [0]);
});
