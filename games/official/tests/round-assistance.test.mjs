import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../src/common/base-scene.js', import.meta.url), 'utf8');

function sceneFixture() {
  const evidence = [];
  const window = { APRINCAR_GAME_CONFIG: {}, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} } };
  vm.runInNewContext(code, {
    window,
    Phaser: { Scene: class {} },
    aprincar: { evidence: { submit(payload) { evidence.push(payload); return { accepted: true }; } } },
  });
  const scene = new window.AprincarBaseScene();
  scene.input = { off() {} };
  scene.add = { container: () => ({ destroy() {} }) };
  scene.statusText = { setText() {} };
  return { scene, evidence, window };
}

test('retry without a shown cue remains nonindependent without claiming a cue', async () => {
  const { scene, evidence } = sceneFixture();
  for (let i = 0; i < 2; i++) await scene.recordOutcome('failure');
  scene.showRoundAssistance();
  await scene.recordOutcome('success');
  assert.equal(evidence[2].assistance, 'none');
  assert.equal(evidence[2].independent, false);
  assert.equal(evidence[2].metadata.retry, true);
  assert.equal(evidence[2].metadata.visualCueShown, false);
});

test('a real choice cue starts only after rendering and clears for the next round', async () => {
  const { scene, evidence, window } = sceneFixture();
  const target = { kind: 'choice', value: 2 };
  scene.challenge = { answer: 2 };
  scene.testTargets.push(target);
  const hint = { active: true };
  let killed = false;
  scene.tweens = { killTweensOf(item) { assert.equal(item, hint); killed = true; } };
  await scene.recordOutcome('failure');
  await scene.recordOutcome('failure');
  scene.showRoundAssistance();
  assert.equal(scene.roundVisualCueShown, false);
  window.AprincarFeedback = { showAssistanceHint(_, selected) { assert.equal(selected, target); return hint; } };
  scene.showRoundAssistance();
  await scene.recordOutcome('success');
  assert.equal(evidence[1].assistance, 'none');
  assert.equal(evidence[1].metadata.visualCueShown, false);
  assert.equal(evidence[2].assistance, 'visual-cue');
  assert.equal(evidence[2].metadata.visualCueShown, true);
  scene.clearRound();
  await scene.recordOutcome('success');
  assert.equal(killed, true);
  assert.equal(evidence[3].assistance, 'none');
  assert.equal(evidence[3].independent, true);
  assert.equal(evidence[3].metadata.retry, false);
  assert.equal(evidence[3].metadata.visualCueShown, false);
});

test('success remains pending until both acknowledgements arrive', async () => {
  let acceptEvidence, acceptReward, rewardPayload;
  const evidence = new Promise(resolve => { acceptEvidence = resolve; });
  const reward = new Promise(resolve => { acceptReward = resolve; });
  const window = { APRINCAR_GAME_CONFIG: { mode: 'test' }, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} }, setTimeout() { throw new Error('must not advance before confirmation'); } };
  vm.runInNewContext(code, { window, Phaser: { Scene: class {} }, aprincar: { evidence: { submit: () => evidence }, rewards: { request: payload => { rewardPayload = payload; return reward; } } }, console });
  const scene = new window.AprincarBaseScene();
  const messages = [];
  scene.statusText = { setText: value => messages.push(value) };
  scene.starText = { setText() {} };
  scene.gameFeedback = { dataset: {}, removeAttribute() {} };
  scene.challenge = {};
  const pending = scene.submitResult(true);
  assert.equal(messages.at(-1), 'Guardando resposta...');
  assert.equal(scene.stars, 0);
  acceptEvidence({ accepted: true, evidenceId: 'confirmed-evidence' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(rewardPayload.evidenceId, 'confirmed-evidence');
  assert.equal(rewardPayload.proofVersion, 2);
  assert.equal(scene.stars, 0);
  acceptReward(null);
  assert.equal(await pending, false);
  assert.equal(scene.stars, 0);
  assert.equal(scene.locked, true);
  assert.equal(messages.at(-1), 'Registro não confirmado. Saia e tente de novo.');
});

test('rejected evidence or an acknowledgement without proof never reports success or asks for reward', async () => {
  for (const evidenceResponse of [Promise.reject(new Error('offline')), Promise.resolve({ demo: true }), Promise.resolve({ accepted: true })]) {
    let rewardRequests = 0;
    const window = { APRINCAR_GAME_CONFIG: {}, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} } };
    vm.runInNewContext(code, { window, Phaser: { Scene: class {} }, aprincar: { evidence: { submit: () => evidenceResponse }, rewards: { request: () => { rewardRequests++; } } }, console });
    const scene = new window.AprincarBaseScene();
    const messages = [];
    scene.statusText = { setText: value => messages.push(value) };
    scene.challenge = {};
    assert.equal(await scene.submitResult(true), false);
    assert.equal(rewardRequests, 0);
    assert.equal(scene.stars, 0);
    assert.equal(messages.includes('Muito bem!'), false);
  }
});

test('scene shutdown while evidence is pending never requests a reward or advances', async () => {
  let acceptEvidence;
  let rewards = 0;
  const evidence = new Promise((resolve) => { acceptEvidence = resolve; });
  const callbacks = new Map();
  const window = { APRINCAR_GAME_CONFIG: {}, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} }, setTimeout() {} };
  vm.runInNewContext(code, { window, Phaser: { Scene: class {} }, aprincar: {
    session: { start: async () => ({}) },
    evidence: { submit: () => evidence }, rewards: { request: () => { rewards++; return { granted: true }; } },
  }, console });
  const scene = new window.AprincarBaseScene();
  scene.events = { once: (name, callback) => callbacks.set(name, callback) };
  scene.cameras = { main: { setBackgroundColor() {} } };
  scene.createChrome = () => {};
  scene.nextRound = () => {};
  scene.statusText = { setText() {} };
  scene.starText = { setText() {} };
  scene.challenge = {};
  await scene.create();
  const pending = scene.submitResult(true);
  callbacks.get('shutdown')?.();
  acceptEvidence({ accepted: true, evidenceId: 'receipt' });
  assert.equal(await pending, false);
  assert.equal(rewards, 0);
  assert.equal(scene.stars, 0);
});

test('shutdown during reward acknowledgement cannot update the next scene or advance', async () => {
  let acceptReward;
  const reward = new Promise((resolve) => { acceptReward = resolve; });
  const callbacks = new Map();
  let advances = 0;
  const window = { APRINCAR_GAME_CONFIG: {}, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} }, setTimeout() { advances++; } };
  vm.runInNewContext(code, { window, Phaser: { Scene: class {} }, aprincar: {
    session: { start: async () => ({}) },
    evidence: { submit: async () => ({ accepted: true, evidenceId: 'receipt' }) },
    rewards: { request: () => reward },
  }, console });
  const scene = new window.AprincarBaseScene();
  scene.events = { once: (name, callback) => callbacks.set(name, callback) };
  scene.cameras = { main: { setBackgroundColor() {} } };
  scene.createChrome = () => {};
  scene.nextRound = () => {};
  scene.statusText = { setText() {} };
  scene.starText = { setText() {} };
  scene.challenge = {};
  await scene.create();
  const pending = scene.submitResult(true);
  await new Promise((resolve) => setImmediate(resolve));
  callbacks.get('shutdown')();
  await scene.create();
  acceptReward({ granted: true });
  assert.equal(await pending, false);
  assert.equal(scene.stars, 0);
  assert.equal(advances, 0);
});

test('a pause without shutdown does not discard a confirmed response', async () => {
  let acceptEvidence;
  const evidence = new Promise((resolve) => { acceptEvidence = resolve; });
  const callbacks = new Map();
  let rewards = 0;
  let scheduled = 0;
  const window = { APRINCAR_GAME_CONFIG: {}, APRINCAR_BRAND: {}, AprincarInstructions: { stop() {} }, setTimeout() { scheduled++; } };
  vm.runInNewContext(code, { window, Phaser: { Scene: class {} }, aprincar: {
    session: { start: async () => ({}) },
    evidence: { submit: () => evidence }, rewards: { request: () => { rewards++; return { granted: true }; } },
  }, console });
  const scene = new window.AprincarBaseScene();
  scene.events = { once: (name, callback) => callbacks.set(name, callback) };
  scene.cameras = { main: { setBackgroundColor() {} } };
  scene.createChrome = () => {};
  scene.nextRound = () => {};
  scene.statusText = { setText() {} };
  scene.starText = { setText() {} };
  scene.challenge = {};
  await scene.create();
  const pending = scene.submitResult(true);
  callbacks.get('pause')?.();
  acceptEvidence({ accepted: true, evidenceId: 'receipt' });
  assert.equal(await pending, true);
  assert.equal(rewards, 1);
  assert.equal(scheduled, 1);
});
