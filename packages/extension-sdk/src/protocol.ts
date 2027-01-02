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
  'storage.paintCommit',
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
  'audioReplayed',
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
const STORED_TEXT_DOMAINS: Readonly<Record<string, ReadonlySet<string>>> = {
  assessment: new Set([
    'numeral-selection',
    'counting-with-running-total',
    'quantity-comparison',
    'matched',
    'retry',
    'inconclusive',
  ]),
  interactionCoverage: new Set(['none', 'partial', 'complete']),
  relation: new Set(['more', 'less']),
  interaction: new Set(['tap', 'drag', 'keyboard', 'accessible-control']),
  operation: new Set(['collect', 'add', 'subtract']),
};

// Static vocabularies from the reviewed source inventory. Use the host identity,
// never a game-supplied label or a shape inferred from other metadata fields.
type TextDomains = Readonly<Record<string, ReadonlySet<string>>>;
function choices(values: string[]): TextDomains {
  const options = new Set(values);
  return { selected: options, target: options };
}
const SHAPE_MATCH_DOMAINS = choices(['circle', 'triangle', 'square', 'diamond', 'star']);
const GAME_TEXT_DOMAINS = new Map<string, TextDomains>([
  ['aprincar.counting-animals', choices(['left', 'right', 'equal'])],
  ['aprincar.color-match', choices(['violet', 'coral', 'sun', 'leaf', 'sky'])],
  [
    'aprincar.pattern-play',
    {
      ...choices(['●', '▲', '■', '◆', '★']),
      assessment: new Set(['pattern-gap', 'pattern-construction']),
    },
  ],
  [
    'aprincar.letter-hunt',
    {
      selected: new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '▲', '■', '★', '◆']),
      target: new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']),
    },
  ],
  ['aprincar.space-shapes-3d', choices(['cube', 'sphere', 'cone', 'cylinder'])],
  ['aprincar.write-a', { symbol: new Set(['A', 'B', 'V', 'R', 'T']) }],
  [
    'aprincar.prewriting-trails',
    { traceKey: new Set(['linha', 'subida', 'montanha', 'onda', 'curva', 'espiral']) },
  ],
  ['aprincar.print-letters', { traceKey: new Set(['I', 'L', 'T', 'V', 'A', 'E']) }],
  [
    'aprincar.math-workshop',
    {
      target: new Set([
        ...[
          'mudas',
          'painel',
          'saquinhos',
          'trilha',
          'roteiros',
          'mural',
          'ciclovia',
          'bibliotecas',
          'fita',
          'audios',
          'balanca',
          'canteiros',
        ].flatMap((group) => [group + '-1', group + '-2']),
        'feira-colecoes',
        'reparticao-equipes',
        'reta-fracao',
        'sequencia-constante',
        'igualdade-parcelas',
      ]),
    },
  ],
  [
    'aprincar.math-lab',
    {
      target: new Set(
        ['orcamento', 'proporcao', 'igualdade', 'fita', 'programa', 'malha'].flatMap((group) =>
          [6, 7, 8, 9].flatMap((year) => ['', '-v2', '-v3'].map((set) => group + '-' + year + set)),
        ),
      ),
    },
  ],
  [
    'aprincar.reading-workshop',
    {
      target: new Set([
        'objeto',
        'dia',
        'feira-tempo',
        'material',
        'apoio',
        'ponte-dobra',
        'marcador-material',
        'marcador-ordem',
        'marcador-fita',
        'orvalho-noite',
        'orvalho-origem',
        'orvalho-sumico',
        'horta-dia',
        'horta-biscoito',
        'horta-nome',
        'sala-horario',
        'sala-opiniao',
        'sala-porta',
        'bilhete-patio',
        'bilhete-feira',
        'bilhete-ordem',
        'bilhete-volta',
        'trajeto-jardim',
        'trajeto-quadra',
        'trajeto-farol',
        'trajeto-palco',
        'malha-livre',
        'malha-cinco',
        'malha-escada',
        'malha-sem-fila',
      ]),
    },
  ],
  [
    'aprincar.reading-lab',
    {
      target: new Set(
        [
          'comparar-relatos',
          'afirmacao-opiniao',
          'convite-publico',
          'hipotese-investigacao',
          'dados-biblioteca',
        ].flatMap((theme) => ['', '-7', '-8', '-9'].map((level) => theme + level)),
      ),
    },
  ],
  ['aprincar.cursive-letters', { traceKey: new Set(['l', 'i', 'u', 'e', 'm', 'li', 'le', 'mi']) }],
]);

// The draft catalog is separate from shipping eligibility. Preserve an exact
// reference only as a complete, internally consistent tuple for catalog v1.
const families = ['m', 'p', 'l', 't', 'b', 'v'];
const syllables = families.flatMap((family) => [...'aeiou'].map((vowel) => family + vowel));
const LITERACY_REFERENCES = new Map<string, { mechanic: string; targets: ReadonlySet<string> }>([
  [
    'aprincar.letter-sound-explorer',
    {
      mechanic: 'explore',
      targets: new Set([
        ...syllables,
        ...families.flatMap((family) => ['letter-' + family, 'phoneme-' + family + '-initial']),
      ]),
    },
  ],
  ['aprincar.syllable-listening', { mechanic: 'listen', targets: new Set(syllables) }],
  [
    'aprincar.word-builder',
    {
      mechanic: 'word',
      targets: new Set([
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
      ]),
    },
  ],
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
  gameId = '',
  skillId = '',
): Record<string, string | number | boolean | Record<string, number | boolean>> | undefined {
  if (value === undefined) return undefined;
  const { sourceX: _sourceX, ...metadata } = value as Record<string, unknown>;
  // The legacy no-choice response only saves a receipt, never a null selection.
  if (metadata.selected === null) delete metadata.selected;
  const game =
    gameId === 'aprincar.color-match' && skillId === 'perception.shapes.match'
      ? SHAPE_MATCH_DOMAINS
      : GAME_TEXT_DOMAINS.get(gameId);
  const catalog = LITERACY_REFERENCES.get(gameId);
  const exactReference =
    catalog &&
    metadata.catalogVersion === '1' &&
    metadata.mechanic === catalog.mechanic &&
    typeof metadata.targetId === 'string' &&
    catalog.targets.has(metadata.targetId);
  if (!exactReference || catalog.mechanic !== 'listen' || typeof metadata.audioReplayed !== 'boolean')
    delete metadata.audioReplayed;
  // Without a host game ID only the common vocabulary survives. Rejecting
  // unknown text at storage time keeps the original v1 request and ACK intact.
  for (const [key, item] of Object.entries(metadata)) {
    // Numeric selections and targets from counting, basket and tower keep their v1 values.
    if (typeof item !== 'string') continue;
    if (
      key === 'interaction' &&
      item === 'copy-model' &&
      gameId === 'aprincar.print-letters' &&
      skillId === 'writing.copy-letter'
    )
      continue;
    if (STORED_TEXT_DOMAINS[key]?.has(item) || game?.[key]?.has(item)) continue;
    if (exactReference && (key === 'mechanic' || key === 'targetId' || key === 'catalogVersion')) continue;
    delete metadata[key];
  }
  return metadata as Record<string, string | number | boolean | Record<string, number | boolean>>;
}

function validKey(value: unknown) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_STORAGE_KEY;
}

type HostGame = { id: string; version: string };

// The two old color bundles awaited a reply for a drop outside every slot.
// Match only their exact failure envelope. A null choice must never enter
// the general metadata vocabulary, count as a failure or become reward proof.
function legacyColorDrop(payload: Record<string, unknown>, game?: HostGame) {
  if (game?.id !== 'aprincar.color-match' || (game.version !== '1.1.0' && game.version !== '1.1.1'))
    return false;
  const data = record(payload.metadata);
  if (
    !data ||
    Object.getPrototypeOf(data) !== Object.prototype ||
    data.selected !== null ||
    data.interaction !== 'drag' ||
    typeof data.target !== 'string' ||
    !GAME_TEXT_DOMAINS.get(game.id)?.target?.has(data.target) ||
    typeof data.level !== 'number' ||
    !Number.isSafeInteger(data.level) ||
    data.level < 1 ||
    payload.skillId !== 'perception.colors.match' ||
    payload.result !== 'failure' ||
    typeof payload.attempts !== 'number' ||
    payload.independent !== (payload.attempts === 1) ||
    payload.confidence !== 0.8 ||
    payload.difficulty !== Math.min(1, 0.2 + data.level * 0.045) ||
    Object.keys(payload).length !== 8
  )
    return false;
  const fields = Object.keys(data).length;
  if (fields === 4) return payload.assistance === (payload.attempts > 2 ? 'visual-cue' : 'none');
  // Later builds of 1.1.1 added both fields. The color drag scene did not
  // expose a choice target on which the shared scene could display a hint.
  const retry = payload.attempts > 1;
  return (
    game.version === '1.1.1' &&
    fields === 6 &&
    data.retry === retry &&
    data.visualCueShown === false &&
    payload.assistance === 'none'
  );
}

export function validateGameMessagePayload(
  message: unknown,
  game?: HostGame,
): { ok: boolean; error?: string; neutralColorDrop?: true } {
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
      if (payload.metadata !== undefined) {
        if (encodedBytes(payload.metadata) > MAX_METADATA_BYTES)
          return { ok: false, error: 'invalid evidence metadata' };
        if (!validEvidenceMetadata(payload.metadata)) {
          if (value.requestId && legacyColorDrop(payload, game)) return { ok: true, neutralColorDrop: true };
          return { ok: false, error: 'invalid evidence metadata' };
        }
      }
      // Old bundles omitted the trace verdict. If present, it must agree
      // with the event and the permanently guided drawing surface.
      const metadata = record(payload.metadata);
      const verdict = metadata?.assessment;
      if (verdict !== undefined && /^(writing\.|motor\.prewriting\.)/.test(payload.skillId)) {
        const expected =
          verdict === 'matched'
            ? 'success'
            : verdict === 'retry'
              ? 'failure'
              : verdict === 'inconclusive'
                ? 'observed'
                : undefined;
        const recognized = record(metadata?.handwriting)?.recognized;
        if (
          expected !== payload.result ||
          payload.independent !== false ||
          payload.assistance !== (metadata?.visualCueShown === true ? 'visual-cue' : 'guided') ||
          (recognized !== undefined && recognized !== (verdict === 'matched'))
        )
          return { ok: false, error: 'inconsistent guided trace assessment' };
      }
      // V1 keeps its three outcomes. An inconclusive attempt is explicitly
      // observational and cannot carry a positive score or independent success.
      if (
        verdict === 'inconclusive' &&
        (payload.result !== 'observed' || payload.independent !== false || payload.confidence !== 0)
      )
        return { ok: false, error: 'invalid inconclusive assessment' };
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
    case 'storage.paintCommit':
      if (
        (payload.action !== 'save' && payload.action !== 'delete' && payload.action !== 'recover') ||
        typeof payload.id !== 'string' ||
        payload.id.length === 0 ||
        payload.id.length > 122 ||
        payload.id === 'index' ||
        (payload.action === 'save' &&
          (typeof payload.existing !== 'boolean' ||
            !record(payload.value) ||
            encodedBytes(payload.value) > MAX_STORAGE_VALUE_BYTES)) ||
        (payload.action !== 'save' && (payload.value !== undefined || payload.existing !== undefined)) ||
        ((payload.action === 'save' || payload.action === 'delete') &&
          payload.expectedRevision !== null &&
          (typeof payload.expectedRevision !== 'string' ||
            !/^[0-9a-f-]{36}$/i.test(payload.expectedRevision))) ||
        (payload.action === 'save' && !payload.existing && payload.expectedRevision !== null) ||
        (payload.action === 'recover' && payload.expectedRevision !== undefined)
      )
        return { ok: false, error: 'painting mutation is invalid' };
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
const BUDGET_WINDOW_MS = 60_000;

/** Stops a runaway game. The limits hold per minute, so a long visit never runs out. */
export class RuntimeBudget {
  private readonly limits: Record<RuntimeBudgetKind, number>;
  private readonly used: Record<RuntimeBudgetKind, number[]> = { evidence: [], reward: [], storageWrite: [] };
  private readonly now: () => number;

  constructor(
    limits: Partial<{ evidence: number; rewards: number; storageWrites: number }> = {},
    now: () => number = () => performance.now(),
  ) {
    this.limits = {
      evidence: limits.evidence ?? 120,
      reward: limits.rewards ?? 60,
      storageWrite: limits.storageWrites ?? 120,
    };
    this.now = now;
  }

  consume(kind: RuntimeBudgetKind) {
    const now = this.now();
    const recent = this.used[kind].filter((at) => now - at < BUDGET_WINDOW_MS);
    this.used[kind] = recent;
    if (recent.length >= this.limits[kind]) throw new Error(`${kind} quota exceeded for this minute`);
    recent.push(now);
  }

  release(kind: RuntimeBudgetKind) {
    this.used[kind].pop();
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
