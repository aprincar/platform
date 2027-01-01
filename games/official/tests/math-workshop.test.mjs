import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { activities, themes } from '../src/journeys/math-workshop-content.mjs';
import { createWorkshopEvidence } from '../src/journeys/math-workshop-evidence.mjs';
import { createWorkshopProgress } from '../src/journeys/math-workshop-progress.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';
import { casos } from '../../../docs/product/drafts/oficina-matematica/gabaritos.fixture.mjs';

const game = journeyGames.find((item) => item.slug === 'math-workshop');
const variations = activities.flatMap((activity) => activity.variations.map((item) => ({ ...item, activity })));

test('all 29 reviewed situations are present once, themed and tied to a declared skill', () => {
  assert.equal(activities.length, 17);
  assert.equal(variations.length, 29);
  assert.equal(new Set(variations.map((item) => item.id)).size, 29);
  const declared = new Set([game.skillId, ...game.secondarySkills]);
  assert.deepEqual(new Set(activities.map((item) => item.skillId)), declared);
  for (const activity of activities) assert.ok(themes.some((theme) => theme.id === activity.theme), activity.id);
  for (const item of variations) {
    assert.ok(item.strategies.length >= 2, item.id);
    for (const strategy of item.strategies) assert.ok(strategy.fields.length && strategy.answers.length, item.id);
  }
});

test('the fields on screen can express every reference solution', () => {
  const byId = new Map(variations.map((item) => [item.id, item]));
  for (const [id, resposta, paths] of casos) {
    const item = byId.get(id);
    assert.deepEqual(item.strategies.map((option) => option.id).sort(), Object.keys(paths).sort(), id);
    for (const strategy of item.strategies) {
      const passos = paths[strategy.id];
      assert.deepEqual(strategy.fields.map((field) => field.key).sort(), Object.keys(passos).sort(), id);
      assert.equal(item.check({ estrategia: strategy.id, passos }).etapa, 'planejada', id);
      assert.equal(item.check({ estrategia: strategy.id, passos, resposta }).resposta, true, id);
    }
  }
  // The five initial situations use lists and a two-part fraction answer.
  const initial = [
    ['feira-colecoes', 'somar-grupos', { parcelas: Array(7).fill(4) }, 31],
    ['feira-colecoes', 'multiplicar', { grupos: 28 }, 31],
    ['reparticao-equipes', 'distribuir', { equipes: Array(4).fill(9) }, 9],
    ['reparticao-equipes', 'multiplicar', { porEquipe: 9, total: 36 }, 9],
    ['reta-fracao', 'decimal', { centimos: 75 }, '0,75'],
    ['reta-fracao', 'equivalencia', { numerador: 3, denominador: 4 }, { numerador: 6, denominador: 8 }],
    ['sequencia-constante', 'passo', { diferenca: 4 }, 21],
    ['sequencia-constante', 'saltos', { saltos: [4, 4, 4] }, 21],
    ['igualdade-parcelas', 'decompor', { gruposRestantes: 2, valorDosGrupos: 12 }, 12],
    ['igualdade-parcelas', 'diferenca', { total: 42, parte: 30 }, 12],
  ];
  for (const [id, estrategia, passos, resposta] of initial) {
    const item = byId.get(id);
    const strategy = item.strategies.find((option) => option.id === estrategia);
    assert.deepEqual(strategy.fields.map((field) => field.key), Object.keys(passos), id);
    for (const field of strategy.fields)
      assert.equal(Array.isArray(passos[field.key]) ? passos[field.key].length : undefined, field.count, id);
    if (typeof resposta === 'object') assert.deepEqual(strategy.answers.map((a) => a.key), Object.keys(resposta));
    assert.equal(item.check({ estrategia, passos, resposta }).resposta, true, id + ' ' + estrategia);
  }
});

function fakeSdk({ failures = 0, capability = { supported: true, version: 1 } } = {}) {
  const calls = [];
  return {
    calls,
    session: {
      start: async (payload) => { calls.push(['start', payload]); return { sessionId: 's' }; },
      complete: async () => { calls.push(['complete']); },
    },
    capability: { request: async () => capability },
    evidence: {
      submit: async (payload, id) => {
        calls.push(['submit', payload, id]);
        if (failures-- > 0) throw new Error('Game host request timed out');
        return { accepted: true };
      },
    },
  };
}
const attempt = { taskId: 'mudas-1', skillId: 'math.problem-solving.two-step', attempts: 1, helped: false };

test('only verified outcomes become evidence, and each situation succeeds once', () => {
  const evidence = createWorkshopEvidence(fakeSdk());
  assert.equal(evidence.prepare({ ...attempt, outcome: null }), null);
  assert.equal(evidence.prepare({ ...attempt, outcome: undefined }), null);
  assert.equal(evidence.prepare({ ...attempt, outcome: false }).payload.result, 'failure');
  assert.equal(evidence.isSolved('mudas-1'), false);
  assert.equal(evidence.prepare({ ...attempt, outcome: true }).payload.result, 'success');
  assert.equal(evidence.isSolved('mudas-1'), true);
  assert.equal(evidence.prepare({ ...attempt, outcome: true }), null, 'a second path adds no second success');
});

test('help or an earlier mistake never counts as independent work', () => {
  const payload = (extra) => createWorkshopEvidence(fakeSdk()).prepare({ ...attempt, outcome: true, ...extra }).payload;
  assert.deepEqual([payload({}).independent, payload({}).assistance], [true, 'none']);
  assert.deepEqual([payload({ helped: true }).independent, payload({ helped: true }).assistance], [false, 'hint']);
  assert.deepEqual([payload({ attempts: 2 }).independent, payload({ attempts: 2 }).assistance], [false, 'hint']);
  assert.equal(payload({ attempts: 900 }).attempts, 120);
});

test('a lost confirmation is resent with the same ID and payload, in order', async () => {
  const sdk = fakeSdk({ failures: 1 });
  const evidence = createWorkshopEvidence(sdk);
  const request = evidence.prepare({ ...attempt, outcome: false });
  assert.equal(await evidence.send(request), false);
  assert.equal(await evidence.send(request), true);
  const [one, two] = sdk.calls.filter(([type]) => type === 'submit');
  assert.deepEqual(one, two);
  assert.equal(sdk.calls.filter(([type]) => type === 'start').length, 1);
});

test('a host without receipts gets no evidence', async () => {
  const sdk = fakeSdk({ capability: { supported: false } });
  const evidence = createWorkshopEvidence(sdk);
  assert.equal(await evidence.send(evidence.prepare({ ...attempt, outcome: true })), false);
  assert.ok(!sdk.calls.some(([type]) => type === 'submit'));
});

test('the runtime works inside the host sandbox, which blocks form submission', () => {
  const source = fs.readFileSync(new URL('../src/journeys/math-workshop.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /onsubmit|'submit'|'form'/);
});

function fakeStorage(initial = null) {
  const store = { value: initial, writes: 0, failSet: 0, failGet: 0 };
  return {
    store,
    storage: {
      get: async () => {
        if (store.failGet-- > 0) throw new Error('Game host request timed out');
        return structuredClone(store.value);
      },
      set: async (key, value) => {
        if (store.failSet-- > 0) throw new Error('Game host request timed out');
        store.key = key;
        store.value = structuredClone(value);
        store.writes++;
        return { saved: true };
      },
    },
  };
}
const ids = variations.map((item) => item.id);

test('solved situations come back in a new session, and nothing else is stored', async () => {
  const sdk = fakeStorage();
  const first = createWorkshopProgress(sdk, ids);
  assert.equal(await first.load(), true);
  first.add('mudas-1');
  assert.equal(await first.flush(), true);
  assert.equal(sdk.store.key, 'workshop-progress:v1');
  assert.deepEqual(sdk.store.value, { version: 1, solved: ['mudas-1'] });
  const second = createWorkshopProgress(sdk, ids);
  assert.equal(second.has('mudas-1'), false);
  assert.equal(await second.load(), true);
  assert.equal(second.has('mudas-1'), true);
  assert.equal(second.has('mudas-2'), false);
  assert.equal(await second.flush(), true);
  second.add('mudas-1');
  assert.equal(await second.flush(), true);
  assert.equal(sdk.store.writes, 1, 'nothing new, nothing written');
});

test('a failed write keeps the mark pending and a later one saves it', async () => {
  const sdk = fakeStorage();
  const progress = createWorkshopProgress(sdk, ids);
  sdk.store.failSet = 1;
  progress.add('mudas-1');
  assert.equal(await progress.flush(), false);
  assert.equal(progress.has('mudas-1'), true);
  assert.equal(await progress.flush(), true);
  assert.deepEqual(sdk.store.value.solved, ['mudas-1']);
  sdk.store.failGet = 1;
  progress.add('mudas-2');
  assert.equal(await progress.flush(), false, 'an unreadable store is never overwritten');
  assert.deepEqual(sdk.store.value.solved, ['mudas-1']);
});

test('marks saved by another open tab are kept', async () => {
  const sdk = fakeStorage();
  const one = createWorkshopProgress(sdk, ids);
  const two = createWorkshopProgress(sdk, ids);
  await Promise.all([one.load(), two.load()]);
  one.add('mudas-1');
  await one.flush();
  two.add('mudas-2');
  await two.flush();
  assert.deepEqual(new Set(sdk.store.value.solved), new Set(['mudas-1', 'mudas-2']));
});

test('unknown, damaged or newer data never invents progress', async () => {
  for (const value of [{ demo: true }, 'x', { version: 1 }, { version: 1, solved: [1, 'outra', null] }]) {
    const progress = createWorkshopProgress(fakeStorage(value), ids);
    await progress.load();
    assert.ok(ids.every((id) => !progress.has(id)), JSON.stringify(value));
  }
  const newer = fakeStorage({ version: 2, solved: {} });
  const progress = createWorkshopProgress(newer, ids);
  progress.add('mudas-1');
  assert.equal(await progress.flush(), false);
  assert.deepEqual(newer.store.value, { version: 2, solved: {} });
});
