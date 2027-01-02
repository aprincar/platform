import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/common/round-session.js', import.meta.url), 'utf8');

function fixture(storage) {
  const context = { window: {}, aprincar: { storage } };
  vm.runInNewContext(source, context);
  return context.window.AprincarRoundSession;
}

test('round checkpoint is scoped to one key and validates existing values', async () => {
  let stored = null;
  const session = fixture({ get: async key => { assert.equal(key, 'round-progress:v1'); return stored; }, advanceLevel: async nextLevel => { stored = { nextLevel }; return { saved: true, nextLevel }; } });
  assert.equal((await session.restore()).level, 1);
  await session.save(14);
  assert.equal((await session.restore()).level, 14);
  stored = { nextLevel: -1 };
  await assert.rejects(session.restore(), /Invalid round progress/);
});

test('standalone demo is not represented as saved, and missing acknowledgement is rejected', async () => {
  const demo = fixture({ get: async () => ({ demo: true }), advanceLevel: async () => ({ demo: true }) });
  assert.equal((await demo.restore()).demo, true);
  assert.equal((await demo.save(2)).demo, true);
  const broken = fixture({ advanceLevel: async () => ({}) });
  await assert.rejects(broken.save(2), /not confirmed/);
  const stale = fixture({ advanceLevel: async () => ({ saved: true, nextLevel: 1 }) });
  await assert.rejects(stale.save(2), /not confirmed/);
});

test('variant checkpoint uses its own key and requires a matching acknowledgement', async () => {
  const rows = new Map([['round-progress:v1', { nextLevel: 7 }]]);
  const session = fixture({
    get: async key => rows.get(key) ?? null,
    advanceLevel: async (nextLevel, key) => { rows.set(key, { nextLevel }); return { saved: true, nextLevel }; }
  });
  assert.equal((await session.restore()).level, 7);
  assert.equal((await session.restore('round-progress:symbols:v1')).level, 1);
  await session.save(2, 'round-progress:symbols:v1');
  assert.equal((await session.restore()).level, 7);
  assert.equal((await session.restore('round-progress:symbols:v1')).level, 2);
  const bad = fixture({ advanceLevel: async () => ({ saved: true, nextLevel: 1 }) });
  await assert.rejects(bad.save(2, 'round-progress:symbols:v1'), /not confirmed/);
});
