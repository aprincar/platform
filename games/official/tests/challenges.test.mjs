import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeededRandom,
  generateCountingChallenge,
  generateColorChallenge,
  generatePatternChallenge,
  generateLetterChallenge,
  generateMemoryChallenge,
  patternSkillFor,
  validateChoiceChallenge,
} from '../src/challenges/index.mjs';

function fuzz(count, factory, assertion) {
  for (let seed = 1; seed <= count; seed++) assertion(factory(createSeededRandom(seed), seed), seed);
}

test('counting challenges always contain the target exactly once', () => {
  fuzz(10_000, (rng, seed) => generateCountingChallenge({ rng, seed, level: 1 + (seed % 20) }), (c) => {
    assert.equal(validateChoiceChallenge(c).valid, true);
    assert.equal(c.options.filter((x) => x === c.answer).length, 1);
    assert.equal(c.items.length, c.answer);
  });
});

test('color challenges always contain one correct color', () => {
  fuzz(2_000, (rng, seed) => generateColorChallenge({ rng, seed, level: 1 + (seed % 12) }), (c) => {
    assert.equal(validateChoiceChallenge(c).valid, true);
    assert.equal(c.options.filter((x) => x === c.answer).length, 1);
  });
});

test('pattern challenges are solvable and answer appears once', () => {
  fuzz(5_000, (rng, seed) => generatePatternChallenge({ rng, seed, level: 1 + (seed % 18) }), (c) => {
    assert.equal(validateChoiceChallenge(c).valid, true);
    assert.equal(c.options.filter((x) => x === c.answer).length, 1);
    assert.ok(c.sequence.length >= 4);
  });
});

test('letter challenges contain target exactly once', () => {
  fuzz(2_000, (rng, seed) => generateLetterChallenge({ rng, seed, level: 1 + (seed % 15) }), (c) => {
    assert.equal(validateChoiceChallenge(c).valid, true);
    assert.equal(c.options.filter((x) => x === c.answer).length, 1);
  });
});

test('memory challenges contain every value exactly twice', () => {
  fuzz(1_000, (rng, seed) => generateMemoryChallenge({ rng, seed, level: 1 + (seed % 20) }), (c) => {
    const counts = new Map();
    for (const card of c.cards) counts.set(card.value, (counts.get(card.value) ?? 0) + 1);
    assert.equal(c.cards.length, c.pairs * 2);
    for (const n of counts.values()) assert.equal(n, 2);
  });
});

test('beginner counting stays within the quantities being introduced', () => {
  for (const level of [1, 2]) {
    fuzz(500, (rng, seed) => generateCountingChallenge({ rng, seed, level }), (c) => {
      assert.ok(c.answer >= 1 && c.answer <= 3);
      assert.ok(c.options.every((value) => value >= 1 && value <= 3));
    });
  }
  for (const level of [3, 4]) {
    fuzz(100, (rng, seed) => generateCountingChallenge({ rng, seed, level }), (c) => {
      assert.ok(c.answer <= 5);
      assert.ok(c.options.every((value) => value <= 5));
    });
  }
});

test('letter recognition starts with a limited set and expands gradually', () => {
  fuzz(500, (rng, seed) => generateLetterChallenge({ rng, seed, level: 1 }), (c) => {
    assert.ok(c.options.every((value) => 'AEIOU'.includes(value)));
    assert.equal(c.options.length, 3);
  });
});

test('pattern progression never claims an undeclared four-element skill', () => {
  for (const level of [1, 4, 5, 7, 14, 25]) {
    fuzz(30, (rng, seed) => generatePatternChallenge({ rng, seed, level }), (c) => {
      assert.equal(c.motif.length, level < 5 ? 2 : 3);
      assert.ok(c.sequence.length <= 8);
      assert.equal(patternSkillFor(c), level < 5 ? 'logic.patterns.ab' : 'logic.patterns.abc');
    });
  }
});

test('basket introduces concrete addition and subtraction only after basic collections', async () => {
  const { generateBasketChallenge, basketSkillFor } = await import('../src/challenges/index.mjs');
  for (const level of [1, 3, 4, 5, 6, 7, 8, 20]) {
    fuzz(100, (rng, seed) => generateBasketChallenge({ rng, seed, level }), (c) => {
      assert.ok(c.answer >= 1 && c.answer <= 10);
      assert.ok(c.startCount >= 0 && c.startCount <= 10);
      if (level <= 4) {
        assert.equal(c.operation, 'collect');
        assert.equal(c.startCount, 0);
        assert.equal(c.answer, c.change);
        assert.equal(basketSkillFor(c), 'math.counting.1-10');
      } else if (level < 7 || level % 2 === 0) {
        assert.equal(c.operation, 'add');
        assert.ok(c.startCount > 0 && c.change > 0);
        assert.equal(c.answer, c.startCount + c.change);
        assert.equal(basketSkillFor(c), 'math.addition.concrete');
      } else {
        assert.equal(c.operation, 'subtract');
        assert.ok(c.change > 0 && c.change < c.startCount);
        assert.equal(c.answer, c.startCount - c.change);
        assert.equal(basketSkillFor(c), 'math.subtraction.concrete');
      }
    });
  }
});

test('solid recognition cannot be solved by a constant color for each shape', async () => {
  const { spatialColorFor } = await import('../src/challenges/index.mjs');
  const shapes = ['cube', 'sphere', 'cone', 'cylinder'];
  for (const level of [1, 2, 3, 4, 5, 20]) {
    assert.equal(new Set(shapes.map(shape => spatialColorFor(shape, level))).size, 4);
    for (const shape of shapes) assert.notEqual(spatialColorFor(shape, level), spatialColorFor(shape, level + 1));
  }
});

test('animal rounds preserve counting and introduce comparison with no size shortcut', async () => {
  const { generateAnimalChallenge, animalSkillFor } = await import('../src/challenges/index.mjs');
  for (let level = 1; level <= 60; level++) {
    const seen = new Set();
    const sizeRelationships = new Set();
    fuzz(150, (rng, seed) => generateAnimalChallenge({ rng, seed, level }), (c) => {
      assert.ok(validateChoiceChallenge(c).valid);
      if (level <= 6 || (level - 6) % 4 === 0) {
        assert.equal(c.type, 'counting');
        assert.equal(animalSkillFor(c), 'math.counting.1-10');
        assert.equal(c.items.length, c.answer);
      } else {
        assert.equal(c.type, 'comparison');
        assert.equal(animalSkillFor(c), 'math.compare.quantities');
        const [left, right] = c.groups;
        assert.ok(left.count >= 1 && left.count <= 5 && right.count >= 1 && right.count <= 5);
        assert.notEqual(left.scale, right.scale);
        assert.notEqual(left.spread, right.spread);
        const expected = left.count === right.count ? 'equal' : (c.relation === 'more' ? left.count > right.count : left.count < right.count) ? 'left' : 'right';
        assert.equal(c.answer, expected);
        assert.deepEqual(c.options, ['left', 'right', 'equal']);
        seen.add(c.answer);
        if (left.count !== right.count) {
          sizeRelationships.add((left.count < right.count) === (left.scale > right.scale));
        }
      }
    });
    if (level === 7 || level === 8) {
      assert.deepEqual([...seen].sort(), ['left', 'right']);
      assert.equal(sizeRelationships.size, 2);
    }
    if (level === 9) assert.deepEqual([...seen], ['equal']);
  }
});

test('memory starts with two pairs and reaches ten without duplicate cards', () => {
  const first = generateMemoryChallenge({ rng: createSeededRandom(1), seed: 1, level: 1 });
  const high = generateMemoryChallenge({ rng: createSeededRandom(2), seed: 2, level: 25 });
  assert.equal(first.pairs, 2);
  assert.equal(first.cards.length, 4);
  assert.equal(high.pairs, 10);
  assert.equal(high.cards.length, 20);
  for (let expected = 2; expected <= 10; expected++) {
    const level = 1 + 3 * (expected - 2);
    const board = generateMemoryChallenge({ rng: createSeededRandom(level), seed: level, level });
    const counts = new Map();
    for (const card of board.cards) counts.set(card.pairId, (counts.get(card.pairId) ?? 0) + 1);
    assert.equal(board.pairs, expected);
    assert.equal(counts.size, expected);
    for (const count of counts.values()) assert.equal(count, 2);
  }
  assert.equal(generateMemoryChallenge({ rng: createSeededRandom(100), seed: 100, level: 100 }).pairs, 10);
});

test('pattern challenges alternate final and internal gaps without losing the repeating rule', () => {
  const positions = new Set();
  const internalPositions = new Set();
  for (let level = 1; level <= 18; level++) {
    fuzz(100, (rng, seed) => generatePatternChallenge({ rng, seed, level }), (c) => {
      assert.ok(Number.isInteger(c.missingIndex));
      assert.ok(c.missingIndex >= c.motif.length && c.missingIndex <= c.sequence.length);
      const full = [...c.sequence];
      full.splice(c.missingIndex, 0, c.answer);
      full.forEach((token, index) => assert.equal(token, c.motif[index % c.motif.length]));
      positions.add(c.missingIndex === c.sequence.length ? 'final' : 'internal');
      if (c.missingIndex < c.sequence.length) internalPositions.add(c.missingIndex);
    });
  }
  assert.deepEqual([...positions].sort(), ['final', 'internal']);
  assert.ok(internalPositions.size >= 2);
});

test('letter rounds vary script and position without making a symbol the target', () => {
  const positions = new Map();
  for (let seed = 1; seed <= 12000; seed++) {
    const level = 6 + seed % 9;
    const c = generateLetterChallenge({ rng: createSeededRandom(seed), seed, level });
    assert.match(c.answer, /^[A-Z]$/);
    assert.equal(c.options.filter(item => ['▲', '■', '★', '◆'].includes(item)).length, 1);
    assert.equal(new Set(c.options).size, 6);
    assert.ok(['sans', 'serif'].includes(c.typeface));
    const key = c.answer + c.typeface;
    if (!positions.has(key)) positions.set(key, new Set());
    positions.get(key).add(c.options.indexOf(c.answer));
  }
  assert.equal(positions.size, 52);
  for (const slots of positions.values()) assert.equal(slots.size, 6);
});

test('color matching varies the object independently of its color and supports shape matching', () => {
  const examples = new Map();
  const positions = new Map();
  for (let seed = 1; seed <= 6000; seed++) {
    const level = 1 + seed % 12;
    const c = generateColorChallenge({ rng: createSeededRandom(seed), seed, level });
    assert.ok(['car', 'boat', 'duck', 'grape', 'leaf'].includes(c.item));
    const symbols = generateColorChallenge({ rng: createSeededRandom(seed), seed, level, criterion: 'shape' });
    assert.equal(symbols.criterion, 'shape');
    assert.equal(c.criterion, 'color');
    assert.ok(symbols.options.every(s => ['circle', 'triangle', 'square', 'diamond', 'star'].includes(s)));
    assert.equal(symbols.options.length, level < 5 ? 3 : 4);
    assert.equal(new Set(symbols.options).size, symbols.options.length);
    assert.ok(symbols.options.includes(symbols.answer));
    for (const round of [c, symbols]) {
      const key = round.answer;
      if (!positions.has(key)) positions.set(key, new Set());
      positions.get(key).add(round.options.indexOf(key));
    }
    if (!examples.has(c.answer)) examples.set(c.answer, new Set());
    examples.get(c.answer).add(c.item);
  }
  assert.equal(examples.size, 5);
  assert.equal(positions.size, 10);
  for (const variants of examples.values()) assert.equal(variants.size, 5);
  for (const slots of positions.values()) assert.equal(slots.size, 4);
});
