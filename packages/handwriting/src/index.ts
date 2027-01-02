export interface StrokePoint {
  x: number;
  y: number;
  t?: number;
  pressure?: number;
}
export interface HandwritingInput {
  symbol: string;
  strokes: StrokePoint[][];
}
export interface HandwritingResult {
  recognized: boolean;
  confidence: number;
  shape: number;
  coverage: number;
  structure: number;
}

type Point = { x: number; y: number };

export function evaluateHandwriting(input: HandwritingInput): HandwritingResult {
  // Preserve the protocol v1 summary and its metadata allowlist.
  return assessHandwriting(input).result;
}

export function assessHandwriting(input: HandwritingInput): {
  outcome: 'inconclusive' | 'retry' | 'matched';
  result: HandwritingResult;
} {
  if (!input || typeof input.symbol !== 'string' || !Array.isArray(input.strokes)) return empty();
  const symbol = input.symbol.trim().toUpperCase();
  const strokes = input.strokes
    .filter((stroke) => Array.isArray(stroke) && stroke.length >= 2)
    .map((stroke) => stroke.map((p) => ({ x: p?.x, y: p?.y })));
  if (strokes.flat().some((p) => !validPoint(p))) return empty();
  const all = assessStrokes(symbol, strokes);
  if (all.outcome === 'matched') return all;
  // A hand resting on the board leaves a small mark that would change the size of the letter.
  const letter = strokes.filter((stroke) => lengthOf(stroke) > ACCIDENTAL_MARK);
  if (letter.length === strokes.length) return all;
  const clean = assessStrokes(symbol, letter);
  return clean.outcome === 'matched' ? clean : all;
}

const ACCIDENTAL_MARK = 0.12;

function assessStrokes(symbol: string, strokes: Point[][]): ReturnType<typeof assessHandwriting> {
  const points = strokes.flat();
  if (points.length < 3) return empty();
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  if (width < 0.12 || height < 0.18) return empty();

  const coverage = clamp((width * height) / 0.34, 0, 1);
  const pathLength = strokes.reduce((total, stroke) => total + lengthOf(stroke), 0);
  const pathScore = clamp(pathLength / 1.45, 0, 1);
  const structure = scoreSymbol(symbol, strokes, Math.min(...xs), Math.min(...ys), width, height);
  const shape = clamp(structure * 0.72 + pathScore * 0.28, 0, 1);
  const confidence = clamp(structure * 0.62 + coverage * 0.2 + pathScore * 0.18, 0, 1);
  const recognized = structure >= 0.7 && confidence >= 0.58;
  return {
    outcome: recognized ? 'matched' : 'retry',
    result: {
      recognized,
      confidence: rounded(confidence),
      shape: rounded(shape),
      coverage: rounded(coverage),
      structure: rounded(structure),
    },
  };
}

// Relative centerline templates. Each component must be represented; stroke
// order and direction are intentionally not assessed in this practice activity.
const LETTER_PATHS: Record<string, Point[][]> = Object.fromEntries(
  Object.entries({
    A: [
      [
        [0, 1],
        [0.5, 0],
        [1, 1],
      ],
      [
        [0.24, 0.62],
        [0.76, 0.62],
      ],
    ],
    V: [
      [
        [0, 0],
        [0.5, 1],
        [1, 0],
      ],
    ],
    T: [
      [
        [0, 0],
        [1, 0],
      ],
      [
        [0.5, 0],
        [0.5, 1],
      ],
    ],
    B: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0, 0],
        [0.58, 0],
        [0.92, 0.1],
        [0.9, 0.35],
        [0.55, 0.48],
        [0, 0.5],
      ],
      [
        [0, 0.5],
        [0.62, 0.5],
        [1, 0.64],
        [0.94, 0.87],
        [0.6, 1],
        [0, 1],
      ],
    ],
    R: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0, 0],
        [0.58, 0],
        [0.92, 0.12],
        [0.9, 0.36],
        [0.55, 0.5],
        [0, 0.5],
      ],
      [
        [0.42, 0.5],
        [1, 1],
      ],
    ],
  }).map(([symbol, paths]) => [symbol, paths.map((path) => path.map(([x, y]) => ({ x: x!, y: y! })))]),
);

type Segment = { a: Point; b: Point; length: number; component: number };

function lineSegments(paths: Point[][]): Segment[] {
  return paths
    .flatMap((path, component) =>
      path.slice(1).map((b, i) => {
        const a = path[i]!;
        return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y), component };
      }),
    )
    .filter((s) => s.length > 0);
}

function distanceToSegment(p: Point, { a, b, length }: Segment): number {
  const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (length * length), 0, 1);
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}

function nearFraction(from: Segment[], to: Segment[], tolerance: number, travel?: number[]): number {
  let total = 0,
    close = 0;
  for (const segment of from) {
    const count = Math.max(1, Math.ceil(segment.length / 0.025));
    const weight = segment.length / count;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const p = {
        x: segment.a.x + t * (segment.b.x - segment.a.x),
        y: segment.a.y + t * (segment.b.y - segment.a.y),
      };
      total += weight;
      let nearest: Segment | undefined;
      let distance = Infinity;
      for (const line of to) {
        const d = distanceToSegment(p, line);
        if (d < distance) {
          nearest = line;
          distance = d;
        }
        if (!travel && distance <= tolerance) break;
      }
      if (nearest && distance <= tolerance) {
        close += weight;
        if (travel) travel[nearest.component] = travel[nearest.component]! + weight;
      }
    }
  }
  return total ? close / total : 0;
}

const RETRACE_DISTANCE = 0.045;

function meanDistance(from: Segment[], to: Segment[]): number {
  let total = 0,
    sum = 0;
  for (const { a, b, length } of from) {
    // Long straight pieces are sampled along their length.
    const count = Math.max(1, Math.ceil(length / 0.05));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      sum += (Math.min(...to.map((line) => distanceToSegment(p, line))) * length) / count;
    }
    total += length;
  }
  return total ? sum / total : Infinity;
}

function scoreSymbol(
  symbol: string,
  strokes: Point[][],
  left: number,
  top: number,
  width: number,
  height: number,
): number {
  const template = LETTER_PATHS[symbol];
  if (!template) return 0;
  // Normalize placement and scale after the minimum-size check. The child can
  // use several strokes or write in the opposite direction without penalty.
  const drawn = lineSegments(
    strokes.map((stroke) => stroke.map((p) => ({ x: (p.x - left) / width, y: (p.y - top) / height }))),
  );
  const guide = lineSegments(template);
  if (!drawn.length) return 0;
  const tolerance = 0.125;
  const travel = template.map(() => 0);
  const precision = nearFraction(drawn, guide, tolerance, travel);
  // Each component needs actual travel, even when the pen is lifted.
  // A cloud of nearly stationary marks can otherwise cover every guide sample.
  // Going over a line three times stays on it; a scribble as long wanders around it.
  const allowance = meanDistance(drawn, guide) <= RETRACE_DISTANCE ? 2.7 : 1.8;
  const support = template.map((path, i) => {
    const length = lengthOf(path);
    const ratio = travel[i]! / length;
    return ratio ? Math.min(1, 2 * ratio, allowance / ratio) : 0;
  });
  const componentRecall = Math.min(
    ...template.map((path) => nearFraction(lineSegments([path]), drawn, tolerance)),
  );
  // Do not reward an unfinished letter just because another component is neat,
  // or a dense scribble just because it crosses the guide.
  const drawnLength = drawn.reduce((sum, segment) => sum + segment.length, 0);
  const guideLength = guide.reduce((sum, segment) => sum + segment.length, 0);
  const efficiency = Math.min(1, (allowance * guideLength) / drawnLength);
  return Math.min(precision, componentRecall, efficiency, ...support);
}

function validPoint(point: Point) {
  return (
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= 0 &&
    point.x <= 1 &&
    point.y >= 0 &&
    point.y <= 1
  );
}
function lengthOf(stroke: Point[]) {
  return stroke
    .slice(1)
    .reduce(
      (sum, point, index) => sum + Math.hypot(point.x - stroke[index]!.x, point.y - stroke[index]!.y),
      0,
    );
}
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
function rounded(value: number) {
  return Number(value.toFixed(3));
}
function empty() {
  return {
    outcome: 'inconclusive' as const,
    result: { recognized: false, confidence: 0, shape: 0, coverage: 0, structure: 0 },
  };
}
