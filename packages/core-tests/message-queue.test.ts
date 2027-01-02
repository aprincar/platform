import test from 'node:test';
import assert from 'node:assert/strict';
import { createMessageQueue } from '../extension-host/src/message-queue.ts';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('limits queued operations and recovers after a failed operation', async () => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const events: string[] = [];
  const queue = createMessageQueue(2);
  assert.equal(
    queue.enqueue(async () => {
      events.push('first');
      await blocked;
    }),
    true,
  );
  assert.equal(
    queue.enqueue(async () => {
      events.push('second');
      throw new Error('failed');
    }),
    true,
  );
  assert.equal(
    queue.enqueue(async () => {
      events.push('rejected');
    }),
    false,
  );
  await tick();
  assert.deepEqual(events, ['first']);
  release();
  await queue.drain();
  assert.deepEqual(events, ['first', 'second']);
  assert.equal(
    queue.enqueue(async () => {
      events.push('third');
    }),
    true,
  );
  await queue.drain();
  assert.deepEqual(events, ['first', 'second', 'third']);
});
