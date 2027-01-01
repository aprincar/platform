import { Brain, Clock3, Home, Sparkles, Trophy } from 'lucide-react';
import { db, localDay, sumUsageSecondsForDay } from '@aprincar/storage';
import { visibleSkillState } from '@aprincar/progress-engine';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { SkillState, SkillStateName } from '@aprincar/extension-contracts';
import { useAppStore } from '../app-store';
import { isEligibleForProfile } from '@aprincar/learning-engine';
import { getSkill } from '@aprincar/skill-graph';
import { GAME_FAMILIES, gamesInFamily } from '../game-families';

type ProgressView = 'skills' | 'achievements' | 'time';

// Words instead of percentages: FRONTEND_V1_SPEC, section 22.
const STAGES: Record<SkillStateName, { icon: string; label: string }> = {
  unknown: { icon: '🌱', label: 'Descobrindo' },
  exploring: { icon: '🌱', label: 'Descobrindo' },
  developing: { icon: '🌿', label: 'Praticando' },
  comfortable: { icon: '🌳', label: 'Confortável' },
  consolidated: { icon: '✨', label: 'Já sabe muito bem' },
};
const tries = (count: number) => (count === 1 ? '1 tentativa' : `${count} tentativas`);

export function Progress() {
  const { profile, registry } = useAppStore();
  const [snapshot, setSnapshot] = useState<{
    profileId: string;
    states: SkillState[];
    rewardCount: number;
    playedIds: Set<string>;
    missionCount: number;
    sessionSeconds: number;
    todaySeconds: number;
  } | null>(null);
  const [failedProfileId, setFailedProfileId] = useState<string | null>(null);
  const current = snapshot?.profileId === profile?.id ? snapshot : null;
  const states = current?.states ?? [];
  const rewardCount = current?.rewardCount ?? 0;
  const missionCount = current?.missionCount ?? 0;
  const missionText = missionCount === 1 ? 'missão fora da tela' : 'missões fora da tela';
  const sessionSeconds = current?.sessionSeconds ?? 0;
  const todaySeconds = current?.todaySeconds ?? 0;
  const [view, setView] = useState<ProgressView>('skills');
  const tabOrder: ProgressView[] = ['achievements', 'skills', 'time'];
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const navigateTabs = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = tabOrder.indexOf(view);
    let next: number;
    if (event.key === 'ArrowRight') next = (current + 1) % tabOrder.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + tabOrder.length) % tabOrder.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabOrder.length - 1;
    else return;
    event.preventDefault();
    setView(tabOrder[next]!);
    tabs.current[next]?.focus();
  };

  useEffect(() => {
    if (!profile) return;
    const profileId = profile.id;
    let active = true;
    setFailedProfileId(null);
    void db
      .transaction('r', [db.skillStates, db.rewards, db.sessions, db.missionHistory], async () => {
        const [states, rewards, sessions, missionCount] = await Promise.all([
          db.skillStates.where('profileId').equals(profileId).toArray(),
          db.rewards.where('profileId').equals(profileId).toArray(),
          db.sessions.where('profileId').equals(profileId).toArray(),
          db.missionHistory.where('profileId').equals(profileId).count(),
        ]);
        return {
          profileId,
          missionCount,
          states: states.map(visibleSkillState),
          rewardCount: rewards.length,
          playedIds: new Set(sessions.map((row) => row.extensionId)),
          sessionSeconds: sessions.reduce(
            (sum, row) => sum + (row.source === 'sdk' ? 0 : Math.max(0, row.durationSeconds ?? 0)),
            0,
          ),
          todaySeconds: sumUsageSecondsForDay(sessions, localDay()),
        };
      })
      .then((value) => {
        if (active) setSnapshot(value);
      })
      .catch(() => {
        if (active) setFailedProfileId(profileId);
      });
    return () => {
      active = false;
    };
  }, [profile?.id]);

  const rows = useMemo(
    () =>
      GAME_FAMILIES.map((family) => {
        // Ask the catalog which skills each game records. A list kept by hand
        // misses rounds as soon as a game starts practising something new.
        const games = gamesInFamily(family.id, registry);
        const skills = new Set(games.flatMap((entry) => [...entry.skills, ...(entry.secondarySkills ?? [])]));
        const practised = states.filter((state) => skills.has(state.skillId) && state.evidenceCount > 0);
        return {
          ...family,
          practised,
          fits: games.some((entry) => isEligibleForProfile(entry, profile)),
          // Free drawing has no right answer, so it leaves no attempt to count.
          explored: practised.length > 0 || games.some((entry) => current?.playedIds.has(entry.id)),
          hasLegacy: practised.some((state) => state.evaluationVersion !== 3 || state.hasUnscoredEvidence),
          evidence: practised.reduce((sum, state) => sum + state.evidenceCount, 0),
        };
      }).filter((row) => !registry.length || row.fits || row.explored),
    [states, registry, profile, current],
  );

  const evidenceTotal = rows.reduce((sum, row) => sum + row.evidence, 0);
  const exploredFamilies = rows.filter((row) => row.explored).length;
  const totalMinutes = Math.round(sessionSeconds / 60);
  const todayMinutes = Math.round(todaySeconds / 60);

  return (
    <div className="aprincar-page approved-progress-page">
      <section className="approved-progress-header">
        <div>
          <span className="approved-kicker">Aprincar</span>
          <h1>Seu progresso</h1>
        </div>
      </section>

      <div
        className="approved-progress-tabs"
        role="tablist"
        aria-label="Visualização do progresso"
        onKeyDown={navigateTabs}
      >
        <button
          type="button"
          role="tab"
          id="progress-tab-achievements"
          aria-controls="progress-panel"
          tabIndex={view === 'achievements' ? 0 : -1}
          ref={(element) => {
            tabs.current[0] = element;
          }}
          aria-selected={view === 'achievements'}
          className={view === 'achievements' ? 'active' : ''}
          onClick={() => setView('achievements')}
        >
          <Trophy size={15} /> Conquistas
        </button>
        <button
          type="button"
          role="tab"
          id="progress-tab-skills"
          aria-controls="progress-panel"
          tabIndex={view === 'skills' ? 0 : -1}
          ref={(element) => {
            tabs.current[1] = element;
          }}
          aria-selected={view === 'skills'}
          className={view === 'skills' ? 'active' : ''}
          onClick={() => setView('skills')}
        >
          <Brain size={15} /> Habilidades
        </button>
        <button
          type="button"
          role="tab"
          id="progress-tab-time"
          aria-controls="progress-panel"
          tabIndex={view === 'time' ? 0 : -1}
          ref={(element) => {
            tabs.current[2] = element;
          }}
          aria-selected={view === 'time'}
          className={view === 'time' ? 'active' : ''}
          onClick={() => setView('time')}
        >
          <Clock3 size={15} /> Tempo
        </button>
      </div>

      <div role="tabpanel" id="progress-panel" aria-labelledby={`progress-tab-${view}`} tabIndex={0}>
        {!current && profile && (
          <p role={failedProfileId === profile.id ? 'alert' : 'status'}>
            {failedProfileId === profile.id
              ? 'Não foi possível carregar seu progresso.'
              : 'Carregando seu progresso…'}
          </p>
        )}
        {current && view === 'skills' && (
          <section className="approved-progress-card" aria-label="Habilidades exploradas">
            {rows.map((row) => (
              <div key={row.id} className="approved-progress-row">
                <div className={`approved-progress-family category-${row.id}`}>{row.icon}</div>
                <div className="approved-progress-main">
                  <div>
                    <strong>{row.title}</strong>
                    <span>
                      {row.evidence
                        ? tries(row.evidence)
                        : row.explored
                          ? 'Já explorado'
                          : 'Ainda não explorado'}
                    </span>
                  </div>
                  {row.practised.length > 0 && (
                    <ul className="approved-progress-skills" aria-label={`Habilidades em ${row.title}`}>
                      {row.practised.map((state) => {
                        const stage = STAGES[state.state];
                        return (
                          <li key={state.skillId}>
                            <span>{getSkill(state.skillId)?.label['pt-BR'] ?? row.title}</span>
                            <b>
                              <span aria-hidden="true">{stage.icon}</span> {stage.label}
                            </b>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {row.hasLegacy && <span>Há registros sem detalhes suficientes para avaliação</span>}
                </div>
              </div>
            ))}
            {!rows.length && (
              <p>
                {missionCount
                  ? `Você já fez ${missionCount} ${missionText}.`
                  : 'Quando você fizer uma missão fora da tela, ela aparece aqui.'}
              </p>
            )}
            {rows.length > 0 && (
              <p className="approved-progress-note">
                Cada palavra mostra como foram as suas brincadeiras. Não é nota.
              </p>
            )}
          </section>
        )}

        {current && view === 'achievements' && (
          <section className="approved-progress-summary-grid" aria-label="Conquistas">
            {rows.length > 0 && (
              <>
                <article className="approved-progress-summary-card blue">
                  <Trophy size={28} />
                  <strong>{rewardCount}</strong>
                  <span>{rewardCount === 1 ? 'recompensa recebida' : 'recompensas recebidas'}</span>
                </article>
                <article className="approved-progress-summary-card yellow">
                  <Sparkles size={28} />
                  <strong>{evidenceTotal}</strong>
                  <span>{evidenceTotal === 1 ? 'tentativa' : 'tentativas'}</span>
                </article>
                <article className="approved-progress-summary-card green">
                  <Brain size={28} />
                  <strong>
                    {exploredFamilies}/{rows.length}
                  </strong>
                  <span>mundos explorados</span>
                </article>
              </>
            )}
            <article className="approved-progress-summary-card blue">
              <Home size={28} />
              <strong>{missionCount}</strong>
              <span>{missionText}</span>
            </article>
          </section>
        )}

        {current && view === 'time' && (
          <section className="approved-progress-summary-grid" aria-label="Tempo de uso">
            <article className="approved-progress-summary-card blue">
              <Clock3 size={28} />
              <strong>{todayMinutes} min</strong>
              <span>hoje</span>
            </article>
            <article className="approved-progress-summary-card green">
              <Clock3 size={28} />
              <strong>{totalMinutes} min</strong>
              <span>tempo registrado</span>
            </article>
            <article className="approved-progress-summary-card yellow">
              <Sparkles size={28} />
              <strong>{evidenceTotal}</strong>
              <span>{evidenceTotal === 1 ? 'tentativa' : 'tentativas'}</span>
            </article>
          </section>
        )}
      </div>
    </div>
  );
}
