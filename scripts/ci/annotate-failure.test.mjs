import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { annotation } from './annotate-failure.mjs';

const script = fileURLToPath(new URL('./annotate-failure.mjs', import.meta.url));
const invoke = (source) =>
  spawnSync(process.execPath, [script, process.execPath, '-e', source], { encoding: 'utf8' });

test('a passing command keeps its output and emits no annotation', () => {
  const result = invoke("console.log('fine')");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /fine/);
  assert.doesNotMatch(result.stdout, /::error/);
});

test('a failing command keeps its exit code and publishes both streams', () => {
  const result = invoke("console.log('one'); console.error('two'); process.exit(7)");
  assert.equal(result.status, 7);
  const line = result.stdout.split('\n').find((item) => item.startsWith('::error'));
  assert.match(line, /exit 7/);
  assert.match(line, /one/);
  assert.match(line, /two/);
});

test('a signal never counts as success', () => {
  const result = invoke("process.kill(process.pid, 'SIGTERM')");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /SIGTERM/);
});

test('the annotation is one escaped line that retains early failures', () => {
  const noise = Array.from({ length: 200 }, (_, i) => 'line ' + i);
  const value = annotation('a:b,c', ['✗ early 50%', ...noise].join('\n'));
  assert.equal(value.split('\n').length, 1);
  assert.match(value, /title=a%3Ab%2Cc::/);
  assert.match(value, /✗ early 50%25%0A/);
  assert.match(value, /line 199$/);
});
