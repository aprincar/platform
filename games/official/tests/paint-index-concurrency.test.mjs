import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../src/games/paint-free.js', import.meta.url), 'utf8');

test('two isolated paint sessions retain both drawings in the shared index', async () => {
  const shared = new Map();
  const storage = { async paintCommit(action, id, value) { assert.equal(action, 'save'); const ids = shared.get('paint:index')?.ids ?? []; shared.set(`paint:${id}`, structuredClone(value)); const next = [...new Set([...ids, id])]; shared.set('paint:index', { version: 1, ids: next }); return { saved: true, ids: next, revision: '00000000-0000-4000-8000-000000000000' }; }, async get(key) { return shared.get(key) ?? null; } };
  function session(id) {
    let Scene;
    const window = { AprincarConstants: { C: {} }, AprincarBaseScene: class {}, createAprincarPhaserConfig: (scene) => { Scene = scene; return {}; } };
    vm.runInNewContext(source, { window, Phaser: { Game: class {} }, aprincar: { storage }, crypto: { randomUUID: () => id }, console });
    const scene = new Scene();
    Object.assign(scene, { sceneEpoch: 1, paintId: null, paintIds: [], paintAspect: 1, paintStrokes: [], paintDirty: true });
    return scene;
  }
  const a = session('synthetic-a');
  const b = session('synthetic-b');
  await a.storePainting();
  await b.storePainting();
  assert.deepEqual(new Set(shared.get('paint:index').ids), new Set(['synthetic-a', 'synthetic-b']));
  assert.ok(shared.has('paint:synthetic-a'));
  assert.ok(shared.has('paint:synthetic-b'));
});
