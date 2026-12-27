import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test('evidence acknowledgement stays incremental after 10k same-skill events without drifting from full scoring', async ({
  page,
}, info) => {
  test.setTimeout(480000);
  // Isolate the ACK from Home's live queries on the same origin. The client
  // loads the actual host and persistence modules from the local dev server.
  await page.route('**/write-probe.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Write probe</title>' }),
  );
  await page.goto('/write-probe.html');
  const report = await page.evaluate(async (root) => {
    const load = (url: string) => import(/* @vite-ignore */ url);
    const { db } = await load('/@fs' + root + '/packages/storage/src/index.ts');
    const { ProgressEngine } = await load('/@fs' + root + '/packages/progress-engine/src/index.ts');
    const { createGameServices } = await load('/src/game-services.ts');
    const gameId = 'aprincar.counting-animals';
    const skillId = 'math.counting.1-10';
    const manifest = { id: gameId, permissions: [], contributes: { skills: [skillId] } };
    const before = Date.now() - 86400000;
    const engine = new ProgressEngine();
    const samples: number[] = [],
      startTimes: number[] = [],
      first: number[] = [],
      reads: number[] = [];
    const getAll = IDBIndex.prototype.getAll;
    let scanned = 0;
    IDBIndex.prototype.getAll = function (...args) {
      if (this.objectStore.name === 'evidence' && this.objectStore.transaction.mode === 'readwrite')
        scanned++;
      return Reflect.apply(getAll, this, args);
    };
    const key = (profileId: string) => db.evidence.where('[profileId+skillId]').equals([profileId, skillId]);
    const check = async (profileId: string) => {
      const rows = await key(profileId).toArray();
      const state = await db.skillStates.get([profileId, skillId]);
      if (JSON.stringify(state) !== JSON.stringify(engine.calculate(profileId, skillId, rows)))
        throw new Error('Stored score diverged from full history');
    };
    const submit = (i: number) => ({
      type: 'evidence.submit',
      requestId: 'write-' + i,
      payload: {
        skillId,
        result: i % 4 === 0 ? 'failure' : 'success',
        independent: i % 7 !== 0,
        assistance: i % 7 === 0 ? 'hint' : 'none',
        attempts: i % 5 === 0 ? 2 : 1,
        difficulty: 0.4,
        confidence: 0.8,
      },
    });
    for (let p = 0; p < 3; p++) {
      const profileId = 'writer-' + p;
      await db.profiles.add({
        id: profileId,
        name: 'Teste',
        avatar: '⭐',
        age: 5,
        createdAt: new Date(before).toISOString(),
      });
      const events = Array.from({ length: 10000 }, (_, i) => ({
        id: profileId + '-' + i,
        profileId,
        gameId: i % 3 === 0 ? 'aprincar.fruit-basket' : gameId,
        sessionId: 'historical-' + Math.floor(i / 7),
        skillId,
        result: i % 19 === 0 ? 'observed' : i % 6 === p ? 'failure' : 'success',
        independent: i % 5 !== 0,
        assistance: i % 5 === 0 ? 'hint' : 'none',
        confidence: 0.7,
        difficulty: 0.5,
        attempts: 1,
        ...(i % 37 ? { independenceExplicit: true, attemptsExplicit: true } : {}),
        trust: i % 17 === 0 ? 'community' : i % 97 === 0 ? 'experimental' : 'official',
        occurredAt: new Date(before - Math.floor(i / 7) * 60000).toISOString(),
      }));
      await db.evidence.bulkAdd(events);
      await db.skillStates.put(engine.calculate(profileId, skillId, events));
      const services = createGameServices(profileId, gameId, 'official');
      const started = performance.now();
      await services.handle({ type: 'session.start' }, manifest);
      startTimes.push(performance.now() - started);
      for (let i = 0; i < 15; i++) {
        const message = submit(i);
        scanned = 0;
        const t = performance.now();
        const ack = await services.handle(message, manifest);
        const elapsed = performance.now() - t;
        samples.push(elapsed);
        if (i === 0) first.push(elapsed);
        reads.push(scanned);
        if (!ack.accepted || !ack.affectsProgress || !ack.evidenceId)
          throw new Error('Missing write acknowledgement');
        if (i === 0 || i === 14) {
          await check(profileId);
          const replay = await services.handle(message, manifest);
          if (replay.evidenceId !== ack.evidenceId || (await key(profileId).count()) !== 10001 + i)
            throw new Error('Replay duplicated a write');
        }
      }
      // Abort after both evidence.add() and skillStates.put(). The next
      // attempt must continue from the last committed snapshot and receipt.
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args) {
        if (this.name === 'mutationReceipts') throw new DOMException('Fixture: full', 'QuotaExceededError');
        return Reflect.apply(add, this, args);
      };
      let aborted = false;
      try {
        await services.handle(submit(15), manifest);
      } catch (error) {
        if (!(error instanceof Error) || error.name !== 'QuotaExceededError') throw error;
        aborted = true;
      } finally {
        IDBObjectStore.prototype.add = add;
      }
      if (!aborted || (await key(profileId).count()) !== 10015) throw new Error('Failed write persisted');
      await check(profileId);
      scanned = 0;
      await services.handle(submit(15), manifest);
      if (scanned) throw new Error('Aborted transaction changed the committed snapshot');
      await check(profileId);
      const concurrent = createGameServices(profileId, gameId, 'official');
      await concurrent.handle({ type: 'session.start' }, manifest);
      await concurrent.handle(submit(16), manifest);
      scanned = 0;
      await services.handle(submit(17), manifest);
      if (!scanned) throw new Error('Concurrent insertion did not invalidate cached progress');
      await check(profileId);
      await concurrent.finish();
      await services.finish();
      if ((await key(profileId).count()) !== 10018) throw new Error('Wrong per-profile total');
    }
    IDBIndex.prototype.getAll = getAll;
    return {
      samples,
      startTimes,
      first,
      reads,
      p95Ms: [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1],
    };
  }, process.cwd());
  writeFileSync(info.outputPath('writes.json'), JSON.stringify(report));
  console.log(JSON.stringify(report));
  expect(report.samples).toHaveLength(45);
  expect(Math.max(...report.samples), 'Local evidence ACK in milliseconds').toBeLessThanOrEqual(100);
  expect(report.reads.filter((n) => n > 0)).toHaveLength(0);
});
