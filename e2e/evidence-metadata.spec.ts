import { test, expect } from '@playwright/test';

test('event metadata rejects raw paths and names, and omits legacy source coordinates without changing history', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'metadata-fixture';
    const gameId = 'aprincar.counting-animals';
    const skillId = 'math.counting.1-10';
    await db.profiles.put({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    // Existing historical metadata is never migrated or rewritten.
    const historic = {
      id: 'old',
      profileId,
      gameId,
      sessionId: 'old',
      skillId,
      result: 'observed',
      independent: false,
      assistance: 'none',
      difficulty: 0.5,
      confidence: 0.5,
      metadata: { sourceX: 123, assessment: 'histórico preservado' },
      occurredAt: new Date().toISOString(),
    };
    await db.evidence.add(historic);
    const service = createGameServices(profileId, gameId, 'official');
    const manifest = { id: gameId, contributes: { skills: [skillId] }, permissions: [] };
    await service.handle({ type: 'session.start' }, manifest);
    const payload = {
      skillId,
      result: 'success',
      independent: true,
      assistance: 'none',
      attempts: 1,
      metadata: {
        level: 1,
        target: 3,
        selected: 3,
        sourceX: 270,
        assessment: 'Pessoa Exemplo',
        interaction: 'tap',
        symbol: 'A',
        traceKey: 'linha',
      },
    };
    const ack = await service.handle({ type: 'evidence.submit', requestId: 'metadata-1', payload }, manifest);
    const replay = await service.handle(
      { type: 'evidence.submit', requestId: 'metadata-1', payload },
      manifest,
    );
    let changedReplayRejected = false;
    try {
      await service.handle(
        {
          type: 'evidence.submit',
          requestId: 'metadata-1',
          payload: { ...payload, metadata: { ...payload.metadata, assessment: 'Outra Pessoa' } },
        },
        manifest,
      );
    } catch {
      changedReplayRejected = true;
    }
    const textPayload = {
      ...payload,
      metadata: {
        level: 2,
        selected: 'Pessoa Exemplo',
        target: 'pessoa@example.test',
        symbol: 'Alice',
        traceKey: 'Pessoa Silva',
      },
    };
    const textAck = await service.handle(
      { type: 'evidence.submit', requestId: 'metadata-text', payload: textPayload },
      manifest,
    );
    const textReplay = await service.handle(
      { type: 'evidence.submit', requestId: 'metadata-text', payload: textPayload },
      manifest,
    );
    const invalid = [
      { strokes: [[{ x: 1, y: 2 }]] },
      { childName: 'Pessoa' },
      { handwriting: { strokes: [[{ x: 1, y: 2 }]] } },
    ];
    let rejected = 0;
    for (const [index, metadata] of invalid.entries()) {
      try {
        await service.handle(
          { type: 'evidence.submit', requestId: `invalid-${index}`, payload: { ...payload, metadata } },
          manifest,
        );
      } catch {
        rejected++;
      }
    }
    const writing = [];
    for (const [id, skill, key, value] of [
      ['aprincar.write-a', 'writing.trace-letter', 'symbol', 'A'],
      ['aprincar.prewriting-trails', 'motor.prewriting.lines', 'traceKey', 'linha'],
    ] as const) {
      const writer = createGameServices(profileId, id, 'official');
      const legacy = { id, version: '1.1.1', contributes: { skills: [skill] }, permissions: [] };
      await writer.handle({ type: 'session.start' }, legacy);
      const accepted = await writer.handle(
        {
          type: 'evidence.submit',
          requestId: 'legacy-' + key,
          payload: {
            skillId: skill,
            result: 'success',
            metadata: { [key]: value },
          },
        },
        legacy,
      );
      writing.push((await db.evidence.get(accepted.evidenceId)).metadata);
      await writer.finish();
    }
    const events = await db.evidence.where('[profileId+skillId]').equals([profileId, skillId]).toArray();
    return {
      rejected,
      changedReplayRejected,
      sameAck: ack.evidenceId === replay.evidenceId,
      textSameAck: textAck.evidenceId === textReplay.evidenceId,
      textId: textAck.evidenceId,
      writing,
      events,
    };
  }, process.cwd());
  expect(result.rejected).toBe(3);
  expect(result.changedReplayRejected).toBe(true);
  expect(result.sameAck).toBe(true);
  expect(result.textSameAck).toBe(true);
  expect(result.events).toHaveLength(3);
  expect(result.events.find((entry: any) => entry.id === 'old').metadata).toEqual({
    sourceX: 123,
    assessment: 'histórico preservado',
  });
  expect(result.events.find((entry: any) => entry.id === result.textId).metadata).toEqual({ level: 2 });
  expect(
    result.events.find((entry: any) => entry.id !== 'old' && entry.id !== result.textId).metadata,
  ).toEqual({
    level: 1,
    target: 3,
    selected: 3,
    interaction: 'tap',
  });
  expect(result.writing).toEqual([{ symbol: 'A' }, { traceKey: 'linha' }]);
});

test('the host retains only game-specific text while binding retries to the original request', async ({
  page,
}) => {
  await page.goto('/');
  const data = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'text-minimization';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 6,
      createdAt: new Date().toISOString(),
    });
    const gameId = 'aprincar.color-match';
    const skillId = 'perception.colors.match';
    const manifest = { id: gameId, version: '1.1.0', contributes: { skills: [skillId] }, permissions: [] };
    const old = {
      id: 'prior-text',
      profileId,
      sessionId: 'old',
      gameId,
      skillId,
      metadata: { level: 1, selected: 'antes', target: 'anterior', traceKey: 'modelo antigo' },
      result: 'observed',
      independent: false,
      assistance: 'none',
      difficulty: 0.5,
      confidence: 0.25,
      occurredAt: new Date().toISOString(),
    };
    await db.evidence.add(old);
    const first = createGameServices(profileId, gameId, 'official');
    await first.handle({ type: 'session.start' }, manifest);
    const metadata = {
      target: 'sky',
      selected: 'Pessoa Teste',
      symbol: 'A',
      traceKey: 'li',
      targetId: 'mala',
      catalogVersion: '1',
      mechanic: 'word',
      interaction: 'drag',
      level: 3,
    };
    const message = {
      type: 'evidence.submit',
      requestId: 'text-a',
      payload: { skillId, result: 'failure', independent: true, assistance: 'none', attempts: 1, metadata },
    };
    const ack = await first.handle(message, manifest);
    await first.finish();
    const before = await db.skillStates.toArray();
    const service = createGameServices(profileId, gameId, 'official');
    const next = { ...manifest, version: '1.1.28' };
    const replay = await service.handle(message, next);
    let conflict = '';
    try {
      await service.handle(
        { ...message, payload: { ...message.payload, metadata: { ...metadata, selected: 'Outra Pessoa' } } },
        next,
      );
    } catch (error) {
      conflict = String(error);
    }
    const after = await db.skillStates.toArray();
    await service.handle({ type: 'session.start' }, next);
    const accepted = await service.handle(
      {
        ...message,
        requestId: 'text-b',
        payload: {
          ...message.payload,
          result: 'success',
          metadata: { target: 'sky', selected: 'sky', level: 3, interaction: 'tap' },
        },
      },
      next,
    );
    await service.finish();
    return {
      ack,
      replay,
      accepted,
      conflict,
      old,
      before,
      after,
      rows: await db.evidence.toArray(),
      receipts: await db.mutationReceipts.toArray(),
      rewards: await db.rewards.count(),
    };
  }, process.cwd());
  expect(data.ack).toMatchObject({ accepted: true, evidenceId: expect.any(String) });
  expect(data.replay).toEqual(data.ack);
  expect(data.conflict).toMatch(/Request ID reused for a different mutation/);
  expect(data.after).toEqual(data.before);
  expect(data.rows).toHaveLength(3);
  expect(data.receipts).toHaveLength(2);
  expect(data.rewards).toBe(0);
  expect(data.rows.find((r: any) => r.id === data.old.id)).toEqual(data.old);
  expect(data.rows.find((r: any) => r.id === data.ack.evidenceId).metadata).toEqual({
    level: 3,
    target: 'sky',
    interaction: 'drag',
  });
  expect(data.rows.find((r: any) => r.id === data.accepted.evidenceId).metadata).toEqual({
    level: 3,
    target: 'sky',
    selected: 'sky',
    interaction: 'tap',
  });
  expect(JSON.stringify([data.rows, data.receipts])).not.toMatch(/Pessoa Teste|Outra Pessoa/);
});

test('legacy color drops outside the slots get an idempotent neutral acknowledgement and no award', async ({
  page,
}) => {
  await page.goto('/');
  const data = await page.evaluate(async (root) => {
    const load = new Function('url', 'return import(url)') as (url: string) => Promise<any>;
    const { db } = await load(`/@fs${root}/packages/storage/src/index.ts`);
    const { createGameServices } = await load('/src/game-services.ts');
    const profileId = 'legacy-color-drop',
      gameId = 'aprincar.color-match',
      skillId = 'perception.colors.match';
    await db.profiles.add({
      id: profileId,
      name: 'Teste',
      avatar: '⭐',
      age: 5,
      createdAt: new Date().toISOString(),
    });
    const responses = [];
    const rejected = async (action: () => Promise<unknown>) => {
      try {
        await action();
        return '';
      } catch (error) {
        return String(error);
      }
    };
    for (const version of ['1.1.0', '1.1.1']) {
      const host = createGameServices(profileId, gameId, 'official');
      const manifest = { id: gameId, version, contributes: { skills: [skillId] }, permissions: [] };
      const metadata = { level: 1, target: 'coral', selected: null, interaction: 'drag' };
      const payload = {
        skillId,
        result: 'failure',
        independent: true,
        assistance: 'none',
        difficulty: 0.2 + 0.045,
        confidence: 0.8,
        attempts: 1,
        metadata,
      };
      const drop = { type: 'evidence.submit', requestId: 'outside-' + version, payload };
      const noSession = await rejected(() => host.handle(drop, manifest));
      await host.handle({ type: 'session.start' }, manifest);
      const [first, concurrent] = await Promise.all([
        host.handle(drop, manifest),
        host.handle(drop, manifest),
      ]);
      const conflict = await rejected(() =>
        host.handle({ ...drop, payload: { ...payload, metadata: { ...metadata, target: 'sky' } } }, manifest),
      );
      const invalidProof = await rejected(() =>
        host.handle(
          {
            type: 'reward.request',
            requestId: 'reward-' + version,
            payload: { amount: 1, proofVersion: 2, evidenceId: drop.requestId },
          },
          manifest,
        ),
      );
      await host.finish();
      const restored = createGameServices(profileId, gameId, 'official');
      const replay = await restored.handle(drop, manifest);
      responses.push({ first, concurrent, conflict, invalidProof, noSession, replay });
    }
    const counts = await Promise.all([
      db.evidence.count(),
      db.skillStates.count(),
      db.rewards.count(),
      db.mutationReceipts.count(),
    ]);
    return { responses, counts };
  }, process.cwd());
  expect(data.counts).toEqual([0, 0, 0, 2]);
  for (const result of data.responses) {
    expect(result.noSession).toMatch(/Start a session/);
    expect(result.conflict).toMatch(/Request ID reused/);
    expect(result.invalidProof).toMatch(/evidence/i);
    expect(result.first).toEqual({ accepted: true, affectsProgress: false });
    expect(result.concurrent).toEqual(result.first);
    expect(result.replay).toEqual(result.first);
  }
});
