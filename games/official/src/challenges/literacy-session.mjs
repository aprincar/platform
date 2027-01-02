import { createWordChallenge, evaluateWordChallenge, evaluateAuditoryChoice } from './literacy.mjs';

export function createWordSession(word, distractors, random = Math.random) {
  const challenge = createWordChallenge(word, distractors, random);
  let selected = [];
  let attempts = 0;
  let complete = false;
  let lastSubmission = null;
  const labels = new Map(challenge.pieces.map(piece => [piece.id, piece.label]));
  const signature = () => JSON.stringify(selected.map(id => labels.get(id)));
  const canSubmit = () => !complete && selected.length === challenge.expectedLabels.length && signature() !== lastSubmission;
  return {
    challenge,
    get state() { return { selected: [...selected], attempts, complete, canSubmit: canSubmit() }; },
    select(id) {
      if (complete || selected.length >= challenge.expectedLabels.length ||
          selected.includes(id) || !challenge.pieces.some(piece => piece.id === id)) return false;
      selected.push(id);
      return true;
    },
    undo() {
      if (!complete) selected.pop();
    },
    reset() {
      if (!complete) selected = [];
    },
    submit() {
      if (!canSubmit()) return 'unassessed';
      lastSubmission = signature();
      attempts++;
      complete = evaluateWordChallenge(challenge, selected);
      return complete ? 'success' : 'failure';
    },
  };
}

export function createListeningSession(challenge, player) {
  let generation = 0;
  let lastHeardAttempt = -1;
  let audioReplayed = false;
  let ready = false;
  let pending = false;
  let complete = false;
  let attempts = 0;
  return {
    get state() { return { ready, pending, complete, attempts, audioReplayed }; },
    cancel() {
      generation++;
      ready = false;
      pending = false;
      player.stop();
    },
    async listen() {
      if (complete) return { status: 'unassessed' };
      const current = ++generation;
      ready = false;
      pending = true;
      let result;
      try {
        result = await player.play(challenge.audioId);
      } catch {
        result = { status: 'unavailable', clipId: challenge.audioId };
      }
      if (generation !== current) return { status: 'cancelled', clipId: challenge.audioId };
      pending = false;
      if (!result || typeof result.status !== 'string') {
        result = { status: 'unavailable', clipId: challenge.audioId };
      }
      ready = result.status === 'played' && result.clipId === challenge.audioId;
      if (ready) {
        // The required playback after a wrong answer starts a new attempt.
        audioReplayed = lastHeardAttempt === attempts;
        lastHeardAttempt = attempts;
      }
      return result;
    },
    choose(id) {
      if (!ready || pending || complete) return 'unassessed';
      const result = evaluateAuditoryChoice(challenge, id, { status: 'played', clipId: challenge.audioId }).status;
      if (result === 'unassessed') return result;
      attempts++;
      ready = false;
      complete = result === 'success';
      return result;
    },
  };
}
