import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./verify-release-local.mjs', import.meta.url));
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-release-'));
  fs.writeFileSync(path.join(dir, '.gitignore'), 'dist/\n');
  fs.writeFileSync(path.join(dir, 'tracked.txt'), 'before\n');
  execFileSync('git', ['init', '--quiet'], { cwd: dir });
  execFileSync('git', ['add', '.gitignore', 'tracked.txt'], { cwd: dir });
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=fixture@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      `core.hooksPath=${path.join(dir, 'no-hooks')}`,
      'commit',
      '--quiet',
      '-m',
      'fixture',
    ],
    { cwd: dir },
  );
  fs.mkdirSync(path.join(dir, 'dist'));
  const existing = path.join(dir, 'dist/local-release-verification.json');
  fs.writeFileSync(existing, '{"older":"evidence"}\n');
  return { dir, existing };
}

test('a dirty checkout does not delete an earlier local verification report', () => {
  const { dir, existing } = fixture();
  try {
    fs.writeFileSync(path.join(dir, 'tracked.txt'), 'concurrent change\n');
    const result = spawnSync(process.execPath, [script], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, npm_execpath: '/nonexistent/npm.js' },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /clean checkout/);
    assert.equal(fs.readFileSync(existing, 'utf8'), '{"older":"evidence"}\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a failed verification leaves an earlier report and creates no new report', () => {
  const { dir, existing } = fixture();
  try {
    const npm = path.join(dir, 'dist/failing-npm.cjs');
    fs.writeFileSync(npm, 'process.exit(23);\n');
    const result = spawnSync(process.execPath, [script], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, npm_execpath: npm },
    });
    assert.notEqual(result.status, 0);
    assert.equal(fs.readFileSync(existing, 'utf8'), '{"older":"evidence"}\n');
    assert.equal(fs.existsSync(path.join(dir, 'dist/local-release-verification')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('successful reports are distinct, complete, and never overwrite a collision', async () => {
  const { writeLocalReleaseEvidence } = await import('./release-evidence.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-reports-'));
  const report = { sha: 'a'.repeat(40), verification: 'local', steps: [{ name: 'fixture' }] };
  try {
    const first = writeLocalReleaseEvidence(dir, report);
    const second = writeLocalReleaseEvidence(dir, report);
    assert.notEqual(first, second);
    assert.deepEqual(JSON.parse(fs.readFileSync(first, 'utf8')), report);
    assert.deepEqual(JSON.parse(fs.readFileSync(second, 'utf8')), report);
    const collision = '00000000-0000-4000-8000-000000000000';
    const existing = path.join(dir, `${report.sha}-${collision}.json`);
    fs.writeFileSync(existing, 'preserve this evidence');
    assert.throws(() => writeLocalReleaseEvidence(dir, report, collision), { code: 'EEXIST' });
    assert.equal(fs.readFileSync(existing, 'utf8'), 'preserve this evidence');
    assert.equal(fs.readdirSync(dir).filter((name) => name.endsWith('.pending')).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects malformed reports without creating a file', async () => {
  const { writeLocalReleaseEvidence } = await import('./release-evidence.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-reports-'));
  try {
    assert.throws(
      () => writeLocalReleaseEvidence(dir, { sha: 'not-a-sha', verification: 'local' }),
      /Invalid/,
    );
    assert.deepEqual(fs.readdirSync(dir), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('concurrent reports with the same destination never overwrite one another', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-reports-race-'));
  const moduleUrl = new URL('./release-evidence.mjs', import.meta.url).href;
  const sha = 'b'.repeat(40);
  const id = '00000000-0000-4000-8000-000000000000';
  const child = (marker) =>
    new Promise((resolve, reject) => {
      const code = `import {writeLocalReleaseEvidence} from ${JSON.stringify(moduleUrl)}; writeLocalReleaseEvidence(${JSON.stringify(dir)}, {sha:${JSON.stringify(sha)},verification:'local',marker:${JSON.stringify(marker)}}, ${JSON.stringify(id)});`;
      const proc = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'ignore' });
      proc.on('error', reject);
      proc.on('exit', (status) => resolve(status));
    });
  try {
    const statuses = await Promise.all([child('first'), child('second')]);
    assert.equal(statuses.filter((status) => status === 0).length, 1);
    assert.equal(statuses.filter((status) => status !== 0).length, 1);
    const names = fs.readdirSync(dir);
    assert.deepEqual(names, [`${sha}-${id}.json`]);
    assert.ok(
      ['first', 'second'].includes(JSON.parse(fs.readFileSync(path.join(dir, names[0]), 'utf8')).marker),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a generated local report explicitly identifies the untested WebKit and external gates', async () => {
  const { createLocalReleaseReport, writeLocalReleaseEvidence } = await import('./release-evidence.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprincar-report-scope-'));
  try {
    const report = createLocalReleaseReport({
      sha: 'c'.repeat(40),
      verifiedAt: '2026-12-27T00:00:00.000Z',
      node: 'v22.17.0',
      registrySha256: 'd'.repeat(64),
      steps: [{ name: 'chromium' }],
    });
    const saved = JSON.parse(fs.readFileSync(writeLocalReleaseEvidence(dir, report), 'utf8'));
    assert.equal(saved.verification, 'local');
    assert.equal(saved.steps[0].name, 'chromium');
    assert.ok(saved.exclusions.includes('WebKit browser validation'));
    assert.ok(saved.exclusions.includes('CodeQL'));
    assert.ok(saved.exclusions.includes('manual device and pedagogical approval'));
    assert.ok(saved.exclusions.includes('remote deployment'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
