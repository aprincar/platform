const COLOR_POOL = ['violet','coral','sun','leaf','sky'];
const COLOR_LABELS = {violet:'Roxo',coral:'Vermelho',sun:'Amarelo',leaf:'Verde',sky:'Azul'};
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const MEMORY_POOLS = [
  ['🦕','🐼','🦊','🐯','🐸','🐙','🐶','🐱','🦁','🐵'],
  ['🍎','🍐','🍓','🍊','🍌','🥝','🍉','🍒','🥕','🌽'],
  ['⭐','🌙','☀️','☁️','🌈','⚽','🚗','🚀','🎈','🎵'],
];

export function createSeededRandom(seed = 1) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function int(rng, min, max) { return min + Math.floor(rng() * (max - min + 1)); }
function pick(rng, list) { return list[Math.floor(rng() * list.length)]; }
function shuffle(rng, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function uniqueDistractors(rng, answer, min, max, count) {
  const set = new Set();
  while (set.size < count) {
    const v = int(rng, min, max);
    if (v !== answer) set.add(v);
  }
  return [...set];
}

export function validateChoiceChallenge(challenge) {
  const errors = [];
  if (!Array.isArray(challenge.options) || challenge.options.length < 2) errors.push('options');
  if (challenge.options?.filter((v) => v === challenge.answer).length !== 1) errors.push('answer-count');
  if (new Set(challenge.options ?? []).size !== (challenge.options ?? []).length) errors.push('duplicate-options');
  return { valid: errors.length === 0, errors };
}

export function generateCountingChallenge({ rng = Math.random, seed = Date.now(), level = 1, theme = 'animals' } = {}) {
  // Introduce small collections first; alternatives use the same numeral range.
  const max = level <= 2 ? 3 : level <= 4 ? 5 : level <= 6 ? 7 : 10;
  const min = level > 8 ? 2 : 1;
  const answer = int(rng, min, max);
  const options = shuffle(rng, [answer, ...uniqueDistractors(rng, answer, 1, max, level < 5 ? 2 : 3)]);
  return {
    type: 'counting', seed, level, theme, answer, options,
    items: Array.from({ length: answer }, (_, i) => ({ id: `item-${i + 1}` })),
    difficulty: Math.min(1, 0.18 + level * 0.04),
  };
}

// Alternate counting practice with comparison of actual collections. The
// introductory comparison sequence guarantees both relations and equality;
// later rounds mix them. Size and spacing vary independently of cardinality.
export function generateAnimalChallenge({rng = Math.random, seed = Date.now(), level = 1} = {}) {
  if (level <= 6 || (level - 6) % 4 === 0) {
    return generateCountingChallenge({rng, seed, level, theme: 'animals'});
  }
  const relation = level === 7 ? 'more' : level === 8 ? 'less' : pick(rng, ['more', 'less']);
  const equal = level === 9 || (level > 9 && rng() < 0.33);
  const count = int(rng, 1, 5);
  const other = equal ? count : pick(rng, [1, 2, 3, 4, 5].filter(n => n !== count));
  const counts = shuffle(rng, [count, other]);
  const scales = shuffle(rng, [0.72, 1]);
  const spreads = shuffle(rng, [0.82, 1]);
  const groups = counts.map((count, i) => ({count, scale: scales[i], spread: spreads[i]}));
  const [left, right] = groups;
  const answer = left.count === right.count ? 'equal' :
    (relation === 'more' ? left.count > right.count : left.count < right.count) ? 'left' : 'right';
  return {type: 'comparison', theme: 'animals', seed, level, relation, groups,
    answer, options: ['left', 'right', 'equal'], difficulty: Math.min(0.8, 0.35 + level * 0.025)};
}

export function animalSkillFor(challenge) {
  if (challenge.type === 'counting') return 'math.counting.1-10';
  if (challenge.type === 'comparison') return 'math.compare.quantities';
  throw new Error('Unknown animal challenge');
}

// Concrete transformations of a collection, introduced after counting practice.
export function generateBasketChallenge({ rng = Math.random, seed = Date.now(), level = 1 } = {}) {
  if (level <= 4) {
    const collection = generateCountingChallenge({ rng, seed, level, theme: 'fruit' });
    return { ...collection, operation: 'collect', startCount: 0, change: collection.answer };
  }
  const operation = level < 7 || level % 2 === 0 ? 'add' : 'subtract';
  const max = level <= 8 ? 7 : 10;
  const change = int(rng, 1, Math.min(3, max - 1));
  const startCount = operation === 'add' ? int(rng, 1, max - change) : int(rng, change + 1, max);
  const answer = operation === 'add' ? startCount + change : startCount - change;
  return {
    type: 'collection-change', seed, level, theme: 'fruit', operation, startCount, change, answer,
    difficulty: Math.min(1, 0.35 + level * 0.035),
  };
}

export function basketSkillFor(challenge) {
  if (challenge.operation === 'collect') return 'math.counting.1-10';
  if (challenge.operation === 'add') return 'math.addition.concrete';
  if (challenge.operation === 'subtract') return 'math.subtraction.concrete';
  throw new Error('Unknown collection operation');
}

// Vary the palette independently of the solid's identity; a child must
// recognize the geometry rather than associate a permanent color with it.
export function spatialColorFor(shape, level) {
  const index = ['cube', 'sphere', 'cone', 'cylinder'].indexOf(shape);
  if (index < 0 || !Number.isInteger(level) || level < 1) throw new Error('Invalid spatial challenge');
  return [0x6f5bd7, 0x62a6d8, 0xf07867, 0x65a67a][(index + level - 1) % 4];
}

export function generateColorChallenge({ rng = Math.random, seed = Date.now(), level = 1, criterion = 'color' } = {}) {
  const matchingShapes = criterion === 'shape';
  const labels = matchingShapes
    ? { circle: 'círculo', triangle: 'triângulo', square: 'quadrado', diamond: 'losango', star: 'estrela' }
    : COLOR_LABELS;
  const pool = matchingShapes ? Object.keys(labels) : COLOR_POOL;
  const answer = pick(rng, pool);
  const count = level < 5 ? 3 : 4;
  const distractors = shuffle(rng, pool.filter((x) => x !== answer)).slice(0, count - 1);
  const options = shuffle(rng, [answer, ...distractors]);
  return {
    type: 'color', seed, level, answer, criterion, options,
    label: labels[answer],
    optionLabels: options.map(value => labels[value]),
    item: matchingShapes ? answer : pick(rng, ['car', 'leaf', 'duck', 'grape', 'boat']),
    difficulty: Math.min(1, 0.2 + level * 0.045),
  };
}

export function generatePatternChallenge({ rng = Math.random, seed = Date.now(), level = 1 } = {}) {
  const tokens = shuffle(rng, ['●','▲','■','◆','★']);
  // Only AB and ABC are currently represented by the declared skills.
  const patternLength = level < 5 ? 2 : 3;
  const motif = tokens.slice(0, patternLength);
  const visible = Math.min(8, Math.max(patternLength * 2, 5 + Math.floor(level / 3)));
  // Keep the opening repetition visible. Alternate an internal gap with a
  // final gap, varying the internal position while keeping the task solvable.
  const missingIndex = level % 2 === 0 ? int(rng, patternLength, visible - 1) : visible;
  const answer = motif[missingIndex % motif.length];
  const sequence = Array.from({ length: visible + 1 }, (_, i) => motif[i % motif.length]);
  sequence.splice(missingIndex, 1);
  const optionCount = Math.min(4, Math.max(2, patternLength));
  const distractors = tokens.filter((x) => x !== answer).slice(0, optionCount - 1);
  return {
    type: 'pattern', seed, level, motif, sequence, missingIndex, answer,
    options: shuffle(rng, [answer, ...distractors]),
    difficulty: Math.min(1, 0.2 + level * 0.04),
  };
}

export function patternSkillFor(challenge) {
  if (challenge.motif.length === 2) return 'logic.patterns.ab';
  if (challenge.motif.length === 3) return 'logic.patterns.abc';
  throw new Error('Pattern has no declared pedagogical skill');
}

export function generateLetterChallenge({ rng = Math.random, seed = Date.now(), level = 1 } = {}) {
  const pool = level <= 2 ? ['A', 'E', 'I', 'O', 'U'] : level <= 4 ? ['A', 'E', 'I', 'O', 'U', 'M', 'P', 'L', 'T', 'S'] : LETTERS;
  const answer = pick(rng, pool);
  const optionCount = level <= 2 ? 3 : level < 6 ? 4 : 6;
  const includeSymbol = level >= 5;
  const distractors = shuffle(rng, pool.filter((x) => x !== answer)).slice(0, optionCount - (includeSymbol ? 2 : 1));
  if (includeSymbol) distractors.push(pick(rng, ['▲', '■', '★', '◆']));
  return {
    type: 'letter', seed, level, answer,
    typeface: level >= 3 && rng() < 0.5 ? 'serif' : 'sans',
    options: shuffle(rng, [answer, ...distractors]),
    difficulty: Math.min(1, 0.18 + level * 0.04),
  };
}

export function generateMemoryChallenge({ rng = Math.random, seed = Date.now(), level = 1, theme = 'animals' } = {}) {
  const pairs = Math.min(10, Math.max(2, 2 + Math.floor((level - 1) / 3)));
  const pool = theme === 'animals' ? MEMORY_POOLS[0] : pick(rng, MEMORY_POOLS);
  const values = shuffle(rng, pool).slice(0, pairs);
  const cards = shuffle(rng, values.flatMap((value, pairIndex) => [
    { id: `${pairIndex}-a`, pairId: String(pairIndex), value },
    { id: `${pairIndex}-b`, pairId: String(pairIndex), value },
  ]));
  return {
    type: 'memory', seed, level, pairs, cards,
    previewMs: Math.max(500, 1800 - level * 55),
    difficulty: Math.min(1, 0.18 + level * 0.035),
  };
}
