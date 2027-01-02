import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { approvedGuidedPlay, guidedCollections, pendingGuidedSheet, renderCollection } from '../scripts/guided-play.mjs';

const signed = collection => ({
  ...pendingGuidedSheet(collection), status: 'approved',
  reviewedBy: 'Pessoa de Teste A', technicalReviewer: 'Pessoa de Teste B', reviewedAt: '2026-12-01',
});
function withSheets(sheets, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'guided-'));
  try {
    for (const [name, sheet] of Object.entries(sheets)) fs.writeFileSync(path.join(directory, name + '.json'), JSON.stringify(sheet));
    return run(directory);
  } finally { fs.rmSync(directory, { recursive: true }); }
}

test('no guided play is published without a sheet', () => {
  withSheets({}, directory => assert.deepEqual(JSON.parse(approvedGuidedPlay(directory)).collections, []));
});

test('a signed collection is published alone and exactly as reviewed', () => {
  const [collection] = guidedCollections;
  withSheets({ [collection.slug]: signed(collection) }, directory => {
    const { collections } = JSON.parse(approvedGuidedPlay(directory));
    assert.equal(collections.length, 1);
    assert.equal(JSON.stringify(collections[0], null, 2), renderCollection(collection));
  });
});

test('pending, single-person, future, altered and unknown sheets stop the build', () => {
  const [collection, other] = guidedCollections;
  const good = signed(collection);
  for (const bad of [
    pendingGuidedSheet(collection),
    { ...good, technicalReviewer: ' pessoa de teste a ' },
    { ...good, reviewedAt: '2999-01-01' },
    { ...good, artifact: { ...good.artifact, sha256: '0'.repeat(64) } },
    { ...good, artifact: pendingGuidedSheet(other).artifact },
  ]) withSheets({ [collection.slug]: bad }, directory => assert.throws(() => approvedGuidedPlay(directory)));
  withSheets({ desconhecida: good }, directory => assert.throws(() => approvedGuidedPlay(directory), /unknown/));
});

test('the collections cover 2 to 7 with complete cards and the reviewed wording', () => {
  assert.deepEqual(guidedCollections.map(item => item.ages), [[2, 3], [4, 5], [6, 7]]);
  const ids = new Set();
  for (const collection of guidedCollections) {
    const { activities } = JSON.parse(renderCollection(collection));
    assert.equal(activities.length, collection.slug === 'brincar-juntos' ? 12 : 5);
    for (const activity of activities) {
      assert.ok(!ids.has(activity.id)); ids.add(activity.id);
      assert.ok(activity.title && activity.ideas.every(idea => idea.text && idea.observe));
      if (collection.ages[0] >= 4) assert.ok(activity.ideas.length >= 3 && activity.help.length === 3 && activity.access && activity.mission.text);
    }
  }
  const table = fs.readFileSync(new URL('../../../docs/product/drafts/BRINCAR_JUNTOS_REVISAO.md', import.meta.url), 'utf8');
  for (const card of JSON.parse(renderCollection(guidedCollections[0])).activities) {
    const row = table.split('\n').find(line => line.startsWith('| ' + card.id + ' '));
    for (const text of [card.title, card.ideas[0].text, card.ideas[0].observe]) assert.ok(row.includes(text), card.id);
  }
});
