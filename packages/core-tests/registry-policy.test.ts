import test from 'node:test';
import assert from 'node:assert/strict';
import type { RegistryEntry, TrustLevel } from '../extension-contracts/src/types.ts';
import { mergeChildCatalog, mergeRegistries, visibleForChild } from '../extension-registry/src/index.ts';

function entry(trust: TrustLevel, publisher = trust): RegistryEntry {
  return {
    id: 'aprincar.same-game',
    version: '1.0.0',
    trust,
    publisher,
    name: { 'pt-BR': 'Mesmo jogo' },
    skills: [],
    manifestUrl: `/${publisher}/manifest.json`,
    entryUrl: `/${publisher}/game.html`,
    integrity: `sha256-${publisher}`,
  };
}

test('official registry entry wins regardless of source order', () => {
  const official = entry('official', 'aprincar');
  const community = entry('community', 'community-author');

  assert.equal(mergeRegistries([official], [community])[0]?.publisher, 'aprincar');
  assert.equal(mergeRegistries([community], [official])[0]?.publisher, 'aprincar');
});

test('higher trust wins deterministically for the same id and version', () => {
  const merged = mergeRegistries([entry('experimental')], [entry('community')], [entry('curated')]);
  assert.equal(merged[0]?.trust, 'curated');
});

test('only official entries appear in child registry even with a saved community preference', () => {
  const entries = [entry('official'), entry('curated'), entry('community'), entry('experimental')];
  assert.deepEqual(
    visibleForChild(entries, true).map((item) => item.trust),
    ['official'],
  );
});

test('external catalogs cannot impersonate official games or self-assign trust', () => {
  const official = entry('official', 'aprincar');
  const impersonator = { ...official, version: '9.0.0', integrity: 'a'.repeat(64) };
  const external = { ...official, id: 'author.demo', integrity: 'b'.repeat(64) };
  const merged = mergeChildCatalog([official], [[impersonator, external]]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.id === official.id)?.version, official.version);
  assert.equal(merged.find((item) => item.id === external.id)?.trust, 'community');
  assert.equal(visibleForChild(merged, false).length, 1);
  assert.equal(mergeChildCatalog([], [[impersonator]]).length, 0);
});
