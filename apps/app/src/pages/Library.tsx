import { Badge, Button } from '@mantine/core';
import { CloudOff, Gamepad2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useAppStore } from '../app-store';
import { GameCard } from '../components/GameCard';
import { hasValidChildAge, isEligibleForProfile } from '@aprincar/learning-engine';
import { EmptyState } from '@aprincar/ui';
import { CatalogUnavailable, NoGamesForAge } from '../components/CatalogNotices';

export function Library() {
  const { registry, profile, libraryIds, isOfflineReady } = useAppStore();
  const [offlineStatus, setOfflineStatus] = useState<Record<string, boolean>>({});
  const list = registry.filter((entry) => libraryIds.has(entry.id) && isEligibleForProfile(entry, profile));

  const hidden = registry.filter((entry) => libraryIds.has(entry.id)).length - list.length;
  const hasGames = registry.some((entry) => isEligibleForProfile(entry, profile));

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const next: Record<string, boolean> = {};
      for (const item of list) next[item.id] = await isOfflineReady(item);
      if (mounted) setOfflineStatus(next);
    })();
    return () => {
      mounted = false;
    };
  }, [list.length, registry, profile, libraryIds, isOfflineReady]);

  const offlineReadyCount = list.filter((entry) => offlineStatus[entry.id]).length;

  return (
    <div className="aprincar-page approved-library-page">
      <section className="approved-catalog-header approved-library-header">
        <div>
          <span className="approved-kicker">Sua coleção</span>
          <h1>Biblioteca</h1>
          <p>Jogos favoritos e atividades preparadas para voltar a brincar rapidamente.</p>
        </div>
        <Badge size="lg" color="teal" variant="light" leftSection={<CloudOff size={14} />}>
          {offlineReadyCount} de {list.length} offline
        </Badge>
      </section>

      {hidden > 0 && hasValidChildAge(profile?.age) && (
        <p>
          {hidden === 1
            ? '1 jogo guardado é para outra idade e não aparece aqui.'
            : `${hidden} jogos guardados são para outra idade e não aparecem aqui.`}
        </p>
      )}
      {!registry.length ? (
        <CatalogUnavailable />
      ) : !hasValidChildAge(profile?.age) ? (
        <NoGamesForAge />
      ) : list.length === 0 ? (
        <EmptyState
          title="Sua biblioteca está pronta para crescer"
          description={
            hasGames
              ? 'Escolha jogos no catálogo para guardar aqui.'
              : 'Os jogos para esta idade estão em preparação. As missões fora da tela já estão abertas.'
          }
          action={
            <Button
              component={Link}
              to={hasGames ? '/discover' : '/missions'}
              className="approved-primary-cta"
              leftSection={<Gamepad2 size={17} />}
            >
              {hasGames ? 'Explorar jogos' : 'Ver missões'}
            </Button>
          }
        />
      ) : (
        <section className="approved-game-list">
          {list.map((entry) => (
            <GameCard key={entry.id} entry={entry} compact />
          ))}
        </section>
      )}
    </div>
  );
}
