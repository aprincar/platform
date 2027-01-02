// Synthetic regression corpus v1. Coordinates are normalized to the drawing surface.
// No child samples, device telemetry or model predictions determine the labels.
export type Point = { x: number; y: number };
export type Guide = [number, number][][];
export type Label = 'positive' | 'negative' | 'ambiguous';
export type Sample = { label: Label; reason: string; strokes: Point[][] };

// Independently drawn examples of the five starter symbols. Do not import the
// evaluator templates as test inputs. Components are ordered for annotation only.
export const atelier: Record<string, Guide> = {
  A: [
    [
      [0.2, 0.8],
      [0.5, 0.18],
      [0.8, 0.8],
    ],
    [
      [0.34, 0.56],
      [0.66, 0.56],
    ],
  ],
  B: [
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
  ],
  V: [
    [
      [0.2, 0.17],
      [0.5, 0.84],
      [0.8, 0.17],
    ],
  ],
  R: [
    [
      [0.3, 0.22],
      [0.3, 0.78],
    ],
    [
      [0.3, 0.22],
      [0.57, 0.22],
      [0.71, 0.35],
      [0.57, 0.5],
      [0.3, 0.5],
    ],
    [
      [0.48, 0.5],
      [0.74, 0.78],
    ],
  ],
  T: [
    [
      [0.26, 0.28],
      [0.74, 0.28],
    ],
    [
      [0.5, 0.28],
      [0.5, 0.73],
    ],
  ],
};

const lerp = (p: Point, q: Point, t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

function sampleLine(line: Point[], divisions: number) {
  return [
    line[0]!,
    ...line
      .slice(1)
      .flatMap((q, i) => Array.from({ length: divisions }, (_, j) => lerp(line[i]!, q, (j + 1) / divisions))),
  ];
}

function perturb(guide: Guide, variant: number) {
  const scale = 0.94 + variant * 0.01;
  return guide.map((path) =>
    path.map(([x, y], i) => ({
      x: 0.5 + (x - 0.5) * scale + 0.013 * Math.sin(variant + i),
      y: 0.5 + (y - 0.5) * scale + 0.012 * Math.cos(variant - i),
    })),
  );
}

export function* samples(guide: Guide, component: number): Generator<Sample> {
  const path = guide[component]!;
  const dot = path.length === 2 && Math.hypot(path[1]![0] - path[0]![0], path[1]![1] - path[0]![1]) < 0.05;
  for (let i = 0; i < 12; i++) {
    const lines = perturb(guide, i + component / 5);
    const line = sampleLine(lines[component]!, 4);
    const replace = (...pieces: Point[][]) => [
      ...lines.slice(0, component),
      ...pieces,
      ...lines.slice(component + 1),
    ];
    // A dot can be a single tap. Reversal and pen lifts are legitimate for
    // a geometry-only exercise with no separate order or direction objective.
    if (i % 3 === 0) yield { label: 'positive', reason: 'reverse', strokes: replace([...line].reverse()) };
    if (i % 3 === 1) yield { label: 'positive', reason: 'variation', strokes: replace(line) };
    if (i % 3 === 2) {
      const mid = Math.floor(line.length / 2);
      yield dot
        ? { label: 'positive', reason: 'tap-dot', strokes: replace([line[mid]!]) }
        : {
            label: 'positive',
            reason: 'pen-lift',
            strokes: replace(line.slice(0, mid + 1), line.slice(mid)),
          };
    }
    if (i % 4 === 0) {
      // In a single-component path, leave a short starting fragment.
      const strokes = lines.length === 1 ? [[line[0]!, lerp(line[0]!, line[1]!, 0.4)]] : replace();
      yield { label: 'negative', reason: 'missing-component', strokes };
    }
    if (i % 4 === 1) {
      const marks = line.map((p) => [p, { x: p.x + 0.001, y: p.y }]);
      yield dot
        ? { label: 'negative', reason: 'misplaced-dot', strokes: replace([{ x: 0.05 + i * 0.005, y: 0.07 }]) }
        : { label: 'negative', reason: 'disconnected-marks', strokes: replace(...marks) };
    }
    if (i % 4 === 2) {
      yield {
        label: 'negative',
        reason: 'retraced',
        strokes: lines.map((s) => [...s, ...[...s].reverse(), ...s, ...[...s].reverse()]),
      };
    }
    if (i % 4 === 3) {
      const zigzag = lines.map((s) =>
        sampleLine(s, Math.max(2, Math.floor(200 / (s.length - 1)))).map(({ x, y }, j) => ({
          x: x + (j % 2 ? 0.056 : -0.056),
          y,
        })),
      );
      yield { label: 'negative', reason: 'zigzag', strokes: zigzag };
    }
    if (i < 3) {
      yield {
        label: 'negative',
        reason: 'off-guide',
        strokes: [
          [
            { x: 0.02 + component * 0.01, y: 0.05 + i * 0.1 },
            { x: 0.98, y: 0.91 - i * 0.04 },
          ],
        ],
      };
    }
    if (i < 6) {
      // Interrupted input does not reveal whether the task was understood.
      const p = line[i % line.length]!;
      yield i % 2 === 0
        ? { label: 'ambiguous', reason: 'tap', strokes: [[p]] }
        : { label: 'ambiguous', reason: 'almost-still', strokes: [[p, { x: p.x + 0.002, y: p.y + 0.003 }]] };
    }
  }
}
