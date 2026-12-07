import test from 'node:test';
import assert from 'node:assert/strict';
import { createWordChallenge, evaluateAuditoryChoice, evaluateWordChallenge, literacyDraft, validateWord } from '../src/challenges/literacy.mjs';
import { createPedagogicalAudio } from '../src/common/pedagogical-audio.mjs';

test('draft words reconstruct their spelling and remain unpublished', () => {
  assert.equal(literacyDraft.status, 'draft');
  for (const word of literacyDraft.words) assert.ok(validateWord(word));
  assert.equal(validateWord({ id: 'mala', label: 'MALA', syllables: ['MO', 'LA'] }), false);
});

test('word builder requires exact sequence, supports repeated syllables and rejects duplicate IDs', () => {
  const word = { id: 'papa', label: 'PAPA', syllables: ['PA', 'PA'] };
  const challenge = createWordChallenge(word, ['MA'], () => 0.4);
  assert.equal(evaluateWordChallenge(challenge, ['piece-0', 'piece-1']), true);
  assert.equal(evaluateWordChallenge(challenge, ['piece-1', 'piece-0']), true);
  assert.equal(evaluateWordChallenge(challenge, ['piece-0', 'piece-0']), false);
  assert.equal(evaluateWordChallenge(challenge, ['piece-0']), false);
  assert.equal(evaluateWordChallenge(challenge, ['extra-0', 'piece-1']), false);
  const distinct = createWordChallenge(literacyDraft.words[0], [], () => 0.5);
  assert.equal(evaluateWordChallenge(distinct, ['piece-1', 'piece-0']), false);
});

test('auditory evaluation requires playback of the actual target and valid options', () => {
  const challenge = { audioId: 'syllable-ma', options: ['ma', 'mi'], answerId: 'ma' };
  assert.deepEqual(evaluateAuditoryChoice(challenge, 'ma', { status: 'muted' }), { status: 'unassessed' });
  assert.deepEqual(evaluateAuditoryChoice(challenge, 'ma', { status: 'played', clipId: 'syllable-mi' }), { status: 'unassessed' });
  const playback = { status: 'played', clipId: 'syllable-ma' };
  assert.deepEqual(evaluateAuditoryChoice(challenge, 'ma', playback), { status: 'success' });
  assert.deepEqual(evaluateAuditoryChoice(challenge, 'mi', playback), { status: 'failure' });
  assert.deepEqual(evaluateAuditoryChoice(challenge, 'invalid', playback), { status: 'unassessed' });
});

test('audio only plays approved local clips and cancels playback on mute', async () => {
  class FakeAudio extends EventTarget {
    play() { return Promise.resolve(); }
    pause() {}
  }
  const audio = new FakeAudio();
  const clips = {
    ma: { status: 'approved', locale: 'pt-BR', license: 'test', reviewedBy: 'fixture-reviewer', recordedBy: 'fixture-author', sha256: 'a'.repeat(64), source: 'data:audio/wav;base64,AAAA' },
    remote: { status: 'approved', locale: 'pt-BR', license: 'test', source: 'https://example.com/ma.wav' },
    draft: { status: 'draft', locale: 'pt-BR', license: 'test', source: 'data:audio/wav;base64,AAAA' },
  };
  clips.unreviewed = { ...clips.ma, reviewedBy: undefined };
  const player = createPedagogicalAudio(clips, () => audio);
  assert.equal((await player.play('unreviewed')).status, 'unavailable');
  assert.equal((await player.play('remote')).status, 'unavailable');
  assert.equal((await player.play('draft')).status, 'unavailable');
  assert.equal((await player.play('missing')).status, 'unavailable');
  const pending = player.play('ma');
  player.setMuted(true);
  assert.equal((await pending).status, 'cancelled');
  assert.equal((await player.play('ma')).status, 'muted');
  player.setMuted(false);
  const next = player.play('ma');
  audio.dispatchEvent(new Event('ended'));
  assert.deepEqual(await next, { status: 'played', clipId: 'ma' });
});


test('audio abort and playback timeout never report a completed clip', async () => {
  class FakeAudio extends EventTarget {
    play() { return new Promise(() => {}); }
    pause() {}
  }
  const audio = new FakeAudio();
  const clips = {
    ma: { status: 'approved', locale: 'pt-BR', license: 'test', reviewedBy: 'fixture-reviewer',
      recordedBy: 'fixture-author', sha256: 'a'.repeat(64), source: 'data:audio/wav;base64,AAAA' },
  };
  const player = createPedagogicalAudio(clips, () => audio, 20);
  const aborted = player.play('ma');
  audio.dispatchEvent(new Event('abort'));
  assert.deepEqual(await aborted, { status: 'unavailable', clipId: 'ma' });
  assert.deepEqual(await player.play('ma'), { status: 'unavailable', clipId: 'ma' });
  const playing = player.play('ma');
  player.stop();
  assert.deepEqual(await playing, { status: 'cancelled', clipId: 'ma' });
});
