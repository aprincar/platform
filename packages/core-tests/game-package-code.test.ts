import test from 'node:test';
import assert from 'node:assert/strict';
import { loadsRemoteCode } from '../extension-contracts/src/remote-code.ts';

test('remote code is refused in every form', () => {
  for (const html of [
    '<script src="https://a.example/x.js"></script>',
    "<SCRIPT async\n src = ' //a.example/x.js'></SCRIPT>",
    '<script data-a="<script" src=http://a.example/x.js>',
    '<script>import("https://a.example/x.js")</script>',
    '<script>import (\n`//a.example/x.js`)</script>',
    '<script>import(import("//a.example"))</script>',
  ])
    assert.equal(loadsRemoteCode(html), true, html);
  for (const html of [
    '<script>const a = 1; // note</script>',
    '<script src="./game.js"></script><a href="https://a.example">a</a>',
    '<script>import("./level.js"); // note</script>',
  ])
    assert.equal(loadsRemoteCode(html), false, html);
});

test('a hostile file cannot make the check slow', () => {
  const start = performance.now();
  for (const part of ['<script', '<script src=', 'import(', 'import ']) loadsRemoteCode(part.repeat(200_000));
  for (const head of ['<script src=', 'import']) loadsRemoteCode(head + ' '.repeat(1_000_000));
  assert.ok(performance.now() - start < 5_000);
});
