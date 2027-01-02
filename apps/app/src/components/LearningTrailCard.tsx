import { loadTrailEvidence } from '../trail-evidence';
import { Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  getTrailProgress,
  isEligibleForProfile,
  resolveLearningTrail,
  nextTrailStep,
  type TrailStepProgress,
} from '@aprincar/learning-engine';
import { useAppStore } from '../app-store';

export function LearningTrailCard({ worldId }: { worldId: string }) {
  const { profile, registry, isOfflineReady } = useAppStore();
  const trail = useMemo(() => resolveLearningTrail(worldId, registry), [worldId, registry]);
  const trailKey = trail?.steps.map((step) => step.id).join(':');
  const [offline, setOffline] = useState(!navigator.onLine);
  const [snapshot, setSnapshot] = useState<{
    profile: typeof profile;
    trailKey: string;
    offline: boolean;
    progress: TrailStepProgress[];
  } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (!profile || !trail) return;
    let active = true;
    setError(false);
    setSnapshot(null);
    void Promise.all([
      loadTrailEvidence(profile.id),
      Promise.all(
        registry
          .filter((entry) => {
            return (
              entry.trust === 'official' &&
              isEligibleForProfile(entry, profile) &&
              trail.steps.some((step) => step.gameId === entry.id)
            );
          })
          .map(async (entry) => [entry.id, !offline || (await isOfflineReady(entry))] as const),
      ),
    ])
      .then(([evidence, entries]) => {
        if (!active) return;
        const available = new Set(entries.filter(([, ready]) => ready).map(([id]) => id));
        setSnapshot({
          profile,
          trailKey: trailKey!,
          offline,
          progress: getTrailProgress(trail, profile.id, evidence, available, Date.now()),
        });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [profile, trail, trailKey, registry, offline, isOfflineReady]);

  const forAge = new Set(
    registry.filter((entry) => isEligibleForProfile(entry, profile)).map((entry) => entry.id),
  );
  if (!trail || !profile || !trail.steps.some((step) => forAge.has(step.gameId))) return null;
  const progress =
    snapshot?.profile === profile && snapshot.trailKey === trailKey && snapshot.offline === offline
      ? snapshot.progress
      : null;
  const next = progress ? nextTrailStep(progress) : undefined;

  return (
    <section className="approved-trail-card" aria-label={trail.title}>
      <span className="approved-kicker">Trilha de aprendizagem</span>
      <h2>{trail.title}</h2>
      <p>Brinque em ordem ou escolha a atividade que quiser.</p>
      {error ? (
        <p role="alert">Não foi possível carregar sua trilha. Volte e tente novamente.</p>
      ) : !progress ? (
        <p role="status">Preparando sua trilha…</p>
      ) : (
        <>
          <p>
            {progress.filter((item) => item.completed).length} de {progress.length} atividades praticadas
          </p>
          <div className="approved-trail learning-trail-steps">
            {progress.map((item, index) => {
              const selected = next?.step.id === item.step.id;
              let status = item.explored ? 'Você já explorou' : 'Para descobrir';
              if (item.completed) status = item.review ? 'Que tal rever?' : 'Praticada';
              if (item.review && item.reviewReason === 'recent-failure') status = 'Vamos tentar de novo?';
              if (item.review && item.reviewReason === 'assisted-practice') status = 'Pratique com calma';
              const action = !selected
                ? 'Brincar'
                : item.completed
                  ? 'Rever'
                  : item.explored
                    ? 'Continuar'
                    : 'Começar';
              return (
                <div key={item.step.id} className="approved-trail-step">
                  <span>{index + 1}</span>
                  <strong>{item.step.title}</strong>
                  <small>{status}</small>
                  {item.available ? (
                    <Link
                      to="/play/$gameId"
                      params={{ gameId: item.step.gameId }}
                      search={{ trailWorld: worldId }}
                      className={selected ? 'approved-trail-action active' : 'approved-trail-action'}
                    >
                      {action}
                    </Link>
                  ) : (
                    <small>
                      {!forAge.has(item.step.gameId)
                        ? 'Para outra idade'
                        : offline
                          ? 'Não preparado para uso offline'
                          : 'Em preparação'}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
