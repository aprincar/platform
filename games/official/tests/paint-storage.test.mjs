import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Use the real scene with only the Phaser bootstrap and SDK storage replaced.
// Historical pending journals are still recoverable through the atomic SDK operation.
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
    async paintCommit(action, id, value) {
      if (++writes === failWrite) throw new Error('quota');
      const index = data.get('paint:index');
      let ids = index?.ids ? [...index.ids] : data.has('paint:last') ? ['last'] : [];
      if (action === 'recover') {
        if (index?.pendingDelete === id) { data.delete(`paint:${id}`); ids = ids.filter(item => item !== id); }
        else if (index?.pendingSave === id && data.has(`paint:${id}`)) ids.push(id);
      } else if (action === 'save') {
        data.set(`paint:${id}`, { ...structuredClone(value), revision: '00000000-0000-4000-8000-000000000000' });
        if (!ids.includes(id)) ids.push(id);
      } else if (action === 'delete') { data.delete(`paint:${id}`); ids = ids.filter(item => item !== id); }
      data.set('paint:index', { version: 1, ids });
      return { saved: true, ids, revision: '00000000-0000-4000-8000-000000000000' };
    },
  };
  let Scene;
  vm.runInNewContext(source, {
    TextEncoder,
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
    storage,
    scene: () => new Scene(),
    failAt: (n) => {
      failWrite = n;
    },
  };
}

test('older hosts do not claim a successful save or modify the gallery', async () => {
  const { data, storage, scene } = fixture();
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintId = null;
  editor.paintDirty = true;
  delete storage.paintCommit;
  await assert.rejects(editor.storePainting(), /paintCommit/);
  assert.equal(editor.paintDirty, true);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['one'] });
  assert.deepEqual(data.get('paint:one'), old);
});

for (const completed of [false, true]) {
  test(`legacy interrupted save recovers with drawing present: ${completed}`, async () => {
    const { data, scene } = fixture();
    data.set('paint:index', { version: 1, ids: ['one'], pendingSave: 'two' });
    if (completed) data.set('paint:two', { version: 3, aspect: 2, strokes: [] });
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

test('failed atomic journal recovery preserves prior drawings and journal', async () => {
  const { data, scene, failAt } = fixture();
  data.set('paint:index', { version: 1, ids: ['one'], pendingSave: 'two' });
  data.set('paint:two', { version: 3, aspect: 2, strokes: [] });
  failAt(1);
  await assert.rejects(scene().restorePaintGallery(), /quota/);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['one'], pendingSave: 'two' });
  assert.deepEqual(data.get('paint:one'), old);
  assert.equal(data.has('paint:two'), true);
});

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

test('dense paint keeps every sample and draws each segment once until an explicit replay', async () => {
  const { scene } = fixture();
  const paint = scene();
  await paint.restorePaintGallery();
  paint.paintBounds = { width: 320, height: 360 };
  paint.brushSize = 10;
  paint.selectedColor = 0xef4444;
  const calls = [];
  paint.drawPaintSegment = (stroke, from, to) => calls.push([stroke.color, from, to]);
  paint.updateState = () => {};
  const warnings = [];
  paint.announcePaint = (message) => warnings.push(message);
  const start = { x: 0.1, y: 0.5 };
  const draft = paint.createPaintDraft(start);
  const expected = [start];
  const payloadBytes = () =>
    new TextEncoder().encode(
      JSON.stringify({
        strokes: [...paint.paintStrokes, draft.stroke],
        savedAt: new Date().toISOString(),
      }),
    ).byteLength;
  for (let n = 1; n <= 1040; n++) {
    const point = { x: Math.round(n * 8) / 10000, y: Math.round(5000 + n) / 10000 };
    assert.equal(paint.extendPaintDraft(draft, point), true);
    expected.push(point);
    assert.equal(calls.length, n);
    if (n % 130 === 0) assert.equal(draft.bytes, payloadBytes());
  }
  const last = { x: 0.99, y: 0.97 };
  while (expected.length < 3000 && paint.extendPaintDraft(draft, last)) expected.push(last);
  assert.equal(warnings.length, 1);
  assert.equal(draft.bytes, payloadBytes());
  assert.ok(draft.bytes <= 30000);
  assert.ok(draft.bytes + 1 + JSON.stringify(last).length > 30000);
  assert.equal(calls.length, expected.length - 1);
  assert.deepEqual(structuredClone(draft.stroke.points), expected);
  paint.commitPaintDraft(draft, 'draw');
  await paint.storePainting();
  const reopened = scene();
  await reopened.restorePaintGallery();
  assert.deepEqual(structuredClone(reopened.paintStrokes[1].points), expected);
  const drawn = [];
  reopened.paintTexture = { width: 360, height: 405, getContext: () => ({ clearRect() {} }) };
  reopened.drawPaintSegment = (stroke, from, to) => drawn.push([stroke.color, from, to]);
  reopened.redrawPaint();
  assert.deepEqual(drawn.slice(1), calls);
});

test('saving a conflicted edit as a copy preserves the saved original', async () => {
  const { data, scene } = fixture();
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintStrokes[0].color = 456;
  editor.paintDirty = true;
  editor.paintConflict = true;
  await editor.storePainting(true);
  assert.deepEqual(data.get('paint:one'), old);
  assert.equal(data.get('paint:two').strokes[0].color, 456);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['one', 'two'] });
  assert.equal(editor.paintId, 'two');
  assert.equal(editor.paintConflict, false);
});

test('an unconfirmed copy preserves the original and does not claim a saved copy', async () => {
  const { data, scene, failAt } = fixture();
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintStrokes[0].color = 456;
  editor.paintDirty = true;
  editor.paintConflict = true;
  failAt(1);
  await assert.rejects(editor.storePainting(true), /quota/);
  assert.deepEqual(data.get('paint:one'), old);
  assert.deepEqual(data.get('paint:index'), { version: 1, ids: ['one'] });
  assert.equal(editor.paintId, 'one');
  assert.equal(editor.paintDirty, true);
  assert.equal(editor.paintConflict, true);
});

test('copy acknowledgement without its revision does not replace the edit or claim confirmation', async () => {
  const { data, storage, scene } = fixture();
  const editor = scene();
  await editor.restorePaintGallery();
  editor.paintStrokes[0].color = 456;
  editor.paintDirty = true;
  editor.paintConflict = true;
  storage.paintCommit = async () => ({ saved: true, ids: ['one', 'two'] });
  await assert.rejects(editor.storePainting(true), /not confirmed/);
  assert.deepEqual(data.get('paint:one'), old);
  assert.equal(editor.paintId, 'one');
  assert.equal(editor.paintDirty, true);
  assert.equal(editor.paintConflict, true);
});
