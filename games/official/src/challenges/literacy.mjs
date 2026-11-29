// Draft pt-BR content: not distributed until pedagogical and audio review.
// Keep the word's spelling separate from its syllable occurrences.
export const literacyDraft = {
  version: 1,
  locale: 'pt-BR',
  status: 'draft',
  letters: [{ id: 'letter-m', label: 'M', audioId: 'letter-name-m' }],
  syllables: ['MA', 'ME', 'MI', 'MO', 'MU'].map((label) => ({
    id: label.toLowerCase(),
    label,
    audioId: 'syllable-' + label.toLowerCase(),
  })),
  words: [
    { id: 'mala', label: 'MALA', syllables: ['MA', 'LA'] },
    { id: 'mola', label: 'MOLA', syllables: ['MO', 'LA'] },
    { id: 'mimo', label: 'MIMO', syllables: ['MI', 'MO'] },
    { id: 'mamute', label: 'MAMUTE', syllables: ['MA', 'MU', 'TE'] },
  ],
};

export function validateWord(word) {
  return (
    typeof word?.id === 'string' &&
    /^[a-z0-9-]+$/.test(word.id) &&
    typeof word.label === 'string' &&
    Array.isArray(word.syllables) &&
    word.syllables.length >= 2 &&
    word.syllables.every((part) => typeof part === 'string' && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]+$/u.test(part)) &&
    word.syllables.join('') === word.label
  );
}

// RNG is injected so replays and tests can reproduce a challenge.
export function createWordChallenge(word, distractors, random) {
  if (!validateWord(word)) throw new Error('Invalid word content');
  if (!Array.isArray(distractors) || distractors.some((part) => typeof part !== 'string' || !part)) {
    throw new Error('Invalid distractors');
  }
  const expected = word.syllables.map((label, index) => ({ id: 'piece-' + index, label }));
  const pieces = [
    ...expected,
    ...distractors.map((label, index) => ({ id: 'extra-' + index, label })),
  ];
  for (let index = pieces.length - 1; index > 0; index--) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('Invalid random value');
    const swap = Math.floor(value * (index + 1));
    [pieces[index], pieces[swap]] = [pieces[swap], pieces[index]];
  }
  return { wordId: word.id, expectedLabels: [...word.syllables], pieces };
}

export function evaluateWordChallenge(challenge, selectedIds) {
  if (!Array.isArray(selectedIds) || selectedIds.length !== challenge.expectedLabels.length) return false;
  if (new Set(selectedIds).size !== selectedIds.length) return false;
  const labels = new Map(challenge.pieces.map((piece) => [piece.id, piece.label]));
  return selectedIds.every((id, index) => labels.get(id) === challenge.expectedLabels[index]);
}

// The caller must pass a confirmed, completed playback result for this target.
// A muted or unavailable clip never becomes an auditory assessment.
export function evaluateAuditoryChoice(challenge, selectedId, playback) {
  if (playback?.status !== 'played' || playback.clipId !== challenge.audioId) {
    return { status: 'unassessed' };
  }
  const options = challenge.options;
  if (
    !Array.isArray(options) ||
    options.length < 2 ||
    new Set(options).size !== options.length ||
    !options.includes(challenge.answerId) ||
    !options.includes(selectedId)
  ) {
    return { status: 'unassessed' };
  }
  return { status: selectedId === challenge.answerId ? 'success' : 'failure' };
}
