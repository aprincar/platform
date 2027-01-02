import assert from 'node:assert/strict';
import test from 'node:test';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { createWordSession } from '../src/challenges/literacy-session.mjs';
import { contextAssembly } from '../src/challenges/context-assembly.mjs';

test('each draft word can be assembled from context without a printed answer', () => {
  assert.equal(contextAssembly.skill, 'literacy.word.assemble-context');
  assert.equal(Object.keys(contextAssembly.clues).length, 18);
  for (const item of literacyDraft.words) {
    const clue = contextAssembly.clues[item.id];
    assert.ok(clue.length > 20);
    assert.ok(!clue.toUpperCase().includes(item.label));
    const session = createWordSession(item, [], () => 0.37);
    for (const part of item.syllables) {
      const piece = session.challenge.pieces.find(p=>p.label===part && !session.state.selected.includes(p.id));
      assert.ok(session.select(piece.id));
      assert.equal(session.select(piece.id), false);
    }
    assert.equal(session.submit(),'success');
  }
});
