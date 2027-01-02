import test from 'node:test';
import assert from 'node:assert/strict';
import { InvalidProfileCopyError, readProfileCopy } from '../storage/src/restore.ts';

const at = '2026-12-26T12:00:00.000Z';
const copy = (): any => ({
  schemaVersion: 1,
  exportedAt: at,
  profiles: [{ id: 'p1', name: 'Teste', age: 5, avatar: '⭐', createdAt: at }],
  library: [
    { id: 'l1', profileId: 'p1', extensionId: 'aprincar.a', version: '1.0.0', favorite: true, addedAt: at },
  ],
  evidence: [],
  skillStates: [],
  rewards: [],
  gameState: [
    {
      id: 'p2:forged',
      profileId: 'p1',
      extensionId: 'aprincar.a',
      key: 'paint:last',
      value: 1,
      updatedAt: at,
    },
  ],
  sessions: [{ id: 's1', profileId: 'p1', extensionId: 'aprincar.a', startedAt: at }],
  missionHistory: [
    { id: 'x', profileId: 'p1', missionId: 'm1', worldId: 'logic', skills: [], completedAt: at },
  ],
  dailyLimits: [{ key: 'dailyLimit:p1', value: 30 }],
});

test('a copy is read with rebuilt keys, its limits and only the known fields', () => {
  const data = copy();
  data.profiles[0].parentPin = 'forged';
  data.settings = [{ key: 'parentPin', value: 'forged' }];
  const { profiles, rows, limits } = readProfileCopy(data);
  assert.deepEqual(profiles[0], copy().profiles[0]);
  assert.equal(rows.gameState[0]!.id, 'p1:aprincar.a:paint:last');
  assert.equal(rows.missionHistory[0]!.id, 'p1:m1');
  assert.equal(limits.get('p1'), 30);
});

test('copies made by older versions keep every child and every record', () => {
  const data = copy();
  data.profiles[0].age = 0;
  data.profiles.push({ id: 'p2', name: ' ', avatar: '', age: null, createdAt: at });
  delete data.profiles[1].avatar;
  data.sessions[0].durationSeconds = null;
  data.evidence = [{ id: 'e1', profileId: 'p2', gameId: 'aprincar.a', skillId: 'logic.a', occurredAt: at }];
  data.dailyLimits = [{ key: 'dailyLimit:p1', value: 720.4 }];
  const { profiles, rows, limits } = readProfileCopy(data);
  assert.deepEqual(
    profiles.map(({ name, age, avatar }) => ({ name, age, avatar })),
    [
      { name: 'Teste', age: undefined, avatar: '⭐' },
      { name: 'Criança Aprincar', age: undefined, avatar: '⭐' },
    ],
  );
  assert.equal(rows.evidence.length, 1);
  assert.equal('durationSeconds' in rows.sessions[0]!, false);
  assert.equal(limits.get('p1'), 300);
});

test('the two files exported by the first beta still restore the children', () => {
  const { schemaVersion, exportedAt, missionHistory, dailyLimits, rewards, gameState, sessions, ...base } =
    copy();
  base.profiles[0].dailyGoalMinutes = 20;
  base.evidence = [
    { id: 'e1', profileId: 'p1', gameId: 'aprincar.a', skillId: 'logic.a', occurredAt: at },
    { id: 'e2', profileId: 'removed', gameId: 'aprincar.a', skillId: 'logic.a', occurredAt: at },
  ];
  for (const file of [
    { ...base, sessions },
    { ...base, rewards, gameState },
  ]) {
    const { profiles, rows, limits } = readProfileCopy(structuredClone(file));
    assert.equal(profiles[0]!.id, 'p1');
    assert.deepEqual(
      rows.evidence.map((row) => row.id),
      ['e1'],
    );
    // That file has no limits, so the time the adult had chosen applies.
    assert.equal(limits.get('p1'), 20);
  }
});

test('a damaged, foreign or altered copy is refused as a whole', () => {
  const changes: Array<(data: any) => unknown> = [
    (data) => (data.schemaVersion = 2),
    (data) => (data.profiles = []),
    (data) => data.profiles.push(data.profiles[0]),
    (data) => data.sessions.push(data.sessions[0]),
    (data) => (data.profiles[0].id = 'p1:aprincar.a'),
    (data) => (data.profiles[0].name = 7),
    (data) => (data.evidence = [{ id: 'e1', profileId: 'p1' }]),
    (data) => (data.skillStates = [{ profileId: 'p1', skillId: 'a', state: 'mastered' }]),
    (data) => delete data.evidence,
    (data) => (data.library[0].profileId = 'someone-else'),
    (data) => (data.sessions[0].durationSeconds = -5),
    (data) => (data.sessions[0].startedAt = 'ontem'),
    (data) => (data.dailyLimits[0].key = 'parentPin'),
    (data) => (data.dailyLimits[0].value = 'muito'),
  ];
  for (const change of changes) {
    const data = copy();
    change(data);
    assert.throws(() => readProfileCopy(data), InvalidProfileCopyError, String(change));
  }
  for (const data of [null, [], 'texto', 3, {}])
    assert.throws(() => readProfileCopy(data), InvalidProfileCopyError);
});
