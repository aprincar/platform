import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { literacyDraft } from '../src/challenges/literacy.mjs';
import { recordingChecklist } from './literacy-recordings.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const directory = path.join(root, 'dist', 'recording-kit');
fs.mkdirSync(directory, { recursive: true });
const target = path.join(directory, 'recordings.json');
// Never overwrite an existing review sheet.
fs.writeFileSync(target, JSON.stringify({
  version: 1, locale: 'pt-BR', recordings: recordingChecklist(literacyDraft),
}, null, 2) + '\n', { flag: 'wx' });
console.log('Recording checklist: ' + target);
