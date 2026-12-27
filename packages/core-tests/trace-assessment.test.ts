import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameServices } from '../../apps/app/src/game-services.ts';
import { db } from '@aprincar/storage';
import { validateGameMessagePayload } from '@aprincar/game-sdk';
import type { ExtensionManifest, EvidenceEvent } from '@aprincar/extension-contracts';

const payload = {
  skillId: 'writing.trace-letter',
  result: 'observed',
  confidence: 0,
  independent: false,
  assistance: 'guided',
  metadata: { assessment: 'inconclusive' },
};

test('an inconclusive assessment cannot be submitted as a success, a failure or independent evidence', () => {
  for (const override of [
    { result: 'success' },
    { result: 'failure' },
    { independent: true },
    { confidence: 0.7 },
  ]) {
    assert.equal(
      validateGameMessagePayload({ type: 'evidence.submit', payload: { ...payload, ...override } }).ok,
      false,
    );
  }
  assert.equal(validateGameMessagePayload({ type: 'evidence.submit', payload }).ok, true);
});

test('official inconclusive handwriting is recorded once without progress or a claimable reward', async (t) => {
  const id = 'aprincar.write-a';
  const manifest = {
    id,
    version: '1.1.6',
    permissions: ['handwriting'],
    contributes: { skills: [payload.skillId] },
  } as ExtensionManifest;
  const rows: EvidenceEvent[] = [];
  const sessions = new Map();
  const receipts = new Map();
  t.mock.method(db, 'transaction', async (_mode: unknown, _tables: unknown, fn: () => unknown) => fn());
  t.mock.method(db.profiles, 'get', async () => ({ id: 'profile' }));
  t.mock.method(db.settings, 'get', async (key: string) => {
    assert.equal(key, 'selectedProfile');
    return { key, value: 'profile' };
  });
  t.mock.method(db.sessions, 'put', async (s: { id: string }) => sessions.set(s.id, s));
  t.mock.method(db.sessions, 'get', async (id: string) => sessions.get(id));
  t.mock.method(db.mutationReceipts, 'add', async (row: { requestId: string }) =>
    receipts.set(row.requestId, row),
  );
  t.mock.method(db.mutationReceipts, 'get', async (key: string[]) => receipts.get(key[2]));
  t.mock.method(db.evidence, 'add', async (row: EvidenceEvent) => rows.push(row));
  t.mock.method(db.evidence, 'get', async (id: string) => rows.find((row) => row.id === id));
  const writes = t.mock.method(db.skillStates, 'put');
  const rewards = t.mock.method(db.rewards, 'add');
  await assert.rejects(
    createGameServices('inactive', id).handle({ type: 'session.start' }, manifest),
    /Active profile changed/,
  );
  assert.equal(sessions.size, 0);
  const service = createGameServices('profile', id);
  await service.handle({ type: 'session.start' }, manifest);
  const input = { symbol: 'A', strokes: [] };
  const assess = (data: unknown) =>
    service.handle(
      { type: 'capability.request', payload: { name: 'handwriting.evaluate', payload: data } },
      manifest,
    );
  const legacy = await assess(input);
  const assessment = await assess({ ...input, includeAssessment: true });
  assert.deepEqual(assessment, { outcome: 'inconclusive', result: legacy });
  const message = { type: 'evidence.submit', requestId: 'neutral', payload };
  const ack = (await service.handle(message, manifest)) as {
    accepted: boolean;
    affectsProgress: boolean;
    evidenceId: string;
  };
  assert.equal(ack.accepted, true);
  assert.equal(ack.affectsProgress, false);
  assert.deepEqual(await service.handle(message, manifest), ack);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.metadata!.assessment, 'inconclusive');
  assert.equal(writes.mock.callCount(), 0);
  await assert.rejects(
    service.handle(
      {
        type: 'reward.request',
        requestId: 'unearned',
        payload: { amount: 2, reason: 'round', proofVersion: 2, evidenceId: ack.evidenceId },
      },
      manifest,
    ),
    /not eligible/,
  );
  assert.equal(rewards.mock.callCount(), 0);
});

test('trace verdict and permanent guidance must agree with the reported outcome', () => {
  const validate = (assessment: string, result: string, changes = {}) =>
    validateGameMessagePayload({
      type: 'evidence.submit',
      payload: { ...payload, metadata: { assessment }, result, ...changes },
    }).ok;
  for (const [verdict, expected] of [
    ['matched', 'success'],
    ['retry', 'failure'],
    ['inconclusive', 'observed'],
  ] as const) {
    for (const outcome of ['success', 'failure', 'observed']) {
      assert.equal(validate(verdict, outcome), expected === outcome, verdict + ' / ' + outcome);
    }
    assert.equal(validate(verdict, expected, { independent: true }), false);
    assert.equal(validate(verdict, expected, { assistance: 'none' }), false);
    assert.equal(
      validate(verdict, expected, {
        assistance: 'visual-cue',
        metadata: { assessment: verdict, visualCueShown: true },
      }),
      true,
    );
    assert.equal(
      validate(verdict, expected, { metadata: { assessment: verdict, visualCueShown: true } }),
      false,
    );
  }
  assert.equal(validate('other', 'success'), false);
  assert.equal(
    validate('matched', 'success', {
      metadata: { assessment: 'matched', handwriting: { recognized: false } },
    }),
    false,
  );
  assert.equal(
    validate('retry', 'failure', { metadata: { assessment: 'retry', handwriting: { recognized: true } } }),
    false,
  );
  assert.equal(validate('matched', 'success', { metadata: undefined }), true);
});
