import test from 'node:test';
import assert from 'node:assert/strict';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { createLiteracyEvidence, literacySkills } from '../src/challenges/literacy-evidence.mjs';

function fixture(mode, enabled = true) {
  const calls = [];
  const catalog = structuredClone(literacyDraft);
  catalog.clips['syllable-ma'].status = 'approved';
  const host = { state: 'started', start: async () => true };
  const sdk = { evidence: { submit: async payload => { calls.push(payload); return { accepted: true }; } } };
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
  const sdk = { evidence: { submit: payload => { calls.push(payload); return new Promise(resolve => { release = resolve; }); } } };
  const host = { state: 'started', start: async () => true };
  const evidence = createLiteracyEvidence(sdk, { enabled: true, mode: 'word', host, catalog });
  const failure = evidence.record({ targetId: 'mala', result: 'failure', attempts: 1 });
  await Promise.resolve();
  release({ accepted: true });
  assert.equal(await failure, true);
  const success = evidence.record({ targetId: 'mala', result: 'success', attempts: 2 });
  assert.equal(await evidence.record({ targetId: 'mala', result: 'success', attempts: 2 }), false);
  await Promise.resolve();
  release({ accepted: true });
  assert.equal(await success, true);
  assert.deepEqual(calls.map(item => item.result), ['failure', 'success']);
  assert.equal(calls[1].assistance, 'guided');
});
