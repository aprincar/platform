import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { literacyDraft, validateLiteracyCatalog } from '../src/challenges/literacy.mjs';
import { literacyIllustration } from '../src/challenges/literacy-illustrations.mjs';
import { loadReviewedRecordings } from './literacy-recordings.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const content = path.join(root, 'content', 'literacy-recordings');
const recordings = process.env.APRINCAR_RECORDINGS_DIR
  ? path.resolve(process.env.APRINCAR_RECORDINGS_DIR)
  : content;
const digest = value => createHash('sha256').update(value).digest('hex');
const catalog = loadReviewedRecordings(literacyDraft, recordings);
// Hash only the stable pedagogical content and the exact illustration bytes.
// Audio review is separately bound to each recorded WAV.
const material = {
  version: catalog.version, locale: catalog.locale,
  families: catalog.families, letters: catalog.letters,
  phonemes: catalog.phonemes, syllables: catalog.syllables,
  words: catalog.words.map(word => ({
    id: word.id, label: word.label, family: word.family, syllables: word.syllables,
    audioId: word.audioId, imageSha256: digest(literacyIllustration(word.id)),
  })),
};
const catalogSha256 = digest(JSON.stringify(material));
const reviewFile = path.join(recordings, 'content-review.json');
const sheet = {
  version: 1, catalogSha256, status: 'pending', reviewedBy: null, reviewedAt: null,
  words: material.words.map(word => ({
    id: word.id, imageSha256: word.imageSha256, status: 'pending', reviewedBy: null, license: null,
  })),
};
if (process.argv.includes('--export')) {
  fs.mkdirSync(recordings, { recursive: true });
  fs.writeFileSync(reviewFile, JSON.stringify(sheet, null, 2) + '\n', { flag: 'wx' });
  console.log('Review sheet exported: ' + reviewFile);
  process.exit(0);
}
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const issues = [];
if (fs.existsSync(reviewFile)) {
  const review = JSON.parse(fs.readFileSync(reviewFile, 'utf8'));
  if (review.version !== 1 || review.catalogSha256 !== catalogSha256 || !Array.isArray(review.words)) {
    throw new Error('Review refers to a different catalog');
  }
  const reviewedWords = new Map(review.words.map(word => [word.id, word]));
  if (reviewedWords.size !== review.words.length || reviewedWords.size !== material.words.length) {
    throw new Error('Review must include every word exactly once');
  }
  for (const word of catalog.words) {
    const item = reviewedWords.get(word.id);
    const original = material.words.find(row => row.id === word.id);
    if (item?.imageSha256 !== original.imageSha256) throw new Error('Illustration changed: ' + word.id);
    if (item.status === 'approved' && nonempty(item.reviewedBy) && nonempty(item.license)) {
      word.imageStatus = 'approved';
      word.imageReview = item.reviewedBy;
      word.imageLicense = item.license;
    }
  }
  if (review.status === 'approved' && nonempty(review.reviewedBy) &&
      /^\d{4}-\d{2}-\d{2}$/.test(review.reviewedAt ?? '') && Number.isFinite(Date.parse(review.reviewedAt))) {
    catalog.status = 'approved';
    catalog.reviewedBy = review.reviewedBy;
  }
} else issues.push('Content review sheet missing');
issues.push(...validateLiteracyCatalog(catalog, { requireApproved: true }));
const report = {
  catalogSha256, eligibleForPedagogicalReviewGate: issues.length === 0,
  approvedAudio: Object.values(catalog.clips).filter(clip => clip.status === 'approved').length,
  totalAudio: Object.keys(catalog.clips).length,
  approvedImages: catalog.words.filter(word => word.imageStatus === 'approved').length,
  totalImages: catalog.words.length, issues,
};
console.log(JSON.stringify(report, null, 2));
if (process.argv.includes('--require-approved') && issues.length) process.exitCode = 1;
// Even a complete review report does not promote artifacts into the official registry.
