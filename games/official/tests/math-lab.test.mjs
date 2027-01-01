import test from 'node:test';
import assert from 'node:assert/strict';
import { activities, themes } from '../src/journeys/math-lab-content.mjs';
import { createWorkshopProgress } from '../src/journeys/workshop-progress.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';

const game = journeyGames.find((item) => item.slug === 'math-lab');
const variations = activities.flatMap((activity) => activity.variations.map((item) => ({ ...item, activity })));

// Solved by hand from the statement, independent of the verifier.
const solve = {
  orcamento: (n) => (n[0] * n[1]) / 100,
  proporcao: (n) => (n[0] / n[1]) * n[2],
  igualdade: (n) => (n[2] - n[1]) / n[0],
  fita: (n) => (100 * n[0]) / n[1] - n[3],
  programa: (n) => n[0] + n[1] * (n[2] - n[3]),
  malha: (n) => (n[0] + 1) * n[1] + (n[1] + 1) * n[0],
};
const steps = {
  'centésimo': (n, x) => ({ umPorCento: n[0] / 100, parte: x }),
  'decomposição': (n, x) => ({ dezPorCento: n[0] / 10, cincoPorCento: n[0] / 20, parte: x }),
  'valor-unitário': (n, x) => ({ porModulo: n[0] / n[1], total: x }),
  'produto-cruzado': (n, x) => ({ produto: n[0] * n[2], divisor: n[1], total: x }),
  'operações-inversas': (n, x) => ({ subtracao: n[2] - n[1], valorX: x }),
  'substituição': (n, x) => ({ valorX: x, ladoEsquerdo: n[2] }),
  unidade: (n) => ({ unidade: 100 / n[1], inicial: (100 * n[0]) / n[1] }),
  centesimos: (n) => ({ inicial: (100 * n[0]) / n[1], retirada: n[3] }),
  ciclo: (n) => ({ saldo: n[2] - n[3], deslocamento: n[1] * (n[2] - n[3]) }),
  movimentos: (n) => ({ ida: n[1] * n[2], recuo: n[1] * n[3] }),
  linhas: (n) => ({ horizontais: (n[0] + 1) * n[1], verticais: (n[1] + 1) * n[0] }),
  vizinhos: (n, x) => ({ isoladas: 4 * n[0] * n[1], compartilhadas: 4 * n[0] * n[1] - x }),
};

test('the 72 situations form six themes with four levels of three versions', () => {
  assert.equal(themes.length, 6);
  assert.equal(activities.length, 24);
  assert.equal(new Set(variations.map((item) => item.id)).size, 72);
  assert.equal(new Set(activities.map((item) => item.title)).size, 24);
  for (const activity of activities) assert.equal(activity.variations.length, 3, activity.id);
  assert.deepEqual(new Set(activities.map((item) => item.skillId)), new Set([game.skillId, ...game.secondarySkills]));
  // The proposed school year is a hypothesis, so nobody is shown one.
  for (const item of variations)
    assert.doesNotMatch([item.statement, item.transfer, item.activity.title].join(' '), /\bano\b|undefined|NaN/i);
});

test('both methods reach the answer read from the statement, and a wrong step or result never passes', () => {
  for (const item of variations) {
    const numbers = item.statement.replace(/0,(\d\d)/, '$1').match(/\d+/g).map(Number);
    // A page-marking cut is written in metres and asked in centimetres.
    const group = item.id.split('-')[0];
    const n = group === 'fita' ? [numbers[0], numbers[1], null, numbers[2]] : numbers;
    const answer = solve[group](n);
    assert.ok(Number.isSafeInteger(answer) && answer > 0, item.id);
    assert.equal(item.strategies.length, 2, item.id);
    for (const strategy of item.strategies) {
      const passos = steps[strategy.id](n, answer);
      assert.deepEqual(strategy.fields.map((field) => field.key), Object.keys(passos), item.id);
      // Either a final field or the step that already is the answer, never both.
      assert.equal(strategy.answers.length, strategy.answerFrom ? 0 : 1, item.id);
      if (strategy.answerFrom) assert.equal(passos[strategy.answerFrom], answer, item.id);
      const check = (changed, resposta) =>
        item.check({ estrategia: strategy.id, passos: changed, resposta }).resposta;
      assert.equal(check(passos, answer), true, item.id + ' ' + strategy.id);
      assert.equal(check(passos, answer + 1), false, item.id + ' ' + strategy.id);
      for (const key of Object.keys(passos)) {
        const wrong = { ...passos, [key]: passos[key] + 1 };
        assert.equal(check(wrong, strategy.answerFrom ? wrong[strategy.answerFrom] : answer), false, item.id + ' ' + key);
        assert.equal(check({ ...passos, [key]: null }, answer), null, item.id + ' ' + key);
      }
    }
  }
});

test('only the grid theme draws a figure, and every solved id can be remembered', async () => {
  for (const item of variations) assert.equal(Boolean(item.figure), item.activity.theme === 'malha', item.id);
  let saved;
  const sdk = { storage: { get: async () => saved ?? null, set: async (_, value) => { saved = value; return { saved: true }; } } };
  const progress = createWorkshopProgress(sdk, variations.map((item) => item.id));
  for (const item of variations) progress.add(item.id);
  assert.equal(await progress.flush(), true);
  assert.equal(saved.solved.length, 72);
  assert.ok(JSON.stringify(saved).length < 4000);
});
