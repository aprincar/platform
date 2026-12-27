import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Use the real scene with only the Phaser bootstrap and SDK storage replaced.
// One successful SDK write is atomic. A series of writes can stop at any step.
const source = readFileSync(new URL('../src/games/paint-free.js', import.meta.url), 'utf8');
const old = {
  version: 3,
  aspect: 1,
  strokes: [
    {
      color: 123,
      width: 9,
      points: [
        { x: 0.4, y: 0.3 },
        { x: 0.6, y: 0.1 },
      ],
    },
  ],
};
function fixture() {
  const data = new Map([
    ['paint:index', { version: 1, ids: ['one'] }],
    ['paint:one', structuredClone(old)],
  ]);
  let writes = 0;
  let failWrite;
  const storage = {
    async get(key) {
      return structuredClone(data.get(key)) ?? null;
    },
    async set(key, value) {
      if (++writes === failWrite) throw new Error('quota');
      data.set(key, structuredClone(value));
    },
    async remove(key) {
      data.delete(key);
    },
  };
  let Scene;
  vm.runInNewContext(source, {
    window: {
      AprincarConstants: { C: {} },
      AprincarBaseScene: class {},
      createAprincarPhaserConfig(scene) {
        Scene = scene;
      },
    },
    Phaser: { Game: class {} },
    aprincar: { storage },
    crypto: { randomUUID: () => 'two' },
  });
  return {
    data,
    scene: () => new Scene(),
    failAt: (n) => {
      failWrite = n;
    },
  };
}

for (const [failure, completed] of [
  [1, false],
  [2, false],
  [3, true],
]) {
  test(`paint gallery recovery after interrupted write ${failure} preserves all complete drawings`, async () => {
    const { data, scene, failAt } = fixture();
    const editor = scene();
    await editor.restorePaintGallery();
    editor.paintId = null;
    editor.loadPainting({ aspect: 2, strokes: [] });
    failAt(failure);
    await assert.rejects(editor.storePainting(), /quota/);
    for (let visit = 0; visit < 2; visit++) {
      const restored = scene();
      await restored.restorePaintGallery();
      assert.equal(restored.paintId, completed ? 'two' : 'one');
      assert.equal(restored.paintStrokes.length, completed ? 0 : 1);
      assert.equal(restored.paintAspect, completed ? 2 : 1);
      assert.deepEqual(data.get('paint:index'), { version: 1, ids: completed ? ['one', 'two'] : ['one'] });
      assert.deepEqual(data.get('paint:one'), old);
      assert.equal(data.has('paint:two'), completed);
    }
  });
}

test('paint gallery edits retain the same id and do not rewrite the index', async () => {
  const { data, scene, failAt } = fixture();
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintStrokes[0].color = 456;
  failAt(2);
  await editor.storePainting();
  assert.equal(data.get('paint:one').strokes[0].color, 456);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['one'] });
  assert.equal(data.size, 2);
});

test('paint gallery preserves a legacy drawing after the first indexed creation', async () => {
  const { data, scene } = fixture();
  data.clear();
  data.set('paint:last', structuredClone(old));
  const editor = scene();
  await editor.restorePaintGallery();
  assert.equal(editor.paintId, 'last');
  editor.paintId = null;
  editor.loadPainting(null);
  await editor.storePainting();
  assert.deepEqual(data.get('paint:last'), old);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['last', 'two'] });
  assert.equal(data.size, 3);
});

test('paint gallery cannot reinterpret an index key or interrupted deletion as a pending save', async () => {
  const { data, scene } = fixture();
  for (const bad of [
    { ids: ['index'] },
    { ids: ['one', 'one'] },
    { ids: ['one'], pendingSave: 'one' },
    { ids: ['one'], pendingSave: 'index' },
    { ids: ['one'], pendingSave: 'two', pendingDelete: 'one' },
  ]) {
    data.set('paint:index', bad);
    await assert.rejects(scene().restorePaintGallery(), /Invalid/);
    assert.deepEqual(data.get('paint:index'), bad);
    assert.deepEqual(data.get('paint:one'), old);
  }
});
test('a first edit of an unindexed legacy drawing preserves its last key and initializes the index', async () => {
  const { data, scene } = fixture();
  data.clear();
  data.set('paint:last', structuredClone(old));
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintStrokes[0].color = 789;
  await editor.storePainting();
  assert.equal(data.get('paint:last').strokes[0].color, 789);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['last'] });
  assert.equal(data.size, 2);
});
