import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressEngine, visibleSkillState } from '../progress-engine/src/index.ts';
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
  attemptsExplicit: true,
  independenceExplicit: true,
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
  const legacy = { ...ev('game-c', 'success'), attempts: undefined, attemptsExplicit: undefined };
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

test('legacy attempt counts cannot prove first-attempt independence', () => {
  const engine = new ProgressEngine();
  const first = ev('game-a', 'success');
  const data = Array.from({ length: 6 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    attempts: 1,
    attemptsExplicit: undefined,
  }));
  const state = engine.calculate('sofia', first.skillId, data);
  assert.equal(state.independentSuccesses, 0);
  assert.notEqual(state.state, 'consolidated');
  assert.equal(state.evidenceCount, 6);
});

test('missing explicit assistance information never counts as independent', () => {
  const engine = new ProgressEngine();
  const evidence = { ...ev('game-a', 'success'), independenceExplicit: undefined };
  const state = engine.calculate('sofia', evidence.skillId, [evidence]);
  assert.equal(state.independentSuccesses, 0);
  assert.equal(state.evidenceCount, 1);
});

test('legacy aggregate is masked for display without modifying its saved data', () => {
  const engine = new ProgressEngine();
  const original = {
    ...engine.calculate('sofia', 'math.counting.1-10', [ev('game-a', 'success')]),
    evaluationVersion: undefined,
    state: 'consolidated' as const,
    confidence: 0.99,
    independentSuccesses: 12,
  };
  const copy = structuredClone(original);
  const safe = visibleSkillState(original);
  assert.equal(safe.state, 'exploring');
  assert.equal(safe.confidence, 0);
  assert.equal(safe.independentSuccesses, 0);
  assert.equal(safe.evidenceCount, original.evidenceCount);
  assert.deepEqual(original, copy);
  const current = engine.calculate('sofia', original.skillId, [ev('game-a', 'success')]);
  assert.equal(visibleSkillState(current), current);
});

test('legacy outcomes cannot inflate the score after a single new recorded success', () => {
  const engine = new ProgressEngine();
  const historical = Array.from({ length: 6 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    attemptsExplicit: undefined,
    independenceExplicit: undefined,
  }));
  const current = ev('game-a', 'success');
  const state = engine.calculate('sofia', current.skillId, [...historical, current]);
  assert.equal(state.evidenceCount, 7);
  assert.equal(state.hasUnscoredEvidence, true);
  assert.equal(state.independentSuccesses, 1);
  assert.equal(state.state, 'exploring');
});

test('same-day independent successes cannot establish consolidated progress', () => {
  const engine = new ProgressEngine();
  const evidence = Array.from({ length: 5 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    occurredAt: new Date(Date.UTC(2026, 0, 1, i)).toISOString(),
  }));
  const state = engine.calculate('sofia', evidence[0]!.skillId, evidence);
  assert.notEqual(state.state, 'consolidated');
});

test('legacy v2 aggregates do not establish progress without spaced evidence', () => {
  const engine = new ProgressEngine();
  const current = engine.calculate('sofia', 'math.counting.1-10', [ev('game-a', 'success')]);
  const legacy = {
    ...current,
    evaluationVersion: 2 as const,
    state: 'consolidated' as const,
    confidence: 0.9,
  };
  assert.equal(visibleSkillState(legacy).state, 'exploring');
  assert.equal(visibleSkillState(legacy).confidence, 0);
});

test('spaced independent practice can reach the provisional consolidated state', () => {
  const engine = new ProgressEngine();
  const evidence = Array.from({ length: 5 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    occurredAt: new Date(Date.UTC(2026, 0, i === 4 ? 2 : 1, 0)).toISOString(),
  }));
  const state = engine.calculate('sofia', evidence[0]!.skillId, evidence);
  assert.equal(state.state, 'consolidated');
  assert.equal(state.evaluationVersion, 3);
  assert.equal(visibleSkillState(state), state);
});

test('assisted practice at a later time does not establish independent spacing', () => {
  const engine = new ProgressEngine();
  const evidence = Array.from({ length: 5 }, (_, i) => ({
    ...ev(`game-${i % 3}`, 'success'),
    occurredAt: new Date(Date.UTC(2026, 0, 1, i)).toISOString(),
  }));
  evidence.push({ ...ev('game-c', 'success', false), occurredAt: '2026-01-03T00:00:00.000Z' });
  assert.notEqual(engine.calculate('sofia', evidence[0]!.skillId, evidence).state, 'consolidated');
});

test('spacing requires different contexts and different sessions together', () => {
  const engine = new ProgressEngine();
  const evidence = [
    { ...ev('game-a', 'success'), sessionId: 'a1', occurredAt: '2026-01-01T00:00:00Z' },
    { ...ev('game-a', 'success'), sessionId: 'a2', occurredAt: '2026-01-01T01:00:00Z' },
    { ...ev('game-b', 'success'), sessionId: 'late', occurredAt: '2026-01-03T00:00:00Z' },
    { ...ev('game-c', 'success'), sessionId: 'late', occurredAt: '2026-01-03T01:00:00Z' },
    { ...ev('game-b', 'success'), sessionId: 'late', occurredAt: '2026-01-03T02:00:00Z' },
  ];
  assert.equal(engine.calculate('sofia', evidence[0]!.skillId, evidence).state, 'consolidated');
  const sameContextLater = evidence.map((e, i) =>
    i < 2 ? { ...e, gameId: 'game-b', sessionId: 'early' + i } : e,
  );
  assert.notEqual(engine.calculate('sofia', evidence[0]!.skillId, sameContextLater).state, 'consolidated');
});
