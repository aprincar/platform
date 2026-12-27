import { Button } from '@mantine/core';
import { useEffect, useState } from 'react';
import { db } from '@aprincar/storage';
import { visibleSkillState } from '@aprincar/progress-engine';
import {
  recommendNextExperience,
  isAgeEligible,
  type LearningRecommendation,
} from '@aprincar/learning-engine';
import { ArrowRight, BarChart3, Gamepad2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { AprincarMascot } from '@aprincar/ui';
import { useAppStore } from '../app-store';
import { GameCard } from '../components/GameCard';
import { GAME_FAMILIES } from '../game-families';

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
    profileId: string;
    offline: boolean;
    registry: typeof registry;
    value: LearningRecommendation;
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
      db.evidence.where('profileId').equals(profile.id).toArray(),
      db.sessions.where('profileId').equals(profile.id).toArray(),
      Promise.all(registry.map(async (entry) => [entry.id, await isOfflineReady(entry)] as const)),
    ])
      .then(([skillStates, evidence, sessions, cached]) => {
        if (!active) return;
        const recentGameIds = sessions
          .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
          .map((session) => session.extensionId);
        const offlineReadyIds = new Set(cached.filter(([, ready]) => ready).map(([id]) => id));
        setRecommendation({
          profileId: profile.id,
          offline,
          registry,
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
      })
      .catch(() => {
        if (active) setRecommendation(null);
      });
    return () => {
      active = false;
    };
  }, [profile, registry, libraryIds, offline, isOfflineReady]);
  const fitting = registry.filter((entry) => isAgeEligible(entry, profile?.age));
  const ranked =
    recommendation?.profileId === profile?.id &&
    recommendation?.offline === offline &&
    recommendation?.registry === registry
      ? recommendation.value
      : null;
  const featured = ranked
    ? ranked.ranked.slice(0, 4).map(({ entry }) => entry)
    : offline
      ? []
      : fitting.slice(0, 4);

  return (
    <div className="aprincar-page approved-home">
      <section className="approved-home-hero">
        <div className="approved-hero-copy">
          <div className="approved-hero-kicker">Brincar hoje. Descobrir sempre.</div>
          <h1>Descobrir é uma grande aventura!</h1>
          <p>Jogos educativos para um futuro com mais possibilidades.</p>
          <Button
            component={Link}
            to="/discover"
            className="approved-primary-cta"
            rightSection={<ArrowRight size={18} />}
          >
            Explorar jogos
          </Button>
        </div>
        <div className="approved-hero-visual">
          <span className="approved-blob approved-blob-one" />
          <span className="approved-blob approved-blob-two" />
          <span className="approved-blob approved-blob-three" />
          <AprincarMascot size={230} className="approved-mascot" />
        </div>
      </section>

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
          {GAME_FAMILIES.slice(0, 4).map((family) => (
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

      <section className="approved-section">
        <div className="approved-section-head">
          <div>
            <span>{ranked?.recommended ? ranked.reason : 'Para começar agora'}</span>
            <h2>Jogos educativos</h2>
          </div>
          <Button component={Link} to="/discover" variant="subtle" className="approved-text-action">
            Ver catálogo <Gamepad2 size={16} />
          </Button>
        </div>
        {featured.length === 0 && (
          <p>
            {offline
              ? 'Nenhum jogo preparado para uso offline. '
              : 'Ainda não há jogos disponíveis para este perfil. '}
            <Link to="/missions">Explore as missões fora da tela</Link>.
          </p>
        )}
        <div className="approved-featured-grid">
          {featured.map((entry) => (
            <GameCard key={entry.id} entry={entry} compact />
          ))}
        </div>
      </section>

      <section className="approved-progress-banner">
        <div className="approved-progress-icon">
          <BarChart3 size={28} />
        </div>
        <div>
          <span>Seu progresso</span>
          <strong>Veja o que você já explorou</strong>
          <p>O Aprincar acompanha evidências de aprendizagem sem transformar brincadeira em ranking.</p>
        </div>
        <Button component={Link} to="/progress" className="approved-secondary-cta">
          Ver progresso
        </Button>
      </section>
    </div>
  );
}
