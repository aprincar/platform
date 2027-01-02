import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  assertOfficialCatalog,
  verifyApprovedArtifacts,
} from '../games/official/scripts/release-catalog.mjs';
import { verifyGuidedPlay } from '../games/official/scripts/guided-play.mjs';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function verifyCloudflarePackage(directory, sha) {
  const read = (name) => fs.readFileSync(path.join(directory, name));
  const shaFile = read('production-sha.txt').toString('utf8').trim();
  if (shaFile !== sha) throw new Error('Bundle does not match checkout');
  const registryBytes = read('registry.json');
  for (const name of ['app', 'hub']) {
    if (!read(name + '/registry.json').equals(registryBytes)) throw new Error(name + ': registry drift');
    if (!read(name + '/index.html').length) throw new Error(name + ': missing application shell');
  }
  const registry = JSON.parse(registryBytes);
  assertOfficialCatalog(registry);
  verifyApprovedArtifacts(path.join(directory, 'extensions'));
  verifyGuidedPlay(path.join(directory, 'app', 'guided.json'));
  for (const entry of registry) {
    const slug = entry.entryUrl?.match(/^\/extensions\/([a-z0-9-]+)\/game\.html$/)?.[1];
    if (!slug || entry.manifestUrl !== '/extensions/' + slug + '/manifest.json') {
      throw new Error('Invalid game or manifest path: ' + entry.id);
    }
    if (digest(read(entry.entryUrl.slice(1))) !== entry.integrity) {
      throw new Error('Game hash mismatch: ' + entry.id);
    }
    const manifest = JSON.parse(read(entry.manifestUrl.slice(1)));
    if (digest(JSON.stringify(manifest)) !== entry.manifestIntegrity) {
      throw new Error('Manifest hash mismatch: ' + entry.id);
    }
    const same = (a, b) =>
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((id) => b.includes(id)) &&
      new Set(a).size === a.length;
    if (
      manifest.id !== entry.id ||
      manifest.version !== entry.version ||
      manifest.publisher !== entry.publisher ||
      manifest.kind !== 'game' ||
      manifest.entrypoints?.game !== 'game.html' ||
      !same(manifest.contributes?.skills, entry.skills) ||
      !same(manifest.contributes?.secondarySkills ?? [], entry.secondarySkills ?? [])
    ) {
      throw new Error('Manifest/registry mismatch: ' + entry.id);
    }
  }
  return registry;
}

export function verifyServedAsset(bytes, expected) {
  if (!Buffer.from(bytes).equals(expected)) throw new Error('Served asset differs from verified package');
}
