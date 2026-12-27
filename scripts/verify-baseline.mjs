import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

// Private to the local rollback exercise. This CI artifact predates manifestIntegrity.
// GitHub Actions artifact 17948234115, run 52042949955
// ZIP SHA-256 685f87f55f81b33c7578ba7113edd138006bd79c5cad85feffed6f9baf641705
export const baselineSha = 'd109e0d344933cac2ca29eb08d1f1ec79e765f04';
const tree = '25f5f99c8c2df0bda95beb5e8dfb72e7d5f0aa206a5985cc9ba02ffdb8cae080';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function baselineDigest(root) {
  const files = [];
  function visit(relative) {
    const file = join(root, relative);
    const stat = lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of readdirSync(file).sort()) visit(relative ? relative + '/' + name : name);
    } else if (stat.isFile()) files.push([relative, digest(readFileSync(file))]);
    else throw Error('Unexpected non-file in baseline package');
  }
  visit('');
  return digest(JSON.stringify(files));
}
export function verifyBaseline(root) {
  if (baselineDigest(root) !== tree) throw Error('Unexpected baseline package contents');
  return JSON.parse(readFileSync(join(root, 'dist/cloudflare/registry.json'), 'utf8'));
}
