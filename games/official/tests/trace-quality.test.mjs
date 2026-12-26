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
