// Runs every *.browser.mjs file, so a new browser test cannot be left out of the gate.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('.', import.meta.url));
const concurrency = Number(process.env.APRINCAR_BROWSER_JOBS ?? 2);
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('APRINCAR_BROWSER_JOBS must be 1 to 4');
const pending = readdirSync(directory).filter((name) => name.endsWith('.browser.mjs')).sort();
if (!pending.length) throw new Error('No browser gate found');
const total = pending.length;
const failed = [];

const run = (name) => new Promise((resolve) => {
  const started = Date.now();
  const child = spawn(process.execPath, [path.join(directory, name)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.once('error', (error) => { output += error.stack; });
  child.once('close', (code, signal) => {
    console.log(`\n== ${name}: ${code === 0 ? 'PASS' : 'FAIL ' + (signal ?? code)} (${Math.round((Date.now() - started) / 1000)}s)\n${output.trimEnd()}`);
    if (code !== 0) failed.push(name);
    resolve();
  });
});

await Promise.all(Array.from({ length: concurrency }, async () => {
  while (pending.length) await run(pending.shift());
}));
if (failed.length) {
  console.error(`✗ Browser gates failed: ${failed.join(', ')}`);
  process.exitCode = 1;
} else console.log(`\nBrowser gates: ${total}/${total} passed`);
