import test from 'node:test';
import assert from 'node:assert/strict';
import { isGameMessage, PROTOCOL_VERSION, normalizeEvidenceOutcome } from '../extension-sdk/src/protocol.ts';
import * as protocol from '../extension-sdk/src/protocol.ts';

test('accepts known SDK protocol messages and rejects arbitrary messages', () => {
  assert.equal(PROTOCOL_VERSION, 1);
  assert.equal(isGameMessage({ type: 'session.start', requestId: '1', payload: {} }), true);
  assert.equal(
    isGameMessage({ type: 'evidence.submit', requestId: '2', payload: { skillId: 'math.counting.1-10' } }),
    true,
  );
  assert.equal(isGameMessage({ type: 'parent.dom.write', requestId: '3', payload: {} }), false);
});

test('validates payload bounds for untrusted game messages', () => {
  const validate = (protocol as any).validateGameMessagePayload;
  assert.equal(typeof validate, 'function');
  assert.equal(
    validate({
      type: 'evidence.submit',
      requestId: 'e1',
      payload: {
        skillId: 'math.counting.1-10',
        result: 'success',
        independent: true,
        assistance: 'none',
        difficulty: 0.7,
        confidence: 0.9,
        attempts: 1,
      },
    }).ok,
    true,
  );
  assert.equal(
    validate({
      type: 'evidence.submit',
      requestId: 'e2',
      payload: { skillId: 'math.counting.1-10', difficulty: Number.NaN, confidence: 2 },
    }).ok,
    false,
  );
  assert.equal(validate({ type: 'storage.set', payload: { key: 'x', value: 'a'.repeat(40_000) } }).ok, false);
  assert.equal(validate({ type: 'storage.get', payload: { key: '' } }).ok, false);
  assert.equal(
    validate({
      type: 'capability.request',
      payload: { name: 'handwriting.evaluate', payload: { strokes: ['x'.repeat(70_000)] } },
    }).ok,
    false,
  );
});

test('runtime budget blocks extension flooding within one session', () => {
  const RuntimeBudget = (protocol as any).RuntimeBudget;
  assert.equal(typeof RuntimeBudget, 'function');
  const budget = new RuntimeBudget({ evidence: 2, rewards: 1, storageWrites: 1 });
  budget.consume('evidence');
  budget.consume('evidence');
  assert.throws(() => budget.consume('evidence'), /quota/i);
  budget.consume('reward');
  assert.throws(() => budget.consume('reward'), /quota/i);
  budget.consume('storageWrite');
  assert.throws(() => budget.consume('storageWrite'), /quota/i);
});

test('runtime budget refills with time, so a long visit keeps recording', () => {
  let now = 0;
  const budget = new protocol.RuntimeBudget({}, () => now);
  // Two hours with one solved round every ten seconds.
  for (let round = 0; round < 720; round++, now += 10_000) {
    budget.consume('evidence');
    budget.consume('reward');
    budget.consume('storageWrite');
  }

  const burst = new protocol.RuntimeBudget({ rewards: 2 }, () => now);
  burst.consume('reward');
  now += 30_000;
  burst.consume('reward');
  now += 29_999;
  assert.throws(() => burst.consume('reward'), /quota/i);
  now += 1;
  burst.consume('reward');
  assert.throws(() => burst.consume('reward'), /quota/i);
  // A write the database refused gives its place back.
  burst.release('reward');
  burst.consume('reward');
});

test('level checkpoint is restricted to its own key and an integer within bounds', () => {
  for (const level of [1, 100000, 100001, Number.MAX_SAFE_INTEGER])
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'storage.advanceLevel',
        payload: { key: 'round-progress:v1', nextLevel: level },
      }).ok,
      true,
    );
  for (const level of [0, -1, 1.1, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, '2', undefined])
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'storage.advanceLevel',
        payload: { key: 'round-progress:v1', nextLevel: level },
      }).ok,
      false,
    );
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'storage.advanceLevel',
      payload: { key: 'round-progress:symbols:v1', nextLevel: 2 },
    }).ok,
    true,
  );
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'storage.advanceLevel',
      payload: { key: 'other', nextLevel: 1 },
    }).ok,
    false,
  );
  assert.equal(
    protocol.validateGameMessagePayload({ type: 'storage.set', payload: { key: 'legacy', value: 1 } }).ok,
    true,
  );
});

test('evidence must declare a result, and legacy cues are normalized conservatively', () => {
  const validate = protocol.validateGameMessagePayload;
  const base = { type: 'evidence.submit', payload: { skillId: 'math.counting.1-10' } };
  assert.equal(validate(base).ok, false);
  assert.equal(validate({ ...base, payload: { ...base.payload, result: ['success'] } }).ok, false);
  const payload = {
    ...base.payload,
    result: 'success',
    independent: true,
    assistance: 'visual-cue',
    attempts: 51,
  };
  assert.equal(validate({ ...base, payload }).ok, true);
  assert.deepEqual(normalizeEvidenceOutcome(payload), {
    result: 'success',
    independent: false,
    assistance: 'hint',
  });
  assert.deepEqual(normalizeEvidenceOutcome({ result: 'success' }), {
    result: 'success',
    independent: false,
    assistance: 'guided',
  });
  assert.deepEqual(normalizeEvidenceOutcome({ result: 'success', independent: true }, true), {
    result: 'observed',
    independent: true,
    assistance: 'none',
  });
  assert.throws(() => normalizeEvidenceOutcome({}), /explicit/);
});

test('validates explicit reward evidence proofs without changing the legacy payload', () => {
  assert.equal(
    protocol.validateGameMessagePayload({ type: 'reward.request', payload: { amount: 1 } }).ok,
    true,
  );
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'reward.request',
      payload: { amount: 1, proofVersion: 2, evidenceId: 'proof-id' },
    }).ok,
    true,
  );
  for (const payload of [
    { proofVersion: 2 },
    { evidenceId: 'proof-id' },
    { proofVersion: 1, evidenceId: 'proof-id' },
    { proofVersion: 2, evidenceId: '' },
    { proofVersion: 2, evidenceId: 'x'.repeat(129) },
  ])
    assert.equal(protocol.validateGameMessagePayload({ type: 'reward.request', payload }).ok, false);
});

test('evidence metadata rejects raw touch paths and personal-name fields while preserving handwriting summaries', () => {
  const validate = (metadata: unknown) =>
    protocol.validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { skillId: 'math.counting.1-10', result: 'success', metadata },
    }).ok;
  assert.equal(validate({ level: 1, retry: false, target: 'A' }), true);
  assert.equal(
    validate({
      handwriting: { recognized: true, confidence: 0.8, shape: 0.7, coverage: 0.6, structure: 0.8 },
    }),
    true,
  );
  assert.equal(validate({ strokes: [[{ x: 1, y: 2 }]] }), false);
  assert.equal(validate({ nested: { points: [{ x: 1, y: 2 }] } }), false);
  assert.equal(validate({ childName: 'Pessoa' }), false);
  assert.equal(validate({ name: 'Pessoa' }), false);
  assert.equal(validate({ sourceX: 42, level: 1 }), true);
  assert.deepEqual(protocol.evidenceMetadataForStorage({ sourceX: 42, level: 1 }), { level: 1 });
  assert.equal(validate({ arbitrary: 'texto' }), false);
  assert.equal(validate({ handwriting: { recognized: true, strokes: [[{ x: 1, y: 2 }]] } }), false);
  assert.equal(validate({ level: Number.NaN }), false);
  assert.equal(validate('texto arbitrário'), false);
  assert.equal(validate([1, 2]), false);
});

test('documented official game metadata families remain valid', () => {
  const entries: Record<string, unknown> = {
    counting: {
      level: 1,
      selected: 3,
      target: 3,
      sourceX: 120,
      retry: false,
      visualCueShown: false,
      assessment: 'numeral-selection',
      interactionCoverage: 'none',
      countedAnimals: 0,
      totalAnimals: 3,
      runningTotalProvided: false,
    },
    comparison: {
      level: 7,
      selected: 'left',
      target: 'right',
      relation: 'more',
      firstCount: 3,
      secondCount: 2,
      scaffold: false,
      assessment: 'quantity-comparison',
      accessibleTotalsProvided: true,
      matchingObserved: false,
    },
    basket: { level: 5, selected: 3, target: 3, operation: 'add', startCount: 2, change: 1 },
    tower: { level: 1, selected: 2, target: 2 },
    colors: { level: 1, selected: 'violet', target: 'sky', interaction: 'drag' },
    pattern: { level: 1, selected: '●', target: '▲', interaction: 'tap', patternLength: 2, scaffold: false },
    letters: { level: 1, selected: 'A', target: 'B', sourceX: undefined },
    handwriting: {
      level: 1,
      symbol: 'A',
      guideAlpha: 0.5,
      handwriting: { recognized: true, confidence: 0.8, shape: 0.7, coverage: 0.6, structure: 0.8 },
    },
    paint: { level: 1, creative: true, strokeCount: 3 },
    memory: { level: 1, moves: 4, pairs: 3, memoryMismatch: true },
    painting: { level: 1, correctRegions: 2, totalRegions: 3, paintedRegions: 3 },
    trace: { level: 1, traceKey: 'linha', coverage: 0.8, threshold: 0.7, tolerance: 0.1 },
    print: { level: 1, traceKey: 'A', coverage: 0.8, threshold: 0.7, tolerance: 0.1 },
    cursive: { level: 1, traceKey: 'li', coverage: 0.8, threshold: 0.7, tolerance: 0.1 },
    spatial: { level: 1, selected: 'cube', target: 'cone' },
    literacyDraft: { targetId: 'item-1', catalogVersion: '1.0.0', mechanic: 'listening' },
  };
  for (const [family, metadata] of Object.entries(entries)) {
    const result = protocol.validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { skillId: 's', result: 'success', metadata },
    });
    assert.equal(result.ok, true, `${family}: ${result.error}`);
  }
});

test('free text in closed-domain metadata does not enter new evidence storage', () => {
  const input = {
    assessment: 'Pessoa Exemplo',
    interactionCoverage: 'complete',
    relation: 'pessoa@example.test',
    interaction: 'drag',
    operation: 'add',
    level: 2,
  };
  const validation = protocol.validateGameMessagePayload({
    type: 'evidence.submit',
    payload: { skillId: 'math.counting.1-10', result: 'success', metadata: input },
  });
  assert.equal(validation.ok, true, 'legacy payload remains accepted');
  assert.deepEqual(protocol.evidenceMetadataForStorage(input), {
    interactionCoverage: 'complete',
    interaction: 'drag',
    operation: 'add',
    level: 2,
  });
  assert.equal(input.assessment, 'Pessoa Exemplo', 'sanitizing must not mutate the request');
  for (const [key, values] of Object.entries({
    assessment: [
      'numeral-selection',
      'counting-with-running-total',
      'quantity-comparison',
      'matched',
      'retry',
      'inconclusive',
    ],
    interactionCoverage: ['none', 'partial', 'complete'],
    relation: ['more', 'less'],
    interaction: ['tap', 'drag', 'keyboard', 'accessible-control'],
    operation: ['collect', 'add', 'subtract'],
  })) {
    for (const value of values)
      assert.deepEqual(protocol.evidenceMetadataForStorage({ [key]: value }), { [key]: value });
  }
});

test('text in new evidence is restricted to the host game vocabulary without changing the v1 payload', () => {
  const pairs = [
    ['counting-animals', ['left', 'right', 'equal']],
    ['letter-hunt', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']],
    ['color-match', ['violet', 'coral', 'sun', 'leaf', 'sky']],
    ['pattern-play', ['●', '▲', '■', '◆', '★']],
    ['space-shapes-3d', ['cube', 'sphere', 'cone', 'cylinder']],
  ] as const;
  const writing = [
    ['write-a', 'symbol', ['A', 'B', 'V', 'R', 'T']],
    ['prewriting-trails', 'traceKey', ['linha', 'subida', 'montanha', 'onda', 'curva', 'espiral']],
    ['print-letters', 'traceKey', ['I', 'L', 'T', 'V', 'A', 'E']],
    ['cursive-letters', 'traceKey', ['l', 'i', 'u', 'e', 'm', 'li', 'le', 'mi']],
  ] as const;
  for (const [slug, values] of pairs)
    for (const value of values) {
      const metadata = { selected: value, target: value };
      assert.deepEqual(protocol.evidenceMetadataForStorage(metadata, 'aprincar.' + slug), metadata);
    }
  for (const [slug, key, values] of writing)
    for (const value of values) {
      const metadata = { [key]: value };
      assert.deepEqual(protocol.evidenceMetadataForStorage(metadata, 'aprincar.' + slug), metadata);
    }
  const fixture = Object.freeze({
    level: 2,
    sourceX: 18,
    selected: 'Pessoa Teste',
    target: 'teste@example.invalid',
    symbol: ' A',
    traceKey: 'li ',
    targetId: 'mala',
    catalogVersion: '1',
    mechanic: 'word',
  });
  for (const id of [
    undefined,
    'aprincar.color-match',
    'aprincar.write-a',
    'aprincar.cursive-letters',
    'aprincar.unregistered',
  ]) {
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'evidence.submit',
        payload: { skillId: 's', result: 'failure', metadata: fixture },
      }).ok,
      true,
    );
    assert.deepEqual(protocol.evidenceMetadataForStorage(fixture, id), { level: 2 });
  }
  assert.equal(fixture.selected, 'Pessoa Teste');
  const unrelated = {
    selected: 'Pessoa Exemplo',
    target: 'pessoa@example.test',
    symbol: 'Alice',
    traceKey: 'João',
  };
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { skillId: 's', result: 'success', metadata: unrelated },
    }).ok,
    true,
  );
  assert.deepEqual(protocol.evidenceMetadataForStorage(unrelated), {});
  for (const value of [3, 0, -1, 0.5]) {
    const legacy = { selected: value, target: value };
    assert.deepEqual(protocol.evidenceMetadataForStorage(legacy), legacy);
  }
  const alt = { selected: 'sky', target: 'cube', symbol: 'A', traceKey: 'li', level: 2 };
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt, 'aprincar.color-match'), {
    selected: 'sky',
    level: 2,
  });
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt, 'aprincar.space-shapes-3d'), {
    target: 'cube',
    level: 2,
  });
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt, 'aprincar.write-a'), { symbol: 'A', level: 2 });
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt, 'aprincar.cursive-letters'), {
    traceKey: 'li',
    level: 2,
  });
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt, 'aprincar.print-letters'), { level: 2 });
  assert.deepEqual(protocol.evidenceMetadataForStorage(alt), { level: 2 });
  for (const slug of ['counting-animals', 'block-tower', 'fruit-basket']) {
    const counts = { selected: 0, target: 4 };
    assert.deepEqual(protocol.evidenceMetadataForStorage(counts, 'aprincar.' + slug), counts);
  }
  assert.equal(protocol.evidenceMetadataForStorage(undefined, 'aprincar.color-match'), undefined);
});

test('draft literacy identifiers stay bound to the exact catalog, game, and mechanic', async () => {
  const { literacyDraft: catalog } = await import('../../games/official/src/challenges/literacy.mjs');
  const catalogVersion = String(catalog.version);
  for (const [gameId, mechanic, targets] of [
    [
      'aprincar.letter-sound-explorer',
      'explore',
      [...catalog.letters, ...catalog.phonemes, ...catalog.syllables],
    ],
    ['aprincar.syllable-listening', 'listen', catalog.syllables],
    ['aprincar.word-builder', 'word', catalog.words],
  ] as const) {
    for (const { id: targetId } of targets) {
      const meta = { catalogVersion, mechanic, targetId };
      assert.deepEqual(protocol.evidenceMetadataForStorage(meta, gameId), meta);
    }
    assert.ok(targets[0], 'the catalog must offer at least one target per draft game');
    const base = { catalogVersion, mechanic, targetId: targets[0].id };
    for (const metadata of [
      { ...base, catalogVersion: '1.0.0' },
      { ...base, mechanic: 'listening' },
      { ...base, targetId: mechanic === 'word' ? 'ma' : 'mala' },
      { ...base, targetId: 'Pessoa Teste' },
      { catalogVersion, mechanic },
      { targetId: base.targetId, mechanic },
    ])
      assert.deepEqual(protocol.evidenceMetadataForStorage({ ...metadata, level: 1 }, gameId), { level: 1 });
  }
});

test('generated official color, letter, pattern and comparison answers remain storable', async () => {
  const challenges = await import('../../games/official/src/challenges/index.mjs');
  for (let level = 1; level <= 30; level++) {
    for (let seed = 1; seed <= 12; seed++) {
      for (const [gameId, generate] of [
        ['aprincar.color-match', challenges.generateColorChallenge],
        ['aprincar.letter-hunt', challenges.generateLetterChallenge],
        ['aprincar.pattern-play', challenges.generatePatternChallenge],
        ['aprincar.counting-animals', challenges.generateAnimalChallenge],
      ] as const) {
        const challenge = generate({ level, seed, rng: challenges.createSeededRandom(seed) });
        for (const value of challenge.options) {
          const metadata = { selected: value, target: challenge.answer };
          assert.deepEqual(protocol.evidenceMetadataForStorage(metadata, gameId), metadata);
          assert.deepEqual(
            protocol.evidenceMetadataForStorage(metadata, 'aprincar.paint-free'),
            typeof value === 'string' ? {} : metadata,
          );
        }
      }
    }
  }
});

test('a symbol in letter hunt can only be retained as a distractor, never the prompt', () => {
  for (const symbol of ['▲', '■', '★', '◆']) {
    const sanitize = (selected: string, target: string) =>
      protocol.evidenceMetadataForStorage({ selected, target }, 'aprincar.letter-hunt');
    assert.deepEqual(sanitize(symbol, 'A'), { selected: symbol, target: 'A' });
    assert.deepEqual(sanitize('A', symbol), { selected: 'A' });
  }
});

test('only legacy color drops outside a slot accept a null choice as a neutral gesture', () => {
  const meta = { level: 1, target: 'sky', interaction: 'drag', selected: null };
  const payload = {
    skillId: 'perception.colors.match',
    result: 'failure',
    independent: true,
    assistance: 'none',
    difficulty: 0.2 + 0.045,
    confidence: 0.8,
    attempts: 1,
    metadata: meta,
  };
  const request = { type: 'evidence.submit', requestId: 'color-drop', payload };
  const manifest = { id: 'aprincar.color-match', version: '1.1.1' };
  const validate = protocol.validateGameMessagePayload;
  assert.equal(validate(request).ok, false);
  assert.deepEqual(protocol.evidenceMetadataForStorage(meta, manifest.id), {
    level: 1,
    target: 'sky',
    interaction: 'drag',
  });
  assert.equal(meta.selected, null);
  for (const version of ['1.1.0', '1.1.1']) {
    const bundle = { ...manifest, version };
    assert.deepEqual(validate(request, bundle), { ok: true, neutralColorDrop: true });
    assert.deepEqual(
      validate(
        { ...request, payload: { ...payload, attempts: 3, independent: false, assistance: 'visual-cue' } },
        bundle,
      ),
      { ok: true, neutralColorDrop: true },
    );
  }
  const flags = { retry: false, visualCueShown: false };
  const explicit = { ...request, payload: { ...payload, metadata: { ...meta, ...flags } } };
  assert.deepEqual(validate(explicit, manifest), { ok: true, neutralColorDrop: true });
  assert.equal(validate(explicit, { ...manifest, version: '1.1.0' }).ok, false);
  for (const game of [
    { ...manifest, id: 'aprincar.guided-painting' },
    { ...manifest, version: '1.1.2' },
    { ...manifest, version: '1.1.28' },
    { ...manifest, version: '1.1.1-preview' },
  ])
    assert.equal(validate(request, game).ok, false);
  for (const extra of [
    { skillId: 'math.counting.1-10' },
    { result: 'success' },
    { result: 'observed' },
    { confidence: 1 },
    { attempts: 0 },
    { attempts: 121 },
    { difficulty: 0.8 },
    { independent: false },
    { assistance: 'visual-cue' },
    { extra: true },
  ])
    assert.equal(validate({ ...request, payload: { ...payload, ...extra } }, manifest).ok, false);
  for (const change of [
    { level: 0 },
    { target: 'Pessoa' },
    { target: null },
    { selected: {} },
    { interaction: 'tap' },
    { interaction: 'keyboard' },
    { retry: false },
    { ...flags, retry: true },
    { ...flags, visualCueShown: true },
    { sourceX: 2 },
    { symbol: 'A' },
    { childName: 'Pessoa' },
  ])
    assert.equal(
      validate({ ...request, payload: { ...payload, metadata: { ...meta, ...change } } }, manifest).ok,
      false,
    );
  assert.equal(validate({ ...request, requestId: undefined }, manifest).ok, false);
  assert.deepEqual(
    validate({ ...request, payload: { ...payload, metadata: { ...meta, selected: 'violet' } } }, manifest),
    { ok: true },
  );
});

test('matching shapes cannot be mistaken for a color choice in storage', () => {
  const game = 'aprincar.color-match';
  const shape = { selected: 'circle', target: 'star' };
  const color = { selected: 'sky', target: 'sun' };
  assert.deepEqual(protocol.evidenceMetadataForStorage(shape, game, 'perception.shapes.match'), shape);
  assert.deepEqual(protocol.evidenceMetadataForStorage(shape, game, 'perception.colors.match'), {});
  assert.deepEqual(protocol.evidenceMetadataForStorage(color, game, 'perception.shapes.match'), {});
  assert.deepEqual(protocol.evidenceMetadataForStorage(color, game, 'perception.colors.match'), color);
});

test('pattern task metadata distinguishes a gap from construction without storing a child sequence', () => {
  for (const assessment of ['pattern-gap', 'pattern-construction']) {
    const metadata = { assessment, patternLength: 2, scaffold: false };
    assert.equal(
      protocol.validateGameMessagePayload({
        type: 'evidence.submit',
        payload: { skillId: 'logic.patterns.ab', result: 'success', metadata },
      }).ok,
      true,
    );
    assert.deepEqual(protocol.evidenceMetadataForStorage(metadata, 'aprincar.pattern-play'), metadata);
    for (const id of [undefined, 'aprincar.counting-animals', 'aprincar.unregistered']) {
      assert.deepEqual(protocol.evidenceMetadataForStorage(metadata, id), {
        patternLength: 2,
        scaffold: false,
      });
    }
  }
  assert.deepEqual(
    protocol.evidenceMetadataForStorage(
      { assessment: 'pattern-construction: ●■●■', selected: '●■●■', target: 'criança' },
      'aprincar.pattern-play',
    ),
    {},
  );
  const legacy = { selected: '●', target: '▲', patternLength: 2, interaction: 'tap' };
  assert.deepEqual(protocol.evidenceMetadataForStorage(legacy, 'aprincar.pattern-play'), legacy);
});
test('literacy metadata requires game context even for valid individual identifiers', async () => {
  const metadata = {
    targetId: 'Pessoa Exemplo',
    catalogVersion: 'pessoa@example.test',
    mechanic: 'texto livre',
  };
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { skillId: 's', result: 'observed', metadata },
    }).ok,
    true,
  );
  assert.deepEqual(protocol.evidenceMetadataForStorage(metadata), {});
  const { literacyDraft } = await import('../../games/official/src/challenges/literacy.mjs');
  for (const item of [
    ...literacyDraft.letters,
    ...literacyDraft.phonemes,
    ...literacyDraft.syllables,
    ...literacyDraft.words,
  ]) {
    assert.deepEqual(protocol.evidenceMetadataForStorage({ targetId: item.id }), {});
  }
  for (const mechanic of ['explore', 'listen', 'word'])
    assert.deepEqual(protocol.evidenceMetadataForStorage({ mechanic }), {});
  assert.deepEqual(
    protocol.evidenceMetadataForStorage({ catalogVersion: String(literacyDraft.version) }),
    {},
  );
});

test('only coherent listening references may retain the replay flag', () => {
  const base = { catalogVersion: '1', mechanic: 'listen', targetId: 'ma' };
  const listen = 'aprincar.syllable-listening';
  for (const audioReplayed of [false, true]) {
    const meta = { ...base, audioReplayed };
    assert.deepEqual(protocol.evidenceMetadataForStorage(meta, listen), meta);
    assert.deepEqual(protocol.evidenceMetadataForStorage(meta, 'aprincar.word-builder'), {});
    assert.deepEqual(protocol.evidenceMetadataForStorage({ audioReplayed }, listen), {});
  }
  assert.deepEqual(protocol.evidenceMetadataForStorage({ ...base, audioReplayed: 1 }, listen), base);
});

test('atomic painting mutations restrict actions, reserved keys and payload sizes', () => {
  const validate = (payload: unknown) =>
    protocol.validateGameMessagePayload({ type: 'storage.paintCommit', payload }).ok;
  assert.equal(
    validate({
      action: 'save',
      id: '00000000-0000-4000-8000-000000000001',
      existing: false,
      expectedRevision: null,
      value: { version: 3, strokes: [] },
    }),
    true,
  );
  assert.equal(validate({ action: 'delete', id: 'last', expectedRevision: null }), true);
  assert.equal(validate({ action: 'recover', id: 'removed' }), true);
  for (const payload of [
    { action: 'save', id: 'index', value: {} },
    { action: 'delete', id: 'last', value: {} },
    { action: 'save', id: 'last' },
    { action: 'save', id: 'last', value: { data: 'x'.repeat(33_000) } },
  ])
    assert.equal(validate(payload), false);
});
