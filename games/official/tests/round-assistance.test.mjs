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
    aprincar: { evidence: { submit(payload) { evidence.push(payload); } } },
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
