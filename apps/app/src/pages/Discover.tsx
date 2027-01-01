import { Button, TextInput } from '@mantine/core';
import { RotateCcw, Search } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { useAppStore } from '../app-store';
import { GameCard } from '../components/GameCard';
import { EmptyState } from '@aprincar/ui';
import { hasValidChildAge, isEligibleForProfile } from '@aprincar/learning-engine';
import { familyForGame } from '../game-families';
import { AgeNotice, CatalogUnavailable, noGamesText } from '../components/CatalogNotices';
import { Link } from '@tanstack/react-router';

const CatalogCard = memo(GameCard);
const DISCOVERY_FILTERS = [
  { id: 'all', label: 'Todos', matches: () => true },
  {
    id: 'numbers',
    label: 'Números',
    matches: (gameId: string) => familyForGame(gameId)?.id === 'quantities',
  },
  { id: 'letters', label: 'Letras', matches: (gameId: string) => familyForGame(gameId)?.id === 'literacy' },
  { id: 'logic', label: 'Lógica', matches: (gameId: string) => gameId.includes('pattern') },
  {
    id: 'colors',
    label: 'Cores',
    matches: (gameId: string) => gameId.includes('color') || gameId.includes('guided-painting'),
  },
  { id: 'spatial', label: 'Formas', matches: (gameId: string) => familyForGame(gameId)?.id === 'spatial' },
  { id: 'memory', label: 'Memória', matches: (gameId: string) => gameId.includes('memory') },
  { id: 'creative', label: 'Criatividade', matches: (gameId: string) => gameId.includes('paint-free') },
] as const;

export function Discover() {
  const { registry, profile } = useAppStore();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');

  const fitting = useMemo(
    () => registry.filter((entry) => isEligibleForProfile(entry, profile)),
    [registry, profile],
  );
  // Older children have fewer themes. Leave out the filters that would be empty.
  const filters = DISCOVERY_FILTERS.filter((filter) => fitting.some((entry) => filter.matches(entry.id)));
  const list = useMemo(
    () =>
      fitting.filter((entry) => {
        const hay = [
          entry.id,
          entry.name?.['pt-BR'] ?? '',
          entry.description?.['pt-BR'] ?? '',
          entry.objective?.['pt-BR'] ?? '',
          ...(entry.tags ?? []),
          ...(entry.skills ?? []),
        ]
          .join(' ')
          .toLowerCase();
        const queryOk = !q || hay.includes(q.toLowerCase());
        const activeFilter =
          DISCOVERY_FILTERS.find((filter) => filter.id === category) ?? DISCOVERY_FILTERS[0];
        return queryOk && activeFilter.matches(entry.id);
      }),
    [fitting, q, category],
  );

  // Paint two desktop rows (four stacked on narrow screens) first. React
  // can interrupt the remaining work for input. Never defer the actual list:
  // changes in profile, eligibility and filters must take effect immediately.
  const ready = useDeferredValue(true, false);
  const visible = ready ? list : list.slice(0, 4);

  const reset = () => {
    setQ('');
    setCategory('all');
  };
  const ageUnavailable = profile && !hasValidChildAge(profile.age);
  const needsAdultPlay = hasValidChildAge(profile?.age) && profile.age < 4;
  // A search cannot help when nothing in the catalog suits this age yet.
  const nothingYet = !ageUnavailable && !needsAdultPlay && !fitting.length;

  return (
    <div className="aprincar-page approved-catalog">
      <section className="approved-catalog-header">
        <div>
          <h1>Jogos educativos</h1>
        </div>
      </section>

      <section className="approved-catalog-tools">
        <TextInput
          leftSection={<Search size={18} />}
          placeholder="Buscar jogos, temas ou habilidades..."
          value={q}
          onChange={(event) => setQ(event.currentTarget.value)}
          className="approved-search-input"
          aria-label="Buscar jogos"
        />
        <div className="approved-chip-row" role="group" aria-label="Filtrar jogos por categoria">
          {filters.map((filter) => (
            <button
              key={filter.id}
              aria-pressed={category === filter.id}
              className={category === filter.id ? 'active' : ''}
              onFocus={({ currentTarget }) => {
                // Native Tab navigation can leave a partially visible filter clipped.
                if (currentTarget.matches(':focus-visible')) {
                  currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
                }
              }}
              onClick={() => setCategory(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </section>

      {fitting.length > 0 && <AgeNotice age={profile!.age!} />}
      {!registry.length ? (
        <CatalogUnavailable />
      ) : list.length === 0 ? (
        <EmptyState
          title={
            ageUnavailable
              ? 'Peça ajuda a um responsável'
              : needsAdultPlay
                ? 'Brincar juntos'
                : nothingYet
                  ? 'Jogos para a sua idade em preparação'
                  : 'Nenhum jogo encontrado'
          }
          description={
            ageUnavailable
              ? 'Para escolher brincadeiras adequadas, informe a idade na área do responsável.'
              : needsAdultPlay
                ? noGamesText(profile.age!)
                : nothingYet
                  ? 'Ainda não há jogos para esta idade. As missões fora da tela já estão abertas.'
                  : 'Tente outra busca ou limpe o filtro.'
          }
          action={
            ageUnavailable ? (
              <Button component={Link} to="/parent">
                Área do responsável
              </Button>
            ) : needsAdultPlay || nothingYet ? (
              <Button component={Link} to="/missions">
                {nothingYet ? 'Ver missões' : 'Ver brincadeiras fora da tela'}
              </Button>
            ) : (
              <Button onClick={reset} leftSection={<RotateCcw size={16} />}>
                Limpar filtros
              </Button>
            )
          }
        />
      ) : (
        <section
          className="approved-game-list"
          aria-label="Jogos encontrados"
          aria-busy={visible.length < list.length}
        >
          {visible.map((entry) => (
            <CatalogCard key={entry.id} entry={entry} compact />
          ))}
        </section>
      )}
    </div>
  );
}
