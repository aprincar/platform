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
    const events = await db.evidence.where('[profileId+skillId]').equals([profileId, skillId]).toArray();
    return {
      rejected,
      changedReplayRejected,
      sameAck: ack.evidenceId === replay.evidenceId,
      textSameAck: textAck.evidenceId === textReplay.evidenceId,
      textId: textAck.evidenceId,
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
    symbol: 'A',
    traceKey: 'linha',
  });
});
