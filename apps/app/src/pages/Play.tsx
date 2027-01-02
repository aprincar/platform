import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { ArrowLeft, CircleHelp, Gamepad2, Volume2, VolumeX } from 'lucide-react';
import {
  Link,
  Navigate,
  useBlocker,
  useNavigate,
  useParams,
  useRouter,
  useSearch,
} from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GameHost } from '@aprincar/extension-host';
import { hasValidChildAge, isEligibleForProfile, resolveLearningTrail } from '@aprincar/learning-engine';
import type { ResolvedExtension } from '@aprincar/extension-contracts';
import { AprincarMascot, BrandMark, GameError, GameExitDialog, GameLoading } from '@aprincar/ui';
import { OfflineStorageQuotaError } from '@aprincar/extension-manager';
import { extensionManager, useAppStore } from '../app-store';
import { updateAppNow } from '../pwa-update';
import { createGameServices } from '../game-services';
import { GAME_INSTRUCTIONS, speakLocalInstruction, stopLocalInstruction } from '../game-instructions';
import {
  db,
  localDay,
  sumUsageSecondsForDay,
  usageClockDiscontinuity,
  usageClockRollback,
  type ClockSample,
  type UsageClockState,
} from '@aprincar/storage';

const storageRecoveryMessage =
  'Não foi possível guardar a brincadeira. Peça a um adulto para liberar espaço e tente novamente.';

const outdatedMessage = 'Esta brincadeira mudou. Atualize o Aprincar para continuar.';
const clockMessage = 'O horário deste aparelho mudou. Peça ao responsável para verificar o horário.';
const updateTried = 'aprincar:updated-for';

function loadErrorMessage(cause: unknown, gameId: string) {
  const text = cause instanceof Error ? cause.message : String(cause);
  // The app and the game were published together. After a release, an app that
  // has not updated yet receives the new game and rejects it.
  if (/integrity mismatch|does not match extension manifest/.test(text))
    return sessionStorage.getItem(updateTried) === gameId
      ? 'Não foi possível abrir esta brincadeira agora. Escolha outra e tente de novo mais tarde.'
      : outdatedMessage;
  if (!navigator.onLine || cause instanceof TypeError || /Unable to fetch|timed out/.test(text))
    return 'Esta brincadeira ainda não está neste aparelho. Conecte-se à internet e tente de novo.';
  if (cause instanceof OfflineStorageQuotaError) return storageRecoveryMessage;
  return 'Não foi possível abrir esta brincadeira. Tente de novo.';
}

export function Play() {
  const { gameId } = useParams({ from: '/play/$gameId' });
  const { profile, registry } = useAppStore();
  // A switch in another tab must not restart this game on the new child's clock.
  const [ownerId] = useState(profile?.id);
  // The game is already gone here, so its question before leaving must not hold this back.
  if (profile?.id !== ownerId) return <Navigate to="/" replace ignoreBlocker />;
  const entry = registry.find((item) => item.id === gameId);
  const identity = JSON.stringify([
    profile?.id,
    profile?.age,
    entry && isEligibleForProfile(entry, profile),
    gameId,
    entry?.version,
    entry?.integrity,
    entry?.manifestIntegrity,
    entry?.trust,
  ]);
  return <PlayRuntime key={identity} />;
}

function PlayRuntime() {
  const { gameId } = useParams({ from: '/play/$gameId' });
  const navigate = useNavigate();
  const { trailWorld } = useSearch({ from: '/play/$gameId' });
  const { registry, profile } = useAppStore();
  const leaving = useRef(false);
  const leaveGame = async () => {
    leaving.current = true;
    // The game gives its place to the next page, so Back does not open it again.
    const trail = resolveLearningTrail(trailWorld, registry);
    if (trail?.steps.some((step) => step.gameId === gameId)) {
      await navigate({ to: '/world/$worldId', params: { worldId: trail.worldId }, replace: true });
    } else await navigate({ to: '/', replace: true });
    // The dialog's trigger disappears with the game. Restore a keyboard
    // starting point on the destination without displacing a new user focus.
    if (document.activeElement === document.body) {
      document.querySelector<HTMLElement>('[data-game-return]')?.focus({ preventScroll: true });
    }
  };

  const [resolved, setResolved] = useState<ResolvedExtension | null>(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const [limitMinutes, setLimitMinutes] = useState(0);
  const [updating, setUpdating] = useState(false);
  const [lastMinute, setLastMinute] = useState(false);
  const [trackingReady, setTrackingReady] = useState(false);
  const [wrapUp, setWrapUp] = useState(0);
  const paintSaved = useRef<(() => void) | null>(null);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const askedAt = useRef(0);
  // Opening the dialog already asks the game to keep unsaved work.
  const askToLeave = () => {
    askedAt.current = performance.now();
    setExitDialogOpen(true);
    setWrapUp((request) => request + 1);
  };
  const [helpOpen, setHelpOpen] = useState(false);
  const [speechStatus, setSpeechStatus] = useState('');
  const instruction = GAME_INSTRUCTIONS[gameId];
  useEffect(() => () => stopLocalInstruction(), []);
  const closeHelp = () => {
    stopLocalInstruction();
    setHelpOpen(false);
    setSpeechStatus('');
  };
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
    if (next) stopLocalInstruction();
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
    setTrackingReady(false);
    setWrapUp(0);
    if (!entry || !profile || !isEligibleForProfile(entry, profile)) return;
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
      if (!active) return;
      setResolved(result);
      if (sessionStorage.getItem(updateTried) === gameId) sessionStorage.removeItem(updateTried);
    })().catch((cause) => {
      console.warn('Game could not be opened', cause);
      if (active) setError(loadErrorMessage(cause, gameId));
    });
    return () => {
      active = false;
    };
  }, [
    entry?.id,
    entry?.version,
    entry?.integrity,
    entry?.manifestIntegrity,
    profile?.id,
    profile?.age,
    retry,
  ]);

  const services = useMemo(() => {
    if (!profile || !entry || !isEligibleForProfile(entry, profile)) return null;
    const runtime = createGameServices(profile.id, gameId, entry.trust);
    return {
      ...runtime,
      async handle(...args: Parameters<typeof runtime.handle>) {
        try {
          const result = await runtime.handle(...args);
          // The record of the drawing follows its save. Leave room for both.
          if (args[0].type === 'storage.paintCommit' && paintSaved.current)
            window.setTimeout(paintSaved.current, 300);
          return result;
        } catch (cause) {
          // A critical write rejected by the browser must not leave a locked game
          // on screen or pretend that progress was recorded.
          if (
            [
              'session.start',
              'evidence.submit',
              'storage.set',
              'storage.advanceLevel',
              'storage.paintCommit',
            ].includes(args[0].type) &&
            cause instanceof Error &&
            cause.name === 'QuotaExceededError'
          ) {
            stopLocalInstruction();
            setHelpOpen(false);
            setExitDialogOpen(false);
            setError(storageRecoveryMessage);
          }
          throw cause;
        }
      },
    };
  }, [profile?.id, profile?.age, gameId, entry?.trust, retry]);

  // Screen time belongs to the host, independently of messages sent by a game.
  // Reserve at most one second before exposing the iframe. A clean close
  // reconciles that reservation to actual monotonic time.
  useEffect(() => {
    if (!services || !profile || !resolved || limitReached || error || helpOpen || exitDialogOpen) return;
    let active = true;
    let segment: { id: string; start: number } | null = null;
    let previous: ClockSample | null = null;
    let lastLimitCheck = 0;
    let queue = Promise.resolve();
    const clockKey = `usageClock:${profile.id}`;
    const saveSegment = async (finish: boolean) => {
      if (!segment) return;
      const current = segment;
      if (finish) segment = null;
      const elapsed = Math.max(0, (performance.now() - current.start) / 1000);
      const seconds = finish ? elapsed : Math.floor(elapsed) + 1;
      await db.transaction('rw', [db.profiles, db.sessions], async () => {
        if (!(await db.profiles.get(profile.id))) return;
        const row = await db.sessions.get(current.id);
        if (row && !row.endedAt) {
          await db.sessions.put({
            ...row,
            durationSeconds: finish ? seconds : Math.max(row.durationSeconds ?? 0, seconds),
            ...(finish ? { endedAt: new Date().toISOString() } : {}),
          });
        }
      });
    };
    const check = async () => {
      if (!active || document.visibilityState !== 'visible') {
        await saveSegment(true);
        previous = null;
        return;
      }
      const sample = { wall: Date.now(), monotonic: performance.now() };
      const jump = previous ? usageClockDiscontinuity(previous, sample) : false;
      const validClock = await db.transaction('rw', [db.profiles, db.settings], async () => {
        if (!(await db.profiles.get(profile.id))) throw new Error('Profile is no longer available');
        const stored = (await db.settings.get(clockKey))?.value as UsageClockState | undefined;
        if (stored?.issue) return false;
        if (jump || (stored && usageClockRollback(stored.lastWall, sample.wall))) {
          await db.settings.put({
            key: clockKey,
            value: {
              lastWall: stored?.lastWall ?? previous?.wall ?? sample.wall,
              issue: {
                detectedAt: sample.wall,
                previousWall: previous?.wall ?? stored?.lastWall ?? sample.wall,
              },
            },
          });
          return false;
        }
        await db.settings.put({
          key: clockKey,
          value: { lastWall: Math.max(stored?.lastWall ?? sample.wall, sample.wall) },
        });
        return true;
      });
      if (!validClock) {
        await saveSegment(true);
        if (active) {
          stopLocalInstruction();
          setError(clockMessage);
        }
        return;
      }
      previous = sample;
      if (!segment) {
        const id = crypto.randomUUID();
        const start = performance.now();
        await db.transaction('rw', [db.profiles, db.settings, db.sessions], async () => {
          if (!(await db.profiles.get(profile.id))) throw new Error('Profile is no longer available');
          const selected = (await db.settings.get('selectedProfile'))?.value;
          if (selected != null && selected !== profile.id) throw new Error('Active profile changed');
          await db.sessions.add({
            id,
            profileId: profile.id,
            extensionId: gameId,
            startedAt: new Date(sample.wall).toISOString(),
            durationSeconds: 1,
            source: 'host',
          });
        });
        segment = { id, start };
        if (!active) {
          await saveSegment(true);
          return;
        }
      } else await saveSegment(false);
      const limit = Number((await db.settings.get(`dailyLimit:${profile.id}`))?.value ?? 0);
      if (!active) return;
      setLimitMinutes(limit);
      // The one-second writes bound crash loss; a five-second read cadence
      // avoids repeatedly scanning a large history on low-end devices.
      if (limit > 0 && (!lastLimitCheck || sample.monotonic - lastLimitCheck >= 5000)) {
        lastLimitCheck = sample.monotonic;
        const sessions = await db.sessions.where('profileId').equals(profile.id).toArray();
        const remaining = limit * 60 - sumUsageSecondsForDay(sessions, localDay());
        // Say it while there is still time to finish the round.
        if (active) setLastMinute(remaining <= 60);
        if (active && remaining <= 0) {
          setExitDialogOpen(false);
          setHelpOpen(false);
          stopLocalInstruction();
          if (gameId === 'aprincar.paint-free') {
            // Time ends in the middle of a drawing. Let the game keep it first.
            const saved = new Promise<void>((resolve) => {
              paintSaved.current = resolve;
              window.setTimeout(resolve, 2500);
            });
            setWrapUp((request) => request + 1);
            await saved;
            if (!active) return;
          }
          setLimitReached(true);
          return;
        }
      }
      if (active) setTrackingReady(true);
    };
    const schedule = () => {
      queue = queue.then(check).catch((cause: unknown) => {
        if (!active) return;
        // The first heartbeat can reach storage before session.start. A full
        // disk after reservation needs the same recovery whichever write wins.
        if (segment && cause instanceof Error && cause.name === 'QuotaExceededError') {
          stopLocalInstruction();
          setError(storageRecoveryMessage);
          return;
        }
        setError('Não foi possível conferir o tempo de brincadeira.');
      });
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    const timer = window.setInterval(schedule, 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', schedule);
      void queue.then(() => saveSegment(true)).catch(() => undefined);
    };
  }, [services, profile?.id, gameId, resolved, limitReached, error, helpOpen, exitDialogOpen]);

  const gameName = entry?.name?.['pt-BR'] ?? 'Jogo Aprincar';

  // The device's Back button asks first, like the one on the screen. Pressing it again leaves,
  // but not within the same second: a double tap would not give the game time to keep the drawing.
  const playing = Boolean(resolved && services && profile && trackingReady && !limitReached && !error);
  const { history: routerHistory } = useRouter();
  const returning = useRef(0);
  useEffect(() => () => window.clearTimeout(returning.current), []);
  // Two Backs at the same instant leave the address one page behind the game on the screen.
  const keepAddress = () => {
    window.clearTimeout(returning.current);
    returning.current = window.setTimeout(() => {
      const behind = routerHistory.location.state.__TSR_index - Number(window.history.state?.__TSR_index);
      if (behind > 0 && !leaving.current) window.history.go(behind);
    }, 300);
  };
  useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (leaving.current || !playing || current.pathname === next.pathname) return false;
      if (exitDialogOpen && performance.now() - askedAt.current >= 1000) return false;
      keepAddress();
      if (exitDialogOpen) return true;
      if (helpOpen) closeHelp();
      askToLeave();
      return true;
    },
    enableBeforeUnload: false,
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || exitDialogOpen || helpOpen || limitReached)
        return;
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
      askToLeave();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [exitDialogOpen, helpOpen, limitReached]);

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
            O tempo combinado para hoje terminou: {limitMinutes} {limitMinutes === 1 ? 'minuto' : 'minutos'}.
            Que tal desenhar, construir ou fazer uma missão fora da tela?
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
      <header className="approved-game-shell-header approved-game-shell-header--controls">
        <button type="button" onClick={askToLeave} className="approved-game-back" aria-label="Sair do jogo">
          <ArrowLeft size={20} />
        </button>

        <div className="approved-game-shell-title">
          <strong>{gameName}</strong>
          <span role="status">{lastMinute ? 'Falta cerca de 1 minuto' : 'Aprincar'}</span>
        </div>

        <div className="approved-game-shell-mark approved-game-shell-controls">
          {instruction && (
            <button
              type="button"
              className="approved-game-back"
              aria-label="Como brincar"
              onClick={() => setHelpOpen(true)}
            >
              <CircleHelp size={20} />
            </button>
          )}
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
            busy={updating}
            retryLabel={
              error === outdatedMessage
                ? 'Atualizar o Aprincar'
                : error === clockMessage
                  ? 'Área do responsável'
                  : undefined
            }
            onRetry={
              error === outdatedMessage
                ? () => {
                    setUpdating(true);
                    sessionStorage.setItem(updateTried, gameId);
                    // A successful update reloads the page before this.
                    void updateAppNow().then(() =>
                      window.setTimeout(() => {
                        setUpdating(false);
                        setRetry((value) => value + 1);
                      }, 11_000),
                    );
                  }
                : error === clockMessage
                  ? () => void navigate({ to: '/parent' })
                  : () => setRetry((value) => value + 1)
            }
            onExit={leaveGame}
          />
        ) : !entry ? (
          <GameError message="Esta brincadeira não foi encontrada no catálogo." onExit={leaveGame} />
        ) : profile && !isEligibleForProfile(entry, profile) ? (
          <div style={{ padding: '0 16px', textAlign: 'center' }}>
            <GameError
              message={
                !hasValidChildAge(profile.age)
                  ? 'Falta informar a idade deste perfil. Peça ajuda a um responsável.'
                  : 'Esta brincadeira não está disponível para este perfil.' +
                    (registry.some((item) => isEligibleForProfile(item, profile))
                      ? ' Que tal escolher outra?'
                      : '')
              }
              onExit={leaveGame}
            />
          </div>
        ) : !resolved || !services || !trackingReady ? (
          <GameLoading title={`Preparando ${gameName}…`} />
        ) : (
          <div className="approved-game-surface">
            <GameHost
              html={resolved.html}
              manifest={resolved.manifest}
              services={services}
              title={gameName}
              muted={muted}
              wrapUp={wrapUp}
              onRequestExit={askToLeave}
            />
          </div>
        )}
      </main>

      <Modal
        opened={helpOpen}
        onClose={closeHelp}
        centered
        title="Como brincar"
        radius="xl"
        closeButtonProps={{ size: 44, 'aria-label': 'Fechar janela' }}
      >
        <Stack>
          <Text size="lg">{instruction}</Text>
          <Button
            leftSection={<Volume2 size={18} />}
            disabled={!instruction || muted || !audioReady}
            onClick={() => {
              try {
                const played = instruction ? speakLocalInstruction(instruction) : false;
                setSpeechStatus(played ? '' : 'A leitura em voz alta não está disponível neste aparelho.');
              } catch {
                setSpeechStatus('A leitura em voz alta não está disponível neste aparelho.');
              }
            }}
          >
            Ouvir instruções
          </Button>
          {speechStatus && (
            <Text role="status" size="sm">
              {speechStatus}
            </Text>
          )}
          <Button variant="light" onClick={closeHelp} data-autofocus>
            Voltar à brincadeira
          </Button>
        </Stack>
      </Modal>

      <GameExitDialog
        opened={exitDialogOpen}
        onConfirm={leaveGame}
        onCancel={() => setExitDialogOpen(false)}
      />
    </div>
  );
}
