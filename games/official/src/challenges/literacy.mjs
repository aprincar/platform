// Draft pt-BR content. No item or recording is certified until human review.
const families = ['M', 'P', 'L', 'T', 'B', 'V'];
const vowels = ['A', 'E', 'I', 'O', 'U'];
const contextWords = { M: 'MALA', P: 'PIPA', L: 'LATA', T: 'TATU', B: 'BOLA', V: 'VELA' };

const letters = families.map(label => ({
  id: 'letter-' + label.toLowerCase(), family: label, label,
  audioId: 'letter-name-' + label.toLowerCase(), kind: 'letter-name',
}));
const phonemes = families.map(label => ({
  id: 'phoneme-' + label.toLowerCase() + '-initial',
  family: label, label: '/' + label.toLowerCase() + '/',
  context: contextWords[label],
  audioId: 'phoneme-' + label.toLowerCase() + '-initial', kind: 'phoneme-in-context',
}));
const syllables = families.flatMap(family => vowels.map(vowel => {
  const label = family + vowel;
  return { id: label.toLowerCase(), family, label, audioId: 'syllable-' + label.toLowerCase(), kind: 'syllable' };
}));
const words = [
  ['mala', 'MA', 'LA'], ['mola', 'MO', 'LA'], ['mimo', 'MI', 'MO'],
  ['mamute', 'MA', 'MU', 'TE'], ['pipa', 'PI', 'PA'], ['pato', 'PA', 'TO'],
  ['pote', 'PO', 'TE'], ['lata', 'LA', 'TA'], ['lupa', 'LU', 'PA'],
  ['lima', 'LI', 'MA'], ['tatu', 'TA', 'TU'], ['teto', 'TE', 'TO'],
  ['bola', 'BO', 'LA'], ['bolo', 'BO', 'LO'], ['bala', 'BA', 'LA'],
  ['bule', 'BU', 'LE'], ['vela', 'VE', 'LA'], ['vila', 'VI', 'LA'],
].map(([id, ...parts]) => ({
  id, family: parts[0][0], label: parts.join(''), syllables: parts,
  audioId: 'word-' + id, kind: 'word', imageStatus: 'pending',
}));
const clips = Object.fromEntries([...letters, ...phonemes, ...syllables, ...words].map(item => [
  item.audioId, { locale: 'pt-BR', kind: item.kind, status: 'draft' },
]));
export const literacyDraft = {
  version: 1, locale: 'pt-BR', status: 'draft',
  ageGuidance: { min: 5, max: 8 }, families, letters, phonemes, syllables, words, clips,
};

// Validation separates structural integrity from pedagogical approval.
export function validateLiteracyCatalog(catalog, { requireApproved = false } = {}) {
  const errors = [];
  if (catalog?.version !== 1 || catalog.locale !== 'pt-BR') return ['Unsupported catalog'];
  const groups = ['letters', 'phonemes', 'syllables', 'words'];
  if (groups.some(key => !Array.isArray(catalog[key])) ||
      !Array.isArray(catalog.families) || !catalog.clips ||
      new Set(catalog.families).size !== catalog.families.length) return ['Malformed catalog'];
  const ids = new Set();
  const audioIds = new Set();
  const syllableLabels = new Set(catalog.syllables.map(item => item.label));
  if (syllableLabels.size !== catalog.syllables.length) errors.push('Duplicate syllable');
  for (const item of groups.flatMap(key => catalog[key])) {
    if (typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id)) {
      errors.push('Invalid or duplicate ID: ' + item.id);
    }
    ids.add(item.id);
    if (!catalog.families.includes(item.family)) errors.push('Unknown family: ' + item.id);
    const clip = Object.hasOwn(catalog.clips, item.audioId) ? catalog.clips[item.audioId] : undefined;
    if (!clip || clip.kind !== item.kind || clip.locale !== catalog.locale || audioIds.has(item.audioId)) {
      errors.push('Invalid audio reference: ' + item.id);
    }
    audioIds.add(item.audioId);
    if (requireApproved && (clip?.status !== 'approved' || !clip.reviewedBy ||
        !clip.license || typeof clip.source !== 'string' || !clip.source.startsWith('data:audio/'))) {
      errors.push('Audio approval missing: ' + item.id);
    }
  }
  for (const word of catalog.words) {
    if (!validateWord(word) || word.syllables.some(part => !syllableLabels.has(part))) {
      errors.push('Invalid word or syllable reference: ' + word.id);
    }
    if (requireApproved && (word.imageStatus !== 'approved' || !word.imageLicense || !word.imageReview)) {
      errors.push('Image approval missing: ' + word.id);
    }
  }
  for (const phoneme of catalog.phonemes) {
    if (!catalog.words.some(word => word.label === phoneme.context && word.family === phoneme.family)) {
      errors.push('Missing phoneme context: ' + phoneme.id);
    }
  }
  if (requireApproved && (catalog.status !== 'approved' || !catalog.reviewedBy)) errors.push('Catalog approval missing');
  return errors;
}

// Sample the whole family without replacement; the target is not predictable
// from the display order and remains stable during replay and retry.
export function createListeningOrder(items, random = Math.random) {
  if (!Array.isArray(items) || items.length < 2 ||
      items.some(item => typeof item?.id !== 'string') ||
      new Set(items.map(item => item.id)).size !== items.length) throw new Error('Invalid listening items');
  const ids = items.map(item => item.id);
  for (let index = ids.length - 1; index > 0; index--) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('Invalid random value');
    const swap = Math.floor(value * (index + 1));
    [ids[index], ids[swap]] = [ids[swap], ids[index]];
  }
  return ids;
}

export function createAuditoryChallenge(items, targetId, random = Math.random, optionCount = 3) {
  const target = items.find(item => item.id === targetId);
  if (!target || !Number.isInteger(optionCount) || optionCount < 2 ||
      new Set(items.map(item => item.id)).size !== items.length || items.length < optionCount) {
    throw new Error('Invalid auditory challenge');
  }
  const shuffle = values => {
    for (let index = values.length - 1; index > 0; index--) {
      const value = random();
      if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('Invalid random value');
      const swap = Math.floor(value * (index + 1));
      [values[index], values[swap]] = [values[swap], values[index]];
    }
    return values;
  };
  const distractors = shuffle(items.filter(item => item.id !== targetId)).slice(0, optionCount - 1);
  return { audioId: target.audioId, answerId: target.id, options: shuffle([target, ...distractors]).map(item => item.id) };
}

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
