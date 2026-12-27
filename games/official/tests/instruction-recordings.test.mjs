import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

// A tiny alternating PCM parser fixture, never shipped as educational sound.
function fixtureWav() {
  const bytes = Buffer.alloc(44 + 3200);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24); bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(3200, 40);
  for (let i = 44; i < bytes.length; i += 2) bytes.writeInt16LE(i % 4 === 0 ? 500 : -500, i);
  return bytes;
}

test('instruction bank binds only approved local recordings to the exact game and text', async () => {
  const { loadReviewedInstructions, instructionRecordingId } = await import('../scripts/instruction-recordings.mjs');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-instruction-fixture-'));
  const prompt = 'Toque nos bichos. Quantos são?';
  const slug = 'counting-animals';
  const id = instructionRecordingId(slug, prompt);
  const bytes = fixtureWav();
  const row = {
    id, slug, kind: 'instruction', text: prompt, file: id + '.wav', status: 'approved',
    recordedBy: 'fixture-author', reviewedBy: 'fixture-reviewer', reviewedAt: '2026-12-02',
    license: 'fixture-only', sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  const write = (recordings = [row]) => fs.writeFileSync(path.join(directory, 'recordings.json'),
    JSON.stringify({ version: 1, locale: 'pt-BR', recordings }));
  try {
    assert.deepEqual(Object.keys(loadReviewedInstructions(directory, [slug])), []);
    write();
    fs.writeFileSync(path.join(directory, row.file), bytes);
    let approved = loadReviewedInstructions(directory, [slug]);
    assert.deepEqual(Object.keys(approved), [slug]);
    assert.ok(approved[slug][prompt].source.startsWith('data:audio/wav;base64,'));
    assert.equal(approved[slug][prompt].sha256, row.sha256);
    assert.equal(approved[slug]['Toque em outros bichos.'], undefined);
    assert.equal(approved['memory-animals'], undefined);
    row.reviewedAt = new Date(Date.now() + 86400000).toISOString().slice(0, 10); write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /review/i);
    row.reviewedAt = '2026-12-03'; write();
    assert.throws(() => loadReviewedInstructions(directory, [slug], { today: '2026-12-02' }), /review/i);
    row.reviewedAt = '2026-12-02'; write();
    assert.ok(loadReviewedInstructions(directory, [slug], { today: '2026-12-02' })[slug][prompt]);
    row.reviewedAt = '2026-02-30'; write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /review/i);
    row.reviewedAt = '2026-12-02';
    row.status = 'pending'; write();
    assert.deepEqual(Object.keys(loadReviewedInstructions(directory, [slug])), []);
    row.status = 'approved'; row.reviewedBy = row.recordedBy; write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /review/i);
    row.reviewedBy = 'fixture-reviewer'; row.sha256 = '0'.repeat(64); write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /hash/i);
    row.sha256 = createHash('sha256').update(bytes).digest('hex');
    row.text = 'Texto alterado'; write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /identity/i);
    row.text = prompt; row.file = '../unsafe.wav'; write();
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /identity/i);
    row.file = id + '.wav'; write([row, row]);
    assert.throws(() => loadReviewedInstructions(directory, [slug]), /duplicate/i);
    write();
    assert.throws(() => loadReviewedInstructions(directory, ['other-game']), /identity/i);
  } finally {fs.rmSync(directory,{recursive:true,force:true});}
});

test('official build embeds reviewed text only in its own generated game, never a pending or untracked bank', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const { instructionRecordingId } = await import('../scripts/instruction-recordings.mjs');
  const original = fileURLToPath(new URL('..', import.meta.url));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-instruction-build-'));
  try {
    for (const part of ['scripts','src','vendor']) fs.cpSync(path.join(original,part),path.join(directory,part),{recursive:true});
    const recordings = path.join(directory,'content','instruction-recordings');
    fs.mkdirSync(recordings,{recursive:true});
    const text = 'Toque nos bichos. Quantos são?';
    const bytes = fixtureWav();
    const id = instructionRecordingId('counting-animals',text);
    const row = {id,slug:'counting-animals',kind:'instruction',text,file:id+'.wav',status:'approved',
      recordedBy:'fixture-author',reviewedBy:'fixture-reviewer',reviewedAt:'2026-12-02',
      license:'fixture-only',sha256:createHash('sha256').update(bytes).digest('hex')};
    const pendingText = 'Encontre todos os pares';
    const pendingId = instructionRecordingId('memory-animals',pendingText);
    fs.writeFileSync(path.join(recordings,row.file),bytes);
    fs.writeFileSync(path.join(recordings,'recordings.json'), JSON.stringify({version:1,locale:'pt-BR',recordings:[
      row,{id:pendingId,slug:'memory-animals',kind:'instruction',text:pendingText,file:pendingId+'.wav',status:'pending'},
    ]}));
    const run = () => execFileSync(process.execPath,[path.join(directory,'scripts','build-games.mjs')], {
      env:{...process.env,APRINCAR_INSTRUCTION_RECORDINGS_DIR:path.join(directory,'outside-untracked')},
    });
    run();
    const game = slug => fs.readFileSync(path.join(directory,'games',slug,'game.html'),'utf8');
    const map = slug => JSON.parse(game(slug).match(/window\.APRINCAR_REVIEWED_INSTRUCTIONS=(.*?);<\/script>/)[1]);
    assert.equal(map('counting-animals')[text].sha256,row.sha256);
    assert.deepEqual(map('memory-animals'),{});
    assert.deepEqual(map('letter-hunt'),{});
    fs.rmSync(path.join(recordings,'recordings.json'));
    run();
    assert.deepEqual(map('counting-animals'),{});
  } finally {fs.rmSync(directory,{recursive:true,force:true});}
});

test('compressed instruction MP3 must have a supported complete mono audio stream and exact reviewed hash', async () => {
  const { validateInstructionMp3, loadReviewedInstructions, instructionRecordingId } = await import('../scripts/instruction-recordings.mjs');
  // FFmpeg-generated 330 Hz test tone, for format and playback testing only.
  const bytes = Buffer.from(fs.readFileSync(new URL('./fixtures/instruction-tone.mp3.base64', import.meta.url),'utf8'),'base64');
  const parsed = validateInstructionMp3(bytes);
  assert.equal(parsed.sampleRate, 22050);
  assert.equal(parsed.bitRate, 40);
  assert.ok(parsed.duration > 0.5 && parsed.duration < 0.7);
  assert.throws(() => validateInstructionMp3(bytes.subarray(0,-1)), /truncated/i);
  assert.throws(() => validateInstructionMp3(Buffer.concat([bytes, Buffer.from('junk')])), /truncated|header/i);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'aprincar-mp3-fixture-'));
  const slug = 'counting-animals', text = 'Toque nos bichos. Quantos são?';
  const id = instructionRecordingId(slug,text);
  const row = {id,slug,kind:'instruction',text,file:id+'.mp3',status:'approved',
    recordedBy:'fixture-author',reviewedBy:'fixture-reviewer',reviewedAt:'2026-12-02',
    license:'fixture-only',sha256:createHash('sha256').update(bytes).digest('hex')};
  try {
    fs.writeFileSync(path.join(directory,row.file),bytes);
    fs.writeFileSync(path.join(directory,'recordings.json'),JSON.stringify({version:1,locale:'pt-BR',recordings:[row]}));
    const clip = loadReviewedInstructions(directory,[slug])[slug][text];
    assert.ok(clip.source.startsWith('data:audio/mpeg;base64,'));
    assert.equal(clip.sha256,row.sha256);
  } finally {fs.rmSync(directory,{recursive:true,force:true});}
});

test('instruction review inventory covers the official catalog and every concrete basket transition', async () => {
  const { instructionReviewRows } = await import('../scripts/instruction-inventory.mjs');
  const { games } = await import('../src/config/games.mjs');
  const rows = instructionReviewRows();
  assert.equal(rows.length,142);
  for (const text of ['Escolha duas peças diferentes. Repita a dupla duas vezes.', 'Escolha três peças diferentes. Repita o trio duas vezes.'])
    assert.ok(rows.some(row=>row.slug==='pattern-play' && row.text===text));
  assert.ok(rows.some(row=>row.slug==='guided-painting' && row.text==='Escolha o símbolo igual ao da pista e marque o desenho'));
  assert.ok(rows.some(row=>row.slug==='color-match' && row.text==='Encontre a mesma forma'));
  assert.ok(rows.some(row=>row.text==='Qual peça falta no padrão?'));
  assert.ok(rows.some(row=>row.text==='Qual grupo tem menos bichos? Ou são iguais?'));
  assert.equal(new Set(rows.map(row=>row.id)).size,rows.length);
  assert.deepEqual([...new Set(rows.map(row=>row.slug))].sort(),games.map(game=>game.slug).sort());
  assert.ok(rows.every(row=>row.status==='pending'&&row.sha256===null&&row.file===row.id+'.mp3'));
  const fruit=rows.filter(row=>row.slug==='fruit-basket');
  assert.equal(fruit.length,53);
  assert.ok(fruit.some(row=>row.text==='Há 1 fruta. Coloque mais 3.'));
  assert.ok(fruit.some(row=>row.text==='Há 10 frutas. Retire 3.'));
  assert.ok(rows.some(row=>row.text==='Encontre a esfera'));
  assert.ok(rows.some(row=>row.text==='Encontre a letra Z'));
});
