import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { samples, type Guide } from './trace-corpus.ts';

const source = (relative: string) =>
  readFileSync(new URL('../../games/official/src/' + relative, import.meta.url), 'utf8');
const tools = vm.runInNewContext(source('common/trace-tools.js') + '\nwindow.AprincarTraceTools', {
  window: {},
  Math,
});
const scene = source('games/print-letters.js');
const definition = scene.slice(scene.indexOf('const PATHS ='), scene.indexOf('class PrintLettersScene'));
const { PATHS, copyReadings } = vm.runInNewContext(definition + '\n({PATHS, copyReadings})', { Math });
// The same decision the child gets in the game.
const judge = (strokes: { x: number; y: number }[][], model: Guide, aspect: number, level: number) =>
  tools.judgeTrace(
    {
      strokes: strokes.map((stroke) =>
        stroke.map(({ x, y }) => ({ x: tools.clamp(x, 0, 1), y: tools.clamp(y, 0, 1) })),
      ),
    },
    model,
    Math.max(0.085, 0.165 - (level - 1) * 0.01),
    Math.min(0.86, 0.68 + (level - 1) * 0.025),
    {
      follows: tools.followsLines,
      hint: 'shape',
      prepare: (ink: unknown) => copyReadings(ink, model, aspect),
    },
  );
for (const [i, [letter, model]] of Object.entries(PATHS as Record<string, Guide>).entries()) {
  test('copy a separate ' + letter + ' model at both initial and minimum tolerance', () => {
    const errors: string[] = [];
    for (const level of [i + 1, 19 + i]) {
      for (let component = 0; component < model.length; component++) {
        const cases = [...samples(model, component)];
        assert.equal(cases.length, 33);
        for (const sample of cases) {
          const { outcome } = judge(sample.strokes, model, 1, level);
          // Going over a right copy again is fine; only the shape counts.
          const label = sample.reason === 'retraced' ? 'positive' : sample.label;
          if (
            (outcome === 'matched') !== (label === 'positive') ||
            (sample.label === 'ambiguous' && outcome !== 'inconclusive')
          )
            errors.push([level, component, sample.label, sample.reason, outcome].join('/'));
        }
      }
    }
    assert.deepEqual(errors, []);
  });
}

test('a copy keeps its proportions on a board of any shape', () => {
  const guides = Object.entries(PATHS as Record<string, Guide>);
  const draw = (guide: Guide, width: number) =>
    guide.map((path) =>
      path.slice(1).flatMap(([x, y], i) =>
        Array.from({ length: 21 }, (_, n) => {
          const [px, py] = path[i]!;
          const t = n / 20;
          return {
            x: 0.5 + (px + (x - px) * t - 0.5) * width * 0.9,
            y: 0.5 + (py + (y - py) * t - 0.5) * 0.9 + 0.008 * Math.sin(n),
          };
        }),
      ),
    );
  // A narrow phone, a tablet, a computer and a phone on its side.
  for (const aspect of [0.5, 0.71, 1, 1.68, 1.92, 2.4])
    for (const [i, [letter, model]] of guides.entries())
      for (const level of [i + 1, 19 + i])
        // As square as the model, as wide as the board invites, and in between.
        for (const width of [1 / aspect, 1 / Math.sqrt(aspect), 1])
          for (const [other, guide] of guides)
            assert.equal(
              judge(draw(guide, width), model, aspect, level).matched,
              other === letter,
              [aspect, width.toFixed(2), level, letter, 'drawn as', other].join(' '),
            );
});
