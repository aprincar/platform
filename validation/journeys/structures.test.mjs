import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyPanel, verifyProgram, verifyFraction } from './structures.mjs';
const yes = { ok: true };
test('exact area and perimeter with both orientations and competing constructions', () => {
  for (const [index, [w, h]] of [
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
  ].entries()) {
    const area = w * h,
      p = 2 * (w + h);
    for (let x = 1; x <= 8; x++)
      for (let y = 1; y <= 8; y++) {
        const expected = (x === w && y === h) || (x === h && y === w);
        assert.equal(verifyPanel(index, x, y, String(area), String(p)).ok, expected);
      }
    assert.deepEqual(verifyPanel(index, w, h, String(area), String(p)), yes);
    for (const input of ['', null, area, '0x' + area.toString(16), '1e1', '5.99'])
      assert.equal(verifyPanel(index, w, h, input, String(p)).ok, false);
    assert.equal(verifyPanel(index, w, h, String(area), String(p + 1)).ok, false);
  }
});
test('a program must construct every row, not just finish in the right cell', () => {
  for (let i = 0; i < 4; i++) {
    const valid = Array(i + 2)
      .fill('row')
      .flatMap((op, j) => (j ? ['next', op] : [op]));
    assert.deepEqual(verifyProgram(i, valid), yes);
    for (let j = 0; j < valid.length; j++)
      assert.equal(
        verifyProgram(
          i,
          valid.filter((_, k) => j !== k),
        ).ok,
        false,
      );
    for (const trial of [[], [...valid, 'next'], ['next', ...valid], ['other'], [...valid, 'row'], null])
      assert.equal(verifyProgram(i, trial).ok, false);
  }
});
test('a decimal alone cannot stand in for a coherent fraction and its representation', () => {
  for (const [i, [n, d, v]] of [
    [1, 2, '0,5'],
    [3, 4, '0.75'],
    [3, 5, '0,60'],
    [5, 8, '0,625'],
  ].entries()) {
    assert.deepEqual(verifyFraction(i, String(n), String(d), v), yes);
    assert.deepEqual(verifyFraction(i, String(n * 2), String(d * 2), v), yes);
    for (const bad of ['', '0', '0.6px', '0,6251', '3/4', null, '0.5e0'])
      assert.equal(verifyFraction(i, String(n), String(d), bad).ok, false);
    for (const invalid of ['0', '', String(d + 1), 'Infinity', '9007199254740992'])
      assert.equal(verifyFraction(i, String(n), invalid, v).ok, false);
  }
});

test('positive integer spellings with leading zeroes preserve value and bounds', () => {
  assert.deepEqual(verifyPanel(0, 3, 2, '0006', '00010'), yes);
  assert.deepEqual(verifyFraction(0, '00001', '00002', '0,5'), yes);
  assert.equal(verifyPanel(0, 3, 2, '0007', '00010').ok, false);
  for (const bad of ['0', '0000', '-1', '+1', '1.0', '1e0', '0x1', 'Infinity', '00010000']) {
    assert.equal(verifyFraction(0, bad, '2', '0,5').ok, false, bad);
    assert.equal(verifyFraction(0, '1', bad, '0,5').ok, false, bad);
  }
});
