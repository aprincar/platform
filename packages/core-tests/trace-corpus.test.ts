import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { games } from '../../games/official/src/config/games.mjs';
import { assessHandwriting, evaluateHandwriting } from '../handwriting/src/index.ts';
import { atelier, samples, type Point, type Guide } from './trace-corpus.ts';

const source = (relative: string) =>
  readFileSync(new URL('../../games/official/src/' + relative, import.meta.url), 'utf8');
const tools = vm.runInNewContext(source('common/trace-tools.js') + '\nwindow.AprincarTraceTools', {
  window: {},
  Math,
});

function guidesFor(slug: string): Record<string, Guide> {
  if (slug === 'write-a') return atelier;
  const scene = source('games/' + slug + '.js');
  // Every guided scene defines its own drawing geometry and grade thresholds.
  // Load the actual guide literals, without instantiating a Phaser scene.
  const paths = scene.match(/const PATHS = (\{[\s\S]+?\});/);
  assert.ok(paths);
  assert.ok(scene.includes('entries[(this.level - 1) % entries.length]'));
  assert.ok(scene.includes('Math.max(0.085, 0.165 - (this.level - 1) * 0.01)'));
  assert.ok(scene.includes('Math.min(0.86, 0.68 + (this.level - 1) * 0.025)'));
  return vm.runInNewContext('(' + paths[1] + ')');
}

function grading(level: number) {
  return {
    tolerance: Math.max(0.085, 0.165 - (level - 1) * 0.01),
    threshold: Math.min(0.86, 0.68 + (level - 1) * 0.025),
  };
}

// The guides repeat modulo the number of symbols. From level nine on, both
// grading parameters stay fixed. The atelier API has no level parameter.
function levelsFor(slug: string, first: number, period: number) {
  const levels = [first];
  if (slug === 'write-a') return levels;
  for (let level = first; level < 9; level += period) levels.push(level + period);
  assert.deepEqual(grading(levels.at(-1)!), { tolerance: 0.085, threshold: 0.86 });
  return levels;
}

function evaluate(slug: string, symbol: string, guide: Guide, level: number, strokes: Point[][]) {
  if (slug === 'write-a') {
    const { result, outcome } = assessHandwriting({ symbol, strokes });
    assert.equal(outcome === 'matched', result.recognized);
    return { accepted: result.recognized, inconclusive: outcome === 'inconclusive' };
  }
  const { tolerance, threshold } = grading(level);
  // A generated excursion beyond the surface is clamped just as a pointer is.
  const bounded = strokes.map((stroke) =>
    stroke.map(({ x, y }) => ({
      x: tools.clamp(x, 0, 1),
      y: tools.clamp(y, 0, 1),
    })),
  );
  const result = tools.assessTrace(bounded, guide, tolerance, threshold);
  assert.equal(result.outcome === 'matched', result.score >= threshold);
  return { accepted: result.score >= threshold, inconclusive: result.outcome === 'inconclusive' };
}

for (const slug of ['prewriting-trails', 'print-letters', 'cursive-letters', 'write-a']) {
  const guides = guidesFor(slug);
  const game = games.find((g: { slug: string }) => g.slug === slug);
  assert.ok(game);
  assert.deepEqual(
    Object.keys(guides),
    game.answers ?? ['linha', 'subida', 'montanha', 'onda', 'curva', 'espiral'],
  );
  const entries = Object.entries(guides);
  for (const [index, [symbol, guide]] of entries.entries()) {
    for (const level of levelsFor(slug, index + 1, entries.length)) {
      const revisit = level !== index + 1;
      const suffix = revisit ? ' at level ' + level : '';
      test('synthetic v1 ' + slug + ' / ' + symbol + suffix, (t) => {
        const totals = {
          positive: 0,
          negative: 0,
          ambiguous: 0,
          fp: 0,
          fn: 0,
          ambiguousAccepted: 0,
          inconclusive: 0,
        };
        const errors: string[] = [];
        const seen = new Set<string>();
        for (let c = 0; c < guide.length; c++) {
          const corpus = Array.from(samples(guide, c));
          assert.equal(corpus.length, 33);
          for (const [label, count] of Object.entries({ positive: 12, negative: 15, ambiguous: 6 }))
            assert.equal(corpus.filter((s) => s.label === label).length, count);
          for (const [i, sample] of corpus.entries()) {
            const signature = JSON.stringify(sample.strokes);
            assert.ok(!seen.has(signature), 'duplicate fixture');
            seen.add(signature);
            const { accepted, inconclusive } = evaluate(slug, symbol, guide, level, sample.strokes);
            totals[sample.label]++;
            if (sample.label === 'negative' && accepted) totals.fp++;
            if (sample.label === 'positive' && !accepted) totals.fn++;
            if (sample.label === 'ambiguous') {
              if (accepted) totals.ambiguousAccepted++;
              if (inconclusive) totals.inconclusive++;
            }
            if (accepted !== (sample.label === 'positive') || (sample.label === 'ambiguous' && !inconclusive))
              errors.push('component ' + (c + 1) + ' sample ' + (i + 1) + ' ' + sample.reason);
          }
        }
        const parameters = slug === 'write-a' ? {} : grading(level);
        t.diagnostic(
          JSON.stringify({
            slug,
            symbol,
            level,
            revisit,
            ...parameters,
            components: guide.length,
            ...totals,
          }),
        );
        assert.deepEqual(errors, []);
      });
    }
  }
}

test('the original zigzag I and missing dot regressions also hold on later visits', () => {
  const print = guidesFor('print-letters').I!;
  const cursive = guidesFor('cursive-letters').i!;
  const zigzag = Array.from({ length: 80 }, (_, i) => ({
    x: i % 2 ? 0.63 : 0.37,
    y: 0.18 + (0.64 * i) / 79,
  }));
  for (const level of [1, 7, 13]) {
    const { tolerance, threshold } = grading(level);
    assert.equal(tools.assessTrace([zigzag], print, tolerance, threshold).outcome, 'retry');
  }
  const body = cursive[0]!.map(([x, y]) => ({ x, y }));
  for (const level of [2, 10]) {
    const { tolerance, threshold } = grading(level);
    assert.equal(tools.assessTrace([body], cursive, tolerance, threshold).outcome, 'retry');
    assert.equal(
      tools.assessTrace([body, [{ x: 0.36, y: 0.29 }]], cursive, tolerance, threshold).outcome,
      'matched',
    );
  }
});

test('inconclusive handwriting preserves the protocol v1 evidence summary', () => {
  const input = { symbol: 'A', strokes: [[{ x: 0.2, y: 0.6 }]] };
  assert.equal(assessHandwriting(input).outcome, 'inconclusive');
  assert.deepEqual(evaluateHandwriting(input), {
    recognized: false,
    confidence: 0,
    shape: 0,
    coverage: 0,
    structure: 0,
  });
});
