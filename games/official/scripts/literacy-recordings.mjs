import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

// Date.parse normalizes impossible dates (for example 30 February).
export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

// A review can only have happened on or before the current UTC calendar day.
export function isReviewDate(value, today = new Date().toISOString().slice(0, 10)) {
  return isCalendarDate(today) && isCalendarDate(value) && value <= today;
}

// Limit recordings to simple PCM WAV, which can be produced by free tools
// and decoded by supported browsers without a separate codec or network.
export function validateWav(bytes) {
  if (bytes.length < 44 || bytes.length > 1024 * 1024 ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw new Error('Invalid WAV container or size');
  let format, data, dataStart;
  let offset = 12;
  for (; offset + 8 <= bytes.length;) {
    const id = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size + (size % 2) > bytes.length) throw new Error('Truncated WAV chunk');
    if (id === 'fmt ') {
      if (format || size < 16) throw new Error('Invalid WAV format chunk');
      format = {
        codec: bytes.readUInt16LE(start), channels: bytes.readUInt16LE(start + 2),
        rate: bytes.readUInt32LE(start + 4), byteRate: bytes.readUInt32LE(start + 8),
        align: bytes.readUInt16LE(start + 12), bits: bytes.readUInt16LE(start + 14),
      };
    }
    if (id === 'data') {
      if (data !== undefined) throw new Error('Duplicate WAV data');
      data = size;
      dataStart = start;
    }
    offset = start + size + (size % 2);
  }
  if (offset !== bytes.length) throw new Error('Trailing incomplete WAV chunk');
  if (!format || format.codec !== 1 || format.channels !== 1 || format.bits !== 16 ||
      ![16000, 22050, 24000, 44100, 48000].includes(format.rate) ||
      format.align !== 2 || format.byteRate !== format.rate * 2 ||
      !data || data % 2 !== 0) throw new Error('Expected mono 16-bit PCM WAV');
  const duration = data / format.byteRate;
  if (duration < 0.1 || duration > 8) throw new Error('Expected 0.1–8 seconds of audio');
  let min = 32767, max = -32768;
  for (let i = dataStart; i < dataStart + data; i += 2) {
    const sample = bytes.readInt16LE(i);
    min = Math.min(min, sample);
    max = Math.max(max, sample);
  }
  // This detects empty/constant PCM, not intelligibility or correct pronunciation.
  if (min === max) throw new Error('Silent or constant WAV recording');
  return { duration, sampleRate: format.rate };
}

export function recordingChecklist(catalog) {
  return [...catalog.letters, ...catalog.phonemes, ...catalog.syllables, ...catalog.words].map(item => ({
    id: item.audioId, kind: item.kind, text: item.label, context: item.context ?? null,
    file: item.audioId + '.wav', status: 'pending', sha256: null,
    recordedBy: null, reviewedBy: null, reviewedAt: null, license: null,
  }));
}

export function loadReviewedRecordings(catalog, directory) {
  const next = structuredClone(catalog);
  const file = path.join(directory, 'recordings.json');
  if (!fs.existsSync(file)) return next;
  const index = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (index.version !== 1 || index.locale !== 'pt-BR' || !Array.isArray(index.recordings)) {
    throw new Error('Invalid recording index');
  }
  const expected = new Map(recordingChecklist(catalog).map(row => [row.id, row]));
  const seen = new Set();
  let total = 0;
  for (const row of index.recordings) {
    const item = expected.get(row.id);
    if (!item || seen.has(row.id) || row.kind !== item.kind || row.file !== item.file ||
        row.text !== item.text || (row.context ?? null) !== item.context) {
      throw new Error('Invalid recording identity: ' + row.id);
    }
    seen.add(row.id);
    if (row.status === 'pending') continue;
    if (row.status !== 'approved' || !nonempty(row.recordedBy) || !nonempty(row.reviewedBy) ||
        !nonempty(row.license) || row.recordedBy.trim() === row.reviewedBy.trim() ||
        !isReviewDate(row.reviewedAt) || !/^[a-f0-9]{64}$/.test(row.sha256 ?? '')) {
      throw new Error('Missing independent review or license: ' + row.id);
    }
    const audioPath = path.join(directory, item.file);
    if (!fs.lstatSync(audioPath).isFile()) throw new Error('Expected regular audio file');
    const bytes = fs.readFileSync(audioPath);
    if (hash(bytes) !== row.sha256) throw new Error('Reviewed recording hash mismatch: ' + row.id);
    const wav = validateWav(bytes);
    total += bytes.length;
    if (total > 8 * 1024 * 1024) throw new Error('Recording budget exceeded');
    next.clips[row.id] = {
      ...next.clips[row.id], status: 'approved', source: 'data:audio/wav;base64,' + bytes.toString('base64'),
      license: row.license, reviewedBy: row.reviewedBy, reviewedAt: row.reviewedAt,
      recordedBy: row.recordedBy, sha256: row.sha256, duration: wav.duration,
    };
  }
  return next;
}
