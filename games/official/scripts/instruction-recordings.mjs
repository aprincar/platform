import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isCalendarDate, validateWav } from './literacy-recordings.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const MAX_GAME_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;

// The filename depends on the exact game and exact visible instruction. A
// changed prompt never inherits an unrelated recording or assessment clip.
export function instructionRecordingId(slug, text) {
  return hash('aprincar:instruction:v1:' + slug + '\0' + text).slice(0, 32);
}

// A constrained, mobile-friendly format: MPEG-2 Layer III, mono, CBR,
// 22.05 kHz, no ID3 tags. Verify every frame and reject truncation. This is
// a structural check, not proof of intelligibility or pronunciation.
export function validateInstructionMp3(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 4 || bytes.length > 1024 * 1024) {
    throw new Error('Invalid instruction MP3 size');
  }
  const rates = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const sampleRate = 22050;
  let position = 0, frames = 0, bitRate;
  while (position < bytes.length) {
    if (position + 4 > bytes.length) throw new Error('Truncated instruction MP3 header');
    const a = bytes[position], b = bytes[position + 1], c = bytes[position + 2], d = bytes[position + 3];
    const frameRate = rates[c >> 4];
    if (a !== 0xff || (b & 0xe0) !== 0xe0 || ((b >> 3) & 3) !== 2 || ((b >> 1) & 3) !== 1 ||
        ((c >> 2) & 3) !== 0 || (d >> 6) !== 3 || ![32, 40, 48, 56, 64].includes(frameRate) ||
        (bitRate !== undefined && bitRate !== frameRate)) throw new Error('Invalid instruction MP3 header or unsupported format');
    bitRate = frameRate;
    const frameSize = Math.floor(72000 * bitRate / sampleRate) + ((c >> 1) & 1);
    if (position + frameSize > bytes.length) throw new Error('Truncated instruction MP3 frame');
    position += frameSize;
    frames++;
  }
  const duration = frames * 576 / sampleRate;
  if (duration < 0.1 || duration > 8.25) throw new Error('Instruction MP3 duration outside budget');
  return { duration, sampleRate, bitRate };
}

// Review dates use UTC calendar days to keep the build rule independent of local timezone.
export function loadReviewedInstructions(directory, officialSlugs, { today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!isCalendarDate(today)) throw new Error('Invalid review reference date');
  const byGame = Object.create(null);
  const approvedSlugs = new Set(officialSlugs);
  const file = path.join(directory, 'recordings.json');
  if (!fs.existsSync(file)) return byGame;
  if (!fs.lstatSync(file).isFile() || fs.statSync(file).size > 256 * 1024) {
    throw new Error('Invalid instruction recording index');
  }
  const index = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (index.version !== 1 || index.locale !== 'pt-BR' || !Array.isArray(index.recordings)) {
    throw new Error('Invalid instruction recording index');
  }
  const seen = new Set();
  const gameBytes = new Map();
  let total = 0;
  for (const row of index.recordings) {
    if (!row || !approvedSlugs.has(row.slug) || row.kind !== 'instruction' ||
        !nonempty(row.text) || row.text.length > 240 || row.text !== row.text.trim() ||
        /[\u0000-\u001f]/.test(row.text) ||
        row.id !== instructionRecordingId(row.slug, row.text) || ![row.id + '.wav', row.id + '.mp3'].includes(row.file)) {
      throw new Error('Invalid instruction recording identity');
    }
    if (seen.has(row.id)) throw new Error('Duplicate instruction recording');
    seen.add(row.id);
    if (row.status === 'pending') continue;
    if (row.status !== 'approved' || !nonempty(row.recordedBy) || !nonempty(row.reviewedBy) ||
        row.recordedBy.trim() === row.reviewedBy.trim() || !nonempty(row.license) ||
        !isCalendarDate(row.reviewedAt) || row.reviewedAt > today || !/^[a-f0-9]{64}$/.test(row.sha256 ?? '')) {
      throw new Error('Missing independent instruction review or license: ' + row.id);
    }
    const audioPath = path.join(directory, row.file);
    const stat = fs.lstatSync(audioPath);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('Invalid instruction audio file');
    const bytes = fs.readFileSync(audioPath);
    if (hash(bytes) !== row.sha256) throw new Error('Reviewed instruction hash mismatch');
    const mp3 = row.file.endsWith('.mp3');
    const audio = mp3 ? validateInstructionMp3(bytes) : validateWav(bytes);
    const mime = mp3 ? 'mpeg' : 'wav';
    total += bytes.length;
    const size = (gameBytes.get(row.slug) ?? 0) + bytes.length;
    if (total > MAX_TOTAL_BYTES || size > MAX_GAME_BYTES) {
      throw new Error('Instruction recording budget exceeded');
    }
    gameBytes.set(row.slug, size);
    const clips = byGame[row.slug] ??= Object.create(null);
    clips[row.text] = {
      status: 'approved', locale: 'pt-BR', kind: 'instruction',
      license: row.license, recordedBy: row.recordedBy, reviewedBy: row.reviewedBy,
      reviewedAt: row.reviewedAt, sha256: row.sha256, duration: audio.duration,
      source: 'data:audio/' + mime + ';base64,' + bytes.toString('base64'),
    };
  }
  return byGame;
}
