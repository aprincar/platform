import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { isCalendarDate, isReviewDate, loadReviewedRecordings, recordingChecklist, validateWav } from '../scripts/literacy-recordings.mjs';

// Synthetic alternating PCM is a parser fixture only, never pedagogical audio.
function fixtureWav() {
  const bytes = Buffer.alloc(44 + 3200);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24); bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(3200, 40);
  for (let offset = 44; offset < bytes.length; offset += 2) {
    bytes.writeInt16LE(offset % 4 === 0 ? 500 : -500, offset);
  }
  return bytes;
}
test('recording kit enumerates all 60 distinct clip IDs with no implied approval', () => {
  const rows = recordingChecklist(literacyDraft);
  assert.equal(rows.length, 60);
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  assert.ok(rows.every(row => row.status === 'pending' && row.sha256 === null));
});
test('WAV parser checks container, format, duration and truncation', () => {
  assert.equal(validateWav(fixtureWav()).duration, 0.1);
  assert.throws(() => validateWav(fixtureWav().subarray(0, 40)));
  const invalid = fixtureWav(); invalid.writeUInt16LE(2, 22);
  assert.throws(() => validateWav(invalid));
  const silent = fixtureWav(); silent.fill(0, 44);
  assert.throws(() => validateWav(silent), /Silent or constant/);
  const constant = fixtureWav(); constant.fill(1, 44);
  assert.throws(() => validateWav(constant), /Silent or constant/);
  const trailing = Buffer.concat([fixtureWav(), Buffer.from([0, 0, 0])]);
  trailing.writeUInt32LE(trailing.length - 8, 4);
  assert.throws(() => validateWav(trailing), /Trailing incomplete/);
});
test('only reviewed unchanged audio is embedded; draft and original remain untouched', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-audio-'));
  try {
    const bytes = fixtureWav();
    const row = { ...recordingChecklist(literacyDraft)[0], status: 'approved',
      recordedBy: 'fixture-author', reviewedBy: 'fixture-reviewer', reviewedAt: '2026-12-02',
      license: 'fixture', sha256: createHash('sha256').update(bytes).digest('hex') };
    const index = { version: 1, locale: 'pt-BR', recordings: [row] };
    const write = () => fs.writeFileSync(path.join(directory, 'recordings.json'), JSON.stringify(index));
    fs.writeFileSync(path.join(directory, row.file), bytes);
    write();
    const imported = loadReviewedRecordings(literacyDraft, directory);
    assert.equal(imported.clips[row.id].status, 'approved');
    assert.ok(imported.clips[row.id].source.startsWith('data:audio/wav;base64,'));
    assert.equal(imported.status, 'draft');
    assert.equal(literacyDraft.clips[row.id].status, 'draft');
    row.sha256 = '0'.repeat(64); write();
    assert.throws(() => loadReviewedRecordings(literacyDraft, directory), /hash mismatch/);
    row.sha256 = createHash('sha256').update(bytes).digest('hex');
    row.reviewedBy = row.recordedBy; write();
    assert.throws(() => loadReviewedRecordings(literacyDraft, directory), /review/);
    row.status = 'pending'; write();
    assert.equal(loadReviewedRecordings(literacyDraft, directory).clips[row.id].status, 'draft');
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('impossible or future dates do not approve a recording', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-audio-date-'));
  try {
    const bytes = fixtureWav();
    const row = { ...recordingChecklist(literacyDraft)[0], status: 'approved',
      recordedBy: 'fixture-author', reviewedBy: 'fixture-reviewer', reviewedAt: '2026-02-30',
      license: 'fixture', sha256: createHash('sha256').update(bytes).digest('hex') };
    fs.writeFileSync(path.join(directory, row.file), bytes);
    fs.writeFileSync(path.join(directory, 'recordings.json'), JSON.stringify({version:1,locale:'pt-BR',recordings:[row]}));
    assert.throws(() => loadReviewedRecordings(literacyDraft, directory), /review/);
    row.reviewedAt = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    fs.writeFileSync(path.join(directory, 'recordings.json'), JSON.stringify({version:1,locale:'pt-BR',recordings:[row]}));
    assert.throws(() => loadReviewedRecordings(literacyDraft, directory), /review/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});


test('impossible or future dates do not approve the content review', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-content-date-'));
  try {
    const script = fileURLToPath(new URL('../scripts/literacy-review-kit.mjs', import.meta.url));
    const env = { ...process.env, APRINCAR_RECORDINGS_DIR: directory };
    execFileSync(process.execPath, [script, '--export'], { env });
    const file = path.join(directory, 'content-review.json');
    const sheet = JSON.parse(fs.readFileSync(file, 'utf8'));
    sheet.status = 'approved'; sheet.reviewedBy = 'fixture-reviewer'; sheet.reviewedAt = '2026-02-30';
    fs.writeFileSync(file, JSON.stringify(sheet));
    const report = JSON.parse(execFileSync(process.execPath, [script], { env, encoding: 'utf8' }));
    assert.ok(report.issues.includes('Catalog approval missing'));
    sheet.reviewedAt = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    fs.writeFileSync(file, JSON.stringify(sheet));
    const futureReport = JSON.parse(execFileSync(process.execPath, [script], { env, encoding: 'utf8' }));
    assert.ok(futureReport.issues.includes('Catalog approval missing'));
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});


test('review date accepts valid leap days and rejects malformed or impossible dates', () => {
  assert.equal(isCalendarDate('2024-02-29'), true);
  for (const value of ['2025-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '2026-2-01', '', null]) {
    assert.equal(isCalendarDate(value), false, String(value));
  }
});

test('review dates allow the current UTC day and reject later or malformed dates', () => {
  assert.equal(isReviewDate('2026-12-02', '2026-12-02'), true);
  assert.equal(isReviewDate('2026-12-01', '2026-12-02'), true);
  assert.equal(isReviewDate('2026-12-03', '2026-12-02'), false);
  assert.equal(isReviewDate('2026-02-30', '2026-12-02'), false);
  assert.equal(isReviewDate('2026-01-01', '2026-02-30'), false);
});
