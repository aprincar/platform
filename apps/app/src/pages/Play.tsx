import { Button, Group } from '@mantine/core';
import { ArrowLeft, Gamepad2, Volume2, VolumeX } from 'lucide-react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { GameHost } from '@aprincar/extension-host';
import type { ResolvedExtension } from '@aprincar/extension-contracts';
import { AprincarMascot, BrandMark, GameError, GameExitDialog, GameLoading } from '@aprincar/ui';
import { extensionManager, useAppStore } from '../app-store';
import { createGameServices } from '../game-services';
import { db, localDay, sumUsageSecondsForDay } from '@aprincar/storage';

export function Play() {
  const { gameId } = useParams({ from: '/play/$gameId' });
  const navigate = useNavigate();
  const { registry, profile } = useAppStore();

  const [resolved, setResolved] = useState<ResolvedExtension | null>(null);
  const [error, setError] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const [limitMinutes, setLimitMinutes] = useState(0);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [audioMessage, setAudioMessage] = useState('');
  useEffect(() => {
    let active = true;
    db.settings
      .get('gameAudioMuted')
      .then((row) => {
        if (active) {
          setMuted(row?.value === true);
          setAudioReady(true);
        }
      })
      .catch(() => {
        if (active) setAudioReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const toggleAudio = async () => {
    const next = !muted;
    setMuted(next);
    setAudioMessage('');
    try {
      await db.settings.put({ key: 'gameAudioMuted', value: next });
    } catch {
      setAudioMessage('Não foi possível guardar a preferência de som.');
    }
  };

  const entry = registry.find((candidate) => candidate.id === gameId);

  useEffect(() => {
    setResolved(null);
    setError('');
    setLimitReached(false);
    if (!entry || !profile) return;
    let active = true;

    void (async () => {
      const limit = Number((await db.settings.get(`dailyLimit:${profile.id}`))?.value ?? 0);
      if (!active) return;
      setLimitMinutes(limit);
      if (limit > 0) {
        const sessions = await db.sessions.where('profileId').equals(profile.id).toArray();
        const today = localDay();
        if (!active) return;
        if (sumUsageSecondsForDay(sessions, today) >= limit * 60) {
          setLimitReached(true);
          return;
        }
      }

      const result = await extensionManager.resolve(entry);
      if (active) setResolved(result);
    })().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : String(cause));
    });
    return () => {
      active = false;
    };
  }, [entry?.id, entry?.version, profile?.id]);

  const services = useMemo(
    () => (profile && entry ? createGameServices(profile.id, gameId, entry.trust) : null),
    [profile?.id, gameId, entry?.trust],
  );

  // Checkpoint even without a configured limit so a browser crash loses at most
  // one interval of recorded usage. The limit is a local parental control.
  useEffect(() => {
    if (!services || !profile || !resolved || limitReached) return;
    let active = true;
    let running = false;
    const check = async () => {
      if (!active || running) return;
      running = true;
      try {
        await services.checkpoint();
        if (limitMinutes > 0) {
          const sessions = await db.sessions.where('profileId').equals(profile.id).toArray();
          if (active && sumUsageSecondsForDay(sessions, localDay()) >= limitMinutes * 60) {
            setExitDialogOpen(false);
            setLimitReached(true);
          }
        }
      } catch {
        if (active && limitMinutes > 0) setError('Não foi possível conferir o tempo de brincadeira.');
      } finally {
        running = false;
      }
    };
    const timer = window.setInterval(() => void check(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [services, profile?.id, resolved, limitMinutes, limitReached]);

  const gameName = entry?.name?.['pt-BR'] ?? 'Jogo Aprincar';

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !exitDialogOpen) setExitDialogOpen(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exitDialogOpen]);

  if (limitReached) {
    return (
      <div className="game-runtime approved-game-runtime">
        <header className="approved-game-shell-header">
          <Link to="/" className="approved-game-back" aria-label="Voltar ao início">
            <ArrowLeft size={20} />
          </Link>
          <div className="approved-game-brand">
            <BrandMark size={32} />
            <strong>Aprincar</strong>
          </div>
          <span aria-hidden="true" />
        </header>
        <main className="approved-game-limit">
          <AprincarMascot size={190} className="approved-game-limit-mascot" />
          <span className="approved-kicker">Hora de descansar os olhos</span>
          <h1>Você já brincou bastante hoje.</h1>
          <p>
            A meta de {limitMinutes} minutos foi alcançada. Que tal desenhar, construir ou fazer uma missão
            fora da tela?
          </p>
          <Group justify="center" mt="lg">
            <Button component={Link} to="/missions" className="approved-primary-cta">
              Ver missões
            </Button>
            <Button component={Link} to="/" className="approved-secondary-cta">
              Voltar ao início
            </Button>
          </Group>
        </main>
      </div>
    );
  }

  return (
    <div className="game-runtime approved-game-runtime">
      <header className="approved-game-shell-header">
        <button
          type="button"
          onClick={() => setExitDialogOpen(true)}
          className="approved-game-back"
          aria-label="Sair do jogo"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="approved-game-shell-title">
          <strong>{gameName}</strong>
          <span>Aprincar</span>
        </div>

        <div className="approved-game-shell-mark">
          <button
            type="button"
            className="approved-game-back"
            aria-label={muted ? 'Ativar som do jogo' : 'Silenciar jogo'}
            disabled={!audioReady}
            onClick={() => void toggleAudio()}
          >
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
        </div>
      </header>

      <main className="approved-game-body">
        {audioMessage && (
          <span className="sr-only" role="status">
            {audioMessage}
          </span>
        )}
        {error ? (
          <GameError
            message={error}
            onRetry={() => {
              setError('');
              if (entry) {
                void extensionManager
                  .resolve(entry)
                  .then(setResolved)
                  .catch((cause) => setError(String(cause)));
              }
            }}
            onExit={() => navigate({ to: '/' })}
          />
        ) : !entry ? (
          <GameError
            message="Esta brincadeira não foi encontrada no catálogo."
            onExit={() => navigate({ to: '/' })}
          />
        ) : !resolved || !services ? (
          <GameLoading title={`Preparando ${gameName}…`} />
        ) : (
          <div className="approved-game-surface">
            <GameHost
              html={resolved.html}
              manifest={resolved.manifest}
              services={services}
              title={gameName}
              muted={muted}
            />
          </div>
        )}
      </main>

      <GameExitDialog
        opened={exitDialogOpen}
        onConfirm={() => {
          setExitDialogOpen(false);
          navigate({ to: '/' });
        }}
        onCancel={() => setExitDialogOpen(false)}
      />
    </div>
  );
}
