import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expectedOfficialGames } from '../games/official/scripts/release-catalog.mjs';
import { literacyGames } from '../games/official/src/config/literacy-games.mjs';
import { journeyGames } from '../games/official/src/config/journey-games.mjs';

const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
export function verifyDistributionAssets(root) {
  const base = 'apps/app/src/assets/fonts';
  const fonts = [...read(join(base, 'README.md')).matchAll(/^([0-9a-f]{64}) +(poppins-[\w-]+\.woff2)$/gm)];
  assert.equal(fonts.length, 10);
  const assets = join(root, 'app/assets');
  const bundled = new Set(
    readdirSync(assets)
      .filter((file) => file.endsWith('.woff2'))
      .map((file) => digest(join(assets, file))),
  );
  for (const [, hash, name] of fonts) {
    assert.equal(digest(join(base, name)), hash, name);
    assert(bundled.delete(hash), 'Missing or duplicate font ' + name);
  }
  assert.equal(bundled.size, 0, 'Unlisted WOFF2 in App');
  assert.equal(read(join(root, 'app/OFL.txt')), read(join(base, 'OFL.txt')));
  const sw = read(join(root, 'app/sw.js'));
  for (const file of ['OFL.txt', 'THIRD-PARTY.txt'])
    assert(sw.includes(file), 'Missing offline notice ' + file);
  for (const shell of ['app', 'hub']) {
    const notices = read(join(root, shell, 'THIRD-PARTY.txt'));
    assert.match(notices, /\breact\b/i);
    assert.match(notices, /permission is hereby granted/i);
  }
  const entries = JSON.parse(read(join(root, 'registry.json')));
  assert.equal(entries.length, expectedOfficialGames().length);
  const withoutEngine = new Set([...literacyGames, ...journeyGames].map((game) => game.id));
  for (const item of entries) {
    assert.match(item.entryUrl, /^\/extensions\/[a-z0-9-]+\/game\.html$/);
    const html = read(join(root, item.entryUrl));
    if (withoutEngine.has(item.id)) {
      // An engine alone is over 400 KB. A larger page would need its license.
      // Embedded recordings are data, not code.
      const code = html.replace(/data:audio\/[\w+;,=/-]+/g, '');
      assert(code.length < 300_000, 'Unexpected engine ' + item.id);
      continue;
    }
    const license = item.id === 'aprincar.space-shapes-3d' ? 'THREE-LICENSE.txt' : 'PHASER-LICENSE.md';
    assert(
      html.includes(read('games/official/vendor/' + license).trim()),
      'Missing engine attribution ' + item.id,
    );
  }
}
