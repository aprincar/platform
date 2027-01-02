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
