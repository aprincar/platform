import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { cases } from './suite.mjs';
import { resolvePolling, resolvePorts, runtimeConfigSource } from './ports.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const references = JSON.parse(readFileSync(new URL('./suite-references.json', import.meta.url), 'utf8'));
const hubCases = [
  'brand-integrity.spec.ts — Hub has a single readable brand logo on mobile and desktop',
  'hub.spec.ts — public Hub links to sibling App and never localhost',
];

function scenarios(report, completed) {
  assert.equal(report.specs, undefined, 'Unexpected top-level cases');
  const identity = new Map();
  const names = [];
  const titles = cases(report, completed, (spec, parents) => {
    const [test] = spec.tests;
    assert.equal(test.projectId, '');
    assert.equal(test.projectName, '');
    assert.equal(test.expectedStatus, 'passed');
    if (completed) {
      const annotations = [...(test.annotations ?? []), ...(test.results[0].annotations ?? [])];
      assert(!annotations.some((note) => ['skip', 'fail', 'fixme'].includes(note.type)), 'Disabled test');
    }
    names.push(
      'e2e/' +
        spec.file +
        ':' +
        spec.line +
        ':' +
        spec.column +
        ' › ' +
        [...parents.slice(1), spec.title].join(' › '),
    );
    identity.set(
      spec.id,
      JSON.stringify([spec.file, spec.line, spec.column, parents, spec.title, spec.tags]),
    );
  });
  const stats = report.stats;
  assert.equal(stats.expected, completed ? titles.size : 0);
  assert.equal(stats.skipped, completed ? 0 : titles.size);
  assert.equal(stats.flaky, 0);
  assert.equal(stats.unexpected, 0);
  return { identity, titles, names };
}

function verifyCommand(report, config, i, folder, exit) {
  const run = report.config;
  const root = config.repoRoot;
  const output = join(folder, 'artifacts');
  const args = [
    join(root, 'node_modules/@playwright/test/cli.js'),
    'test',
    '--fully-parallel',
    '--shard=' + i + '/' + config.total,
    '--workers=' + config.jobs,
    '--retries=0',
    '--reporter=list,json',
    '--output=' + output,
    '--config=' + config.configFile,
  ];
  assert.deepEqual(exit, { args, status: 0, signal: null });
  assert.deepEqual(run.argv.slice(1), args);
  assert.equal(run.configFile, config.configFile);
  assert.equal(run.rootDir, join(root, 'e2e'));
  assert.equal(run.version, config.playwright);
  assert.equal(run.fullyParallel, true);
  assert.equal(run.workers, Number(config.jobs));
  assert.deepEqual(run.shard, { current: i, total: config.total });
  assert.deepEqual(run.reporter, [['list'], ['json']]);
  for (const projects of [run.projects, run.filteredProjects]) {
    assert.equal(projects.length, 1);
    const [project] = projects;
    assert.equal(project.name, '');
    assert.equal(project.retries, 0);
    assert.equal(project.repeatEach, 1);
    assert.equal(project.outputDir, output);
    assert.equal(project.testDir, run.rootDir);
  }
  const { use } = run.filteredProjects[0];
  assert.equal(use.baseURL, 'http://localhost:' + config.appPort);
  assert.deepEqual(use.launchOptions, { chromiumSandbox: true, executablePath: config.binary });
}

function hasFailures(log) {
  return /^(?:\s*[✘×-]\s+\d+\s|\s*\d+ (?:skipped|failed|flaky|interrupted)\b)|\(retry #\d+\)/mu.test(log);
}
function verifyLog(log, names, i, total) {
  const count = names.length;
  const lines = log.trim().split(/\r?\n/);
  const headings = lines.filter((line) => line.startsWith('Running '));
  assert.equal(headings.length, 1);
  assert(headings[0].startsWith('Running ' + count + ' test'));
  assert(headings[0].endsWith(', shard ' + i + ' of ' + total) || total === 1);
  const outcomes = lines.filter((line) => /^\s*✓/.test(line));
  const indices = new Set(Array.from({ length: count }, (_, j) => j + 1));
  const reported = outcomes.map((line) => {
    const parsed = line.match(/^\s*✓\s+(\d+)\s+(.+) \([^)]+\)$/);
    assert(parsed && indices.delete(Number(parsed[1])), 'Duplicate or malformed outcome');
    return parsed[2];
  });
  assert.deepEqual(reported.sort(), names.sort(), 'List and JSON cases differ');
  assert(!hasFailures(log), 'Unexpected outcome in list reporter');
  assert(
    lines
      .at(-1)
      .trim()
      .startsWith(count + ' passed ('),
  );
}

// The expected inventory must come from a reviewed checkout, never from the directory under audit.
export function inspectBatches(directory, candidate, pins = references) {
  const root = resolve(directory);
  const suite = join(root, 'suite');
  const state = { state: 'NOT_VERIFIED', proof: candidate, batches: [], unfinished: [], hashes: {} };
  const read = (name) => {
    const path = join(root, name);
    assert(lstatSync(path).isFile(), 'Expected regular file ' + name);
    const bytes = readFileSync(path);
    assert(bytes.length, 'Empty ' + name);
    state.hashes[name] = hash(bytes);
    return bytes.toString('utf8').trim();
  };
  const json = (name) => JSON.parse(read(name));
  try {
    assert.match(candidate, /^[0-9a-f]{40}$/);
    const matching = pins.filter((pin) => pin.sha === candidate);
    if (matching.length !== 1) return { ...state, reason: 'Missing unique pinned inventory' };
    const [{ inventory, ...runtime }] = matching;
    assert(lstatSync(suite).isDirectory(), 'Expected suite directory');
    state.proof = read('suite-sha');
    if (read('sha') !== candidate || state.proof !== candidate)
      return { ...state, reason: 'Different candidate' };
    const config = json('suite/manifest.json');
    assert.equal(config.configFile, join(root, 'playwright.config.mjs'));
    const configBytes = readFileSync(config.configFile);
    state.hashes['playwright.config.mjs'] = hash(configBytes);
    assert.equal(config.runtimeConfigSha256, state.hashes['playwright.config.mjs']);
    const ports = resolvePorts([String(config.appPort), String(config.hubPort)]);
    assert.equal(typeof config.polling, 'boolean');
    const polling = resolvePolling({ APRINCAR_E2E_POLLING: config.polling ? '1' : '0' });
    assert.equal(configBytes.toString('utf8'), runtimeConfigSource(config.repoRoot, ports, { polling }));
    const { total, jobs } = config;
    assert(Number.isInteger(total) && total >= 1 && total <= 128 && ['1', '2'].includes(jobs));
    assert.deepEqual(config, {
      ...runtime,
      total,
      jobs,
      repoRoot: resolve(config.repoRoot),
      configFile: join(root, 'playwright.config.mjs'),
      runtimeConfigSha256: state.hashes['playwright.config.mjs'],
      polling,
      ...ports,
    });
    const listed = json('cases.json');
    assert.equal(listed.config.version, config.playwright);
    assert.deepEqual(listed.config.argv.slice(2), ['test', '--list', '--reporter=json']);
    assert.equal(listed.config.shard, null);
    assert.equal(hash(JSON.stringify(listed.suites)), inventory, 'Inventory differs from candidate');
    const { identity, titles } = scenarios(listed, false);
    for (const title of hubCases)
      assert.equal([...titles.values()].filter((t) => t === title).length, 1, title);
    assert(titles.size > hubCases.length);
    state.expected = titles.size;
    state.inventory = inventory;
    state.total = total;
    const pending = new Set(identity.keys());
    const folders = new Set();
    const entries = readdirSync(suite);
    const expectedReceipts = new Set(Array.from({ length: total }, (_, i) => 'passed-' + (i + 1) + '.json'));
    for (const entry of entries) {
      if (entry === 'manifest.json' || expectedReceipts.has(entry)) continue;
      assert.match(entry, /^shard-[1-9]\d*-[A-Za-z0-9]{6}$/);
      assert(Number(entry.split('-')[1]) <= total, 'Unexpected shard');
      assert(lstatSync(join(suite, entry)).isDirectory(), 'Expected shard directory');
      folders.add(entry);
    }
    for (let i = 1; i <= total; i++) {
      const receipt = 'passed-' + i + '.json';
      if (!entries.includes(receipt)) continue;
      const proof = json('suite/' + receipt);
      assert.deepEqual(proof.config, config);
      assert.equal(proof.i, i);
      const shard = basename(dirname(proof.result));
      assert(shard.startsWith('shard-' + i + '-') && folders.delete(shard), 'Invalid or repeated shard ' + i);
      const folder = join(suite, shard);
      assert.equal(proof.result, join(folder, 'result.json'));
      assert.equal(proof.log, join(folder, 'run.log'));
      const prefix = 'suite/' + shard + '/';
      const report = json(prefix + 'result.json');
      const log = read(prefix + 'run.log');
      assert.equal(state.hashes[prefix + 'result.json'], proof.hash, 'Result hash mismatch ' + i);
      assert.equal(state.hashes[prefix + 'run.log'], proof.logHash, 'Log hash mismatch ' + i);
      verifyCommand(report, config, i, folder, json(prefix + 'exit.json'));
      const batch = scenarios(report, true);
      verifyLog(log, batch.names, i, total);
      for (const [id, details] of batch.identity) {
        assert.equal(identity.get(id), details, 'Unexpected case ' + id);
        assert(pending.delete(id), 'Repeated case ' + id);
      }
      state.batches.push({ i, shard, count: batch.identity.size });
    }
    state.passed = titles.size - pending.size;
    state.unfinished = [...folders];
    if (!existsSync(join(root, 'suite-exit'))) return { ...state, reason: 'Awaiting runner exit' };
    assert.equal(read('suite-exit'), 'suite 0', 'Runner did not exit cleanly');
    assert.equal(state.batches.length, total, 'Missing receipts');
    assert.equal(pending.size, 0, 'Missing scenarios');
    // A stopped process can leave an incomplete log. Never accept a second result or exit.
    for (const shard of folders) {
      const names = readdirSync(join(suite, shard));
      assert(
        names.every((name) => ['run.log', 'artifacts'].includes(name)),
        'Unclaimed shard result ' + shard,
      );
      const log = read('suite/' + shard + '/run.log');
      assert(!hasFailures(log) && !/\d+ passed \(/.test(log), 'Conflicting shard log');
      if (names.includes('artifacts')) {
        const archive = join(suite, shard, 'artifacts');
        assert(
          lstatSync(archive).isDirectory() && !readdirSync(archive).includes('.last-run.json'),
          'Unclaimed completion',
        );
      }
    }
    const lines = read('suite.log').split(/\r?\n/);
    assert.equal(lines.shift(), candidate + ' ' + titles.size + ' tests');
    assert.deepEqual(JSON.parse(lines.pop()), { sha: candidate, passed: titles.size, missing: [] });
    const validLines = new Set(
      state.batches.map(({ i, shard }) => i + ' 0 null ' + join(suite, shard, 'run.log')),
    );
    for (const line of lines) assert(validLines.delete(line), 'Unexpected runner entry');
    return { ...state, state: 'PASS', app: titles.size - hubCases.length, hub: hubCases.length };
  } catch (error) {
    return { ...state, state: 'FAIL', reason: error.message.slice(0, 300) };
  }
}

export function addBatchChecks(checks, root, candidate, pins = references) {
  if (!existsSync(join(root, 'suite', 'manifest.json'))) return;
  const batches = inspectBatches(root, candidate, pins);
  checks['e2e-batches'] = batches;
  const legacy = ['e2e-app', 'e2e-hub'].some((key) => checks[key]?.state !== 'NOT_VERIFIED');
  if (batches.state !== 'PASS' || legacy || existsSync(join(root, 'e2e-exit'))) return;
  for (const source of ['app', 'hub']) {
    checks['e2e-' + source] = {
      state: 'PASS',
      source: 'e2e-batches',
      proof: candidate,
      exit: 0,
      cases: batches[source],
      log: join(root, 'suite.log'),
      sha256: batches.hashes['suite.log'],
    };
  }
}
