import { loadTrailEvidence } from '../trail-evidence';
import { offlineCandidates } from '../offline-download';
import { Button } from '@mantine/core';
import { useEffect, useState } from 'react';
import { db, localDay } from '@aprincar/storage';
import { visibleSkillState } from '@aprincar/progress-engine';
import {
  recommendNextExperience,
  isEligibleForProfile,
  hasValidChildAge,
  type LearningRecommendation,
} from '@aprincar/learning-engine';
import { ArrowRight, BarChart3, Gamepad2, Sparkles } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { AprincarMascot } from '@aprincar/ui';
import { isCachedNow, useAppStore } from '../app-store';
import { GameCard } from '../components/GameCard';
import { CatalogUnavailable, NoGamesForAge, noGamesText } from '../components/CatalogNotices';
import { GAME_FAMILIES, gamesInFamily } from '../game-families';
import { FOR_YOUNGER, madeForYounger, missionsForAge } from '../worlds';

const HOME_FAMILY_LABELS: Record<string, string> = {
  quantities: 'Números',
  literacy: 'Letras',
  logic: 'Lógica',
  creative: 'Cores',
  spatial: 'Formas',
};

export function Home() {
  const { profile, registry, libraryIds, isOfflineReady } = useAppStore();
  const [recommendation, setRecommendation] = useState<{
    profile: typeof profile;
    offline: boolean;
    registry: typeof registry;
    offlineReadyIds?: ReadonlySet<string>;
    value: LearningRecommendation | null;
  } | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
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
    if (!profile) return;
    let active = true;
    void Promise.all([
      db.skillStates.where('profileId').equals(profile.id).toArray(),
      loadTrailEvidence(profile.id),
      db.sessions.where('profileId').equals(profile.id).toArray(),
      offlineCandidates().then((ids) =>
        Promise.all(
          registry
            .filter((entry) => ids.has(entry.id) && isEligibleForProfile(entry, profile))
            .map(async (entry) => [entry, await isCachedNow(entry)] as const),
        ),
      ),
    ])
      .then(([skillStates, evidence, sessions, cached]) => {
        if (!active) return;
        const recentGameIds = sessions
          .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
          .map((session) => session.extensionId);
        const offlineReadyIds = new Set(cached.filter(([, ready]) => ready).map(([entry]) => entry.id));
        setRecommendation({
          profile,
          offline,
          registry,
          offlineReadyIds,
          value: recommendNextExperience({
            profile,
            registry,
            skillStates: skillStates.map(visibleSkillState),
            evidence,
            recentGameIds,
            offlineReadyIds,
            libraryIds,
            isOffline: offline,
          }),
        });
        // Refreshing a download can take minutes. Show the games first, then
        // correct only the offline badges, without moving any card.
        void Promise.all(
          cached
            .filter(([, ready]) => !ready)
            .map(async ([entry]) => ((await isOfflineReady(entry)) ? entry.id : null)),
        )
          .then((ids) => {
            const refreshed = ids.filter((id) => id !== null);
            if (active && refreshed.length)
              setRecommendation(
                (previous) =>
                  previous && {
                    ...previous,
                    offlineReadyIds: new Set([...(previous.offlineReadyIds ?? []), ...refreshed]),
                  },
              );
          })
          .catch(() => undefined);
      })
      .catch(() => {
        if (active) setRecommendation({ profile, offline, registry, value: null });
      });
    return () => {
      active = false;
    };
  }, [profile, registry, libraryIds, offline, isOfflineReady]);
  const fitting = registry.filter((entry) => isEligibleForProfile(entry, profile));
  const families = GAME_FAMILIES.filter((family) => gamesInFamily(family.id, fitting).length);
  // One suggestion a day, the same for the whole day.
  const missions = missionsForAge(profile?.age);
  const mission = madeForYounger(profile?.age)
    ? { title: 'Conduza uma missão', prompt: FOR_YOUNGER }
    : missions[(Date.parse(localDay()) / 86_400_000) % missions.length]!;
  const recommendationReady =
    recommendation?.profile === profile &&
    recommendation?.offline === offline &&
    recommendation?.registry === registry;
  const ranked = recommendationReady ? recommendation.value : null;
  const loadingRecommendation = Boolean(profile && !recommendationReady);
  const featured = ranked
    ? ranked.ranked.slice(0, 4).map(({ entry }) => entry)
    : offline
      ? []
      : fitting.slice(0, 4);
  const needsAdultPlay = hasValidChildAge(profile?.age) && profile.age < 4;
  const offScreen = needsAdultPlay || (hasValidChildAge(profile?.age) && !fitting.length);

  return (
    <div className="aprincar-page approved-home">
      {profile && !hasValidChildAge(profile.age) && (
        <section className="parent-card approved-parent-card" aria-label="Idade do perfil">
          <h2>Peça ajuda a um responsável</h2>
          <p>Para escolher brincadeiras adequadas, é preciso informar a idade deste perfil.</p>
          <Button component={Link} to="/parent" className="approved-primary-cta">
            Área do responsável
          </Button>
        </section>
      )}
      {needsAdultPlay && (
        <section className="parent-card approved-parent-card" aria-label="Brincar com um adulto">
          <h2>Brincar juntos</h2>
          <p>{noGamesText(profile!.age!)}</p>
        </section>
      )}
      <section className="approved-home-hero">
        <div className="approved-hero-copy">
          <div className="approved-hero-kicker">Brincar hoje. Descobrir sempre.</div>
          <h1 data-game-return tabIndex={-1}>
            Descobrir é uma grande aventura!
          </h1>
          <p>Jogos educativos para um futuro com mais possibilidades.</p>
          <Button
            component={Link}
            to={offScreen ? '/missions' : '/discover'}
            className="approved-primary-cta"
            rightSection={<ArrowRight size={18} />}
          >
            {needsAdultPlay ? 'Ver brincadeiras fora da tela' : offScreen ? 'Ver missões' : 'Explorar jogos'}
          </Button>
        </div>
        <div className="approved-hero-visual">
          <span className="approved-blob approved-blob-one" />
          <span className="approved-blob approved-blob-two" />
          <span className="approved-blob approved-blob-three" />
          <AprincarMascot size={230} className="approved-mascot" />
        </div>
      </section>

      {families.length > 0 && (
        <section className="approved-section">
          <div className="approved-section-head">
            <div>
              <span>Escolha um caminho</span>
              <h2>Categorias em destaque</h2>
            </div>
            <Button component={Link} to="/worlds" variant="subtle" className="approved-text-action">
              Ver todas <ArrowRight size={16} />
            </Button>
          </div>
          <div className="approved-category-grid">
            {families.slice(0, 4).map((family) => (
              <Link
                key={family.id}
                to="/world/$worldId"
                params={{ worldId: family.id }}
                className={`approved-category-card category-${family.id}`}
              >
                <div className="approved-category-icon">{family.icon}</div>
                <strong>{HOME_FAMILY_LABELS[family.id] ?? family.title}</strong>
                <span>{family.summary}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="approved-section">
        <div className="approved-section-head">
          <div>
            <span>{ranked?.recommended ? ranked.reason : 'Para começar agora'}</span>
            <h2>Jogos educativos</h2>
          </div>
          <Button
            component={Link}
            to="/discover"
            variant="subtle"
            className="approved-text-action approved-home-catalog-action"
          >
            Ver catálogo <Gamepad2 size={16} />
          </Button>
        </div>
        {!registry.length && <CatalogUnavailable />}
        {registry.length > 0 && !loadingRecommendation && featured.length === 0 && (
          <>
            {offline && fitting.length ? (
              <p>
                Nenhum jogo preparado para uso offline.{' '}
                <Link to="/missions">Explore as missões fora da tela</Link>.
              </p>
            ) : (
              // Without an age, the notice at the top already asks for it.
              hasValidChildAge(profile?.age) && <NoGamesForAge />
            )}
          </>
        )}
        <div
          className={`approved-featured-loading${featured.length ? ' has-placeholders' : ''}`}
          aria-busy={loadingRecommendation}
        >
          {loadingRecommendation && <p role="status">Preparando os jogos…</p>}
          <div
            className="approved-featured-grid"
            aria-hidden={loadingRecommendation || undefined}
            inert={loadingRecommendation || undefined}
            style={{ visibility: loadingRecommendation ? 'hidden' : undefined }}
          >
            {featured.map((entry) => (
              <GameCard
                key={entry.id}
                entry={entry}
                compact
                availability={
                  loadingRecommendation
                    ? 'checking'
                    : recommendationReady
                      ? recommendation.offlineReadyIds?.has(entry.id)
                      : undefined
                }
              />
            ))}
          </div>
        </div>
      </section>

      <section className="approved-progress-banner" aria-label="Missão fora da tela">
        <div className="approved-progress-icon">
          <Sparkles size={28} />
        </div>
        <div>
          <span>Brincar fora da tela</span>
          <strong>{mission.title}</strong>
          <p>{mission.prompt}</p>
        </div>
        <Button component={Link} to="/missions" className="approved-secondary-cta">
          Ver missões em família
        </Button>
      </section>

      <section className="approved-progress-banner" aria-label="Seu progresso">
        <div className="approved-progress-icon">
          <BarChart3 size={28} />
        </div>
        <div>
          <span>Seu progresso</span>
          <strong>Veja o que você já explorou</strong>
          <p>Cada um tem seu tempo. Aqui ninguém compete.</p>
        </div>
        <Button component={Link} to="/progress" className="approved-secondary-cta">
          Ver progresso
        </Button>
      </section>
    </div>
  );
}
