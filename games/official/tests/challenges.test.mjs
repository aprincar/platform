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
