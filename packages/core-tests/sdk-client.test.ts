import test from 'node:test';
import assert from 'node:assert/strict';
import { AprincarGameClient } from '../extension-sdk/src/client.ts';
import { PROTOCOL_VERSION } from '../extension-sdk/src/protocol.ts';

test('capability request forwards the capability payload to the host', async () => {
  const fakeWindow = new EventTarget();
  Object.assign(globalThis, { window: fakeWindow });

  const client = new AprincarGameClient();
  const channel = new MessageChannel();
  const received: any[] = [];
  channel.port2.onmessage = (event) => {
    received.push(event.data);
    if (event.data?.requestId) {
      channel.port2.postMessage({
        type: 'host.response',
        requestId: event.data.requestId,
        ok: true,
        payload: { recognized: true },
      });
    }
  };
  channel.port2.start();

  fakeWindow.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'APRINCAR_CONNECT', protocolVersion: PROTOCOL_VERSION },
      ports: [channel.port1],
    }),
  );

  const strokes = [
    [
      { x: 0.1, y: 0.9 },
      { x: 0.5, y: 0.1 },
    ],
  ];
  const result = await client.capability.request('handwriting.evaluate', { symbol: 'A', strokes });
  assert.deepEqual(result, { recognized: true });

  const capabilityMessage = received.find((message) => message.type === 'capability.request');
  assert.deepEqual(capabilityMessage.payload, {
    name: 'handwriting.evaluate',
    payload: { symbol: 'A', strokes },
  });

  channel.port1.close();
  channel.port2.close();
});

test('host requests time out and release the pending SDK request', async () => {
  const fakeWindow = new EventTarget();
  Object.assign(globalThis, { window: fakeWindow });

  const client = new AprincarGameClient(20);
  const channel = new MessageChannel();
  channel.port2.onmessage = () => {
    // Deliberately simulate a host that never answers the request.
  };
  channel.port2.start();
  fakeWindow.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'APRINCAR_CONNECT', protocolVersion: PROTOCOL_VERSION },
      ports: [channel.port1],
    }),
  );

  await assert.rejects(client.rewards.request({ reason: 'test', amount: 1 }), /timed out/);
  channel.port1.close();
  channel.port2.close();
});

test('callers can reuse a stable request ID after an unconfirmed response', async () => {
  const fakeWindow = new EventTarget();
  Object.assign(globalThis, { window: fakeWindow });
  const client = new AprincarGameClient(30);
  const channel = new MessageChannel();
  const ids: string[] = [];
  channel.port2.onmessage = (event) => {
    if (!event.data?.requestId) return;
    ids.push(event.data.requestId);
    if (ids.length === 2)
      channel.port2.postMessage({
        type: 'host.response',
        requestId: event.data.requestId,
        ok: true,
        payload: { accepted: true },
      });
  };
  channel.port2.start();
  fakeWindow.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'APRINCAR_CONNECT', protocolVersion: PROTOCOL_VERSION },
      ports: [channel.port1],
    }),
  );
  const payload = { skillId: 'math.counting.1-10', result: 'success' };
  const first = client.evidence.submit(payload, 'stable-attempt');
  await assert.rejects(client.evidence.submit(payload, 'stable-attempt'), /already pending/);
  await assert.rejects(first, /timed out/);
  assert.deepEqual(await client.evidence.submit(payload, 'stable-attempt'), { accepted: true });
  assert.deepEqual(ids, ['stable-attempt', 'stable-attempt']);
  channel.port1.close();
  channel.port2.close();
});
