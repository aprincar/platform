import type { EvidenceEvent } from '@aprincar/extension-contracts';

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

export interface TrailStepProgress {
  step: TrailStep;
  completed: boolean;
  available: boolean;
  review: boolean;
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

const REVIEW_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

// A completed step means that the child has successfully practised this
// context at least once. It is deliberately not a mastery decision.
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
    const events = relevant.filter(
      (event) => event.gameId === step.gameId && event.skillId === step.skillId,
    );
    const lastSuccess = events
      .filter((event) => event.result === 'success')
      .reduce((latest, event) => Math.max(latest, Date.parse(event.occurredAt)), -Infinity);
    const lastFailure = events
      .filter((event) => event.result === 'failure')
      .reduce((latest, event) => Math.max(latest, Date.parse(event.occurredAt)), -Infinity);
    const completed = Number.isFinite(lastSuccess);
    return {
      step,
      completed,
      available: availableGameIds.has(step.gameId),
      review: completed && (lastFailure > lastSuccess || nowMs - lastSuccess >= REVIEW_INTERVAL_MS),
    };
  });
}

export function nextTrailStep(progress: readonly TrailStepProgress[]): TrailStepProgress | undefined {
  return (
    progress.find((item) => item.available && !item.completed) ??
    progress.find((item) => item.available && item.review)
  );
}
