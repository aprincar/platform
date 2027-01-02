import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../src/common/trace-tools.js', import.meta.url), 'utf8'), context);
const { coverage } = context.window.AprincarTraceTools;
const line = [[[0.5, 0.1], [0.5, 0.9]]];

test('a reasonable traced line passes, including small motor deviations', () => {
  const stroke = Array.from({ length: 9 }, (_, i) => ({ x: 0.5 + (i % 2 ? 0.035 : -0.035), y: 0.1 + i * 0.1 }));
  assert.ok(coverage([stroke], line, 0.13) >= 0.85);
});

test('a dense scribble covering the whole drawing area does not count as following a guide', () => {
  const scribble = [];
  for (let row = 0; row <= 10; row++) {
    for (let i = 0; i <= 10; i++) scribble.push({ x: (row % 2 ? 10-i : i) / 10, y: row / 10 });
  }
  assert.ok(coverage([scribble], line, 0.13) < 0.5);
});

test('bounded samples retain the entire slow stroke instead of dropping its ending', () => {
  const { appendPoint } = context.window.AprincarTraceTools;
  const stroke = [];
  for (let i = 0; i <= 600; i++) appendPoint(stroke, { x: i / 600, y: .5, t: i });
  assert.ok(stroke.length <= 220);
  assert.equal(stroke[0].x, 0);
  assert.equal(stroke.at(-1).x, 1);
  assert.ok(coverage([stroke], [[[0,.5],[1,.5]]], .1) >= .95);
});

test('guided trace feedback distinguishes missing ink, incomplete coverage and far ink without changing score', () => {
  const { assessTrace } = context.window.AprincarTraceTools;
  const threshold = .68, tolerance = .13;
  const samples = [
    { strokes: [], message: 'Faça um traço no caminho.' },
    { strokes: [[{ x:.5,y:.1 }, { x:.5,y:.3 }]], message: 'Tente completar o caminho.' },
    { strokes: [[{ x:.05,y:.1 }, { x:.05,y:.9 }]], message: 'Trace mais perto da linha.' },
    { strokes: [[{ x:.5,y:.1 }, { x:.5,y:.9 }]], message: undefined },
  ];
  for (const { strokes, message } of samples) {
    const result = assessTrace(strokes,line,tolerance,threshold);
    assert.equal(result.score,coverage(strokes,line,tolerance));
    assert.equal(result.retryMessage,message);
  }
});

test('rejects oscillation inside the I guide and requires the dot in cursive i', () => {
  const I = [[[.50,.18],[.50,.82]]];
  const zigzag = Array.from({ length: 80 }, (_, i) => ({ x: i % 2 ? .63 : .37, y: .18 + .64 * i / 79 }));
  assert.ok(coverage([zigzag], I, .165) < .68);
  const cursive = [[[.28,.62],[.34,.46],[.38,.72],[.48,.78],[.62,.68]], [[.36,.30],[.36,.28]]];
  const body = cursive[0].map(([x,y]) => ({x,y}));
  assert.ok(coverage([body], cursive, .155) < .705);
  assert.ok(coverage([body, [{x:.36,y:.29}]], cursive, .155) >= .705);
});

test('isolated taps along a long guide are not a continuous tracing attempt', () => {
  const dots = Array.from({length: 9}, (_, i) => [{x: .5, y: .1 + i * .1}]);
  const tinyStroke = [{x: .5, y: .1}, {x: .5, y: .11}];
  assert.ok(coverage([tinyStroke, ...dots], line, .13) < .68);
});

test('a guide may be completed with several separately drawn strokes', () => {
  const strokes = Array.from({length: 4}, (_, i) => [
    {x: .5 + (i % 2 ? .025 : -.025), y: .1 + i * .2},
    {x: .5 + (i % 2 ? .025 : -.025), y: .1 + (i + 1) * .2},
  ]);
  assert.ok(coverage(strokes, line, .13) >= .85);
});

test('checking a dense drawing on the longest curved guide stays cheap', () => {
  // Counts distances instead of time, which depends on the machine.
  let distances = 0;
  const counted = Object.defineProperties(Object.create(null), Object.getOwnPropertyDescriptors(Math));
  Object.defineProperty(counted, 'hypot', { value: (...values) => { distances++; return Math.hypot(...values); } });
  const dense = vm.createContext({ window: {}, Math: counted });
  vm.runInContext(fs.readFileSync(new URL('../src/common/trace-tools.js', import.meta.url), 'utf8'), dense);
  const { smoothPaths, assessTrace } = dense.window.AprincarTraceTools;
  const source = fs.readFileSync(new URL('../src/games/cursive-letters.js', import.meta.url), 'utf8');
  const paths = smoothPaths(vm.runInNewContext('(' + source.match(/const PATHS = (\{[\s\S]*?\n  \});/)[1] + ')').mi);
  const drawn = paths.map((path) => Array.from({ length: 200 }, (_, index) => {
    const at = index / 199 * (path.length - 1), from = Math.min(path.length - 2, Math.floor(at)), t = at - from;
    return { x: path[from][0] + (path[from + 1][0] - path[from][0]) * t, y: path[from][1] + (path[from + 1][1] - path[from][1]) * t };
  }));
  distances = 0;
  assert.equal(assessTrace(drawn, paths, 0.1, 0.8).outcome, 'matched');
  assert.ok(distances < 25_000, String(distances));
  distances = 0;
  assert.equal(assessTrace(Array(30).fill(drawn).flat(), paths, 0.1, 0.8).outcome, 'retry');
  assert.ok(distances < 600_000, String(distances));
});

test('cursive accepts shaky, split or reversed letters and refuses other shapes', () => {
  const { smoothPaths, assessTrace, followsPath } = context.window.AprincarTraceTools;
  const source = fs.readFileSync(new URL('../src/games/cursive-letters.js', import.meta.url), 'utf8');
  const letters = vm.runInNewContext('(' + source.match(/const PATHS = (\{[\s\S]*?\n  \});/)[1] + ')');
  const paths = Object.fromEntries(Object.entries(letters).map(([key, value]) => [key, smoothPaths(value)]));
  const ink = (key, change = (p) => p) => paths[key].map((path, at) => {
    const points = [];
    path.forEach(([x, y], i) => {
      const [px, py] = path[i - 1] ?? [x, y];
      for (let step = i ? 1 : 4; step <= 4; step++) points.push({ x: px + (x - px) * step / 4, y: py + (y - py) * step / 4 });
    });
    return points.map((point, i) => change(point, i, at));
  });
  const keys = Object.keys(paths);
  const accepts = (key, strokes) => {
    const level = keys.indexOf(key);
    const tolerance = 0.165 - level * 0.01, threshold = Math.min(0.86, 0.68 + level * 0.025);
    return assessTrace(strokes, paths[key], tolerance, threshold).score >= threshold && followsPath(strokes, paths[key]);
  };
  for (const key of keys) {
    assert.ok(accepts(key, ink(key)), key);
    // About 15px of sway and 3px of jitter on a phone, larger and off to one side.
    const shaky = ink(key, ({ x, y }, i) => ({
      x: 0.5 + (x - 0.5) * 1.06 + 0.03 + 0.035 * Math.sin(i / 7) + 0.008 * Math.sin(i * 0.9),
      y: 0.5 + (y - 0.5) * 1.06 - 0.02 + 0.035 * Math.sin(i / 9 + 1) + 0.008 * Math.sin(i * 1.1)
    }));
    assert.ok(accepts(key, shaky), key + ' shaky');
    const [body, ...rest] = ink(key), middle = Math.floor(body.length / 2);
    const halves = [body.slice(middle).reverse(), body.slice(0, middle + 1), ...rest];
    assert.ok(accepts(key, halves), key + ' in two strokes, second half first and backwards');
    const quarters = [0, 1, 2, 3].map((n) => body.slice(Math.floor(body.length * n / 4), Math.floor(body.length * (n + 1) / 4) + 1));
    assert.ok(accepts(key, [...quarters, ...rest]), key + ' in four strokes');
    const falseStart = body.slice(0, Math.floor(body.length / 5)).map(({ x, y }) => ({ x: x + 0.04, y }));
    assert.ok(accepts(key, [falseStart, body, ...rest]), key + ' after a false start');
    assert.ok(accepts(key, [falseStart, ...quarters, ...rest]), key + ' in four strokes after a false start');

    const all = body.concat(...rest);
    const [left, right] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
    const [top, bottom] = [Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
    const circle = Array.from({ length: 41 }, (_, i) => ({
      x: (left + right) / 2 + (right - left) / 2 * Math.cos(i * Math.PI / 20),
      y: (top + bottom) / 2 + (bottom - top) / 2 * Math.sin(i * Math.PI / 20)
    }));
    assert.ok(!accepts(key, [circle]), key + ' as a circle');
    for (const peaks of [2, 3, 4, 5]) {
      const zigzag = Array.from({ length: peaks * 2 + 1 }, (_, i) => ({ x: left + (right - left) * i / (peaks * 2), y: i % 2 ? top : bottom }));
      assert.ok(!accepts(key, [zigzag]), `${key} as a zigzag of ${peaks}`);
    }
    // li and le differ only in a small loop; telling them apart needs an adult.
    for (const other of keys) if (other !== key && key + other !== 'leli') assert.ok(!accepts(key, ink(other)), `${key} as ${other}`);
  }
});

test('print letters and trails accept children\'s habits and refuse other shapes', () => {
  const { smoothPaths, assessTrace, followsTrail, followsLines } = context.window.AprincarTraceTools;
  const read = (file) => vm.runInNewContext('(' + fs.readFileSync(new URL('../src/games/' + file, import.meta.url), 'utf8')
    .match(/const PATHS = (\{[\s\S]*?\n  \});/)[1] + ')');
  const line = (...points) => points.flatMap(([x, y], i) => {
    const [px, py] = points[i - 1] ?? [x, y];
    return Array.from({ length: i ? 12 : 1 }, (_, step) => ({ x: x + (px - x) * (11 - step) / 12 * (i ? 1 : 0), y: y + (py - y) * (11 - step) / 12 * (i ? 1 : 0) }));
  });
  const judge = (paths, follows) => (key, strokes) => {
    const level = Object.keys(paths).indexOf(key);
    const threshold = Math.min(0.86, 0.68 + level * 0.025);
    return assessTrace(strokes, paths[key], 0.165 - level * 0.01, threshold).score >= threshold && follows(strokes, paths[key]);
  };
  // The hand sways about twice along each stroke, with a little jitter.
  const shake = (stroke, sway = 0.03) => stroke.map(({ x, y }, i) => {
    const along = i / stroke.length * Math.PI * 2;
    return {
      x: 0.5 + (x - 0.5) * 1.05 + 0.02 + sway * Math.sin(along * 2) + 0.006 * Math.sin(along * 15),
      y: 0.5 + (y - 0.5) * 1.05 - 0.02 + sway * Math.sin(along * 1.7 + 1) + 0.006 * Math.sin(along * 18)
    };
  });
  const letters = read('print-letters.js'), letter = judge(letters, followsLines);
  const trails = Object.fromEntries(Object.entries(read('prewriting-trails.js')).map(([key, value]) => [key, smoothPaths(value)]));
  const trail = judge(trails, followsTrail);
  for (const [paths, accepts] of [[letters, letter], [trails, trail]]) for (const key of Object.keys(paths)) {
    const ink = paths[key].map((path) => line(...path));
    assert.ok(accepts(key, ink), key);
    assert.ok(accepts(key, ink.map((stroke) => shake(stroke))), key + ' shaky');
    assert.ok(accepts(key, ink.map((stroke) => [...stroke].reverse()).reverse()), key + ' backwards, last stroke first');
  }

  const e = letters.E.map((path) => line(...path));
  for (const [name, key, strokes] of [
    ['bars first', 'E', [e[3], e[1], e[2], e[0]]],
    ['a C and a bar', 'E', [line([0.76, 0.2], [0.3, 0.2], [0.3, 0.8], [0.76, 0.8]), e[2]]],
    ['two legs from the top', 'A', [line([0.5, 0.18], [0.18, 0.82]), line([0.5, 0.18], [0.82, 0.82]), line([0.34, 0.58], [0.66, 0.58])]],
    ['one stroke, back up the leg', 'A', [line([0.18, 0.82], [0.5, 0.18], [0.82, 0.82], [0.7, 0.58], [0.34, 0.58])]],
    ['down and up', 'I', [line([0.5, 0.18], [0.5, 0.82], [0.5, 0.2])]],
    ['a short false start', 'L', [line([0.4, 0.2], [0.4, 0.38]), line(...letters.L[0])]]
  ]) assert.ok(letter(key, strokes), `${key}: ${name}`);
  // Going over part of a line again is common at 4 or 5.
  for (const [name, key, strokes] of [
    ['leg twice', 'L', [line([0.34, 0.18], [0.34, 0.8], [0.34, 0.18], [0.34, 0.8], [0.76, 0.8])]],
    ['foot twice', 'L', [line([0.34, 0.18], [0.34, 0.8], [0.76, 0.8], [0.34, 0.8])]],
    ['bar twice', 'T', [line([0.22, 0.2], [0.78, 0.2], [0.22, 0.2]), line([0.5, 0.2], [0.5, 0.82])]],
    ['leg twice', 'V', [line([0.2, 0.2], [0.5, 0.82], [0.8, 0.2], [0.5, 0.82])]]
  ]) for (const ink of [strokes, strokes.map((stroke) => shake(stroke, 0.02))]) assert.ok(letter(key, ink), `${key}: ${name}`);
  for (const key of Object.keys(trails)) for (const part of [0.35, 0.5, 1]) {
    const [path] = trails[key];
    const back = [...path, ...[...path].reverse().slice(0, Math.floor(path.length * part))];
    assert.ok(trail(key, [line(...back)]), `${key} and ${part} of the way back`);
  }
  // A shakier hand, last stroke first: only trying every order recognises it.
  assert.ok(letter('E', [...e].reverse().map((stroke) => shake(stroke, 0.045))), 'E: shakier, out of order');

  // All of these were once told "Muito bem!".
  const box = (l, t, r, b) => [line([l, t], [r, t], [r, b], [l, b], [l, t])];
  const wave = (l, r, t, b, peaks) => [line(...Array.from({ length: peaks * 2 + 1 }, (_, i) => [l + (r - l) * i / (peaks * 2), i % 2 ? t : b]))];
  for (const [key, shape] of [
    ['I', letters.T.map((path) => line(...path))],
    // Beside the line all along, but never in its direction.
    ['I', [line([0.3, 0.54], [0.35, 0.22], [0.4, 0.54], [0.45, 0.22])]],
    ['L', [line([0.5, 0.14], [0.78, 0.82], [0.2, 0.82], [0.5, 0.14])]],
    ['L', e],
    ['T', box(0.33, 0.24, 0.62, 0.62)]
  ]) assert.ok(!letter(key, shape), key + ' as another shape');
  for (const [key, shape] of [
    ['linha', wave(0.1, 0.86, 0.28, 0.72, 2)],
    ['subida', wave(0.25, 0.78, 0.36, 0.67, 3)],
    ['montanha', box(0.37, 0.26, 0.67, 0.85)],
    ['onda', wave(0.1, 0.86, 0.28, 0.72, 2)],
    ['curva', box(0.18, 0.35, 0.82, 0.73)],
    ['espiral', box(0.25, 0.25, 0.73, 0.69)]
  ]) assert.ok(!trail(key, shape), key + ' as another shape');
});

test('ink refused before does not count against a right letter drawn over it', () => {
  const { judgeTrace, followsLines } = context.window.AprincarTraceTools;
  const paths = [[[0.5, 0.18], [0.5, 0.82]]];
  const down = (x, to = 0.82) => Array.from({ length: 21 }, (_, i) => ({ x, y: 0.18 + i * (to - 0.18) / 20 }));
  const across = Array.from({ length: 21 }, (_, i) => ({ x: 0.22 + i * 0.028, y: 0.2 }));
  const clear = 'Toque em Limpar e tente de novo.';
  const board = (...strokes) => {
    const scene = { strokes };
    return [scene, () => judgeTrace(scene, paths, 0.165, 0.68, { follows: followsLines, hint: 'dica' })];
  };
  let [scene, judge] = board(down(0.5), across);
  assert.equal(judge().retryMessage, 'dica');
  const again = judge();
  assert.equal(again.matched, false);
  assert.equal(again.retryMessage, clear);
  // More wrong ink is still wrong.
  scene.strokes.push(across);
  assert.equal(judge().matched, false);
  scene.strokes.push(down(0.51));
  assert.equal(judge().matched, true);

  // Clearing the board starts over.
  [scene, judge] = board(down(0.5), across);
  judge();
  scene.strokes = [down(0.5), across];
  assert.equal(judge().retryMessage, 'dica');

  // The right shape far from the guide is not a right trace.
  [scene, judge] = board(down(0.9));
  assert.equal(judge().retryMessage, 'Trace mais perto da linha.');
  assert.equal(judge().retryMessage, clear);

  // What is recorded is about the whole board, unless the new ink alone is right.
  [scene, judge] = board(down(0.5, 0.45));
  const before = judge().score;
  scene.strokes.push(down(0.5, 0.25));
  assert.ok(judge().score >= before);

  // A good trace that is only incomplete is never told to start over.
  [scene, judge] = board(down(0.5, 0.35));
  for (let check = 0; check < 3; check++) assert.equal(judge().retryMessage, 'Tente completar o caminho.');
  [scene, judge] = board();
  for (let check = 0; check < 2; check++) assert.equal(judge().retryMessage, 'Faça um traço no caminho.');
});

test('lifting the finger every centimetre is still one trace', () => {
  const { smoothPaths, judgeTrace, followsPath, followsTrail, followsLines } = context.window.AprincarTraceTools;
  for (const [file, follows] of [['print-letters.js', followsLines], ['prewriting-trails.js', followsTrail], ['cursive-letters.js', followsPath]]) {
    const source = fs.readFileSync(new URL('../src/games/' + file, import.meta.url), 'utf8');
    const shapes = Object.entries(vm.runInNewContext('(' + source.match(/const PATHS = (\{[\s\S]*?\n  \});/)[1] + ')'));
    for (const [level, [key, shape]] of shapes.entries()) {
      const paths = file === 'print-letters.js' ? shape : smoothPaths(shape);
      const pieces = paths.flatMap((path) => {
        const dense = path.flatMap(([x, y], i) => {
          const [px, py] = path[i - 1] ?? [x, y];
          const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 0.01));
          return Array.from({ length: steps }, (_, step) => ({ x: px + (x - px) * (step + 1) / steps, y: py + (y - py) * (step + 1) / steps }));
        });
        return Array.from({ length: Math.ceil((dense.length - 1) / 9) }, (_, i) => dense.slice(i * 9, i * 9 + 10));
      });
      for (const strokes of [pieces, [...pieces].reverse()]) {
        const verdict = judgeTrace({ strokes }, paths, 0.165 - level * 0.01, Math.min(0.86, 0.68 + level * 0.025), { follows, hint: '' });
        // The dot of an i comes last when written, so that one is only tried in order.
        if (strokes === pieces || paths.length === 1 || file === 'print-letters.js') assert.ok(verdict.matched, `${file} ${key} ${strokes === pieces ? 'in order' : 'from the end'}`);
      }
    }
  }
});

// Every habit, on every shape, the first, second and third time around. Add new habits here.
test('each tracing game accepts how children really trace', () => {
  const tools = context.window.AprincarTraceTools;
  const line = (points, step = 0.012) => points.flatMap(([x, y], i) => {
    const [px, py] = points[i - 1] ?? [x, y];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / step));
    return Array.from({ length: steps }, (_, n) => ({ x: px + (x - px) * (n + 1) / steps, y: py + (y - py) * (n + 1) / steps }));
  });
  const shake = (stroke, turn, size = 0.015) => stroke.map(({ x, y }, i) => {
    // One sway for every three quarters of the board, whatever the length of the stroke.
    const along = i * 0.1 + turn;
    return { x: x + size * Math.sin(along), y: y + size * Math.sin(along * 0.8 + 1) };
  });
  const back = (stroke) => [...stroke].reverse();
  const pieces = (stroke, size, gap = 0) => {
    const cut = [];
    for (let i = 0; i < stroke.length - 1; i += size + gap) cut.push(stroke.slice(i, i + size + 1));
    return cut.filter((piece) => piece.length > 1);
  };
  const habits = {
    once: (ink) => ink,
    twice: (ink) => ink.flatMap((s) => [s, s]),
    'there and back': (ink) => ink.map((s) => [...s, ...back(s)]),
    'three times': (ink) => ink.flatMap((s) => [s, back(s), s]),
    'three times without lifting': (ink) => ink.map((s) => [...s, ...back(s), ...s]),
    'one line three times': (ink) => ink.map((s, i) => i ? s : [...s, ...back(s), ...s]),
    'partly back': (ink) => ink.map((s) => [...s, ...back(s).slice(0, Math.floor(s.length * 0.4))]),
    'in pieces': (ink) => ink.flatMap((s) => pieces(s, 6)),
    'in pieces with gaps': (ink) => ink.flatMap((s) => pieces(s, 7, 3)),
    'from the end': (ink) => ink.map(back).reverse(),
    'in halves': (ink) => ink.flatMap((s) => [s.slice(0, (s.length >> 1) + 1), s.slice(s.length >> 1)]),
    'with an accidental touch': (ink) => [...ink, [{ x: 0.1, y: 0.9 }, { x: 0.105, y: 0.905 }]],
    'after a false start': (ink) => [ink[0].slice(0, Math.floor(ink[0].length * 0.15)).map((p) => ({ x: p.x + 0.05, y: p.y })), ...ink]
  };
  const refused = [], accepted = [];
  for (const [file, follows] of [['print-letters.js', tools.followsLines], ['prewriting-trails.js', tools.followsTrail], ['cursive-letters.js', tools.followsCursive]]) {
    const source = fs.readFileSync(new URL('../src/games/' + file, import.meta.url), 'utf8');
    const shapes = Object.entries(vm.runInNewContext('(' + source.match(/const PATHS = (\{[\s\S]*?\n  \});/)[1] + ')'))
      .map(([key, shape]) => [key, file === 'print-letters.js' ? shape : tools.smoothPaths(shape)]);
    const judge = (paths, phase, strokes) => {
      return tools.judgeTrace({ strokes }, paths, Math.max(0.085, 0.165 - phase * 0.01), Math.min(0.86, 0.68 + phase * 0.025), { follows, hint: 'shape' });
    };
    shapes.forEach(([key, paths], index) => {
      const ink = paths.map((path) => line(path));
      for (const [habit, draw] of Object.entries(habits)) for (const [lap, turn] of [[0, null], [0, 0], [1, 2], [2, 4]]) {
        const strokes = draw(ink).map((stroke) => turn === null ? stroke : shake(stroke, turn));
        if (!judge(paths, index + lap * shapes.length, strokes).matched) refused.push(`${key} ${habit}, lap ${lap + 1}, ${turn === null ? 'exact' : 'shaky'}`);
      }
      // A very shaky hand that also lifts all the time.
      for (const turn of [0, 1, 2, 3, 4, 5]) {
        const strokes = ink.flatMap((s) => pieces(s, 6)).map((piece, i) => shake(piece, turn + i * 1.7, 0.03));
        if (!judge(paths, index, strokes).matched) refused.push(`${key} in very shaky pieces`);
      }
      // As large as the shape itself, so that staying near is not what tells them apart.
      const all = paths.flat(), xs = all.map(([x]) => x), ys = all.map(([, y]) => y);
      const [top, bottom] = [Math.min(...ys), Math.max(...ys)], middle = (Math.min(...xs) + Math.max(...xs)) / 2;
      const half = Math.max(0.14, (Math.max(...xs) - Math.min(...xs)) / 2), [left, right] = [middle - half, middle + half];
      const [t, b] = bottom - top < 0.2 ? [top - 0.14, bottom + 0.14] : [top, bottom];
      // Hatching over the line stays near it and covers it, but does not trace it.
      const hatch = (width, step) => paths.map((path) => {
        const dense = line(path, step);
        return line(dense.map((p, i) => {
          const from = dense[Math.max(0, i - 1)], to = dense[Math.min(dense.length - 1, i + 1)];
          const side = (i % 2 ? width : -width) / (Math.hypot(to.x - from.x, to.y - from.y) || 1);
          return [p.x - side * (to.y - from.y), p.y + side * (to.x - from.x)];
        }));
      });
      for (const width of [0.045, 0.08]) for (const step of [0.04, 0.01]) {
        if (judge(paths, index, hatch(width, step)).matched) accepted.push(`${key} as hatching ${width} ${step}`);
      }
      for (const [name, wrong] of Object.entries({
        circle: [line(Array.from({ length: 41 }, (_, i) => [middle + half * Math.cos(i * Math.PI / 20), (t + b) / 2 + (b - t) / 2 * Math.sin(i * Math.PI / 20)]))],
        rectangle: [line([[left, t], [right, t], [right, b], [left, b], [left, t]])],
        cross: [line([[left, (t + b) / 2], [right, (t + b) / 2]]), line([[middle, t], [middle, b]])],
        H: [line([[left, t], [left, b]]), line([[right, t], [right, b]]), line([[left, (t + b) / 2], [right, (t + b) / 2]])],
        zigzag: [line(Array.from({ length: 8 }, (_, i) => [i % 2 ? left : right, t + (b - t) * i / 7]))]
      })) if (judge(paths, index, wrong).matched) accepted.push(`${key} as ${name}`);
      // Going over the right part again must not hide a line that does not belong.
      const extra = {
        V: [[0.2, 0.2], [0.8, 0.2]], L: [[0.34, 0.5], [0.76, 0.5]], T: [[0.22, 0.82], [0.78, 0.82]],
        linha: [[0.5, 0.25], [0.5, 0.75]], subida: [[0.3, 0.28], [0.7, 0.68]], curva: [[0.16, 0.3], [0.84, 0.3]]
      }[key];
      if (extra) for (const times of [1, 2, 3, 5]) for (const turn of [null, 0, 2, 4]) {
        const strokes = [...Array.from({ length: times }, () => ink).flat(), line(extra)];
        if (judge(paths, index, turn === null ? strokes : strokes.map((stroke) => shake(stroke, turn))).matched) {
          accepted.push(`${key} ${times} times and another line`);
        }
      }
    });
  }
  assert.deepEqual(refused, []);
  assert.deepEqual(accepted, []);
});
