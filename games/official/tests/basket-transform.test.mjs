import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { basketSkillFor, createSeededRandom, generateBasketChallenge } from '../src/challenges/index.mjs';

const window = {
  AprincarConstants: { C: {} },
  AprincarInputGestures: {},
  AprincarBaseScene: class {},
  createAprincarPhaserConfig(Scene) { window.Scene = Scene; }
};
vm.runInNewContext(readFileSync(new URL('../src/games/fruit-basket.js', import.meta.url), 'utf8'),
  { window, Phaser: {Game: class {}}, basketSkillFor });

// Keep the real fruit identity, moves and evaluation. Stub only rendering and SDK delivery.
function basket(challenge) {
  const scene = new window.Scene();
  scene.challenge = challenge;
  scene.basket = [];
  scene.syncBasket = () => { scene.selected = scene.basket.length; };
  scene.restoreFruit = () => {};
  scene.recordOutcome = (result, metadata, options) => ({result, metadata, options});
  scene.submitResult = (ok, metadata) => scene.recordEvidence(ok, metadata);
  const fruits = Array.from({length:10}, () => {
    const data = new Map();
    return {container: {getData: key => data.get(key), setData: (key,value) => data.set(key,value)}};
  });
  for (const fruit of fruits.slice(0, challenge.startCount)) scene.placeFruit(fruit);
  scene.moves = {added:0, removed:0};
  const add = () => scene.placeFruit(fruits.find(fruit => !scene.basket.includes(fruit)));
  const remove = () => scene.removeFruit(scene.basket.at(-1));
  return {scene, add, remove};
}

test('basket validates initial state, net movement and direction across 20 seeds per operation', () => {
  for (const level of [3, 5, 7, 10, 11]) for(let seed=1;seed<=20;seed++) {
    const challenge = generateBasketChallenge({rng:createSeededRandom(seed), seed, level});
    const {scene, add, remove} = basket(challenge);
    const subtract = challenge.operation === 'subtract';
    const step = subtract ? remove : add;
    assert.equal(scene.checkCollection().result, 'failure');
    for(let i=0;i<challenge.change;i++) step();
    const direct = scene.checkCollection();
    assert.equal(direct.result,'success');
    assert.equal(direct.options.skillId,basketSkillFor(challenge));
    assert.equal(direct.options.independent, undefined, 'default retry and hint checks must still apply');
    const picked = scene.basket[0];
    const moves = scene.moves.added;
    scene.placeFruit(picked);
    assert.equal(scene.moves.added,moves);
    assert.equal(scene.basket.length, new Set(scene.basket).size);
    if (challenge.answer < 10) {
      add();
      assert.equal(scene.checkCollection().result,'failure');
      remove();
    } else {
      remove();
      assert.equal(scene.checkCollection().result,'failure');
      add();
    }
    const corrected = scene.checkCollection();
    assert.equal(corrected.result,'success');
    if(challenge.operation!=='collect') assert.equal(corrected.options.independent,false);
    scene.moves.added++;
    assert.equal(scene.checkCollection().result, 'failure', 'a matching final count alone is insufficient');
  }
});

test('a future subtraction ending at zero needs the actual removal, even with a duplicate gesture', () => {
  const {scene} = basket({operation:'subtract', startCount:1, change:1, answer:0});
  const [fruit] = scene.basket;
  assert.equal(scene.checkCollection().result,'failure');
  scene.removeFruit(fruit);
  scene.removeFruit(fruit);
  assert.equal(scene.moves.removed,1);
  assert.equal(scene.checkCollection().result,'success');
});
