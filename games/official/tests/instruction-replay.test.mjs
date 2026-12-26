import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const playerSource = fs.readFileSync(new URL('../src/common/pedagogical-audio.mjs', import.meta.url), 'utf8').replace(/^export /gm, '');
const replaySource = fs.readFileSync(new URL('../src/common/instructions.js', import.meta.url), 'utf8');

function fixture() {
  const prompt = 'Toque nos bichos. Quantos são?';
  let currentText = prompt, muted = false;
  const created = [], spoken = [], notices = [];
  class FakeAudio extends EventTarget {
    constructor(source) { super(); this.source = source; this.paused = false; created.push(this); }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  class Utterance {
    constructor(text) { this.text = text; }
  }
  const label = { textContent: '' };
  const attrs = new Map();
  const button = {
    querySelector: () => label,
    setAttribute: (name,value) => attrs.set(name,value),
    removeAttribute: name => attrs.delete(name),
    addEventListener: (_, handler) => { button.click = handler; },
  };
  const speechSynthesis = {
    getVoices: () => [{ lang: 'pt-BR', localService: true }],
    speak: utterance => { spoken.push(utterance.text); utterance.onstart?.(); utterance.onend?.(); },
    cancel: () => {},
  };
  const clip = {
    status: 'approved', locale: 'pt-BR', kind: 'instruction', license: 'fixture-only',
    recordedBy: 'fixture-author', reviewedBy: 'fixture-reviewer', sha256: 'a'.repeat(64),
    source: 'data:audio/wav;base64,AAAA',
  };
  const window = {
    APRINCAR_REVIEWED_INSTRUCTIONS: { [prompt]: clip },
    AprincarAudio: { isMuted: () => muted },
    speechSynthesis, SpeechSynthesisUtterance: Utterance, addEventListener() {},
  };
  const document = { createElement: () => button, addEventListener() {} };
  vm.runInNewContext(playerSource + '\n' + replaySource, {
    window, document, Audio: FakeAudio, SpeechSynthesisUtterance: Utterance, setTimeout, clearTimeout,
  });
  window.AprincarInstructions.createReplayButton(() => currentText,message => notices.push(message));
  return { button, prompt, created, spoken, notices, attrs, label,
    stop: () => window.AprincarInstructions.stop(),
    setPrompt: value => { currentText = value; },
    mute: value => { muted = value; window.AprincarInstructions.stop(); },
  };
}

test('approved exact offline instruction takes priority over device speech and never spills into another prompt', async () => {
  const f = fixture();
  f.button.click();
  assert.equal(f.created.length, 1);
  assert.equal(f.created[0].source, 'data:audio/wav;base64,AAAA');
  assert.deepEqual(f.spoken, []);
  f.created[0].dispatchEvent(new Event('ended'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.spoken, []);
  f.setPrompt('Outro desafio');
  f.button.click();
  assert.equal(f.created.length, 1);
  assert.deepEqual(f.spoken, ['Outro desafio']);
});

test('failed embedded playback can fall back to local voice but stopping or muting does not restart it', async () => {
  const f = fixture();
  f.button.click();
  f.created[0].dispatchEvent(new Event('error'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.spoken, [f.prompt]);
  f.button.click();
  f.mute(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.created[1].paused, true);
  assert.deepEqual(f.spoken, [f.prompt]);
  f.button.click();
  assert.equal(f.label.textContent, 'Sem som');
  assert.match(f.attrs.get('aria-description'), /Som silenciado/);
  assert.equal(f.created.length, 2);
  f.mute(false);
  assert.equal(f.label.textContent, 'Ouvir');
  assert.equal(f.attrs.has('aria-description'), false);
});
