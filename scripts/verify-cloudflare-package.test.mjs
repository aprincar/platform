import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { approvedGuidedPlay } from '../games/official/scripts/guided-play.mjs';
import { literacyGames } from '../games/official/src/config/literacy-games.mjs';
import { journeyGames } from '../games/official/src/config/journey-games.mjs';
import { expectedOfficialGames } from '../games/official/scripts/release-catalog.mjs';
import { verifyCloudflarePackage, verifyServedAsset } from './verify-cloudflare-package.mjs';

test('native package verifies matching catalog, manifests and bytes before any upload', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-package-'));
  const sha = 'a'.repeat(40);
  const write = (name, value) => {
    const target = path.join(directory, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, value);
  };
  try {
    const entries = expectedOfficialGames().map((game) => {
      // A signed activity is bound to its real bytes. The other games can be fixtures.
      if ([...literacyGames, ...journeyGames].includes(game)) {
        for (const name of ['game.html', 'manifest.json'])
          write(
            'extensions/' + game.slug + '/' + name,
            fs.readFileSync('games/official/games/' + game.slug + '/' + name),
          );
        return JSON.parse(fs.readFileSync('games/official/dist/registry.json', 'utf8')).find(
          (entry) => entry.id === game.id,
        );
      }
      const html = '<h1>' + game.id + '</h1>';
      const manifest = {
        id: game.id,
        kind: 'game',
        publisher: 'aprincar',
        version: '1.1.1',
        entrypoints: { game: 'game.html' },
        contributes: { skills: [game.skillId] },
      };
      write('extensions/' + game.slug + '/game.html', html);
      write('extensions/' + game.slug + '/manifest.json', JSON.stringify(manifest));
      return {
        id: game.id,
        trust: 'official',
        publisher: manifest.publisher,
        version: manifest.version,
        skills: manifest.contributes.skills,
        manifestUrl: '/extensions/' + game.slug + '/manifest.json',
        entryUrl: '/extensions/' + game.slug + '/game.html',
        integrity: createHash('sha256').update(html).digest('hex'),
        manifestIntegrity: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
      };
    });
    write('production-sha.txt', sha);
    const registry = JSON.stringify(entries);
    for (const prefix of ['', 'app/', 'hub/']) write(prefix + 'registry.json', registry);
    write('app/guided.json', approvedGuidedPlay());
    write('app/index.html', '<h1>App</h1>');
    write('hub/index.html', '<h1>Hub</h1>');
    assert.equal(verifyCloudflarePackage(directory, sha).length, entries.length);
    assert.throws(() => verifyCloudflarePackage(directory, 'b'.repeat(40)), /checkout/);
    write('app/guided.json', '{"version":1,"collections":[{}]}');
    assert.throws(() => verifyCloudflarePackage(directory, sha), /Guided play differs/);
    write('app/guided.json', approvedGuidedPlay());
    write('hub/registry.json', '[]');
    assert.throws(() => verifyCloudflarePackage(directory, sha), /drift/);
    write('hub/registry.json', registry);
    write(entries[0].manifestUrl.slice(1), '{}');
    assert.throws(() => verifyCloudflarePackage(directory, sha), /Manifest hash mismatch/);
    assert.doesNotThrow(() => verifyServedAsset(Buffer.from('same'), Buffer.from('same')));
    assert.throws(() => verifyServedAsset(Buffer.from('different'), Buffer.from('same')), /differs/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
