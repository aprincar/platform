import test from 'node:test';
import assert from 'node:assert/strict';
import { assessHandwriting, evaluateHandwriting } from '../handwriting/src/index.ts';

const A = {
  symbol: 'A',
  strokes: [
    [
      { x: 0.12, y: 0.9 },
      { x: 0.5, y: 0.08 },
      { x: 0.88, y: 0.9 },
    ],
    [
      { x: 0.28, y: 0.56 },
      { x: 0.72, y: 0.56 },
    ],
  ],
};

test('recognizes a structurally plausible A and rejects generic scribbles with the same coverage', () => {
  assert.equal(evaluateHandwriting(A).recognized, true);
  const scribble = evaluateHandwriting({
    symbol: 'A',
    strokes: [
      [
        { x: 0.08, y: 0.1 },
        { x: 0.9, y: 0.15 },
        { x: 0.1, y: 0.85 },
        { x: 0.9, y: 0.9 },
      ],
      [
        { x: 0.1, y: 0.2 },
        { x: 0.9, y: 0.8 },
      ],
    ],
  });
  assert.equal(scribble.recognized, false);
});

test('recognizes V directionality instead of accepting any long stroke', () => {
  const correct = evaluateHandwriting({
    symbol: 'V',
    strokes: [
      [
        { x: 0.12, y: 0.12 },
        { x: 0.5, y: 0.9 },
        { x: 0.88, y: 0.12 },
      ],
    ],
  });
  const wrong = evaluateHandwriting({
    symbol: 'V',
    strokes: [
      [
        { x: 0.12, y: 0.9 },
        { x: 0.5, y: 0.1 },
        { x: 0.88, y: 0.9 },
      ],
    ],
  });
  assert.equal(correct.recognized, true);
  assert.equal(wrong.recognized, false);
});

test('rejects non-finite or out-of-range handwriting points', () => {
  assert.equal(
    evaluateHandwriting({
      symbol: 'A',
      strokes: [
        [
          { x: Number.NaN, y: 0.2 },
          { x: 0.2, y: 0.3 },
        ],
      ],
    }).recognized,
    false,
  );
  assert.equal(
    evaluateHandwriting({
      symbol: 'T',
      strokes: [
        [
          { x: -2, y: 0 },
          { x: 2, y: 1 },
        ],
      ],
    }).recognized,
    false,
  );
});

const paths = (strokes: number[][][]) => strokes.map((stroke) => stroke.map(([x, y]) => ({ x: x!, y: y! })));
test('accepts a natural three-stroke A, a reversed V, and separate loops and leg', () => {
  const examples = [
    {
      symbol: 'A',
      strokes: paths([
        [
          [0.25, 0.78],
          [0.5, 0.22],
        ],
        [
          [0.5, 0.22],
          [0.75, 0.78],
        ],
        [
          [0.36, 0.56],
          [0.64, 0.56],
        ],
      ]),
    },
    {
      symbol: 'V',
      strokes: paths([
        [
          [0.74, 0.25],
          [0.5, 0.75],
          [0.26, 0.25],
        ],
      ]),
    },
    {
      symbol: 'B',
      strokes: paths([
        [
          [0.3, 0.78],
          [0.3, 0.22],
        ],
        [
          [0.3, 0.22],
          [0.57, 0.22],
          [0.71, 0.33],
          [0.57, 0.48],
          [0.3, 0.5],
        ],
        [
          [0.3, 0.5],
          [0.58, 0.5],
          [0.74, 0.63],
          [0.6, 0.78],
          [0.3, 0.78],
        ],
      ]),
    },
    {
      symbol: 'R',
      strokes: paths([
        [
          [0.3, 0.22],
          [0.3, 0.78],
        ],
        [
          [0.3, 0.22],
          [0.57, 0.22],
          [0.71, 0.35],
          [0.56, 0.5],
          [0.3, 0.5],
        ],
        [
          [0.48, 0.5],
          [0.74, 0.78],
        ],
      ]),
    },
    {
      symbol: 'T',
      strokes: paths([
        [
          [0.26, 0.28],
          [0.74, 0.28],
        ],
        [
          [0.5, 0.28],
          [0.5, 0.73],
        ],
      ]),
    },
  ];
  for (const sample of examples) assert.equal(evaluateHandwriting(sample).recognized, true, sample.symbol);
});

test('shape scoring rejects missing essential strokes, tiny marks and scribbles', () => {
  const examples = [
    {
      symbol: 'A',
      strokes: paths([
        [
          [0.25, 0.78],
          [0.5, 0.22],
          [0.75, 0.78],
        ],
      ]),
    },
    {
      symbol: 'B',
      strokes: paths([
        [
          [0.3, 0.78],
          [0.3, 0.22],
        ],
        [
          [0.3, 0.22],
          [0.57, 0.22],
          [0.71, 0.33],
          [0.57, 0.48],
          [0.3, 0.5],
        ],
      ]),
    },
    {
      symbol: 'R',
      strokes: paths([
        [
          [0.3, 0.22],
          [0.3, 0.78],
        ],
        [
          [0.3, 0.22],
          [0.57, 0.22],
          [0.71, 0.35],
          [0.56, 0.5],
          [0.3, 0.5],
        ],
      ]),
    },
    {
      symbol: 'A',
      strokes: paths([
        [
          [0.46, 0.54],
          [0.5, 0.46],
          [0.54, 0.54],
        ],
        [
          [0.48, 0.51],
          [0.52, 0.51],
        ],
      ]),
    },
    {
      symbol: 'B',
      strokes: paths([
        [
          [0.1, 0.1],
          [0.9, 0.9],
          [0.1, 0.9],
          [0.9, 0.1],
          [0.1, 0.5],
          [0.9, 0.5],
        ],
      ]),
    },
  ];
  for (const sample of examples) assert.equal(evaluateHandwriting(sample).recognized, false, sample.symbol);
});

test('rejects zigzag A and repeatedly retraced V', () => {
  const a = [
    [
      { x: 0.12, y: 0.9 },
      { x: 0.5, y: 0.08 },
    ],
    [
      { x: 0.5, y: 0.08 },
      { x: 0.88, y: 0.9 },
    ],
    [
      { x: 0.28, y: 0.56 },
      { x: 0.72, y: 0.56 },
    ],
  ];
  const zigzag = a.map(([p, q]) => {
    const dx = q!.x - p!.x,
      dy = q!.y - p!.y,
      length = Math.hypot(dx, dy);
    return Array.from({ length: 60 }, (_, i) => {
      const offset = (i % 2 ? 1 : -1) * 0.075;
      return {
        x: p!.x + (dx * i) / 59 - (offset * dy) / length,
        y: p!.y + (dy * i) / 59 + (offset * dx) / length,
      };
    });
  });
  const v = [
    { x: 0.12, y: 0.12 },
    { x: 0.5, y: 0.9 },
    { x: 0.88, y: 0.12 },
  ];
  const repeated = Array.from({ length: 3 }, () => [...v, ...[...v].reverse()]).flat();
  assert.equal(evaluateHandwriting({ symbol: 'A', strokes: zigzag }).recognized, false);
  assert.equal(evaluateHandwriting({ symbol: 'V', strokes: [repeated] }).recognized, false);
  assert.equal(assessHandwriting({ symbol: 'A', strokes: zigzag }).outcome, 'retry');
  assert.equal(assessHandwriting({ symbol: 'V', strokes: [repeated] }).outcome, 'retry');
});

test('a letter gone over three times is accepted, and a scribble as long is not', () => {
  const line = (points: { x: number; y: number }[]) =>
    points.flatMap((p, i) => {
      const from = points[i - 1] ?? p;
      return Array.from({ length: i ? 40 : 1 }, (_, n) => {
        const t = i ? (n + 1) / 40 : 1;
        const sway = 0.012 * Math.sin((i * 40 + n) * 0.17);
        return { x: from.x + (p.x - from.x) * t + sway, y: from.y + (p.y - from.y) * t + sway / 2 };
      });
    });
  const ink = A.strokes.map(line);
  const back = ink.map((stroke) => [...stroke].reverse());
  const three = ink.map((stroke, i) => [...stroke, ...back[i]!, ...stroke]);
  const first = ink.map((stroke, i) => (i ? stroke : three[0]!));
  for (const strokes of [three, first, ink.flatMap((stroke, i) => [stroke, back[i]!, stroke])])
    assert.equal(assessHandwriting({ symbol: 'A', strokes }).outcome, 'matched');
  const scribble = ink.map((stroke) =>
    stroke.map(({ x, y }, i) => ({ x: x + (i % 2 ? 0.06 : -0.06), y: y + (i % 2 ? 0.03 : -0.03) })),
  );
  assert.equal(assessHandwriting({ symbol: 'A', strokes: scribble }).outcome, 'retry');
});
