type Row = Record<string, unknown>;
type Check = (value: unknown) => boolean;

export class InvalidProfileCopyError extends Error {}

const text =
  (max = 200): Check =>
  (value) =>
    typeof value === 'string' && value.length > 0 && value.length <= max;
const id: Check = (value) => typeof value === 'string' && /^[\w.:-]{1,200}$/.test(value);
const date: Check = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const amount: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const flag: Check = (value) => typeof value === 'boolean';
const object: Check = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const texts: Check = (value) => Array.isArray(value) && value.length <= 100 && value.every(text());
const oneOf =
  (...values: unknown[]): Check =>
  (value) =>
    values.includes(value);
// JSON writes an unknown number as null.
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || value === null || check(value);

// The file leaves the browser and may come back changed. Only these fields are
// read, and one wrong value refuses the whole file. Records from older versions
// may lack details, but never the fields that say whose they are and when.
const profile = {
  // Ids are part of other keys, which use ":" as the separator.
  id: (value: unknown) => id(value) && !String(value).includes(':'),
  name: (value: unknown) => typeof value === 'string' && value.length <= 1000,
  age: optional(amount),
  cursiveReadyAge: optional(amount),
  avatar: optional(text()),
  interests: optional(texts),
  focusSkills: optional(texts),
  dailyGoalMinutes: optional(amount),
  createdAt: date,
};
const tables = {
  library: { id, extensionId: id, version: text(), favorite: flag, addedAt: date },
  evidence: {
    id,
    gameId: id,
    sessionId: optional(id),
    skillId: id,
    result: optional(oneOf('success', 'failure', 'observed')),
    independent: optional(flag),
    assistance: optional(text(40)),
    difficulty: optional(amount),
    confidence: optional(amount),
    attempts: optional(amount),
    attemptsExplicit: optional(oneOf(true)),
    independenceExplicit: optional(oneOf(true)),
    metadata: optional(object),
    trust: optional(text(40)),
    occurredAt: date,
  },
  skillStates: {
    evaluationVersion: optional(oneOf(2, 3)),
    hasUnscoredEvidence: optional(flag),
    skillId: id,
    state: oneOf('unknown', 'exploring', 'developing', 'comfortable', 'consolidated'),
    confidence: amount,
    evidenceCount: amount,
    independentSuccesses: amount,
    assistedSuccesses: amount,
    failures: amount,
    contextCount: amount,
    updatedAt: date,
  },
  rewards: {
    id,
    evidenceId: optional(id),
    gameId: id,
    reason: optional(text(400)),
    amount,
    occurredAt: date,
  },
  gameState: {
    extensionId: id,
    key: text(),
    value: (value: unknown) => value !== undefined,
    updatedAt: optional(date),
  },
  sessions: {
    id,
    extensionId: id,
    startedAt: date,
    endedAt: optional(date),
    durationSeconds: optional(amount),
    source: optional(oneOf('host', 'sdk')),
  },
  missionHistory: { missionId: id, worldId: id, skills: texts, completedAt: date },
};
export type ProfileTable = keyof typeof tables;

function read(row: unknown, fields: Record<string, Check>): Row {
  if (!object(row)) throw new InvalidProfileCopyError('Expected a record');
  const result: Row = {};
  for (const [name, check] of Object.entries(fields)) {
    const value = (row as Row)[name];
    if (!check(value)) throw new InvalidProfileCopyError('Invalid field: ' + name);
    if (value !== undefined && (value !== null || name === 'value')) result[name] = value;
  }
  return result;
}

/** Checks an exported copy completely, before anything is written. */
export function readProfileCopy(data: unknown) {
  const copy = data as Row;
  // The first beta exported only some tables, without a version, and could keep
  // rows of children already removed.
  const firstBeta = object(data) && copy.schemaVersion === undefined && Array.isArray(copy.evidence);
  if (
    !object(data) ||
    (copy.schemaVersion !== 1 && !firstBeta) ||
    !Array.isArray(copy.profiles) ||
    !copy.profiles.length
  )
    throw new InvalidProfileCopyError('Not an Aprincar copy');
  const profiles = copy.profiles.map((item) => {
    const row = read(item, profile);
    // Older versions saved an empty age as 0. The app then asks an adult for it.
    if (!(Number.isInteger(row.age) && Number(row.age) >= 2 && Number(row.age) <= 14)) delete row.age;
    row.name = String(row.name).trim() || 'Criança Aprincar';
    row.avatar ??= '⭐';
    return row;
  });
  const ids = new Set(profiles.map((row) => row.id as string));
  if (ids.size !== profiles.length) throw new InvalidProfileCopyError('Repeated profile');

  const rows = {} as Record<ProfileTable, Row[]>;
  for (const [name, fields] of Object.entries(tables) as Array<[ProfileTable, Record<string, Check>]>) {
    const source = firstBeta
      ? ((copy[name] ?? []) as Row[]).filter((row) => ids.has(row?.profileId as string))
      : copy[name];
    if (!Array.isArray(source)) throw new InvalidProfileCopyError('Missing table: ' + name);
    rows[name] = source.map((item) => {
      const row = read(item, { ...fields, profileId: (value) => ids.has(value as string) });
      // These keys repeat the profile. Build them again instead of trusting them.
      if (name === 'gameState') row.id = `${row.profileId}:${row.extensionId}:${row.key}`;
      if (name === 'missionHistory') row.id = `${row.profileId}:${row.missionId}`;
      return row;
    });
    const keys = new Set(rows[name].map((row) => String(row.id ?? `${row.profileId}:${row.skillId}`)));
    if (keys.size !== rows[name].length) throw new InvalidProfileCopyError('Repeated record: ' + name);
  }

  const dailyLimits = firstBeta ? [] : copy.dailyLimits;
  if (!Array.isArray(dailyLimits)) throw new InvalidProfileCopyError('Missing limits');
  const limits = new Map<string, number>();
  for (const item of dailyLimits) {
    const row = read(item, {
      key: (value) => typeof value === 'string' && ids.has(value.replace(/^dailyLimit:/, '')),
      value: amount,
    });
    limits.set(String(row.key).replace(/^dailyLimit:/, ''), Math.min(300, Math.round(Number(row.value))));
  }
  // The first beta did not export limits, only the time the adult had chosen.
  // Without a limit, the child would play with no end.
  if (firstBeta)
    for (const row of profiles) {
      const minutes = Math.min(300, Math.round(Number(row.dailyGoalMinutes ?? 30)));
      if (minutes > 0) limits.set(row.id as string, minutes);
    }
  return { profiles, rows, limits };
}
