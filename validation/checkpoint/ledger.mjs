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
