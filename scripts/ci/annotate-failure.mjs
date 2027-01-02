// Run one command and, when it fails, publish the end of its output as a public
// GitHub annotation. Job logs need a login; annotations do not.
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const MAX_LINES = 80;
const MAX_CHARS = 12_000;

export function annotation(title, output) {
  const lines = output.split(/\r?\n/);
  const failures = lines.filter((line) => /^\s*(?:✗|✘|not ok\b)/u.test(line)).slice(0, 20);
  const message = [...failures, ...lines.slice(-MAX_LINES)].join('\n').slice(-MAX_CHARS);
  const data = (value) => value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  const property = (value) => data(value).replaceAll(':', '%3A').replaceAll(',', '%2C');
  return `::error title=${property(title)}::${data(message)}`;
}

export function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['inherit', 'pipe', 'pipe'] });
    let output = '';
    const capture = (stream, target) =>
      stream.setEncoding('utf8').on('data', (chunk) => {
        target.write(chunk);
        output = (output + chunk).slice(-1_000_000);
      });
    capture(child.stdout, process.stdout);
    capture(child.stderr, process.stderr);
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code: code ?? 1, signal, output }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) throw new Error('Usage: annotate-failure.mjs COMMAND [ARGS...]');
  const { code, signal, output } = await run(command, args);
  if (code !== 0) {
    const title = [command, ...args].join(' ') + (signal ? ` (${signal})` : ` (exit ${code})`);
    console.log('\n' + annotation(title, output));
  }
  process.exitCode = code;
}
