import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameHost } from '@aprincar/extension-host';
import { ExtensionManager } from '@aprincar/extension-manager';
import { db, extensionCacheAdapter } from '@aprincar/storage';
import type { RegistryEntry, ResolvedExtension } from '@aprincar/extension-contracts';
import { createGameServices } from '../../apps/app/src/game-services';

const base = '/games/official/dist/internal-preview/';
const manager = new ExtensionManager(extensionCacheAdapter, { fetch: (url) => fetch(url) });

function Fixture({ entry, profileId }: { entry: RegistryEntry; profileId: string }) {
  const [resolved, setResolved] = useState<ResolvedExtension | null>(null);
  const [muted, setMuted] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({ started: 0, finished: 0, evidence: 0, rewards: 0, skills: 0 });
  const services = useMemo(
    () => createGameServices(profileId, entry.id, 'experimental'),
    [profileId, entry.id],
  );
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const sessions = await db.sessions.where('profileId').equals(profileId).toArray();
      const evidence = await db.evidence.where('profileId').equals(profileId).count();
      const rewards = await db.rewards.where('profileId').equals(profileId).count();
      const skills = await db.skillStates.where('profileId').equals(profileId).count();
      if (active) {
        setSummary({
          started: sessions.length,
          finished: sessions.filter((item) => Boolean(item.endedAt)).length,
          evidence,
          rewards,
          skills,
        });
      }
    };
    const timer = window.setInterval(() => void refresh(), 200);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [profileId]);

  return (
    <main>
      <button
        onClick={() => {
          void manager
            .resolve(entry)
            .then(setResolved)
            .catch((cause) => setError(String(cause)));
        }}
      >
        Abrir extensão
      </button>
      <button onClick={() => setResolved(null)}>Fechar extensão</button>
      <button onClick={() => setMuted((value) => !value)}>Alternar mute do host</button>
      <output data-testid="summary">{JSON.stringify(summary)}</output>
      <p role="alert">{error}</p>
      {resolved && (
        <div style={{ height: 650 }}>
          <p data-testid="source">{resolved.source}</p>
          <GameHost
            html={resolved.html}
            manifest={resolved.manifest}
            services={services}
            title="Extensão em validação"
            muted={muted}
          />
        </div>
      )}
    </main>
  );
}

async function main() {
  const response = await fetch(base + 'registry.json');
  if (!response.ok) throw new Error('Missing draft registry');
  const entries: RegistryEntry[] = await response.json();
  const id = new URLSearchParams(location.search).get('id');
  const draft = entries.find((entry) => entry.id === id && entry.trust === 'experimental');
  if (!draft) throw new Error('Unknown draft extension');
  const entry = { ...draft, entryUrl: base + draft.entryUrl, manifestUrl: base + draft.manifestUrl };
  const profileId = crypto.randomUUID();
  await db.profiles.add({ id: profileId, name: 'Fixture', avatar: 'F', createdAt: new Date().toISOString() });
  createRoot(document.getElementById('root')!).render(<Fixture entry={entry} profileId={profileId} />);
}

void main().catch((error) => {
  document.body.textContent = String(error);
});
