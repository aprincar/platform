import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '@mantine/core/styles.css';
import './styles.css';
import { Badge, Group, MantineProvider, Text, TextInput } from '@mantine/core';
import { Search } from 'lucide-react';
import { AprincarMascot, Brand, TrustBadge } from '@aprincar/ui';
import { loadHubCatalog } from '@aprincar/extension-registry';
const TAGS: Record<string, string> = {
  '3d': '3D',
  animals: 'Animais',
  colors: 'Cores',
  construction: 'Construção',
  counting: 'Contagem',
  creative: 'Criação',
  cursive: 'Cursiva',
  exploration: 'Exploração',
  fruits: 'Frutas',
  geometry: 'Formas',
  letters: 'Letras',
  literacy: 'Letras',
  logic: 'Lógica',
  math: 'Números',
  memory: 'Memória',
  motor: 'Coordenação',
  numbers: 'Números',
  paint: 'Pintura',
  patterns: 'Padrões',
  puzzles: 'Desafios',
  reading: 'Leitura',
  tracing: 'Traçado',
  writing: 'Escrita',
};
const labels = (e: any): string[] => [
  ...new Set<string>((e.tags ?? []).flatMap((tag: string) => TAGS[tag] ?? [])),
];
function artwork(e: any) {
  if (e.id.includes('3d')) return '🪐';
  if (e.id.includes('memory')) return '🦕🦊';
  if ((e.tags ?? []).includes('letters')) return 'Aa';
  if ((e.tags ?? []).includes('paint')) return '🎨';
  if ((e.tags ?? []).includes('math')) return '123';
  if ((e.tags ?? []).includes('colors')) return '●▲■';
  return '🧩';
}
function appUrl(gameId: string) {
  const configured = String(import.meta.env.VITE_APRINCAR_APP_URL ?? '').replace(/\/$/, '');
  if (configured) return `${configured}/play/${encodeURIComponent(gameId)}`;
  const basePath = String(import.meta.env.BASE_URL || '/');
  const siblingApp = basePath.replace(/\/hub\/?$/, '/app');
  const normalized = siblingApp === basePath ? '/app' : siblingApp.replace(/\/$/, '');
  return `${normalized}/play/${encodeURIComponent(gameId)}`;
}

function Hub() {
  const [registry, setRegistry] = useState<any[]>([]),
    [q, setQ] = useState(''),
    [filter, setFilter] = useState('all');
  useEffect(() => {
    const controller = new AbortController();
    const additionalUrls = String(import.meta.env.VITE_APRINCAR_REGISTRY_URLS ?? '')
      .split(',')
      .map((url) => url.trim())
      .filter(Boolean);
    void loadHubCatalog(import.meta.env.BASE_URL + 'registry.json', additionalUrls, controller.signal).then(
      (entries) => {
        if (!controller.signal.aborted) setRegistry(entries);
      },
    );
    return () => controller.abort();
  }, []);
  const list = useMemo(
    () =>
      registry.filter((e) => {
        const hay = (
          e.id +
          ' ' +
          (e.name?.['pt-BR'] ?? '') +
          ' ' +
          [...(e.tags ?? []), ...labels(e)].join(' ')
        ).toLowerCase();
        return (
          (!q || hay.includes(q.toLowerCase())) &&
          (filter === 'all' || (filter === '3d' ? e.id.includes('3d') : (e.tags ?? []).includes(filter)))
        );
      }),
    [registry, q, filter],
  );
  return (
    <main className="hub-page">
      <div className="hub-top">
        <Brand />
        <Badge variant="light" color="violet" radius="xl">
          Catálogo aberto
        </Badge>
      </div>
      <section className="hub-banner">
        <div>
          <Text size="xs" fw={900} tt="uppercase" c="#BDB4FF">
            Comunidade Aprincar
          </Text>
          <h1>Jogos para aprender brincando.</h1>
          <p>
            Jogos gratuitos e de código aberto, sem anúncios. Depois de baixados no Aprincar, funcionam sem
            internet.
          </p>
        </div>
        <div className="hub-hero-side">
          <AprincarMascot size={132} withPencil={false} className="hub-mascot" />
          <div className="hub-stat">
            <strong>{registry.length}</strong>
            <span>jogos publicados</span>
          </div>
        </div>
      </section>
      <section className="hub-toolbar">
        <TextInput
          leftSection={<Search size={17} />}
          aria-label="Buscar jogos"
          placeholder="Buscar jogos, habilidades ou temas..."
          value={q}
          onChange={(e) => setQ(e.currentTarget.value)}
          radius="xl"
        />
        <div className="hub-filters">
          {(
            [
              ['all', 'Todos'],
              ['math', 'Números'],
              ['letters', 'Letras'],
              ['logic', 'Lógica'],
              ['creative', 'Criar'],
              ['3d', '3D'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={filter === id}
              className={`hub-chip ${filter === id ? 'active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <Group justify="space-between" mb="md">
        <div>
          <Text component="h2" m={0} fw={900} fz={28}>
            Todos os jogos
          </Text>
          <Text c="var(--muted)">Cada jogo mostra de onde veio.</Text>
        </div>
      </Group>
      {registry.length > 0 && list.length === 0 && (
        <p role="status">Nenhum jogo encontrado. Tente outra palavra ou escolha “Todos”.</p>
      )}
      <div className="hub-grid">
        {list.map((e) => (
          <article className="hub-card" key={e.id}>
            <div className="hub-cover">{artwork(e)}</div>
            <div className="hub-body">
              <Group justify="space-between">
                <TrustBadge trust={e.trust} />
                <Badge variant="light" radius="xl">
                  {/* The app opens games from 4, whatever the game itself supports. */}
                  {Math.max(4, e.ageGuidance?.min ?? 4)}–{e.ageGuidance?.max ?? 10} anos
                </Badge>
              </Group>
              <div className="hub-title">{e.name?.['pt-BR'] ?? e.id}</div>
              <Group gap={6}>
                {labels(e)
                  .slice(0, 2)
                  .map((t) => (
                    <Badge key={t} variant="default" radius="xl">
                      {t}
                    </Badge>
                  ))}
              </Group>
              <div className="hub-actions">
                <a href={appUrl(e.id)}>
                  <button>Abrir no Aprincar</button>
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <MantineProvider>
    <Hub />
  </MantineProvider>,
);
