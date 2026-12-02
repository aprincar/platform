import test from 'node:test';
import assert from 'node:assert/strict';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { literacyIllustration } from '../src/challenges/literacy-illustrations.mjs';

test('all draft words have distinct offline original artwork', () => {
  const images = literacyDraft.words.map(word => literacyIllustration(word.id));
  assert.equal(images.length, 18);
  assert.equal(new Set(images).size, images.length);
  for (const image of images) {
    assert.ok(image.startsWith('data:image/svg+xml,'));
    const svg = decodeURIComponent(image.split(',')[1]);
    assert.ok(svg.includes('viewBox="0 0 160 130"'));
    assert.ok(!/<script|<foreignObject|href=|url\(|onload=/i.test(svg));
  }
  assert.equal(literacyIllustration('missing'), null);
  assert.equal(literacyIllustration('__proto__'), null);
});
