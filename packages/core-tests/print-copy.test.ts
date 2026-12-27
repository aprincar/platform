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
const { PATHS, centerCopy } = vm.runInNewContext(definition + '\n({PATHS, centerCopy})', { Math });
for (const [i, [letter, model]] of Object.entries(PATHS as Record<string, Guide>).entries()) {
  test('copy a separate ' + letter + ' model at both initial and minimum tolerance', () => {
    const errors: string[] = [];
    for (const level of [i + 1, 19 + i]) {
      const tolerance = Math.max(0.085, 0.165 - (level - 1) * 0.01);
      const threshold = Math.min(0.86, 0.68 + (level - 1) * 0.025);
      for (let component = 0; component < model.length; component++) {
        const cases = [...samples(model, component)];
        assert.equal(cases.length, 33);
        for (const sample of cases) {
          const strokes = sample.strokes.map((stroke) =>
            stroke.map(({ x, y }) => ({ x: tools.clamp(x, 0, 1), y: tools.clamp(y, 0, 1) })),
          );
          const { outcome } = tools.assessTrace(centerCopy(strokes, model), model, tolerance, threshold);
          if (
            (outcome === 'matched') !== (sample.label === 'positive') ||
            (sample.label === 'ambiguous' && outcome !== 'inconclusive')
          )
            errors.push([level, component, sample.label, sample.reason, outcome].join('/'));
        }
      }
    }
    assert.deepEqual(errors, []);
  });
}
