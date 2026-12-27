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
    assessment: ['numeral-selection', 'counting-with-running-total', 'quantity-comparison'],
    interactionCoverage: ['none', 'partial', 'complete'],
    relation: ['more', 'less'],
    interaction: ['tap', 'drag', 'keyboard', 'accessible-control'],
    operation: ['collect', 'add', 'subtract'],
  })) {
    for (const value of values)
      assert.deepEqual(protocol.evidenceMetadataForStorage({ [key]: value }), { [key]: value });
  }
});

test('recognized answer and trace values survive while unrelated free text is omitted', () => {
  const metadata = {
    selected: 'Pessoa Exemplo',
    target: 'pessoa@example.test',
    symbol: 'Alice',
    traceKey: 'João',
  };
  assert.equal(
    protocol.validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { skillId: 's', result: 'success', metadata },
    }).ok,
    true,
  );
  assert.deepEqual(protocol.evidenceMetadataForStorage(metadata), {});
  for (const value of [
    3,
    0,
    -1,
    0.5,
    'A',
    'Z',
    '●',
    '▲',
    '■',
    '◆',
    '★',
    'violet',
    'coral',
    'sun',
    'leaf',
    'sky',
    'left',
    'right',
    'equal',
    'cube',
    'sphere',
    'cone',
    'cylinder',
  ]) {
    assert.deepEqual(protocol.evidenceMetadataForStorage({ selected: value, target: value }), {
      selected: value,
      target: value,
    });
  }
  for (const value of ['A', 'B', 'V', 'R', 'T'])
    assert.deepEqual(protocol.evidenceMetadataForStorage({ symbol: value }), { symbol: value });
  for (const value of [
    'linha',
    'subida',
    'montanha',
    'onda',
    'curva',
    'espiral',
    'I',
    'L',
    'T',
    'V',
    'A',
    'E',
    'l',
    'i',
    'u',
    'e',
    'm',
    'li',
    'le',
    'mi',
  ])
    assert.deepEqual(protocol.evidenceMetadataForStorage({ traceKey: value }), { traceKey: value });
});

test('generated official color, letter, pattern and comparison answers remain storable', async () => {
  const challenges = await import('../../games/official/src/challenges/index.mjs');
  for (let level = 1; level <= 30; level++) {
    for (let seed = 1; seed <= 12; seed++) {
      for (const generate of [
        challenges.generateColorChallenge,
        challenges.generateLetterChallenge,
        challenges.generatePatternChallenge,
        challenges.generateAnimalChallenge,
      ]) {
        const challenge = generate({ level, seed, rng: challenges.createSeededRandom(seed) });
        for (const value of challenge.options) {
          assert.deepEqual(
            protocol.evidenceMetadataForStorage({ selected: value, target: challenge.answer }),
            {
              selected: value,
              target: challenge.answer,
            },
          );
        }
      }
    }
  }
});

test('literacy metadata stores only known catalog identifiers and mechanics', async () => {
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
    assert.deepEqual(protocol.evidenceMetadataForStorage({ targetId: item.id }), { targetId: item.id });
  }
  for (const mechanic of ['explore', 'listen', 'word'])
    assert.deepEqual(protocol.evidenceMetadataForStorage({ mechanic }), { mechanic });
  assert.deepEqual(protocol.evidenceMetadataForStorage({ catalogVersion: String(literacyDraft.version) }), {
    catalogVersion: String(literacyDraft.version),
  });
});
