import test from 'node:test';
import assert from 'node:assert/strict';
import { isGameMessage, PROTOCOL_VERSION, normalizeEvidenceOutcome } from '../extension-sdk/src/protocol.ts';
import * as protocol from '../extension-sdk/src/protocol.ts';

test('accepts known SDK protocol messages and rejects arbitrary messages', () => {
  assert.equal(PROTOCOL_VERSION, 1);
  assert.equal(isGameMessage({ type: 'session.start', requestId: '1', payload: {} }), true);
  assert.equal(
    isGameMessage({ type: 'evidence.submit', requestId: '2', payload: { skillId: 'math.counting.1-10' } }),
    true,
  );
  assert.equal(isGameMessage({ type: 'parent.dom.write', requestId: '3', payload: {} }), false);
});

test('validates payload bounds for untrusted game messages', () => {
  const validate = (protocol as any).validateGameMessagePayload;
  assert.equal(typeof validate, 'function');
  assert.equal(
    validate({
      type: 'evidence.submit',
      requestId: 'e1',
      payload: {
        skillId: 'math.counting.1-10',
        result: 'success',
        independent: true,
        assistance: 'none',
        difficulty: 0.7,
        confidence: 0.9,
        attempts: 1,
      },
    }).ok,
    true,
  );
  assert.equal(
    validate({
      type: 'evidence.submit',
      requestId: 'e2',
      payload: { skillId: 'math.counting.1-10', difficulty: Number.NaN, confidence: 2 },
    }).ok,
    false,
  );
  assert.equal(validate({ type: 'storage.set', payload: { key: 'x', value: 'a'.repeat(40_000) } }).ok, false);
  assert.equal(validate({ type: 'storage.get', payload: { key: '' } }).ok, false);
  assert.equal(
    validate({
      type: 'capability.request',
      payload: { name: 'handwriting.evaluate', payload: { strokes: ['x'.repeat(70_000)] } },
    }).ok,
    false,
  );
});

test('runtime budget blocks extension flooding within one session', () => {
  const RuntimeBudget = (protocol as any).RuntimeBudget;
  assert.equal(typeof RuntimeBudget, 'function');
  const budget = new RuntimeBudget({ evidence: 2, rewards: 1, storageWrites: 1 });
  budget.consume('evidence');
  budget.consume('evidence');
  assert.throws(() => budget.consume('evidence'), /quota/i);
  budget.consume('reward');
  assert.throws(() => budget.consume('reward'), /quota/i);
  budget.consume('storageWrite');
  assert.throws(() => budget.consume('storageWrite'), /quota/i);
});

test('level checkpoint is restricted to its own key and an integer within bounds', () => {
  for (const level of [1, 100000, 100001, Number.MAX_SAFE_INTEGER])
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'storage.advanceLevel',
        payload: { key: 'round-progress:v1', nextLevel: level },
      }).ok,
      true,
    );
  for (const level of [0, -1, 1.1, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '2', undefined])
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'storage.advanceLevel',
        payload: { key: 'round-progress:v1', nextLevel: level },
      }).ok,
      false,
    );
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'storage.advanceLevel',
      payload: { key: 'other', nextLevel: 1 },
    }).ok,
    false,
  );
  assert.equal(
    protocol.validateGameMessagePayload({ type: 'storage.set', payload: { key: 'legacy', value: 1 } }).ok,
    true,
  );
});

test('evidence must declare a result, and legacy cues are normalized conservatively', () => {
  const validate = protocol.validateGameMessagePayload;
  const base = { type: 'evidence.submit', payload: { skillId: 'math.counting.1-10' } };
  assert.equal(validate(base).ok, false);
  assert.equal(validate({ ...base, payload: { ...base.payload, result: ['success'] } }).ok, false);
  const payload = {
    ...base.payload,
    result: 'success',
    independent: true,
    assistance: 'visual-cue',
    attempts: 51,
  };
  assert.equal(validate({ ...base, payload }).ok, true);
  assert.deepEqual(normalizeEvidenceOutcome(payload), {
    result: 'success',
    independent: false,
    assistance: 'hint',
  });
  assert.deepEqual(normalizeEvidenceOutcome({ result: 'success' }), {
    result: 'success',
    independent: false,
    assistance: 'guided',
  });
  assert.deepEqual(normalizeEvidenceOutcome({ result: 'success', independent: true }, true), {
    result: 'observed',
    independent: true,
    assistance: 'none',
  });
  assert.throws(() => normalizeEvidenceOutcome({}), /explicit/);
});

test('validates explicit reward evidence proofs without changing the legacy payload', () => {
  assert.equal(
    protocol.validateGameMessagePayload({ type: 'reward.request', payload: { amount: 1 } }).ok,
    true,
  );
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'reward.request',
      payload: { amount: 1, proofVersion: 2, evidenceId: 'proof-id' },
    }).ok,
    true,
  );
  for (const payload of [
    { proofVersion: 2 },
    { evidenceId: 'proof-id' },
    { proofVersion: 1, evidenceId: 'proof-id' },
    { proofVersion: 2, evidenceId: '' },
    { proofVersion: 2, evidenceId: 'x'.repeat(129) },
  ])
    assert.equal(protocol.validateGameMessagePayload({ type: 'reward.request', payload }).ok, false);
});
