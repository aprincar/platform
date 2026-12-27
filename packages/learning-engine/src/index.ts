import type { RegistryEntry, SkillState } from '@aprincar/extension-contracts';
import { type TrailEvidence, LEARNING_TRAILS, resolveLearningTrail, getTrailProgress } from './trails.ts';

interface LearningProfile {
  age?: number;
  cursiveReadyAge?: number;
}

export interface LearningRecommendationInput {
  profile?:
    | (LearningProfile & {
        id: string;
        name: string;
        interests?: string[];
        focusSkills?: string[];
      })
    | null;
  registry: RegistryEntry[];
  skillStates?: SkillState[];
  evidence?: TrailEvidence;
  nowMs?: number;
  recentGameIds?: string[];
  offlineReadyIds?: Set<string>;
  libraryIds?: Set<string>;
  isOffline?: boolean;
}

export interface RecommendationScore {
  entry: RegistryEntry;
  score: number;
  reason: string;
  skillId?: string;
  focusSkillMatch: boolean;
  interestMatch: boolean;
  contextDiversityBonus: boolean;
  noveltyBonus: boolean;
}

export interface LearningRecommendation {
  recommended: RegistryEntry | null;
  reason: string;
  ranked: RecommendationScore[];
}

export function hasValidChildAge(age?: number): age is number {
  return typeof age === 'number' && Number.isInteger(age) && age >= 2 && age <= 14;
}

/** Age guidance gates discovery before preferences influence ranking. */
export function isAgeEligible(entry: RegistryEntry, age?: number): boolean {
  return (
    entry.trust === 'official' &&
    hasValidChildAge(age) &&
    // The approved 2–3 journey requires adult-operated, reviewed digital
    // experiences. Until that gate exists, keep physical missions available.
    age >= 4 &&
    entry.ageGuidance !== undefined &&
    age >= entry.ageGuidance.min &&
    age <= entry.ageGuidance.max
  );
}

export function canConsiderCursive(age?: number): age is number {
  return hasValidChildAge(age) && age >= 6 && age <= 9;
}

/** Adult readiness can only narrow the official age range. Never infer it
 * from accumulated play, scores or offline downloads. */
export function isEligibleForProfile(entry: RegistryEntry, profile?: LearningProfile | null): boolean {
  if (!profile || !isAgeEligible(entry, profile.age)) return false;
  if (entry.id !== 'aprincar.cursive-letters') return true;
  return canConsiderCursive(profile.age) && profile.cursiveReadyAge === profile.age;
}

export function recommendNextExperience(input: LearningRecommendationInput): LearningRecommendation {
  const {
    profile,
    registry,
    skillStates = [],
    evidence = [],
    nowMs = Date.now(),
    recentGameIds = [],
    offlineReadyIds = new Set(),
    libraryIds = new Set(),
    isOffline = false,
  } = input;

  if (!registry || registry.length === 0) {
    return { recommended: null, reason: 'Nenhum jogo disponível no momento.', ranked: [] };
  }

  const skillStateMap = new Map<string, SkillState>();
  for (const st of skillStates) {
    if (profile && st.profileId === profile.id) skillStateMap.set(st.skillId, st);
  }

  const childAge = profile?.age ?? 5;
  const interests = new Set(profile?.interests ?? []);
  const focusSkills = new Set(profile?.focusSkills ?? []);
  const recentWindow = recentGameIds.slice(-5);
  const lastPlayedId = recentWindow.length > 0 ? recentWindow[recentWindow.length - 1] : null;

  const eligible = registry.filter((entry) => isEligibleForProfile(entry, profile));
  const available = isOffline ? eligible.filter((entry) => offlineReadyIds.has(entry.id)) : eligible;
  const reviewIds = new Set<string>();
  if (profile && ('byStep' in evidence ? evidence.byStep.size : evidence.length)) {
    for (const base of LEARNING_TRAILS) {
      const trail = resolveLearningTrail(base.worldId, eligible);
      if (!trail) continue;
      const ids = new Set(
        trail.steps
          .filter((step) =>
            available.some(
              (entry) =>
                entry.id === step.gameId && entry.trust === 'official' && entry.skills.includes(step.skillId),
            ),
          )
          .map((step) => step.gameId),
      );
      for (const step of getTrailProgress(trail, profile.id, evidence, ids, nowMs)) {
        if (step.available && step.review) reviewIds.add(step.step.gameId);
      }
    }
  }
  const ranked: RecommendationScore[] = available.map((entry) => {
    let score = 50; // Base score
    const reasons: string[] = [];

    if (reviewIds.has(entry.id) && entry.trust === 'official') {
      score += 24;
      reasons.push('Uma atividade para rever com calma');
    }
    const contributesSkills = entry.skills ?? [];
    let focusMatch = false;
    let contextDiversity = false;

    // 1. Alinhamento com Foco Pedagógico & Estado de Habilidade
    for (const skillId of contributesSkills) {
      const domains: Record<string, string[]> = {
        letters: ['literacy.'],
        math: ['math.'],
        logic: ['logic.'],
        motor: ['writing.', 'motor.'],
        creative: ['creativity.', 'perception.'],
      };
      if (
        focusSkills.has(skillId) ||
        [...focusSkills].some((focus) => domains[focus]?.some((prefix) => skillId.startsWith(prefix)))
      ) {
        score += 30;
        focusMatch = true;
        reasons.push('Desenvolve habilidade em foco');
      }

      const st = skillStateMap.get(skillId);
      if (st) {
        if (st.state === 'developing' || st.state === 'exploring') {
          score += 20;
        } else if (st.state === 'consolidated') {
          score -= 10; // Habilidade já dominada tem leve despriorização para dar espaço a novas
        }

        // Context Diversity: Se a habilidade está sendo praticada mas o jogo anterior foi diferente
        const playedThisGameForSkill = recentWindow.includes(entry.id);
        if (!playedThisGameForSkill && (st.state === 'developing' || st.state === 'exploring')) {
          score += 18;
          contextDiversity = true;
          reasons.push('Novo contexto para a mesma habilidade');
        }
      } else {
        // Habilidade ainda não iniciada (Descoberta)
        score += 12;
      }
    }

    // 2. Interesses da Criança
    let interestMatch = false;
    const tags = entry.tags ?? [];
    for (const tag of tags) {
      if (interests.has(tag)) {
        score += 15;
        interestMatch = true;
        reasons.push('Combina com os interesses da criança');
        break;
      }
    }

    // 3. Faixa Etária Apropriada
    if (entry.ageGuidance) {
      if (childAge >= entry.ageGuidance.min && childAge <= entry.ageGuidance.max) {
        score += 12;
      } else if (childAge < entry.ageGuidance.min - 1 || childAge > entry.ageGuidance.max + 2) {
        score -= 25; // Fora da faixa recomendada
      }
    }

    // 4. Novidade / Bônus de Exploração
    const noveltyBonus = !recentWindow.includes(entry.id);
    if (noveltyBonus) {
      score += 14;
      reasons.push('Nova descoberta');
    }

    // 5. Penalidade de Repetição Consecutiva
    if (entry.id === lastPlayedId) {
      score -= 40; // Evita abrir o mesmo jogo imediatamente a menos que não haja opção
    } else if (recentWindow.includes(entry.id)) {
      const idx = recentWindow.lastIndexOf(entry.id);
      const recency = recentWindow.length - 1 - idx;
      score -= Math.max(5, 25 - recency * 8);
    }

    // 6. Disponibilidade Offline
    const isCached = offlineReadyIds.has(entry.id);
    if (isOffline) {
      if (isCached) {
        score += 60;
        reasons.push('Pronto para jogar offline');
      } else {
        score -= 100; // Desprioriza fortemente jogos não cacheados no modo offline
      }
    } else if (isCached) {
      score += 8; // Leve preferência por jogos já baixados
    }

    // 7. Favorito na Biblioteca
    if (libraryIds.has(entry.id)) {
      score += 6;
    }

    const primaryReason = reasons.length > 0 ? reasons[0]! : 'Recomendado para o seu perfil';

    return {
      entry,
      score,
      reason: primaryReason,
      skillId: contributesSkills[0],
      focusSkillMatch: focusMatch,
      interestMatch,
      contextDiversityBonus: contextDiversity,
      noveltyBonus,
    };
  });

  ranked.sort(
    (a, b) => b.score - a.score || (a.entry.id < b.entry.id ? -1 : a.entry.id > b.entry.id ? 1 : 0),
  );

  const top = ranked.length > 0 ? ranked[0]! : null;

  return {
    recommended: top ? top.entry : null,
    reason: top
      ? top.reason
      : isOffline
        ? 'Nenhum jogo preparado para uso offline.'
        : 'Nenhuma atividade adequada disponível para este perfil.',
    ranked,
  };
}

export * from './trails.ts';
