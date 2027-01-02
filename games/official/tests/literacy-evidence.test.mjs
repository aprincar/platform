import test from 'node:test';
import assert from 'node:assert/strict';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { createLiteracyEvidence, literacySkills } from '../src/challenges/literacy-evidence.mjs';

function fixture(mode, enabled = true) {
  const calls = [];
  const catalog = structuredClone(literacyDraft);
  catalog.clips['syllable-ma'].status = 'approved';
  const host = { state: 'started', start: async () => true };
  const sdk = { capability: { request: async () => ({ supported: true, version: 1 }) }, evidence: { submit: async payload => { calls.push(payload); return { accepted: true }; } } };
  return { calls, evidence: createLiteracyEvidence(sdk, { enabled, mode, host, catalog }) };
}
test('draft never emits and exploration cannot report success', async () => {
  const draft = fixture('word', false);
  assert.equal(await draft.evidence.record({ targetId: 'mala', result: 'success' }), false);
  assert.equal(draft.calls.length, 0);
  const explore = fixture('explore');
  assert.equal(await explore.evidence.record({ targetId: 'ma', result: 'success',
    playback: { status: 'played', clipId: 'syllable-ma' } }), false);
  assert.equal(await explore.evidence.record({ targetId: 'ma', result: 'observed',
    playback: { status: 'played', clipId: 'syllable-ma' } }), true);
  assert.equal(explore.calls[0].result, 'observed');
});
test('listening requires correct approved playback and emits only once per target', async () => {
  const { calls, evidence } = fixture('listen');
  const event = { targetId: 'ma', result: 'success', playback: { status: 'played', clipId: 'syllable-ma' } };
  assert.equal(await evidence.record({ ...event, playback: { status: 'muted', clipId: 'syllable-ma' } }), false);
  assert.equal(await evidence.record({ ...event, playback: { status: 'played', clipId: 'syllable-mi' } }), false);
  assert.equal(await evidence.record({ ...event, targetId: 'mi' }), false);
  assert.deepEqual(await Promise.all([evidence.record(event), evidence.record(event)]), [true, false]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].skillId, literacySkills.listen);
  assert.equal(calls[0].independent, true);
});
test('word assembly with visible model is guided and uses the specific skill', async () => {
  const { calls, evidence } = fixture('word');
  assert.equal(await evidence.record({ targetId: 'mala', result: 'unassessed' }), false);
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success' }), true);
  assert.equal(calls[0].skillId, literacySkills.word);
  assert.equal(calls[0].independent, false);
  assert.equal(calls[0].assistance, 'guided');
  assert.equal(calls[0].metadata.catalogVersion, String(literacyDraft.version));
});

test('a failed attempt does not suppress a later success for the same target', async () => {
  const { calls, evidence } = fixture('listen');
  const playback = { status: 'played', clipId: 'syllable-ma' };
  assert.equal(await evidence.record({ targetId: 'ma', result: 'failure', playback, attempts: 1 }), true);
  assert.equal(await evidence.record({ targetId: 'ma', result: 'success', playback, attempts: 2 }), true);
  assert.deepEqual(calls.map(call => call.result), ['failure', 'success']);
  assert.equal(calls[1].independent, false);
  assert.equal(await evidence.record({ targetId: 'ma', result: 'success', playback, attempts: 2 }), false);
});

test('word retries retain both outcomes without duplicate concurrent success', async () => {
  const calls = [];
  let release;
  const catalog = structuredClone(literacyDraft);
  const sdk = { capability: { request: async () => ({ supported: true, version: 1 }) }, evidence: { submit: payload => { calls.push(payload); return new Promise(resolve => { release = resolve; }); } } };
  const host = { state: 'started', start: async () => true };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  const failure = evidence.record({ targetId: 'mala', result: 'failure', attempts: 1 });
  await new Promise(resolve => setImmediate(resolve));
  release({ accepted: true });
  assert.equal(await failure, true);
  const success = evidence.record({ targetId: 'mala', result: 'success', attempts: 2 });
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success', attempts: 2 }), false);
  await new Promise(resolve => setImmediate(resolve));
  release({ accepted: true });
  assert.equal(await success, true);
  assert.deepEqual(calls.map(item => item.result), ['failure', 'success']);
  assert.equal(calls[1].assistance, 'guided');
});

test('a lost acknowledgement retries the same request and persists one event', async () => {
  const calls = [], writes = new Map();
  const catalog = structuredClone(literacyDraft);
  const host = { state: 'started', start: async () => true };
  const sdk = { capability: { request: async () => ({ supported: true, version: 1 }) }, evidence: { submit: async (payload, id) => {
    calls.push({ payload: structuredClone(payload), id });
    if (!writes.has(id)) {
      writes.set(id, structuredClone(payload));
      throw new Error('Game host request timed out');
    }
    assert.deepEqual(writes.get(id), payload);
    return { accepted: true };
  } } };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success', attempts: 2 }), true);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].id);
  assert.equal(calls[0].id, calls[1].id);
  assert.deepEqual(calls[0].payload, calls[1].payload);
  assert.equal(writes.size, 1);
});

test('explicit rejection is not retried and ambiguous retry remains bounded', async () => {
  const catalog = structuredClone(literacyDraft);
  const host = { state: 'started', start: async () => true };
  for (const [message, expectedCalls] of [['Evidence requires an active session', 1], ['Game host request timed out', 2]]) {
    const calls = [];
    const sdk = { capability: { request: async () => ({ supported: true, version: 1 }) }, evidence: { submit: async (payload, id) => {
      calls.push({ payload: structuredClone(payload), id });
      throw new Error(message);
    } } };
    const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
    const event = { targetId: 'mala', result: 'success', attempts: 2 };
    assert.equal(await evidence.record(event), false);
    assert.equal(calls.length, expectedCalls);
    if (expectedCalls === 2) {
      assert.equal(calls[0].id, calls[1].id);
      assert.deepEqual(calls[0].payload, calls[1].payload);
    }
  }
});

test('an old host without receipt capability never receives evidence', async () => {
  const catalog = structuredClone(literacyDraft);
  const host = { state: 'started', start: async () => true };
  let submissions = 0;
  const sdk = {
    capability: { request: async () => { throw new Error('Capability not available'); } },
    evidence: { submit: async () => { submissions++; return { accepted: true }; } },
  };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success', attempts: 1 }), false);
  assert.equal(submissions, 0);
});

test('a later explicit retry reuses the uncertain request identity and payload', async () => {
  const catalog = structuredClone(literacyDraft);
  const host = { state: 'started', start: async () => true };
  const calls = [], writes = new Map();
  const sdk = {
    capability: { request: async () => ({ supported: true, version: 1 }) },
    evidence: { submit: async (payload, id) => {
      calls.push({ payload: structuredClone(payload), id });
      if (!writes.has(id)) writes.set(id, structuredClone(payload));
      if (calls.length <= 2) throw new Error('Game host request timed out');
      return { accepted: true };
    } },
  };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  const event = { targetId: 'mala', result: 'success', attempts: 2 };
  assert.equal(await evidence.record(event), false);
  assert.equal(await evidence.record(event), true);
  assert.equal(calls.length, 3);
  assert.ok(calls[0].id);
  assert.ok(calls.every(call => call.id === calls[0].id));
  assert.ok(calls.every(call => JSON.stringify(call.payload) === JSON.stringify(calls[0].payload)));
  assert.equal(writes.size, 1);
});

test('distinct failed attempts remain retryable before an assisted success', async () => {
  const { calls, evidence } = fixture('word');
  assert.equal(await evidence.record({ targetId: 'mala', result: 'failure', attempts: 1 }), true);
  assert.equal(await evidence.record({ targetId: 'mala', result: 'failure', attempts: 2 }), true);
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success', attempts: 3 }), true);
  assert.deepEqual(calls.map(call => [call.result, call.attempts]), [['failure', 1], ['failure', 2], ['success', 3]]);
  assert.equal(calls[2].independent, false);
});

test('confirmed outcomes are distinct from in-flight or unconfirmed requests', async () => {
  const catalog = structuredClone(literacyDraft);
  const host = { state: 'started', start: async () => true };
  let release;
  const sdk = {
    capability: { request: async () => ({ supported: true, version: 1 }) },
    evidence: { submit: () => new Promise(resolve => { release = resolve; }) },
  };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  const event = { targetId: 'mala', result: 'success', attempts: 1 };
  const pending = evidence.record(event);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(evidence.wasRecorded(event), false);
  assert.equal(await evidence.record(event), false);
  release({ accepted: true });
  assert.equal(await pending, true);
  assert.equal(evidence.wasRecorded(event), true);
  assert.equal(await evidence.record(event), false);
});

test('a replay is recorded separately from a retry or a visual hint', async () => {
  const { calls, evidence } = fixture('listen');
  const event = { targetId: 'ma', result: 'success', playback: { status: 'played', clipId: 'syllable-ma' } };
  assert.equal(await evidence.record({ ...event, audioReplayed: 'true' }), false);
  assert.equal(await evidence.record({ ...event, audioReplayed: true }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].metadata.audioReplayed, true);
  assert.equal(calls[0].metadata.visualCueShown, false);
  assert.equal(calls[0].attempts, 1);
  assert.equal(calls[0].independent, false);
});
