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

export class ProgressEngine {
  calculate(profileId: string, skillId: string, evidence: EvidenceEvent[]): SkillState {
    const seen = new Set<string>();
    const relevant = evidence
      .filter(
        (item) =>
          item.profileId === profileId &&
          item.skillId === skillId &&
          (item.result === 'success' || item.result === 'failure') &&
          trustOf(item) !== 'experimental' &&
          Number.isFinite(Date.parse(item.occurredAt)) &&
          Number.isFinite(item.confidence) &&
          Number.isFinite(item.difficulty),
      )
      .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id))
      .filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    // A first attempt must be explicit. A retry or legacy event without an
    // attempt count cannot establish independent success, even if the game
    // claimed it was independent. Keep the event as practice evidence.
    const isIndependent = (item: EvidenceEvent) =>
      item.independent &&
      item.assistance === 'none' &&
      item.attempts === 1 &&
      item.attemptsExplicit === true &&
      item.independenceExplicit === true;
    const independentSuccesses = relevant.filter((e) => e.result === 'success' && isIndependent(e)).length;
    const trustedIndependentSuccesses = relevant.filter(
      (e) => e.result === 'success' && isIndependent(e) && trustOf(e) !== 'community',
    ).length;
    const assistedSuccesses = relevant.filter(
      (e) =>
        e.result === 'success' &&
        e.independenceExplicit === true &&
        (!e.independent || e.assistance !== 'none'),
    ).length;
    const failures = relevant.filter((e) => e.result === 'failure').length;
    const contexts = new Set(relevant.map((e) => e.gameId));
    const independentSessions = new Set(
      relevant.filter((e) => e.result === 'success' && isIndependent(e)).map((e) => e.sessionId),
    );
    const trustedSessions = new Set(
      relevant
        .filter((e) => e.result === 'success' && isIndependent(e) && trustOf(e) !== 'community')
        .map((e) => e.sessionId),
    );
    const trustedContexts = new Set(
      relevant
        .filter((e) => e.result === 'success' && isIndependent(e) && trustOf(e) !== 'community')
        .map((e) => e.gameId),
    );
    // A single sitting cannot establish progress across time. This is a
    // conservative technical floor, not a validated pedagogical threshold.
    const trustedEvents = relevant.filter(
      (e) => e.result === 'success' && isIndependent(e) && trustOf(e) !== 'community',
    );
    const games = new Map<string, number>();
    const sessions = new Map<string, number>();
    const pairs = new Map<string, Map<string, number>>();
    let earlierCount = 0;
    let spacedPractice = false;
    for (const later of trustedEvents) {
      while (
        earlierCount < trustedEvents.length &&
        Date.parse(later.occurredAt) - Date.parse(trustedEvents[earlierCount]!.occurredAt) >=
          24 * 60 * 60 * 1000
      ) {
        const earlier = trustedEvents[earlierCount++]!;
        games.set(earlier.gameId, (games.get(earlier.gameId) ?? 0) + 1);
        sessions.set(earlier.sessionId, (sessions.get(earlier.sessionId) ?? 0) + 1);
        const gamePairs = pairs.get(earlier.gameId) ?? new Map<string, number>();
        gamePairs.set(earlier.sessionId, (gamePairs.get(earlier.sessionId) ?? 0) + 1);
        pairs.set(earlier.gameId, gamePairs);
      }
      if (
        earlierCount -
          (games.get(later.gameId) ?? 0) -
          (sessions.get(later.sessionId) ?? 0) +
          (pairs.get(later.gameId)?.get(later.sessionId) ?? 0) >
        0
      ) {
        spacedPractice = true;
        break;
      }
    }
    const total = relevant.length;
    const scoredEvidence = relevant.filter(
      (e) => e.attemptsExplicit === true && e.independenceExplicit === true,
    );
    const effectiveTotal = scoredEvidence.reduce((sum, e) => sum + trustWeight(e), 0);
    const weightedPositive = scoredEvidence.reduce((sum, e) => {
      if (e.result !== 'success') return sum;
      const independence = isIndependent(e) ? 1 : 0.65;
      return (
        sum +
        independence *
          clamp(e.confidence, 0.25, 1) *
          (0.75 + clamp(e.difficulty, 0, 1) * 0.25) *
          trustWeight(e)
      );
    }, 0);
    const weightedNegative = scoredEvidence.reduce(
      (sum, e) => sum + (e.result === 'failure' ? 0.55 * trustWeight(e) : 0),
      0,
    );
    const score =
      effectiveTotal === 0
        ? 0
        : clamp(
            (weightedPositive - weightedNegative + effectiveTotal * 0.55) / (effectiveTotal * 1.55),
            0,
            1,
          );
    let state: SkillStateName = 'unknown';
    if (total > 0) state = 'exploring';
    if (scoredEvidence.length >= 2 && score >= 0.5) state = 'developing';
    if (
      scoredEvidence.length >= 4 &&
      score >= 0.68 &&
      independentSuccesses >= 2 &&
      independentSessions.size >= 2
    )
      state = 'comfortable';
    if (
      scoredEvidence.length >= 5 &&
      score >= 0.8 &&
      trustedIndependentSuccesses >= 3 &&
      trustedContexts.size >= 3 &&
      trustedSessions.size >= 3 &&
      spacedPractice
    )
      state = 'consolidated';
    return {
      evaluationVersion: 3,
      hasUnscoredEvidence: scoredEvidence.length !== total,
      profileId,
      skillId,
      state,
      confidence: Number(score.toFixed(3)),
      evidenceCount: total,
      independentSuccesses,
      assistedSuccesses,
      failures,
      contextCount: contexts.size,
      updatedAt: relevant.at(-1)?.occurredAt ?? new Date(0).toISOString(),
    };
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
