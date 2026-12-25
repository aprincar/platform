import test from 'node:test';
import assert from 'node:assert/strict';
import { literacyDraft, validateLiteracyCatalog, createAuditoryChallenge } from '../src/challenges/literacy.mjs';

test('draft catalog contains complete syllable references across six families', () => {
  assert.equal(literacyDraft.families.length, 6);
  assert.equal(literacyDraft.syllables.length, 30);
  assert.equal(literacyDraft.words.length, 18);
  assert.deepEqual(validateLiteracyCatalog(literacyDraft), []);
  assert.ok(validateLiteracyCatalog(literacyDraft, { requireApproved: true }).includes('Catalog approval missing'));
});

test('catalog rejects duplicate IDs, orphan syllables and mismatched audio kinds', () => {
  const invalid = structuredClone(literacyDraft);
  invalid.letters.push(invalid.letters[0]);
  invalid.words[0].syllables = ['MA', 'ZA'];
  invalid.clips['letter-name-m'].kind = 'syllable';
  const errors = validateLiteracyCatalog(invalid);
  assert.ok(errors.some(error => error.includes('duplicate ID')));
  assert.ok(errors.some(error => error.includes('Invalid word')));
  assert.ok(errors.some(error => error.includes('Invalid audio reference')));
});

test('auditory challenge uses distinct options and the target recording without leaking an answer by position', () => {
  const items = literacyDraft.syllables.filter(item => item.family === 'M');
  const a = createAuditoryChallenge(items, 'ma', () => 0.01);
  const b = createAuditoryChallenge(items, 'ma', () => 0.99);
  assert.equal(a.audioId, 'syllable-ma');
  assert.equal(new Set(a.options).size, 3);
  assert.ok(a.options.includes('ma'));
  assert.ok(b.options.includes('ma'));
  assert.notDeepEqual(a.options, b.options);
  assert.throws(() => createAuditoryChallenge(items, 'absent'));
});

test('listening practice visits all syllables of a family once in unpredictable order', async () => {
  const { createListeningOrder } = await import('../src/challenges/literacy.mjs');
  const items = literacyDraft.syllables.filter(item => item.family === 'M');
  const order = createListeningOrder(items, () => 0.05);
  assert.equal(order.length, 5);
  assert.deepEqual([...order].sort(), items.map(item => item.id).sort());
  assert.notDeepEqual(order, createListeningOrder(items, () => 0.95));
  assert.notDeepEqual(order, items.map(item => item.id));
  assert.throws(() => createListeningOrder([items[0], items[0]], () => 0.1));
});
