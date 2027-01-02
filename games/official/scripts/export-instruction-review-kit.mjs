import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instructionReviewRows } from './instruction-inventory.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const directory = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root,'dist','instruction-review-kit');
fs.mkdirSync(directory,{recursive:true});
const recordings=instructionReviewRows();
const target=path.join(directory,'recordings.json');
// Never overwrite a review sheet or silently mark a recording approved.
fs.writeFileSync(target, JSON.stringify({version:1,locale:'pt-BR',recordings},null,2)+'\n',{flag:'wx'});
console.log(`Instruction checklist: ${recordings.length} pending recordings at ${target}`);
