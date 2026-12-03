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

function reviewFor(events: readonly EvidenceEvent[]) {
  // Count a session only once, irrespective of the number of rounds or retries.
  const bySession = new Map<string, EvidenceEvent>();
  const severity = (item: EvidenceEvent) => {
    if (item.result === 'failure') return 2;
    return item.independent && item.assistance === 'none' ? 0 : 1;
  };
  for (const event of events) {
    if (event.result === 'observed' || !event.sessionId) continue;
    const previous = bySession.get(event.sessionId);
    const time = Date.parse(event.occurredAt);
    const previousTime = previous ? Date.parse(previous.occurredAt) : -Infinity;
    // When timestamps tie, prefer the conservative outcome.
    if (!previous || time > previousTime || (time === previousTime && severity(event) > severity(previous))) {
      bySession.set(event.sessionId, event);
    }
  }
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

// Completion represents successful practice in this context, never mastery.
export function getTrailProgress(
  trail: LearningTrail,
  profileId: string,
  evidence: readonly EvidenceEvent[],
  availableGameIds: ReadonlySet<string>,
  nowMs: number,
): TrailStepProgress[] {
  const relevant = evidence.filter(
    (event) =>
      event.profileId === profileId &&
      event.trust === 'official' &&
      Number.isFinite(Date.parse(event.occurredAt)) &&
      Date.parse(event.occurredAt) <= nowMs,
  );
  return trail.steps.map((step) => {
    const events = relevant.filter((event) => event.gameId === step.gameId && event.skillId === step.skillId);
    const completed = events.some((event) => event.result === 'success');
    const schedule: Pick<TrailStepProgress, 'reviewReason' | 'reviewDueAt'> = completed
      ? reviewFor(events)
      : {};
    return {
      step,
      completed,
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
  evidence: readonly EvidenceEvent[],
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
