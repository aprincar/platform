import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/runtime/sdk-bridge.js', import.meta.url), 'utf8')
  .replace('REQUEST_TIMEOUT_MS=15000', 'REQUEST_TIMEOUT_MS=40')
  .replace('setTimeout(r,350)', 'setTimeout(r,5)');

function fixture(handler, connect = true, standalone = false) {
  let listener;
  const sent = [];
  const window = { parent: {}, dispatchEvent() {} };
  if (standalone) window.parent = window;
  const port = {
    start() {},
    postMessage(message) {
      if (message.requestId) {
        sent.push(structuredClone(message));
        handler?.(message, port, sent.length);
      }
    },
  };
  const context = { window, addEventListener: (_, cb) => { listener = cb; }, setTimeout, clearTimeout,
    structuredClone, crypto, CustomEvent: class {} };
  vm.runInNewContext(source, context);
  const attach = () => listener({ source: window.parent, data: { type: 'APRINCAR_CONNECT', protocolVersion: 1 }, ports: [port] });
  if (connect) attach();
  return { api: window.aprincar, sent, attach };
}

test('retries an unacknowledged mutation with the same ID and immutable payload', async () => {
  const { api, sent } = fixture((message, port, count) => {
    if (count === 2) port.onmessage({ data: { type: 'host.response', requestId: message.requestId, ok: true, payload: { accepted: true } } });
  });
  const payload = { skillId: 'math.counting.1-10', result: 'success', metadata: { level: 1 } };
  const result = api.evidence.submit(payload, 'stable-attempt');
  await new Promise(resolve => setTimeout(resolve, 5));
  payload.metadata.level = 99;
  assert.equal((await result).accepted, true);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].requestId, 'stable-attempt');
  assert.deepEqual(sent[1], sent[0]);
});

test('does not retry explicit rejection or non-mutating requests', async () => {
  const rejected = fixture((message, port) => port.onmessage({ data: { type: 'host.response', requestId: message.requestId, ok: false, error: 'denied' } }));
  await assert.rejects(rejected.api.rewards.request({ amount: 1 }), /denied/);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(rejected.sent.length, 1);
  const silent = fixture();
  await assert.rejects(silent.api.storage.get('key'), /timed out/);
  assert.equal(silent.sent.length, 1);
});

test('a first acknowledgement or a channel error cancels the scheduled retry', async () => {
  const accepted = fixture((message, port) => port.onmessage({ data: { type: 'host.response', requestId: message.requestId, ok: true, payload: { accepted: true } } }));
  await accepted.api.evidence.submit({ result: 'success' });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(accepted.sent.length, 1);
  let channel;
  const disconnected = fixture((_, port) => { channel = port; });
  const pending = disconnected.api.rewards.request({ amount: 1 });
  // The retry is a 5 ms timer here, so do not race it with another timer.
  await new Promise(resolve => setImmediate(resolve));
  channel.onmessageerror();
  await assert.rejects(pending, /connection failed/);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(disconnected.sent.length, 1);
});

test('standalone demo remains explicitly unconfirmed', async () => {
  const demo = fixture(undefined, false, true);
  assert.equal((await demo.api.evidence.submit({ result: 'success' })).demo, true);
  assert.equal(demo.api.demoEvents.length, 1);
});

test('embedded startup cannot fall back to demo while waiting for the host', async () => {
  const game = fixture((message, port) => {
    port.onmessage({ data: { type: 'host.response', requestId: message.requestId, ok: true, payload: { sessionId: 'real' } } });
  }, false);
  const start = game.api.session.start();
  await new Promise(resolve => setTimeout(resolve, 10));
  game.attach();
  assert.equal((await start).sessionId, 'real');
  assert.deepEqual(game.sent.map(message => message.type), ['session.start']);
  assert.equal(game.api.demoEvents.length, 0);
});

test('a missing embedded host fails closed and does not invent a session', async () => {
  const game = fixture(undefined, false);
  await assert.rejects(game.api.session.start(), /connection timed out/);
  assert.equal(game.api.demoEvents.length, 0);
});

test('painting mutation retries with the same request id and immutable content', async () => {
  const { api, sent } = fixture((message, port, count) => {
    if (count === 2) port.onmessage({ data: { type: 'host.response', requestId: message.requestId, ok: true, payload: { saved: true } } });
  });
  const drawing = { version: 3, strokes: [] };
  const pending = api.storage.paintCommit('save', 'synthetic', drawing, false, null);
  await new Promise(resolve => setTimeout(resolve, 5));
  drawing.strokes.push({ color: 1 });
  assert.equal((await pending).saved, true);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
});
