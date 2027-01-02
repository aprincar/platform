import { EventEmitter, getEventListeners } from 'node:events';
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
  const window = Object.assign(new EventTarget(), {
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
  });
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
  scene.game = { canvas: new EventTarget() };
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
    // A curve is made of many short pieces. Measure from its first control point.
    const [a] = guide[0];
    const b = guide[0][slug === 'prewriting-trails' ? 6 : 1];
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

test('Ateliê handles host and native mouse cancellation only during the visit', () => {
  const { scene, window } = fixture('write-a');
  const host = new EventTarget();
  window.addEventListener = host.addEventListener.bind(host);
  window.removeEventListener = host.removeEventListener.bind(host);
  const cancelled = [];
  const lifecycle = new Map();
  const canvas = Object.assign(new EventTarget(), { parentElement: {} });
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
  const send = (pointerType) =>
    canvas.dispatchEvent(Object.assign(new Event('pointercancel'), { pointerType }));
  send('touch');
  assert.deepEqual(cancelled, []);
  send('mouse');
  host.dispatchEvent(new Event('aprincar-mouse-cancel'));
  assert.deepEqual(cancelled, [0, 0]);
  lifecycle.get('shutdown')();
  send('mouse');
  host.dispatchEvent(new Event('aprincar-mouse-cancel'));
  assert.deepEqual(cancelled, [0, 0]);
});

for (const slug of ['prewriting-trails', 'print-letters', 'cursive-letters']) {
  test(slug + ' keeps pending input locked and reprojects only completed ink on resize', async () => {
    const { scene, window, events, check } = fixture(slug);
    const listeners = new EventEmitter();
    scene.input = {
      on: (type, fn) => listeners.on(type, fn),
      off: (type, fn) => (fn ? listeners.off(type, fn) : listeners.removeAllListeners(type)),
      resetPointers() {},
    };
    let zone;
    const rendered = [];
    const surface = scene.add;
    scene.add = {
      container: () => surface,
      rectangle: () => {
        zone = new EventEmitter();
        zone.setInteractive = () => zone;
        return zone;
      },
      circle: () => surface,
      text: () => surface,
      graphics: () =>
        new Proxy(
          {},
          { get: (_, key) => (key === 'lineBetween' ? (...args) => rendered.push(args) : () => surface) },
        ),
    };
    const portrait = {
      width: 320,
      height: 510,
      portrait: true,
      touchTarget: 52,
      stage: { left: 14, top: 114, right: 306, bottom: 452, width: 292, centerX: 160 },
    };
    const landscape = {
      width: 568,
      height: 262,
      portrait: false,
      touchTarget: 52,
      stage: { left: 14, top: 106, right: 554, bottom: 208, width: 540, centerX: 284 },
    };
    scene.layout = portrait;
    scene.nextRound();
    const state = () => window.__APRINCAR_GAME_STATE__;
    const challenge = state().challenge;
    const pending = check();
    assert.equal(scene.locked, true);
    scene.layout = landscape;
    scene.onViewportResize();
    assert.equal(state().inputReady, false);
    assert.equal(state().evidenceStatus, 'pending');
    assert.equal(events.length, 1);
    await pending;
    assert.equal(state().lastResult, 'inconclusive');
    const [a, b] = state().guidePoints[0];
    const down = { ...a, id: 1, isDown: true };
    zone.emit('pointerdown', down);
    zone.emit('pointermove', { ...down, ...b });
    listeners.emit('pointerup', { ...down, ...b, isDown: false });
    const completed = structuredClone(scene.strokes);
    zone.emit('pointerdown', down);
    assert.equal(scene.strokes.length, 2);
    for (const layout of [portrait, landscape, portrait]) {
      rendered.length = 0;
      scene.layout = layout;
      scene.onViewportResize();
      assert.equal(state().strokeCount, 1);
      assert.equal(state().inputReady, true);
      assert.deepEqual(state().challenge, challenge);
      assert.equal(state().attempts, 1);
      assert.equal(state().lastResult, 'inconclusive');
      assert.deepEqual(structuredClone(scene.strokes), completed);
      assert.equal(listeners.listenerCount('pointerup'), 1);
      assert.equal(listeners.listenerCount('pointerupoutside'), 1);
      assert.equal(events.length, 1);
      assert.equal(rendered.length, 1);
      const [start, end] = state().guidePoints[0];
      for (const [i, expected] of [start.x, start.y, end.x, end.y].entries())
        assert.ok(Math.abs(rendered[0][i] - expected) < 0.001);
    }
    scene.events.emit('shutdown');
    assert.equal(listeners.listenerCount('pointerup'), 0);
    assert.equal(listeners.listenerCount('pointerupoutside'), 0);
  });
}


for(const slug of ['print-letters','cursive-letters','prewriting-trails']){
  test(slug+' never stacks recovery listeners across rounds and releases them on shutdown',()=>{
    const {scene,events,window}=fixture(slug,inconclusive);
    const canvas=scene.game.canvas;
    for(const name of ['pointerdown','pointercancel']){
      assert.equal(getEventListeners(canvas,name).length,1);
    }
    const old=getEventListeners(canvas,'pointerdown')[0];
    scene.nextRound();
    assert.equal(getEventListeners(window,"resize").length,1);
    assert.notEqual(getEventListeners(canvas,'pointerdown')[0],old);
    for(const name of ['pointerdown','pointercancel']){
      assert.equal(getEventListeners(canvas,name).length,1);
    }
    scene.events.emit('shutdown');
    assert.equal(getEventListeners(window,"resize").length,0);
    for(const name of ['pointerdown','pointercancel']){
      assert.equal(getEventListeners(canvas,name).length,0);
    }
    assert.deepEqual(events,[]);
  });
}

for (const [slug, primary, secondary] of [
  ['cursive-letters', ['l', 'i', 'u', 'e', 'm'], ['li', 'le', 'mi']],
  ['prewriting-trails', ['linha', 'subida', 'montanha'], ['onda', 'curva', 'espiral']],
]) {
  test(slug + ' assigns each check to the declared skill for the current path across cycles', async () => {
    const { scene, window, events, check } = fixture(slug);
    const { skillId, secondarySkills } = window.APRINCAR_GAME_CONFIG;
    assert.equal(secondarySkills.length, 1);
    assert.notEqual(skillId, secondarySkills[0]);
    const paths = [...primary, ...secondary];
    for (const [index, key] of [...paths, ...paths].entries()) {
      scene.level = index + 1;
      scene.nextRound();
      events.length = 0;
      const { guidePoints, drawingBounds } = window.__APRINCAR_GAME_STATE__;
      const guide = guidePoints.map((path) =>
        path.map(({ x, y }) => ({
          x: (x - drawingBounds.left) / drawingBounds.width,
          y: (y - drawingBounds.top) / drawingBounds.height,
        })),
      );

      await check();
      assert.equal(events[0].confidence, 0);
      assert.equal(scene.consecutiveFailures, 0);
      // Omit a required dot where applicable, otherwise trace away from the path.
      scene.strokes = guide.length > 1
        ? guide.slice(0, 1)
        : [[{ x: 0.05, y: 0.02 }, { x: 0.95, y: 0.02 }]];
      await check();
      assert.equal(scene.consecutiveFailures, 1);
      assert.ok(!events.includes('reward'));
      // Retry alone is not a corrective cue. Exercise both states.
      scene.roundVisualCueShown = index >= paths.length;
      scene.strokes = guide;
      await check();

      const expected = secondary.includes(key) ? secondarySkills[0] : skillId;
      const payloads = events.filter((event) => typeof event === 'object');
      assert.deepEqual(
        payloads.map(({ skillId, result, metadata }) =>
          [skillId, metadata.traceKey, result, metadata.assessment, metadata.retry]),
        [
          [expected, key, 'observed', 'inconclusive', false],
          [expected, key, 'failure', 'retry', false],
          [expected, key, 'success', 'matched', true],
        ],
        'level ' + scene.level,
      );
      for (const payload of payloads) {
        assert.equal(payload.independent, false);
        const cue = index >= paths.length && payload.result === 'success';
        assert.equal(payload.metadata.visualCueShown, cue);
        assert.equal(payload.assistance, cue ? 'visual-cue' : 'guided');
      }
      assert.deepEqual(events.slice(-2), ['reward', 'advance']);
    }
  });
}
