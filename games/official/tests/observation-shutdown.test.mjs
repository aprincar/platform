import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const memorySource = fs.readFileSync(new URL('../src/games/memory-animals.js', import.meta.url), 'utf8');
const paintSource = fs.readFileSync(new URL('../src/games/paint-free.js', import.meta.url), 'utf8');

function paintStore(context) {
  let Scene;
  const window = { AprincarConstants: { C: {} }, AprincarBaseScene: class {}, createAprincarPhaserConfig: (scene) => { Scene = scene; return {}; } };
  vm.runInNewContext(paintSource, { ...context, window, Phaser: { Game: class {} } });
  return Scene.prototype.storePainting;
}

function memoryScene(recordOutcome) {
  let Scene;
  const window = { AprincarConstants: {}, AprincarBaseScene: class {}, createAprincarPhaserConfig: (scene) => { Scene = scene; return {}; } };
  vm.runInNewContext(memorySource, { window, Phaser: { Game: class {} }, console });
  const scene = new Scene();
  Object.assign(scene, { sceneEpoch: 1, locked: false, memoryOpen: [], memoryMoves: 0, challenge: { pairs: 2 },
    gameFeedback: { dataset: {}, removeAttribute() {} }, statusText: { setText() {} }, tweens: { add({ onComplete }) { onComplete?.(); } }, recordOutcome,
    updateMemoryNavigation() {}, updates: [], updateState(value) { this.updates.push(value); },
    memoryAnnouncement: {}, describeMemoryCard() {}, afterPairVisible(_pair, callback) { scene.delayed = callback; } });
  const card = (pairId) => {
    const values = { card: { pairId }, open: false, matched: false };
    return { getData(key) { return values[key] ?? { setVisible() {} }; }, setData(key, value) { values[key] = value; } };
  };
  scene.flipCard(card(1));
  scene.flipCard(card(2));
  return scene;
}

test('memory mismatch ACK after shutdown does not unlock a restarted scene', async () => {
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  const scene = memoryScene(() => pending);
  const completion = scene.delayed();
  scene.sceneEpoch++;
  const changesAtShutdown = scene.updates.length;
  resolve({ accepted: true });
  await completion;
  assert.equal(scene.locked, true);
  assert.equal(scene.updates.length, changesAtShutdown);
});

test('painting observation ACK after shutdown does not update a restarted scene', async () => {
  const marker = 'Guardar: async () => {';
  const start = paintSource.indexOf(marker);
  const end = paintSource.indexOf('\n        }\n      };', start);
  assert.ok(start !== -1 && end !== -1);
  const body = paintSource.slice(start + marker.length, end);
  let resolve;
  const evidence = new Promise((done) => { resolve = done; });
  const context = { aprincar: { storage: { paintCommit: async (_action, id) => ({ saved: true, ids: [id], revision: '00000000-0000-4000-8000-000000000000' }) } }, crypto: { randomUUID: () => 'synthetic-id' }, console };
  const save = vm.runInNewContext(`(async function () {${body}\n})`, context);
  const scene = { sceneEpoch: 1, storePainting: paintStore(context), paintId: null, paintIds: [], paintAspect: 1, paintStrokes: [{ color: 1, points: [{}, {}] }],
    locked: false, updates: [], updateState(value) { this.updates.push(value); }, statusText: { setText() {} }, recordOutcome: () => evidence };
  const completion = save.call(scene);
  await new Promise((done) => setImmediate(done));
  scene.sceneEpoch++;
  const changesAtShutdown = scene.updates.length;
  resolve({ accepted: true });
  await completion;
  assert.equal(scene.updates.length, changesAtShutdown);
  assert.equal(scene.locked, true);
});

test('painting does not write a stale index when shutdown occurs during the drawing write', async () => {
  const marker = 'Guardar: async () => {';
  const start = paintSource.indexOf(marker);
  const end = paintSource.indexOf('\n        }\n      };', start);
  let resolve;
  const write = new Promise((done) => { resolve = done; });
  const writes = [];
  const context = { aprincar: { storage: { paintCommit: (_action, id) => { writes.push(id); return write; } } }, crypto: { randomUUID: () => 'synthetic-id' }, console };
  const save = vm.runInNewContext(`(async function () {${paintSource.slice(start + marker.length, end)}\n})`, context);
  const scene = { sceneEpoch: 1, storePainting: paintStore(context), paintId: null, paintIds: [], paintAspect: 1, paintStrokes: [], locked: false,
    updateState() {}, statusText: { setText() {} }, recordOutcome() { throw new Error('unexpected evidence'); } };
  const completion = save.call(scene);
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(writes, ['synthetic-id']);
  scene.sceneEpoch++;
  resolve({ saved: true });
  await completion;
  assert.deepEqual(writes, ['synthetic-id']);
});

test('memory rejection after shutdown does not publish a stale error', async () => {
  let reject;
  const pending = new Promise((_resolve, fail) => { reject = fail; });
  const scene = memoryScene(() => pending);
  const completion = scene.delayed();
  scene.sceneEpoch++;
  const changesAtShutdown = scene.updates.length;
  reject(new Error('synthetic failure'));
  await completion;
  assert.equal(scene.updates.length, changesAtShutdown);
  assert.equal(scene.locked, true);
});

test('painting rejection after shutdown does not publish a stale error', async () => {
  const marker = 'Guardar: async () => {';
  const start = paintSource.indexOf(marker);
  const end = paintSource.indexOf('\n        }\n      };', start);
  let reject;
  const evidence = new Promise((_resolve, fail) => { reject = fail; });
  const context = { aprincar: { storage: { paintCommit: async (_action, id) => ({ saved: true, ids: [id], revision: '00000000-0000-4000-8000-000000000000' }) } }, crypto: { randomUUID: () => 'synthetic-id' }, console };
  const save = vm.runInNewContext(`(async function () {${paintSource.slice(start + marker.length, end)}\n})`, context);
  const scene = { sceneEpoch: 1, storePainting: paintStore(context), paintId: null, paintIds: [], paintAspect: 1, paintStrokes: [{ color: 1, points: [{}, {}] }],
    locked: false, updates: [], updateState(value) { this.updates.push(value); }, statusText: { setText() {} }, recordOutcome: () => evidence };
  const completion = save.call(scene);
  await new Promise((done) => setImmediate(done));
  scene.sceneEpoch++;
  const changesAtShutdown = scene.updates.length;
  reject(new Error('synthetic failure'));
  await completion;
  assert.equal(scene.updates.length, changesAtShutdown);
  assert.equal(scene.locked, true);
});
