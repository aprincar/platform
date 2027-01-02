import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { relatedChecks } from './scope.mjs';
import { addBatchChecks } from './batches.mjs';
import { ledger, inspectRun, acceptance, reconcile } from './ledger.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const document = readFileSync('docs/product/APRINCAR_EXECUTION_STATUS.md', 'utf8');
const progress = ledger(document);
progress.steps = acceptance(
  readFileSync('docs/product/APRINCAR_PLANO_DIRETOR_2_A_14.md', 'utf8'),
  progress.steps,
);
let tracker;
const head = git('rev-parse', 'HEAD');
const requested = process.argv[3] ?? head;
if (!/^[a-f0-9]{7,40}$/.test(requested)) throw Error('Use a commit SHA');
const candidate = git('rev-parse', '--verify', requested + '^{commit}');
git('merge-base', '--is-ancestor', candidate, head);
const proofs = new Map();
for (const row of progress.steps) {
  if (!proofs.has(row.ref)) {
    const sha = git('rev-parse', '--verify', row.ref + '^{commit}');
    git('merge-base', '--is-ancestor', sha, head);
    const files = git('diff', sha + '^', sha, '--name-only').split('\n');
    proofs.set(row.ref, { sha, files });
  }
}
const checks = {};
if (process.argv[2]) {
  const root = resolve(process.argv[2]);
  const read = (file) => readFileSync(join(root, file), 'utf8').trim();
  if (existsSync(join(root, 'issues.json'))) {
    const prs = existsSync(join(root, 'prs.json')) ? JSON.parse(read('prs.json')) : [];
    tracker = reconcile(progress.steps, JSON.parse(read('issues.json')), prs);
    tracker.issueListSha256 = createHash('sha256')
      .update(readFileSync(join(root, 'issues.json')))
      .digest('hex');
  }
  for (const [receipt, source, names] of [
    [
      'exit',
      'sha',
      'ci core unit types lint format audit sbom release boundaries snapshot official build pwa native dryrun rollback zip review cf-e2e rollback-chromium rollback-webkit restart performance contracts vitals',
    ],
    ['view-exit', 'sha', 'view-chromium view-webkit'],
    ['incident-exit', 'sha', 'incident'],
    ['manual-exit', 'sha', 'journeys-build journeys soak scale-chrome scale-webkit'],
    ['manual-exit', 'audio-sha', 'voices'],
    ['content-exit', 'content-sha', 'content targets'],
    ['preview-exit', 'sha', 'restore-preview'],
    ['e2e-exit', 'e2e-sha', 'e2e-app e2e-hub'],
    ['reward-exit', 'reward-sha', 'rewards'],
    ['privacy-exit', 'sha', 'privacy'],
  ]) {
    const records = existsSync(join(root, receipt)) ? read(receipt) : '';
    for (const name of names.split(' ')) {
      const result =
        records && records.split('\n').some((row) => row.startsWith(name + ' '))
          ? inspectRun(records, candidate, read(source), name)
          : { state: 'NOT_VERIFIED' };
      const log = join(
        root,
        name === 'zip' ? 'candidate.zip' : name === 'incident' ? 'incident.json' : name + '.log',
      );
      if (result.state !== 'NOT_VERIFIED') {
        const bytes = readFileSync(log);
        if (!bytes.length) throw Error('Empty log ' + name);
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        if (name === 'zip' && read('candidate.sha256').split(' ')[0] !== sha256)
          throw Error('Candidate zip mismatch');
        Object.assign(result, { log, sha256 });
      }
      checks[name] = result;
    }
  }
  const pins = process.argv[4] ? JSON.parse(readFileSync(resolve(process.argv[4]), 'utf8')) : undefined;
  if (pins !== undefined && !Array.isArray(pins)) throw Error('Pinned inventory must be a JSON array');
  addBatchChecks(checks, root, candidate, pins);
}
for (const step of progress.steps) {
  step.relatedChecks = relatedChecks(step.id);
  for (const name of step.relatedChecks) {
    if (process.argv[2] && !Object.hasOwn(checks, name)) throw Error('Unknown check ' + name);
  }
}
const changed = git('status', '--porcelain');
const result = {
  generatedAt: new Date().toISOString(),
  head,
  candidate,
  dirty: Boolean(changed),
  branch: git('branch', '--show-current'),
  remoteTracking: git('rev-parse', 'origin/develop'),
  go: 'NO-GO',
  ...progress,
  references: Object.fromEntries(proofs),
  tracker,
  checks,
};
console.log(JSON.stringify(result, null, 2));
