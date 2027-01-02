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
