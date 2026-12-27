import assert from 'node:assert/strict';

function expand(list) {
  if (list === '-') return [];
  return list.split(',').flatMap((part) => {
    const match = part.trim().match(/^(\d\d)(?:–(\d\d))?$/);
    assert(match, 'Invalid prerequisite ' + part);
    const start = Number(match[1]),
      end = Number(match[2] ?? start);
    assert(start > 0 && end >= start);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });
}

const states = new Set(['PASS', 'IN_PROGRESS', 'FAIL', 'BLOCKED', 'NOT_VERIFIED', 'TODO']);
export function ledger(markdown) {
  const [first, rest] = markdown.split('## Gates\n');
  assert(rest, 'Missing gates');
  const rows = (text, regex) =>
    text
      .split('\n')
      .filter((line) => regex.test(line))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((value) => value.trim()),
      );
  const steps = rows(first, /^\| \d\d +\|/).map(
    ([number, objective, state, prereqs, issues, ref, next], i) => {
      const id = i + 1;
      assert.equal(Number(number), id);
      const dependencies = expand(prereqs);
      assert(
        dependencies.every((n) => n < id) && new Set(dependencies).size === dependencies.length,
        'Invalid prerequisites for ' + id,
      );
      assert(states.has(state) && objective && next && /#\d+/.test(issues), 'Incomplete row ' + id);
      assert(/^`[0-9a-f]{7,40}`$/.test(ref), 'Invalid reference for ' + id);
      return { id, state, dependencies, objective, issues, ref: ref.slice(1, -1), next };
    },
  );
  assert.equal(steps.length, 56);
  const gates = rows(rest.split('\n## ')[0], /^\| G\d +\|/).map(([id, state, next], i) => {
    assert.equal(id, 'G' + i);
    assert(states.has(state) && next);
    return { id, state, next };
  });
  assert.equal(gates.length, 8);
  const open = steps.filter((s) => s.state !== 'PASS' && s.state !== 'BLOCKED');
  const eligible = open.filter((s) => s.dependencies.every((n) => steps[n - 1].state === 'PASS'));
  return { steps, gates, firstOpen: open[0]?.id ?? null, ready: eligible.map((s) => s.id) };
}

export function inspectRun(receipts, candidate, proof, task) {
  for (const sha of [candidate, proof]) assert(/^[a-f0-9]{40}$/.test(sha));
  const records = receipts.split('\n').filter((s) => s.startsWith(task + ' '));
  assert(records.length < 2, 'Separate retry receipts for ' + task);
  if (!records.length) return { state: 'NOT_VERIFIED' };
  const token = records[0].split(' ')[1];
  assert(/^\d+$/.test(token) && records[0] === task + ' ' + token);
  const exit = Number(token);
  return { state: candidate !== proof ? 'NOT_VERIFIED' : exit === 0 ? 'PASS' : 'FAIL', exit, proof };
}

// The plan is the source of the acceptance criteria. Keep them separate
// from a change reference or the result of one test suite.
export function acceptance(plan, steps) {
  const entries = plan.split('\n').filter((line) => /^\| \d\d P\d /.test(line));
  assert.equal(entries.length, 56, 'Expected 56 plan entries');
  return steps.map((step, index) => {
    const columns = entries[index]
      .split('|')
      .slice(1, -1)
      .map((part) => part.trim());
    assert.equal(columns.length, 5);
    const [number, priority] = columns[0].split(' ');
    assert.equal(Number(number), step.id);
    assert(/^P[012]$/.test(priority) && columns[3] && columns[4]);
    return { ...step, priority, expected: columns[3], risks: columns[4] };
  });
}
export function reconcile(steps, issues, prs = []) {
  const links = new Map();
  for (const step of steps) {
    for (const [_, start, end] of step.issues.matchAll(/#(\d+)(?:[–-]#?(\d+))?/g)) {
      const first = Number(start),
        last = Number(end ?? start);
      assert(last >= first && last - first <= 100, 'Invalid reference range');
      for (let id = first; id <= last; id++) {
        if (!links.has(id)) links.set(id, new Set());
        links.get(id).add(step.id);
      }
    }
  }
  const references = [
    ...issues.map((r) => ({ ...r, kind: 'issue' })),
    ...prs.map((r) => ({ ...r, kind: 'pr' })),
  ];
  const mapped = references.map(({ kind, number, state, title, headRefOid, isDraft }) => {
    assert(Number.isInteger(number) && number > 0);
    const ids = [...(links.get(number) ?? [])];
    return { kind, number, state, title, headRefOid, isDraft, steps: ids };
  });
  return {
    mapped,
    unmappedIssues: mapped.filter((r) => r.kind === 'issue' && !r.steps.length).map((r) => r.number),
    missing: [...links.keys()].filter((n) => !mapped.some((r) => r.number === n)),
  };
}
