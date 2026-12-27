export const PROTOCOL_VERSION = 1 as const;
export const GAME_MESSAGE_TYPES = [
  'game.ready',
  'session.start',
  'session.complete',
  'session.abandon',
  'evidence.submit',
  'reward.request',
  'storage.get',
  'storage.set',
  'storage.advanceLevel',
  'storage.remove',
  'capability.request',
  'host.navigateBack',
] as const;
export type GameMessageType = (typeof GAME_MESSAGE_TYPES)[number];
export interface GameMessage {
  type: GameMessageType;
  requestId?: string;
  payload?: unknown;
}
export interface HostResponse {
  type: 'host.response';
  requestId: string;
  ok: boolean;
  payload?: unknown;
  error?: string;
}

const MAX_REQUEST_ID = 128;
const MAX_SKILL_ID = 160;
const MAX_REASON = 128;
const MAX_STORAGE_KEY = 128;
const MAX_STORAGE_VALUE_BYTES = 32 * 1024;
const MAX_METADATA_BYTES = 8 * 1024;
const MAX_CAPABILITY_PAYLOAD_BYTES = 64 * 1024;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function finiteInRange(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function encodedBytes(value: unknown) {
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? Infinity : new TextEncoder().encode(serialized).byteLength;
  } catch {
    return Infinity;
  }
}
// The event ledger is not a drawing or free-form profile store. Keep only the
// fields used by the currently shipped official bundles and the draft literacy
// contract. The structural gate does not make arbitrary text anonymous;
// persistence additionally narrows fields whose official values are known.
const EVIDENCE_NUMBERS = new Set([
  'level',
  'selected',
  'target',
  'startCount',
  'change',
  'countedAnimals',
  'totalAnimals',
  'firstCount',
  'secondCount',
  'patternLength',
  'moves',
  'pairs',
  'correctRegions',
  'totalRegions',
  'paintedRegions',
  'coverage',
  'threshold',
  'tolerance',
  'guideAlpha',
  'strokeCount',
  'sourceX',
]);
const EVIDENCE_BOOLEANS = new Set([
  'retry',
  'visualCueShown',
  'runningTotalProvided',
  'scaffold',
  'accessibleTotalsProvided',
  'matchingObserved',
  'memoryMismatch',
  'creative',
]);
const EVIDENCE_STRINGS = new Set([
  'selected',
  'target',
  'assessment',
  'interactionCoverage',
  'relation',
  'interaction',
  'operation',
  'traceKey',
  'symbol',
  'targetId',
  'catalogVersion',
  'mechanic',
]);
const HANDWRITING_NUMBERS = new Set(['confidence', 'shape', 'coverage', 'structure']);
// Values are identifiers in the internal literacy catalog, not free-form text.
// Extend this allowlist with each reviewed catalog version before release.
const LITERACY_FAMILIES = ['m', 'p', 'l', 't', 'b', 'v'];
const LITERACY_TARGETS = new Set([
  ...LITERACY_FAMILIES.flatMap((family) => [
    `letter-${family}`,
    `phoneme-${family}-initial`,
    ...['a', 'e', 'i', 'o', 'u'].map((vowel) => `${family}${vowel}`),
  ]),
  'mala',
  'mola',
  'mimo',
  'mamute',
  'pipa',
  'pato',
  'pote',
  'lata',
  'lupa',
  'lima',
  'tatu',
  'teto',
  'bola',
  'bolo',
  'bala',
  'bule',
  'vela',
  'vila',
]);
const STORED_TEXT_DOMAINS: Readonly<Record<string, ReadonlySet<string>>> = {
  assessment: new Set(['numeral-selection', 'counting-with-running-total', 'quantity-comparison']),
  interactionCoverage: new Set(['none', 'partial', 'complete']),
  relation: new Set(['more', 'less']),
  interaction: new Set(['tap', 'drag', 'keyboard', 'accessible-control']),
  operation: new Set(['collect', 'add', 'subtract']),
  targetId: LITERACY_TARGETS,
  catalogVersion: new Set(['1']),
  mechanic: new Set(['explore', 'listen', 'word']),
  symbol: new Set(['A', 'B', 'V', 'R', 'T']),
  traceKey: new Set([
    'linha',
    'subida',
    'montanha',
    'onda',
    'curva',
    'espiral',
    'I',
    'L',
    'T',
    'V',
    'A',
    'E',
    'l',
    'i',
    'u',
    'e',
    'm',
    'li',
    'le',
    'mi',
  ]),
};
const STORED_ANSWER_TEXT = new Set([
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  '●',
  '▲',
  '■',
  '◆',
  '★',
  'violet',
  'coral',
  'sun',
  'leaf',
  'sky',
  'left',
  'right',
  'equal',
  'cube',
  'sphere',
  'cone',
  'cylinder',
]);

function validEvidenceMetadata(value: unknown): boolean {
  const fields = record(value);
  if (!fields || Object.getPrototypeOf(value) !== Object.prototype) return false;
  for (const [key, item] of Object.entries(fields)) {
    // Old bundles send sourceX from the target graphic, and sometimes omit
    // it. It is tolerated for compatibility but never stored in new events.
    if (key === 'sourceX' && item === undefined) continue;
    if (EVIDENCE_NUMBERS.has(key) && typeof item === 'number' && Number.isFinite(item)) continue;
    if (EVIDENCE_BOOLEANS.has(key) && typeof item === 'boolean') continue;
    if (EVIDENCE_STRINGS.has(key) && typeof item === 'string' && item.length > 0 && item.length <= 128)
      continue;
    if (key === 'handwriting') {
      const summary = record(item);
      if (!summary || Object.getPrototypeOf(item) !== Object.prototype) return false;
      if (
        !Object.entries(summary).every(
          ([name, value]) =>
            (name === 'recognized' && typeof value === 'boolean') ||
            (HANDWRITING_NUMBERS.has(name) && finiteInRange(value, 0, 1)),
        )
      )
        return false;
      continue;
    }
    return false;
  }
  return true;
}

/** Call only after validateGameMessagePayload has accepted the event. */
export function evidenceMetadataForStorage(
  value: unknown,
): Record<string, string | number | boolean | Record<string, number | boolean>> | undefined {
  if (value === undefined) return undefined;
  const { sourceX: _sourceX, ...metadata } = value as Record<string, unknown>;
  // Unknown values from older or future bundles do not block evidence/ACK,
  // but cannot be retained as free text in these closed-domain fields.
  for (const [key, allowed] of Object.entries(STORED_TEXT_DOMAINS)) {
    if (key in metadata && (typeof metadata[key] !== 'string' || !allowed.has(metadata[key] as string)))
      delete metadata[key];
  }
  // Answer fields also carry finite numeric counts; filter only their string
  // form so existing counting, basket and tower events retain their values.
  for (const key of ['selected', 'target']) {
    if (typeof metadata[key] === 'string' && !STORED_ANSWER_TEXT.has(metadata[key] as string))
      delete metadata[key];
  }
  return metadata as Record<string, string | number | boolean | Record<string, number | boolean>>;
}

function validKey(value: unknown) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_STORAGE_KEY;
}

export function validateGameMessagePayload(message: unknown): { ok: boolean; error?: string } {
  if (!message || typeof message !== 'object') return { ok: false, error: 'message must be an object' };
  const value = message as Record<string, unknown>;
  if (typeof value.type !== 'string' || !(GAME_MESSAGE_TYPES as readonly string[]).includes(value.type))
    return { ok: false, error: 'unsupported message type' };
  if (
    value.requestId !== undefined &&
    (typeof value.requestId !== 'string' ||
      value.requestId.length === 0 ||
      value.requestId.length > MAX_REQUEST_ID)
  )
    return { ok: false, error: 'invalid requestId' };

  const payload = value.payload === undefined ? {} : record(value.payload);
  if (!payload) return { ok: false, error: 'payload must be an object' };

  switch (value.type) {
    case 'evidence.submit': {
      if (
        typeof payload.skillId !== 'string' ||
        payload.skillId.length === 0 ||
        payload.skillId.length > MAX_SKILL_ID
      )
        return { ok: false, error: 'invalid skillId' };
      if (typeof payload.result !== 'string' || !['success', 'failure', 'observed'].includes(payload.result))
        return { ok: false, error: 'invalid evidence result' };
      if (payload.independent !== undefined && typeof payload.independent !== 'boolean')
        return { ok: false, error: 'independent must be boolean' };
      if (
        payload.assistance !== undefined &&
        (typeof payload.assistance !== 'string' ||
          !['none', 'hint', 'guided', 'visual-cue'].includes(payload.assistance))
      )
        return { ok: false, error: 'invalid assistance' };
      if (payload.difficulty !== undefined && !finiteInRange(payload.difficulty, 0, 1))
        return { ok: false, error: 'difficulty must be finite between 0 and 1' };
      if (payload.confidence !== undefined && !finiteInRange(payload.confidence, 0, 1))
        return { ok: false, error: 'confidence must be finite between 0 and 1' };
      if (
        payload.attempts !== undefined &&
        (!Number.isInteger(payload.attempts) || !finiteInRange(payload.attempts, 1, 120))
      )
        return { ok: false, error: 'attempts must be an integer between 1 and 120' };
      if (
        payload.metadata !== undefined &&
        (encodedBytes(payload.metadata) > MAX_METADATA_BYTES || !validEvidenceMetadata(payload.metadata))
      )
        return { ok: false, error: 'invalid evidence metadata' };
      return { ok: true };
    }
    case 'reward.request':
      if (
        (payload.proofVersion !== undefined || payload.evidenceId !== undefined) &&
        (payload.proofVersion !== 2 ||
          typeof payload.evidenceId !== 'string' ||
          payload.evidenceId.length === 0 ||
          payload.evidenceId.length > 128)
      )
        return { ok: false, error: 'reward evidence proof is invalid' };
      if (payload.amount !== undefined && !finiteInRange(payload.amount, 1, 50))
        return { ok: false, error: 'reward amount must be finite between 1 and 50' };
      if (
        payload.reason !== undefined &&
        (typeof payload.reason !== 'string' || payload.reason.length > MAX_REASON)
      )
        return { ok: false, error: 'reward reason is invalid' };
      return { ok: true };
    case 'storage.get':
    case 'storage.remove':
      return validKey(payload.key) ? { ok: true } : { ok: false, error: 'storage key is invalid' };
    case 'storage.set':
      if (!validKey(payload.key)) return { ok: false, error: 'storage key is invalid' };
      if (encodedBytes(payload.value) > MAX_STORAGE_VALUE_BYTES)
        return { ok: false, error: 'storage value exceeds size limit' };
      return { ok: true };
    case 'storage.advanceLevel':
      if (
        (payload.key !== 'round-progress:v1' && payload.key !== 'round-progress:symbols:v1') ||
        !Number.isSafeInteger(payload.nextLevel) ||
        !finiteInRange(payload.nextLevel, 1, Number.MAX_SAFE_INTEGER)
      )
        return { ok: false, error: 'round progress is invalid' };
      return { ok: true };
    case 'capability.request':
      if (typeof payload.name !== 'string' || payload.name.length === 0 || payload.name.length > 128)
        return { ok: false, error: 'capability name is invalid' };
      if (payload.payload !== undefined && encodedBytes(payload.payload) > MAX_CAPABILITY_PAYLOAD_BYTES)
        return { ok: false, error: 'capability payload exceeds size limit' };
      return { ok: true };
    default:
      return { ok: true };
  }
}

export function isGameMessage(value: unknown): value is GameMessage {
  if (!value || typeof value !== 'object') return false;
  const type = (value as Record<string, unknown>).type;
  return typeof type === 'string' && (GAME_MESSAGE_TYPES as readonly string[]).includes(type);
}

export type RuntimeBudgetKind = 'evidence' | 'reward' | 'storageWrite';
export class RuntimeBudget {
  private readonly limits: Record<RuntimeBudgetKind, number>;
  private readonly used: Record<RuntimeBudgetKind, number> = { evidence: 0, reward: 0, storageWrite: 0 };

  constructor(limits: Partial<{ evidence: number; rewards: number; storageWrites: number }> = {}) {
    this.limits = {
      evidence: limits.evidence ?? 120,
      reward: limits.rewards ?? 60,
      storageWrite: limits.storageWrites ?? 120,
    };
  }

  consume(kind: RuntimeBudgetKind) {
    if (this.used[kind] >= this.limits[kind]) throw new Error(`${kind} quota exceeded for this session`);
    this.used[kind] += 1;
  }

  release(kind: RuntimeBudgetKind) {
    if (this.used[kind] > 0) this.used[kind] -= 1;
  }

  reset() {
    this.used.evidence = 0;
    this.used.reward = 0;
    this.used.storageWrite = 0;
  }
}

/** Normalize the legacy visual-cue alias at the persistence boundary. */
export function normalizeEvidenceOutcome(
  payload: { result?: unknown; independent?: unknown; assistance?: unknown },
  observational = false,
): {
  result: 'success' | 'failure' | 'observed';
  independent: boolean;
  assistance: 'none' | 'hint' | 'guided';
} {
  if (payload.result !== 'success' && payload.result !== 'failure' && payload.result !== 'observed') {
    throw new Error('Evidence requires an explicit outcome');
  }
  const assistance =
    payload.assistance === 'visual-cue' || payload.assistance === 'hint'
      ? 'hint'
      : payload.assistance === 'guided'
        ? 'guided'
        : 'none';
  const independent = payload.independent === true && assistance === 'none';
  return {
    result: observational ? 'observed' : payload.result,
    independent,
    assistance: !independent && assistance === 'none' ? 'guided' : assistance,
  };
}
