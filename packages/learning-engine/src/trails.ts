import type { EvidenceEvent, RegistryEntry } from '@aprincar/extension-contracts';

export interface TrailStep {
  id: string;
  title: string;
  gameId: string;
  skillId: string;
}

export interface LearningTrail {
  id: string;
  version: 1;
  worldId: string;
  title: string;
  steps: readonly TrailStep[];
}

export type TrailReviewReason = 'recent-failure' | 'assisted-practice' | 'scheduled-practice';

export interface TrailStepProgress {
  step: TrailStep;
  completed: boolean;
  /** The child played this game, even if this step's skill was not practised yet. */
  explored: boolean;
  available: boolean;
  review: boolean;
  reviewReason?: TrailReviewReason;
  reviewDueAt?: number;
}

export const LEARNING_TRAILS: readonly LearningTrail[] = [
  {
    id: 'letters-and-writing',
    version: 1,
    worldId: 'literacy',
    title: 'Descobrindo as letras',
    steps: [
      {
        id: 'recognize',
        title: 'Encontre as letras',
        gameId: 'aprincar.letter-hunt',
        skillId: 'literacy.letter.recognition',
      },
      {
        id: 'trace',
        title: 'Trace as letras',
        gameId: 'aprincar.print-letters',
        skillId: 'writing.trace-letter',
      },
    ],
  },
  {
    id: 'counting-in-context',
    version: 1,
    worldId: 'quantities',
    title: 'Vamos contar',
    steps: [
      {
        id: 'animals',
        title: 'Conte os bichos',
        gameId: 'aprincar.counting-animals',
        skillId: 'math.counting.1-10',
      },
      {
        id: 'fruit',
        title: 'Encha a cesta',
        gameId: 'aprincar.fruit-basket',
        skillId: 'math.counting.1-10',
      },
      {
        id: 'tower',
        title: 'Construa uma torre',
        gameId: 'aprincar.block-tower',
        skillId: 'math.counting.1-10',
      },
    ],
  },
  {
    id: 'memory-and-patterns',
    version: 1,
    worldId: 'logic',
    title: 'Descobrindo padrões',
    steps: [
      {
        id: 'pairs',
        title: 'Encontre os pares',
        gameId: 'aprincar.memory-animals',
        skillId: 'perception.visual.discrimination',
      },
      {
        id: 'patterns',
        title: 'Continue o padrão',
        gameId: 'aprincar.pattern-play',
        skillId: 'logic.patterns.ab',
      },
    ],
  },
];

const LITERACY_EXTENSIONS = [
  { gameId: 'aprincar.letter-sound-explorer', skillId: 'literacy.letter.sound' },
  { gameId: 'aprincar.syllable-listening', skillId: 'literacy.syllable.sound-match' },
  { gameId: 'aprincar.word-builder', skillId: 'literacy.word.assemble-model' },
] as const;

type TrailRegistryEntry = Pick<RegistryEntry, 'id' | 'trust' | 'skills'>;

export function officialLiteracyGameIds(registry: readonly TrailRegistryEntry[]): string[] {
  return LITERACY_EXTENSIONS.filter((item) =>
    registry.some(
      (entry) =>
        entry.id === item.gameId && entry.trust === 'official' && entry.skills.includes(item.skillId),
    ),
  ).map((item) => item.gameId);
}

const OPTIONAL_LITERACY_STEPS: readonly TrailStep[] = [
  {
    id: 'match-syllable',
    title: 'Ouça e encontre',
    gameId: 'aprincar.syllable-listening',
    skillId: 'literacy.syllable.sound-match',
  },
  {
    id: 'assemble-word',
    title: 'Monte palavras',
    gameId: 'aprincar.word-builder',
    skillId: 'literacy.word.assemble-model',
  },
];

export function resolveLearningTrail(
  worldId: string | undefined,
  registry: readonly TrailRegistryEntry[],
): LearningTrail | undefined {
  const base = LEARNING_TRAILS.find((item) => item.worldId === worldId);
  if (!base || worldId !== 'literacy') return base;
  const official = new Set(officialLiteracyGameIds(registry));
  const extra = OPTIONAL_LITERACY_STEPS.filter((step) => official.has(step.gameId));
  return extra.length ? { ...base, steps: [...base.steps, ...extra] } : base;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const INDEPENDENT_REVIEW_DAYS = [7, 14, 21] as const;

type SessionOutcome = Pick<
  EvidenceEvent,
  'sessionId' | 'result' | 'independent' | 'assistance' | 'occurredAt'
>;
function severity(item: SessionOutcome) {
  if (item.result === 'failure') return 2;
  return item.independent && item.assistance === 'none' ? 0 : 1;
}

// Keep only the fields needed for scheduling. A later event wins within a
// session, with the more conservative outcome breaking timestamp ties.
function recordSession(bySession: Map<string, SessionOutcome>, event: EvidenceEvent) {
  if (event.result === 'observed' || !event.sessionId) return;
  const previous = bySession.get(event.sessionId);
  const time = Date.parse(event.occurredAt);
  const previousTime = previous ? Date.parse(previous.occurredAt) : -Infinity;
  if (!previous || time > previousTime || (time === previousTime && severity(event) > severity(previous))) {
    const { sessionId, result, independent, assistance, occurredAt } = event;
    bySession.set(sessionId, { sessionId, result, independent, assistance, occurredAt });
  }
}

function reviewFor(bySession: ReadonlyMap<string, SessionOutcome>) {
  const sessions = [...bySession.values()].sort(
    (a, b) =>
      Date.parse(b.occurredAt) - Date.parse(a.occurredAt) ||
      severity(b) - severity(a) ||
      a.sessionId.localeCompare(b.sessionId),
  );
  const latest = sessions[0];
  if (!latest) return {};
  const at = Date.parse(latest.occurredAt);
  if (latest.result === 'failure') {
    return { reviewReason: 'recent-failure' as const, reviewDueAt: at };
  }
  if (!latest.independent || latest.assistance !== 'none') {
    return { reviewReason: 'assisted-practice' as const, reviewDueAt: at + 2 * DAY_MS };
  }
  let streak = 0;
  // Distinct practice days prevent repeatedly restarting a game from extending the interval.
  const days = new Set<number>();
  for (const event of sessions) {
    if (event.result !== 'success' || !event.independent || event.assistance !== 'none') break;
    days.add(Math.floor(Date.parse(event.occurredAt) / DAY_MS));
    streak = days.size;
  }
  const interval = INDEPENDENT_REVIEW_DAYS[Math.min(streak, INDEPENDENT_REVIEW_DAYS.length) - 1] ?? 7;
  const due = at + interval * DAY_MS;
  return { reviewReason: 'scheduled-practice' as const, reviewDueAt: due };
}

type StepPractice = Pick<TrailStepProgress, 'completed' | 'reviewReason' | 'reviewDueAt'>;
export interface TrailEvidenceSummary {
  profileId: string;
  byStep: ReadonlyMap<string, StepPractice>;
  playedGames: ReadonlySet<string>;
}
export type TrailEvidence = readonly EvidenceEvent[] | TrailEvidenceSummary;
const stepKey = (step: Pick<TrailStep, 'gameId' | 'skillId'>) => JSON.stringify([step.gameId, step.skillId]);

/** Reduces bounded storage reads to a single practice snapshot per game and skill.
 * Completion includes earlier successes even when a session ended with a retry.
 * This summary is exclusively for trails and recommendations, never skill scoring.
 */
export function createTrailEvidenceCollector(profileId: string, nowMs: number) {
  const steps = new Map<string, { completed: boolean; sessions: Map<string, SessionOutcome> }>();
  const playedGames = new Set<string>();
  return {
    add(events: readonly EvidenceEvent[]) {
      for (const event of events) {
        const time = Date.parse(event.occurredAt);
        if (
          event.profileId !== profileId ||
          event.trust !== 'official' ||
          !Number.isFinite(time) ||
          time > nowMs
        )
          continue;
        playedGames.add(event.gameId);
        const key = stepKey(event);
        let step = steps.get(key);
        if (!step) {
          step = { completed: false, sessions: new Map() };
          steps.set(key, step);
        }
        if (event.result === 'success') step.completed = true;
        recordSession(step.sessions, event);
      }
    },
    finish(): TrailEvidenceSummary {
      const byStep = new Map<string, StepPractice>();
      for (const [key, step] of steps) {
        byStep.set(key, { completed: step.completed, ...(step.completed ? reviewFor(step.sessions) : {}) });
      }
      return { profileId, byStep, playedGames };
    },
  };
}

// Completion represents successful practice in this context, never mastery.
export function getTrailProgress(
  trail: LearningTrail,
  profileId: string,
  evidence: TrailEvidence,
  availableGameIds: ReadonlySet<string>,
  nowMs: number,
): TrailStepProgress[] {
  const summary = 'byStep' in evidence ? evidence : null;
  const relevant =
    'byStep' in evidence
      ? []
      : evidence.filter(
          (event) =>
            event.profileId === profileId &&
            event.trust === 'official' &&
            Number.isFinite(Date.parse(event.occurredAt)) &&
            Date.parse(event.occurredAt) <= nowMs,
        );
  const playedGames = !summary
    ? new Set(relevant.map((event) => event.gameId))
    : summary.profileId === profileId
      ? summary.playedGames
      : new Set<string>();
  return trail.steps.map((step) => {
    let schedule: StepPractice = { completed: false };
    if (summary) {
      if (summary.profileId === profileId) schedule = summary.byStep.get(stepKey(step)) ?? schedule;
    } else {
      const events = relevant.filter(
        (event) => event.gameId === step.gameId && event.skillId === step.skillId,
      );
      if (events.some((event) => event.result === 'success')) {
        const sessions = new Map<string, SessionOutcome>();
        for (const event of events) recordSession(sessions, event);
        schedule = { completed: true, ...reviewFor(sessions) };
      }
    }
    return {
      step,
      explored: playedGames.has(step.gameId),
      available: availableGameIds.has(step.gameId),
      review: schedule.reviewDueAt !== undefined && schedule.reviewDueAt <= nowMs,
      ...schedule,
    };
  });
}

const REVIEW_PRIORITY: Record<TrailReviewReason, number> = {
  'recent-failure': 0,
  'assisted-practice': 1,
  'scheduled-practice': 2,
};

export function nextTrailStep(progress: readonly TrailStepProgress[]): TrailStepProgress | undefined {
  const unfinished = progress.find((item) => item.available && !item.completed);
  if (unfinished) return unfinished;
  return progress
    .filter((item) => item.available && item.review)
    .sort(
      (a, b) =>
        REVIEW_PRIORITY[a.reviewReason ?? 'scheduled-practice'] -
          REVIEW_PRIORITY[b.reviewReason ?? 'scheduled-practice'] ||
        (a.reviewDueAt ?? 0) - (b.reviewDueAt ?? 0),
    )[0];
}

export function summarizeLearningTrails(
  profileId: string,
  evidence: TrailEvidence,
  registry: readonly TrailRegistryEntry[],
  nowMs: number,
) {
  return LEARNING_TRAILS.flatMap((base) => {
    const trail = resolveLearningTrail(base.worldId, registry);
    if (!trail) return [];
    const available = new Set(
      trail.steps
        .filter((step) =>
          registry.some(
            (entry) =>
              entry.id === step.gameId && entry.trust === 'official' && entry.skills.includes(step.skillId),
          ),
        )
        .map((step) => step.gameId),
    );
    const progress = getTrailProgress(trail, profileId, evidence, available, nowMs).filter(
      (item) => item.available,
    );
    if (!progress.length) return [];
    return [
      {
        worldId: trail.worldId,
        title: trail.title,
        total: progress.length,
        completed: progress.filter((item) => item.completed).length,
        due: progress.filter((item) => item.review).length,
        nextTitle: nextTrailStep(progress)?.step.title,
      },
    ];
  });
}
