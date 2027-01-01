import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRemoteOrDynamicCode } from '../extension-validator/src/index.ts';

test('remote and dynamic code is refused in every form', () => {
  for (const html of [
    '<script src="https://a.example/x.js"></script>',
    "<SCRIPT async\n src = ' //a.example/x.js'></SCRIPT>",
    '<script data-a="<script" src=http://a.example/x.js>',
    '<script>import("https://a.example/x.js")</script>',
    '<script>import (\n`//a.example/x.js`)</script>',
    '<script>import(import("//a.example"))</script>',
    '<script>eval ("1")</script>',
  ])
    assert.equal(hasRemoteOrDynamicCode(html), true, html);
  for (const html of [
    '<script>const a = 1; // note</script>',
    '<script src="./game.js"></script><a href="https://a.example">a</a>',
    '<script>import("./level.js"); // note</script>',
  ])
    assert.equal(hasRemoteOrDynamicCode(html), false, html);
});

test('a hostile file cannot make the check slow', () => {
  const start = performance.now();
  for (const part of ['<script', '<script src=', 'import(', 'import ', 'eval '])
    hasRemoteOrDynamicCode(part.repeat(200_000));
  for (const head of ['<script src=', 'import', 'eval']) hasRemoteOrDynamicCode(head + ' '.repeat(1_000_000));
  assert.ok(performance.now() - start < 5_000);
});
