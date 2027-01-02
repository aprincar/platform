import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('code and tests never depend on a path of one developer machine', () => {
  const cwd = fileURLToPath(new URL('../../', import.meta.url));
  const patterns = ['/projetos' + '/', '/home' + '/[a-z]', '/Users' + '/[A-Za-z]'];
  const files = ['*.ts', '*.tsx', '*.js', '*.mjs', '*.sh', '*.yml', 'package.json'];
  const args = ['grep', '-nE', patterns.join('|'), '--', ...files, ':!docs', ':!**/vendor/**'];
  const { status, stdout } = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.ok(status === 0 || status === 1, 'git grep must run');
  assert.deepEqual(
    stdout
      .split('\n')
      .filter(Boolean)
      .map((line) => line.slice(0, 200)),
    [],
  );
});
