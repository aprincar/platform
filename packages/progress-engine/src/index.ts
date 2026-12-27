import type {
  EvidenceEvent,
  SkillState,
  SkillStateName,
  TrustLevel,
} from '../../extension-contracts/src/types.ts';

function trustOf(evidence: EvidenceEvent): TrustLevel {
  return evidence.trust ?? 'official';
}
function trustWeight(evidence: EvidenceEvent): number {
  return trustOf(evidence) === 'community' ? 0.5 : 1;
}

type Practice = { gameId: string; sessionId: string; time: number };

// Chronological fold. If the first practice differs on both axes, it is
// already the earliest possible witness. For a later event sharing its
// game, retain the first other game and the next such event with a different
// session. At most one of those sessions can be excluded. The same argument
// applies with game and session reversed. Never persist a list of visits.
function trackSpacing(totals: Totals, event: EvidenceEvent) {
  if (totals.spacedPractice) return;
  const { gameId, sessionId } = event;
  const current = { gameId, sessionId, time: totals.lastTime };
  const first = totals.firstPractice;
  if (!first) {
    totals.firstPractice = current;
    return;
  }
  for (const earlier of [first, ...totals.otherGames, ...totals.otherSessions]) {
    if (
      earlier.gameId !== gameId &&
      earlier.sessionId !== sessionId &&
      current.time - earlier.time >= 24 * 60 * 60 * 1000
    ) {
      totals.spacedPractice = true;
      return;
    }
  }
  // Replace arrays instead of mutating a snapshot that can survive an aborted transaction.
  if (
    first.gameId !== gameId &&
    totals.otherGames.length < 2 &&
    totals.otherGames[0]?.sessionId !== sessionId
  )
    totals.otherGames = [...totals.otherGames, current];
  if (
    first.sessionId !== sessionId &&
    totals.otherSessions.length < 2 &&
    totals.otherSessions[0]?.gameId !== gameId
  )
    totals.otherSessions = [...totals.otherSessions, current];
}

// Only the original precision sums enter the next calculation. Never reconstruct
// them from rounded confidence or from a historical SkillState.
function emptyTotals(profileId: string, skillId: string) {
  return {
    profileId,
    skillId,
    total: 0,
    scored: 0,
    independentSuccesses: 0,
    trustedIndependentSuccesses: 0,
    assistedSuccesses: 0,
    failures: 0,
    effectiveTotal: 0,
    weightedPositive: 0,
    weightedNegative: 0,
    contexts: new Set<string>(),
    independentSessions: new Set<string>(),
    trustedSessions: new Set<string>(),
    trustedContexts: new Set<string>(),
    firstPractice: undefined as Practice | undefined,
    otherGames: [] as Practice[],
    otherSessions: [] as Practice[],
    spacedPractice: false,
    lastTime: -Infinity,
    lastId: '',
    updatedAt: new Date(0).toISOString(),
  };
}
type Totals = ReturnType<typeof emptyTotals>;

function qualifies(item: EvidenceEvent, totals: Totals) {
  return (
    item.profileId === totals.profileId &&
    item.skillId === totals.skillId &&
    (item.result === 'success' || item.result === 'failure') &&
    trustOf(item) !== 'experimental' &&
    Number.isFinite(Date.parse(item.occurredAt)) &&
    Number.isFinite(item.confidence) &&
    Number.isFinite(item.difficulty)
  );
}

function record(totals: Totals, event: EvidenceEvent) {
  const explicit = event.attemptsExplicit === true && event.independenceExplicit === true;
  const independent = explicit && event.independent && event.assistance === 'none' && event.attempts === 1;
  totals.lastTime = Date.parse(event.occurredAt);
  totals.lastId = event.id;
  totals.updatedAt = event.occurredAt;
  totals.total++;
  totals.contexts.add(event.gameId);
  const weight = trustWeight(event);
  if (explicit) {
    totals.scored++;
    totals.effectiveTotal += weight;
  }
  if (event.result === 'failure') {
    totals.failures++;
    if (explicit) totals.weightedNegative += 0.55 * weight;
    return;
  }
  if (independent) {
    totals.independentSuccesses++;
    // Only cardinality thresholds are used for sessions. Do not retain a
    // child's entire session history, even in memory.
    if (totals.independentSessions.size < 2) totals.independentSessions.add(event.sessionId);
    if (trustOf(event) !== 'community') {
      trackSpacing(totals, event);
      totals.trustedIndependentSuccesses++;
      if (totals.trustedSessions.size < 3) totals.trustedSessions.add(event.sessionId);
      if (totals.trustedContexts.size < 3) totals.trustedContexts.add(event.gameId);
    }
  }
  if (event.independenceExplicit === true && (!event.independent || event.assistance !== 'none'))
    totals.assistedSuccesses++;
  if (explicit)
    totals.weightedPositive +=
      (independent ? 1 : 0.65) *
      clamp(event.confidence, 0.25, 1) *
      (0.75 + clamp(event.difficulty, 0, 1) * 0.25) *
      weight;
}

function evaluate(totals: Totals): SkillState {
  const {
    profileId,
    skillId,
    total,
    scored,
    independentSuccesses,
    trustedIndependentSuccesses,
    assistedSuccesses,
    failures,
    effectiveTotal,
    weightedPositive,
    weightedNegative,
    contexts,
    independentSessions,
    trustedSessions,
    trustedContexts,
    updatedAt,
  } = totals;
  const score =
    effectiveTotal === 0
      ? 0
      : clamp((weightedPositive - weightedNegative + effectiveTotal * 0.55) / (effectiveTotal * 1.55), 0, 1);
  let state: SkillStateName = 'unknown';
  if (total > 0) state = 'exploring';
  if (scored >= 2 && score >= 0.5) state = 'developing';
  if (scored >= 4 && score >= 0.68 && independentSuccesses >= 2 && independentSessions.size >= 2)
    state = 'comfortable';
  if (
    scored >= 5 &&
    score >= 0.8 &&
    trustedIndependentSuccesses >= 3 &&
    trustedContexts.size >= 3 &&
    trustedSessions.size >= 3 &&
    totals.spacedPractice
  )
    state = 'consolidated';
  return {
    evaluationVersion: 3,
    hasUnscoredEvidence: scored !== total,
    profileId,
    skillId,
    state,
    confidence: Number(score.toFixed(3)),
    evidenceCount: total,
    independentSuccesses,
    assistedSuccesses,
    failures,
    contextCount: contexts.size,
    updatedAt,
  };
}

export interface PreparedProgress {
  readonly state: SkillState;
  /** Call only after a successful unique primary-key insertion. An out-of-order
   * insertion requires a fresh chronological fold to preserve floating-point sums. */
  appendUnique(event: EvidenceEvent): PreparedProgress | undefined;
}

function prepareSnapshot(totals: Totals): PreparedProgress {
  return {
    state: evaluate(totals),
    appendUnique(event) {
      if (!qualifies(event, totals)) return undefined;
      const time = Date.parse(event.occurredAt);
      if (time < totals.lastTime || (time === totals.lastTime && event.id.localeCompare(totals.lastId) <= 0))
        return undefined;
      // Never mutate a committed snapshot while a transaction can still abort.
      const next = {
        ...totals,
        contexts: new Set(totals.contexts),
        trustedContexts: new Set(totals.trustedContexts),
        independentSessions: new Set(totals.independentSessions),
        trustedSessions: new Set(totals.trustedSessions),
      };
      record(next, event);
      return prepareSnapshot(next);
    },
  };
}

export class ProgressEngine {
  prepare(profileId: string, skillId: string, evidence: readonly EvidenceEvent[]): PreparedProgress {
    const totals = emptyTotals(profileId, skillId);
    const seen = new Set<string>();
    const events = evidence
      .filter((event) => qualifies(event, totals))
      .map((event) => ({ event, time: Date.parse(event.occurredAt) }))
      .sort((a, b) => a.time - b.time || a.event.id.localeCompare(b.event.id));
    for (const { event } of events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      record(totals, event);
    }
    return prepareSnapshot(totals);
  }

  calculate(profileId: string, skillId: string, evidence: EvidenceEvent[]): SkillState {
    return this.prepare(profileId, skillId, evidence).state;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// Historical aggregates may lack verified attempts or spaced practice. Keep the
// persisted record untouched and expose only the presence of practice until
// the current evaluator recalculates it from evidence with known provenance.
export function visibleSkillState(state: SkillState): SkillState {
  if (state.evaluationVersion === 3) return state;
  return {
    ...state,
    state: state.evidenceCount > 0 ? 'exploring' : 'unknown',
    confidence: 0,
    independentSuccesses: 0,
    assistedSuccesses: 0,
  };
}
