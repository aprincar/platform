import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { games } from '../src/config/games.mjs';

const runtime = fs.readFileSync(new URL('../src/runtime/phaser-runtime.js', import.meta.url), 'utf8');
const three = fs.readFileSync(new URL('../src/runtime/three-runtime.js', import.meta.url), 'utf8');
const brand = fs.readFileSync(new URL('../src/runtime/brand.js', import.meta.url), 'utf8');
const fruitBasket = fs.readFileSync(new URL('../src/games/fruit-basket.js', import.meta.url), 'utf8');
const blockTower = fs.readFileSync(new URL('../src/games/block-tower.js', import.meta.url), 'utf8');
const paintSource = fs.readFileSync(new URL('../src/games/paint-free.js', import.meta.url), 'utf8');
const browserHarness = fs.readFileSync(new URL('./browser-harness.mjs', import.meta.url), 'utf8');
const registryBuilder = fs.readFileSync(new URL('../scripts/build-registry.mjs', import.meta.url), 'utf8');
const prewriting = fs.readFileSync(new URL('../src/games/prewriting-trails.js', import.meta.url), 'utf8');
const printLettersSource = fs.readFileSync(new URL('../src/games/print-letters.js', import.meta.url), 'utf8');
const cursiveSource = fs.readFileSync(new URL('../src/games/cursive-letters.js', import.meta.url), 'utf8');
const guidedPaintingSource = fs.readFileSync(new URL('../src/games/guided-painting.js', import.meta.url), 'utf8');
const traceToolsSource = fs.readFileSync(new URL('../src/common/trace-tools.js', import.meta.url), 'utf8');
const baseSceneSource = fs.readFileSync(new URL('../src/common/base-scene.js', import.meta.url), 'utf8');
const sdkBridgeSource = fs.readFileSync(new URL('../src/runtime/sdk-bridge.js', import.meta.url), 'utf8');

test('reward persistence requires acknowledgement and SDK host requests have bounded lifetimes', () => {
  assert.match(baseSceneSource, /rewardStatus: 'pending'/);
  assert.match(baseSceneSource, /await aprincar\.rewards\.request/);
  assert.match(baseSceneSource, /Reward acknowledgement missing/);
  assert.match(baseSceneSource, /Evidence acknowledgement missing/);
  assert.match(baseSceneSource, /evidenceStatus: 'unconfirmed'/);
  assert.match(baseSceneSource, /window\.setTimeout\(\(\) =>/);
  assert.doesNotMatch(baseSceneSource, /this\.time\.delayedCall\(800/);
  assert.match(sdkBridgeSource, /REQUEST_TIMEOUT_MS=15000/);
  assert.match(sdkBridgeSource, /Game host request timed out/);
});

test('Phaser rounds clean global input listeners before installing new round handlers', () => {
  assert.match(runtime, /this\.input\.off\(['"]drag['"]\)/);
  assert.match(runtime, /this\.input\.off\(['"]dragend['"]\)/);
  assert.match(runtime, /this\.input\.off\(['"]pointerup['"]\)/);
});

test('painting draws real strokes, persists them through SDK storage and records observational evidence', () => {
  const paint = games.find((game) => game.slug === 'paint-free');
  assert.ok(paint, 'paint-free config missing');
  assert.match(runtime, /this\.paintGraphics/);
  assert.match(runtime, /aprincar\.storage\.set\(['"]paint:last['"]/);
  assert.match(runtime, /result:\s*['"]observed['"]/);
  assert.deepEqual(paint.permissions, ['storage']);
});

test('modular painting saves individual creations in the SDK index', () => {
  assert.match(paintSource, /aprincar\.storage\.set\(`paint:\$\{id\}`/);
  assert.match(paintSource, /aprincar\.storage\.set\(['"]paint:index['"]/);
});

test('handwriting rotates across the official starter letters and reduces guide assistance by level', () => {
  const handwriting = games.find((game) => game.slug === 'write-a');
  assert.ok(handwriting, 'write-a config missing');
  assert.deepEqual(handwriting.answers, ['A', 'B', 'V', 'R', 'T']);
  assert.match(runtime, /CFG\.answers/);
  assert.match(runtime, /guideAlpha/);
  assert.match(runtime, /this\.handwritingGraphics/);
});

test('Three.js distinguishes drag using total pointer distance and does not shuffle with Array.sort Math.random', () => {
  assert.match(three, /downPoint/);
  assert.match(three, /lastPoint/);
  assert.doesNotMatch(three, /sort\(\(\) => Math\.random\(\) - \.5\)/);
});


test('game runtime uses the locked approved Aprincar identity', () => {
  assert.match(brand, /data-brand-version="approved-v1"/);
  assert.match(brand, /aprincar-approved/);
  assert.match(brand, /#2563EB/i);
  assert.match(brand, /#FBBF24/i);
  assert.doesNotMatch(brand, /aprincar-star/);
  assert.doesNotMatch(brand, /brandVersion', 3/);
});


test('reversible counting publishes interactive targets at their current visual positions', () => {
  for (const source of [fruitBasket, blockTower]) {
    assert.match(source, /target\.x = .*\.container\.x/);
    assert.match(source, /target\.y = .*\.container\.y/);
  }
  assert.match(blockTower, /targets:\s*this\.testTargets/);
  assert.match(fruitBasket, /targets:\s*this\.visibleTargets\(\)/);
  assert.match(fruitBasket, /this\.visibleFruit\.has\(target\.value\)/);
});

test('browser harness waits for Chrome exit and retries temporary directory cleanup', () => {
  assert.match(browserHarness, /waitForProcessExit/);
  assert.match(browserHarness, /Browser\.close/);
  assert.match(browserHarness, /processRef\.signalCode/);
  assert.match(browserHarness, /await fs\.promises\.rm\(userDataDir/);
  const retries = Number(browserHarness.match(/maxRetries:\s*(\d+)/)?.[1]);
  const delay = Number(browserHarness.match(/retryDelay:\s*(\d+)/)?.[1]);
  assert.ok(retries >= 8 && delay >= 75, 'profile cleanup must retain bounded filesystem retries');
});


test('registry publishes the canonical educational objective without changing Manifest Schema 1', () => {
  assert.match(registryBuilder, /expectedOfficialGames/);
  assert.match(registryBuilder, /bySlug\.get\(slug\)/);
  assert.match(registryBuilder, /assertOfficialCatalog\(registry, expected\)/);
  assert.match(registryBuilder, /objective:\s*gameConfig\?\.objective/);
  assert.match(registryBuilder, /secondarySkills:\s*manifest\.contributes\.secondarySkills/);
  assert.match(registryBuilder, /\{ 'pt-BR': gameConfig\.objective \}/);
  assert.doesNotMatch(registryBuilder, /manifest\.manifestVersion\s*=/);
});


test('new writing progression shares path-based tracing and remains touch-first', () => {
  assert.match(traceToolsSource, /function coverage/);
  assert.match(traceToolsSource, /function assessTrace/);
  for (const source of [prewriting, printLettersSource, cursiveSource]) {
    assert.match(source, /draw-zone/);
    assert.match(source, /TRACE\.assessTrace\(this\.strokes, paths, tolerance, threshold\)/);
    assert.match(source, /submitResult\(score >= threshold/);
    assert.match(source, /\{ retryMessage \}\)/);
    assert.match(source, source === prewriting ? /inputReady:\s*!this\.locked/ : /inputReady:\s*true/);
  }
});

test('guided painting pairs color with symbols and exposes large paint regions', () => {
  assert.match(guidedPaintingSource, /paint-region/);
  assert.match(guidedPaintingSource, /symbol/);
  assert.match(guidedPaintingSource, /Conferir pintura/);
});


test('approved game artwork exposes the complete fruit set without emoji fallbacks', () => {
  const vectorArt = fs.readFileSync(new URL('../src/common/vector-art.js', import.meta.url), 'utf8');
  for (const fruit of ['apple','banana','grape','orange','pear','strawberry','watermelon','pineapple','mango','kiwi']) {
    assert.match(vectorArt, new RegExp(`type === ['"]${fruit}['"]|type === ['"][^'"]+['"] \\|\\| type === ['"]${fruit}['"]`));
  }
  assert.match(vectorArt, /Approved glossy fruit set/);
  assert.match(fruitBasket, /FRUIT_TYPES = \['apple', 'banana', 'grape', 'orange', 'pear', 'strawberry', 'watermelon', 'pineapple', 'mango', 'kiwi'\]/);
});


test('approved Phaser brand avoids unsupported Graphics curve APIs', () => {
  assert.doesNotMatch(brand, /quadraticBezierTo/);
  assert.match(brand, /glyph\.lineTo\(20, 4\)/);
});

test('browser cleanup retries whole profile removal after Chrome exits', () => {
  assert.match(browserHarness, /Browser\.close/);
  assert.match(browserHarness, /processRef\.signalCode/);
  assert.match(browserHarness, /await fs\.promises\.rm\(userDataDir/);
  const retries = Number(browserHarness.match(/maxRetries:\s*(\d+)/)?.[1]);
  const delay = Number(browserHarness.match(/retryDelay:\s*(\d+)/)?.[1]);
  assert.ok(retries >= 8 && delay >= 75, 'profile cleanup must retain bounded filesystem retries');
});
