import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addBatchChecks, inspectBatches } from './batches.mjs';
import { runtimeConfigSource } from './ports.mjs';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sha = 'a'.repeat(40);
const env = {
  sha,
  node: 'v22.17.0',
  playwright: '1.65.1',
  binary: '/chrome',
  sha256: 'b'.repeat(64),
  browserVersion: 'Chrome',
};
const base = { ...env, total: 2, jobs: '1' };
const list = [
  ['app.spec.ts', 'opens the app'],
  ['brand-integrity.spec.ts', 'Hub has a single readable brand logo on mobile and desktop'],
  ['hub.spec.ts', 'public Hub links to sibling App and never localhost'],
];

function report(ids, completed) {
  const suites = ids.map((id) => {
    const [file, title] = list[id];
    const test = {
      projectId: '',
      projectName: '',
      expectedStatus: 'passed',
      status: completed ? 'expected' : 'skipped',
      results: completed ? [{ retry: 0, status: 'passed', errors: [] }] : [],
    };
    const spec = { title, file, id: 'case' + id, ok: true, line: 3, column: 1, tests: [test] };
    return { title: file, specs: [spec] };
  });
  return {
    suites,
    errors: [],
    stats: {
      expected: completed ? ids.length : 0,
      skipped: completed ? 0 : ids.length,
      unexpected: 0,
      flaky: 0,
    },
  };
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'checkpoint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const suite = join(root, 'suite');
  mkdirSync(suite);
  const path = (name) => join(root, name);
  const save = (name, data) =>
    writeFileSync(path(name), typeof data === 'string' ? data : JSON.stringify(data));
  const get = (name) => JSON.parse(readFileSync(path(name), 'utf8'));
  const edit = (name, fn) => {
    const object = get(name);
    fn(object);
    save(name, object);
  };
  const listed = report([0, 1, 2], false);
  const ports = { appPort: 43173, hubPort: 43174 };
  const runtimeSource = runtimeConfigSource('/work', ports, { polling: false });
  const config = {
    ...base,
    repoRoot: '/work',
    configFile: path('playwright.config.mjs'),
    runtimeConfigSha256: digest(runtimeSource),
    polling: false,
    ...ports,
  };
  save('playwright.config.mjs', runtimeSource);
  listed.config = {
    argv: ['node', 'playwright', 'test', '--list', '--reporter=json'],
    version: base.playwright,
    shard: null,
  };
  const pins = [{ ...env, inventory: digest(JSON.stringify(listed.suites)) }];
  save('cases.json', listed);
  save('suite/manifest.json', config);
  save('sha', sha);
  save('suite-sha', sha);
  save('suite-exit', 'suite 0\n');
  const header = sha + ' 3 tests';
  const summary = JSON.stringify({ sha, passed: 3, missing: [] });
  save('suite.log', header + '\n' + summary + '\n');
  function shard(i, ids, change = () => {}) {
    const dir = 'suite/shard-' + i + '-abcdef';
    mkdirSync(path(dir), { recursive: true });
    const outputDir = path(dir + '/artifacts');
    const args = [
      '/work/node_modules/@playwright/test/cli.js',
      'test',
      '--fully-parallel',
      '--shard=' + i + '/2',
      '--workers=1',
      '--retries=0',
      '--reporter=list,json',
      '--output=' + outputDir,
      '--config=' + config.configFile,
    ];
    const project = { outputDir, testDir: '/work/e2e', retries: 0, repeatEach: 1, name: '' };
    const use = {
      baseURL: 'http://localhost:' + config.appPort,
      launchOptions: { chromiumSandbox: true, executablePath: env.binary },
    };
    const result = report(ids, true);
    result.config = {
      configFile: config.configFile,
      rootDir: '/work/e2e',
      argv: ['node', ...args],
      version: env.playwright,
      shard: { current: i, total: 2 },
      workers: 1,
      fullyParallel: true,
      projects: [project],
      filteredProjects: [{ ...project, use }],
      reporter: [['list'], ['json']],
    };
    change(result);
    const head = 'Running ' + ids.length + ' tests using 1 worker, shard ' + i + ' of 2';
    const lines = ids.map(
      (id, j) => '  ✓  ' + (j + 1) + ' e2e/' + list[id][0] + ':3:1 › ' + list[id][1] + ' (1s)',
    );
    const log = [head, ...lines, ids.length + ' passed (1s)'].join('\n');
    save(dir + '/run.log', log);
    save(dir + '/result.json', result);
    save(dir + '/exit.json', { args, status: 0, signal: null });
    save('suite/passed-' + i + '.json', {
      config,
      i,
      result: path(dir + '/result.json'),
      hash: digest(JSON.stringify(result)),
      log: path(dir + '/run.log'),
      logHash: digest(log),
    });
  }
  shard(1, [0, 1]);
  shard(2, [2]);
  const inspect = () => inspectBatches(root, sha, pins);
  const checks = (legacy = {}) => {
    const current = { 'e2e-app': { state: 'NOT_VERIFIED' }, 'e2e-hub': { state: 'NOT_VERIFIED' }, ...legacy };
    addBatchChecks(current, root, sha, pins);
    return current;
  };
  return { root, path, pins, inspect, checks, save, edit, shard, config };
}

test('both surfaces require one exact partition with trusted inventory, command, exits and hashes', (t) => {
  const { inspect, checks, path } = fixture(t);
  const result = inspect();
  assert.equal(result.state, 'PASS', result.reason);
  assert.deepEqual([result.expected, result.passed, result.app, result.hub], [3, 3, 1, 2]);
  for (const [file, hash] of Object.entries(result.hashes))
    assert.equal(digest(readFileSync(path(file))), hash);
  const gates = checks();
  for (const key of ['e2e-app', 'e2e-hub']) {
    assert.equal(gates[key].state, 'PASS');
    assert.equal(gates[key].proof, sha);
    assert.equal(gates[key].sha256, result.hashes['suite.log']);
  }
  assert.equal(gates['e2e-app'].cases, 1);
  assert.equal(gates['e2e-hub'].cases, 2);
});

test('legacy receipts and failing controls are not overwritten by a green batch report', (t) => {
  const { checks, save } = fixture(t);
  const old = { 'e2e-app': { state: 'FAIL', exit: 143 } };
  assert.deepEqual(checks(old)['e2e-app'], old['e2e-app']);
  assert.equal(checks(old)['e2e-hub'].state, 'NOT_VERIFIED');
  save('e2e-exit', 'e2e-app 143');
  assert.equal(checks()['e2e-app'].state, 'NOT_VERIFIED');
});

test('pending execution, missing pin and another SHA never authorize a partial result', (t) => {
  const { root, inspect, pins, path, checks, save } = fixture(t);
  assert.equal(inspectBatches(root, sha, []).state, 'NOT_VERIFIED');
  assert.equal(inspectBatches(root, 'f'.repeat(40), pins).state, 'NOT_VERIFIED');
  save('suite-sha', 'c'.repeat(40));
  assert.equal(inspect().state, 'NOT_VERIFIED');
  save('suite-sha', sha);
  unlinkSync(path('suite-exit'));
  assert.equal(inspect().state, 'NOT_VERIFIED');
  assert.equal(checks()['e2e-hub'].state, 'NOT_VERIFIED');
  unlinkSync(path('suite/passed-1.json'));
  assert.equal(inspect().passed, 1);
  save('suite-exit', 'suite 0');
  assert.equal(inspect().state, 'FAIL');
});

test('a prior interruption is visible, an unclaimed completion or failure is rejected', (t) => {
  const { path, save, inspect } = fixture(t);
  const old = 'suite/shard-1-ABC123/';
  mkdirSync(path(old));
  save(old + 'run.log', 'Running 2 tests using 1 worker, shard 1 of 2\n  ✓  1 example');
  assert.deepEqual(inspect().unfinished, ['shard-1-ABC123']);
  assert.equal(inspect().state, 'PASS');
  save(old + 'run.log', '  ✘  1 example');
  assert.equal(inspect().state, 'FAIL');
  save(old + 'run.log', 'partial log');
  save(old + 'exit.json', { status: 1 });
  assert.equal(inspect().state, 'FAIL');
});

test('reject missing Hub coverage, duplicate IDs and modified discovery even with consistent receipts', (t) => {
  const { shard, edit, inspect } = fixture(t);
  shard(1, [0]);
  assert.equal(inspect().state, 'FAIL');
  shard(1, [0, 2]);
  assert.equal(inspect().state, 'FAIL');
  shard(1, [0, 1]);
  edit('cases.json', (data) => (data.suites[0].specs[0].title = 'substitute'));
  assert.equal(inspect().state, 'FAIL');
});

for (const [reason, patch] of Object.entries({
  retry: (test) => (test.results[0].retry = 1),
  multiple: (test) => test.results.push(test.results[0]),
  flaky: (test) => (test.status = 'flaky'),
  skipped: (test) => (test.results[0].status = 'skipped'),
  failed: (test) => (test.results[0].status = 'failed'),
  errors: (test) => test.results[0].errors.push({ message: 'error' }),
  expectedFailure: (test) => (test.expectedStatus = 'failed'),
  annotation: (test) => (test.annotations = [{ type: 'fixme' }]),
  foreignProject: (test) => (test.projectName = 'webkit'),
}))
  test('reject a rehashed result with ' + reason, (t) => {
    const { shard, inspect } = fixture(t);
    shard(2, [2], (r) => patch(r.suites[0].specs[0].tests[0]));
    assert.equal(inspect().state, 'FAIL');
  });

test('report-level errors, shifted metadata, other command and retries remain invalid after rehashing', (t) => {
  const { shard, inspect } = fixture(t);
  for (const change of [
    (r) => r.errors.push({ message: 'error' }),
    (r) => (r.stats.flaky = 1),
    (r) => (r.stats.skipped = 1),
    (r) => (r.stats.unexpected = 1),
    (r) => r.suites[0].specs[0].line++,
    (r) => (r.suites[0].title = 'other suite'),
    (r) => (r.config.filteredProjects[0].retries = 1),
    (r) => (r.config.shard.current = 1),
    (r) => r.config.argv.push('--grep', 'Hub'),
    (r) => (r.config.filteredProjects[0].use.launchOptions.chromiumSandbox = false),
    (r) => (r.config.filteredProjects[0].use.baseURL = 'http://localhost:4173'),
  ]) {
    shard(2, [2], change);
    assert.equal(inspect().state, 'FAIL');
  }
});

test('reject a changed runtime server port even when its manifest hash is refreshed', (t) => {
  const { path, save, edit, inspect } = fixture(t);
  const config = readFileSync(path('playwright.config.mjs'), 'utf8').replace('43174', '4174');
  save('playwright.config.mjs', config);
  edit('suite/manifest.json', (manifest) => {
    manifest.runtimeConfigSha256 = digest(config);
    manifest.hubPort = 4174;
  });
  assert.equal(inspect().state, 'FAIL');
});

for (const [reason, change] of Object.entries({
  hash: ({ save }) => save('suite/shard-1-abcdef/result.json', {}),
  log: ({ save }) => save('suite/shard-1-abcdef/run.log', '0 passed'),
  manifest: ({ edit }) => edit('suite/manifest.json', (x) => (x.sha256 = '0'.repeat(64))),
  receipt: ({ edit }) => edit('suite/passed-1.json', (x) => (x.i = 2)),
  outside: ({ edit }) => edit('suite/passed-1.json', (x) => (x.result = '/outside/result.json')),
  signal: ({ edit }) => edit('suite/shard-2-abcdef/exit.json', (x) => (x.signal = 'SIGTERM')),
  command: ({ edit }) => edit('suite/shard-1-abcdef/exit.json', (x) => x.args.push('--retries=1')),
  nonzero: ({ save }) => save('suite-exit', 'suite 1'),
  duplicate: ({ save }) => save('suite/passed-3.json', {}),
  summary: ({ save }) =>
    save('suite.log', sha + ' 3 tests\n' + JSON.stringify({ sha, passed: 2, missing: ['case2'] })),
  symlink: ({ path }) => {
    unlinkSync(path('suite/passed-2.json'));
    symlinkSync(path('suite/passed-1.json'), path('suite/passed-2.json'));
  },
}))
  test('reject inconsistent evidence for ' + reason, (t) => {
    const f = fixture(t);
    change(f);
    assert.equal(f.inspect().state, 'FAIL');
    assert.equal(f.checks()['e2e-app'].state, 'NOT_VERIFIED');
  });

test('list reporter and JSON must describe the same cases even if a log was rehashed', (t) => {
  const { path, save, edit, inspect } = fixture(t);
  const name = 'suite/shard-1-abcdef/run.log';
  const changed = readFileSync(path(name), 'utf8').replace('opens the app', 'substitution');
  save(name, changed);
  edit('suite/passed-1.json', (proof) => (proof.logHash = digest(changed)));
  assert.equal(inspect().state, 'FAIL');
});
