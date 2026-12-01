import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiteracyHost } from '../src/challenges/literacy-host.mjs';

test('draft uses session lifecycle but cannot submit evidence or rewards', async () => {
  const calls = [];
  const host = createLiteracyHost({
    session: {
      start: async p => { calls.push(['start', p]); return {sessionId:'fixture'}; },
      abandon: async p => { calls.push(['abandon', p]); },
    },
  });
  assert.equal(await host.start('word'), true);
  assert.equal(await host.start('word'), true);
  assert.equal(await host.finish(), true);
  assert.equal(await host.finish(), false);
  assert.deepEqual(calls.map(([type]) => type), ['start', 'abandon']);
});

test('exit while starting finishes only after session start resolves', async () => {
  let release;
  const calls = [];
  const host = createLiteracyHost({
    session: {
      start: () => new Promise(resolve => { calls.push('start'); release = resolve; }),
      abandon: async () => { calls.push('abandon'); },
    },
  });
  const start = host.start('listen');
  const finish = host.finish();
  await Promise.resolve();
  assert.deepEqual(calls, ['start']);
  release({sessionId:'fixture'});
  await start;
  await finish;
  assert.deepEqual(calls, ['start','abandon']);
  assert.equal(host.state,'finished');
});
