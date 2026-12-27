import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressEngine } from '../progress-engine/src/index.ts';
import type { EvidenceEvent } from '../extension-contracts/src/types.ts';

const ev = (gameId: string, result: 'success' | 'failure', independent = true): EvidenceEvent => ({
  id: crypto.randomUUID(),
  profileId: 'sofia',
  gameId,
  sessionId: crypto.randomUUID(),
  skillId: 'math.counting.1-10',
  result,
  independent,
  assistance: independent ? 'none' : 'hint',
  difficulty: 0.5,
  confidence: 0.9,
  attempts: 1,
  occurredAt: new Date().toISOString(),
});

test('consolidates evidence from different games into one skill state', () => {
  const engine = new ProgressEngine();
  const state = engine.calculate('sofia', 'math.counting.1-10', [
    ev('aprincar.counting-animals', 'success'),
    ev('aprincar.fruit-basket', 'success'),
    ev('aprincar.block-tower', 'success'),
    ev('aprincar.counting-animals', 'success'),
  ]);
  assert.equal(state.skillId, 'math.counting.1-10');
  assert.ok(['comfortable', 'consolidated'].includes(state.state));
  assert.equal(state.contextCount, 3);
});

test('does not mark mastery from one game context only', () => {
  const engine = new ProgressEngine();
  const state = engine.calculate(
    'sofia',
    'math.counting.1-10',
    Array.from({ length: 10 }, () => ev('only-one-game', 'success')),
  );
  assert.notEqual(state.state, 'consolidated');
});

test('community evidence can inform progress but cannot independently consolidate mastery', () => {
  const engine = new ProgressEngine();
  const evidence = [
    ev('community-a', 'success'),
    ev('community-b', 'success'),
    ev('community-c', 'success'),
    ev('community-a', 'success'),
    ev('community-b', 'success'),
    ev('community-c', 'success'),
  ].map((item) => ({ ...item, trust: 'community' as const }));
  const state = engine.calculate('sofia', 'math.counting.1-10', evidence as any);
  assert.notEqual(state.state, 'consolidated');
});

test('experimental evidence does not mutate pedagogical skill state', () => {
  const engine = new ProgressEngine();
  const evidence = [
    ev('experimental-a', 'success'),
    ev('experimental-b', 'success'),
    ev('experimental-c', 'success'),
    ev('experimental-a', 'success'),
    ev('experimental-b', 'success'),
    ev('experimental-c', 'success'),
  ].map((item) => ({ ...item, trust: 'experimental' as const }));
  const state = engine.calculate('sofia', 'math.counting.1-10', evidence as any);
  assert.equal(state.state, 'unknown');
  assert.equal(state.evidenceCount, 0);
});

test('duplicates, contradictory assistance and one session cannot inflate independent mastery', () => {
  const engine = new ProgressEngine();
  const first = ev('game-a', 'success');
  const duplicate = engine.calculate('sofia', first.skillId, [first, first]);
  assert.equal(duplicate.evidenceCount, 1);
  const guided = engine.calculate('sofia', first.skillId, [{ ...first, assistance: 'hint' }]);
  assert.equal(guided.independentSuccesses, 0);
  assert.equal(guided.assistedSuccesses, 1);
  const rounds = Array.from({ length: 10 }, (_, i) => ({
    ...ev('game-a', 'success'),
    sessionId: first.sessionId,
    id: 'round-' + i,
  }));
  assert.notEqual(engine.calculate('sofia', first.skillId, rounds).state, 'comfortable');
  const invalid = { ...ev('game-b', 'success'), confidence: Number.NaN };
  assert.equal(engine.calculate('sofia', first.skillId, [first, invalid]).evidenceCount, 1);
});

test('failed or guided contexts do not qualify as independent mastery contexts', () => {
  const engine = new ProgressEngine();
  const rounds = Array.from({ length: 20 }, () => ev('game-a', 'success'));
  const evidence = [
    ...rounds,
    ev('game-b', 'failure'),
    { ...ev('game-c', 'success'), assistance: 'hint' as const },
  ];
  assert.notEqual(engine.calculate('sofia', rounds[0]!.skillId, evidence).state, 'consolidated');
});

test('retries and legacy attempts of unknown count cannot count as independent successes', () => {
  const engine = new ProgressEngine();
  const firstTry = { ...ev('game-a', 'success'), attempts: 1 };
  const retried = { ...ev('game-b', 'success'), attempts: 3 };
  const legacy = { ...ev('game-c', 'success'), attempts: undefined };
  const state = engine.calculate('sofia', firstTry.skillId, [firstTry, retried, legacy]);
  assert.equal(state.independentSuccesses, 1);
  assert.equal(state.assistedSuccesses, 0);
  assert.notEqual(state.state, 'consolidated');
});

test('retries reported as independent across games cannot establish consolidated progress', () => {
  const engine = new ProgressEngine();
  const evidence = Array.from({ length: 8 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    attempts: 2,
  }));
  const state = engine.calculate('sofia', evidence[0]!.skillId, evidence);
  assert.equal(state.independentSuccesses, 0);
  assert.notEqual(state.state, 'consolidated');
  assert.equal(state.evidenceCount, evidence.length);
});
