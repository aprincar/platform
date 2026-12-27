import test from 'node:test';
import assert from 'node:assert/strict';
import { createWordSession, createListeningSession } from '../src/challenges/literacy-session.mjs';

test('word session is reversible and does not count incomplete attempts', () => {
  const session = createWordSession({ id: 'mala', label: 'MALA', syllables: ['MA', 'LA'] }, ['MO'], () => 0.4);
  assert.equal(session.submit(), 'unassessed');
  assert.equal(session.select('unknown'), false);
  assert.equal(session.select('piece-0'), true);
  assert.equal(session.select('piece-0'), false);
  assert.equal(session.submit(), 'unassessed');
  assert.equal(session.state.attempts, 0);
  session.undo();
  assert.equal(session.select('piece-1'), true);
  assert.equal(session.select('piece-0'), true);
  assert.equal(session.submit(), 'failure');
  assert.equal(session.state.attempts, 1);
  assert.equal(session.state.canSubmit, false);
  assert.equal(session.submit(), 'unassessed');
  session.undo();
  session.select('piece-0');
  assert.equal(session.submit(), 'unassessed');
  assert.equal(session.state.attempts, 1);
  session.reset();
  session.select('piece-0');
  session.select('piece-1');
  assert.equal(session.submit(), 'success');
  assert.equal(session.submit(), 'unassessed');
  assert.equal(session.state.attempts, 2);
  assert.equal(session.state.complete, true);
});

test('listening session requires fresh successful playback for every attempt', async () => {
  const challenge = { audioId: 'ma', options: ['ma', 'mi'], answerId: 'ma' };
  let result = { status: 'unavailable', clipId: 'ma' };
  const session = createListeningSession(challenge, { play: async () => result, stop() {} });
  assert.equal(session.choose('ma'), 'unassessed');
  await session.listen();
  assert.equal(session.choose('ma'), 'unassessed');
  result = { status: 'played', clipId: 'ma' };
  await session.listen();
  assert.equal(session.choose('mi'), 'failure');
  assert.equal(session.choose('ma'), 'unassessed');
  await session.listen();
  assert.equal(session.choose('ma'), 'success');
  assert.equal(session.choose('ma'), 'unassessed');
  assert.equal(session.state.attempts, 2);
});

test('cancelled or stale playback cannot reenable auditory assessment', async () => {
  let resolve;
  const session = createListeningSession({ audioId: 'ma', options: ['ma', 'mi'], answerId: 'ma' }, {
    play: () => new Promise(done => { resolve = done; }),
    stop() {},
  });
  const pending = session.listen();
  session.cancel();
  resolve({ status: 'played', clipId: 'ma' });
  assert.equal((await pending).status, 'cancelled');
  assert.equal(session.state.ready, false);
  assert.equal(session.choose('ma'), 'unassessed');
});

test('cancelling audio preserves assessed attempts and completed state', async () => {
  const challenge = { audioId: 'ma', options: ['ma', 'mi'], answerId: 'ma' };
  const session = createListeningSession(challenge, {
    play: async () => ({ status: 'played', clipId: 'ma' }), stop() {},
  });
  await session.listen();
  assert.equal(session.choose('mi'), 'failure');
  session.cancel();
  assert.equal(session.state.attempts, 1);
  assert.equal(session.choose('ma'), 'unassessed');
  await session.listen();
  assert.equal(session.choose('ma'), 'success');
  session.cancel();
  assert.equal(session.state.complete, true);
  assert.equal(session.state.attempts, 2);
  assert.equal((await session.listen()).status, 'unassessed');
});

test('an invalid player response cannot enable choices or leave playback pending', async () => {
  const session = createListeningSession({ audioId: 'ma', options: ['ma', 'mi'], answerId: 'ma' }, {
    play: async () => undefined, stop() {},
  });
  assert.equal((await session.listen()).status, 'unavailable');
  assert.equal(session.state.pending, false);
  assert.equal(session.choose('ma'), 'unassessed');
});

test('only completed repetitions of the current attempt count as a replay', async () => {
  const challenge = { audioId: 'ma', options: ['ma', 'mi'], answerId: 'ma' };
  let status = 'played';
  const session = createListeningSession(challenge, {
    play: async () => ({ status, clipId: 'ma' }), stop() {},
  });
  await session.listen();
  status = 'muted';
  await session.listen();
  assert.equal(session.state.audioReplayed, false);
  assert.equal(session.choose('ma'), 'unassessed');
  status = 'played';
  await session.listen();
  assert.equal(session.state.audioReplayed, true);
  assert.equal(session.choose('mi'), 'failure');
  assert.equal(session.state.audioReplayed, true);
  await session.listen();
  assert.equal(session.state.audioReplayed, false);
  assert.equal(session.choose('ma'), 'success');
  assert.equal(session.state.attempts, 2);
});
