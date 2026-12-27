import { Progress as MantineProgress } from '@mantine/core';
import { Brain, Clock3, Sparkles, Trophy } from 'lucide-react';
import { db, localDay, sumUsageSecondsForDay } from '@aprincar/storage';
import { visibleSkillState } from '@aprincar/progress-engine';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { SkillState } from '@aprincar/extension-contracts';
import { useAppStore } from '../app-store';
import { officialLiteracyGameIds } from '@aprincar/learning-engine';
import { WORLDS } from '../worlds';

type ProgressView = 'skills' | 'achievements' | 'time';

export function Progress() {
  const { profile, registry } = useAppStore();
  const [snapshot, setSnapshot] = useState<{
    profileId: string;
    states: SkillState[];
    rewardCount: number;
    sessionSeconds: number;
    todaySeconds: number;
  } | null>(null);
  const [failedProfileId, setFailedProfileId] = useState<string | null>(null);
  const current = snapshot?.profileId === profile?.id ? snapshot : null;
  const states = current?.states ?? [];
  const rewardCount = current?.rewardCount ?? 0;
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
      .transaction('r', [db.skillStates, db.rewards, db.sessions], async () => {
        const [states, rewards, sessions] = await Promise.all([
          db.skillStates.where('profileId').equals(profileId).toArray(),
          db.rewards.where('profileId').equals(profileId).toArray(),
          db.sessions.where('profileId').equals(profileId).toArray(),
        ]);
        return {
          profileId,
          states: states.map(visibleSkillState),
          rewardCount: rewards.length,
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
      WORLDS.map((world) => {
        const official = new Set(officialLiteracyGameIds(registry));
        const extra =
          world.id === 'literacy'
            ? registry.filter((entry) => official.has(entry.id)).flatMap((entry) => entry.skills)
            : [];
        const skills = new Set([...world.skillIds, ...extra]);
        const relevant = states.filter((state) => skills.has(state.skillId));
        const hasLegacy = relevant.some(
          (state) => state.evaluationVersion !== 2 || state.hasUnscoredEvidence,
        );
        const value = hasLegacy
          ? null
          : relevant.length
            ? Math.round(
                (relevant.reduce((sum, state) => sum + Math.max(0, Math.min(1, state.confidence)), 0) /
                  relevant.length) *
                  100,
              )
            : 0;
        return { ...world, value, evidence: relevant.reduce((sum, state) => sum + state.evidenceCount, 0) };
      }),
    [states, registry],
  );

  const evidenceTotal = rows.reduce((sum, row) => sum + row.evidence, 0);
  const exploredFamilies = rows.filter((row) => row.evidence > 0).length;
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
                      {row.evidence ? `${row.evidence} evidências observadas` : 'Ainda não explorado'}
                    </span>
                  </div>
                  {row.value === null ? (
                    <span>Há registros sem detalhes suficientes para avaliação</span>
                  ) : (
                    <MantineProgress value={row.value} color={row.color} radius="xl" size="md" />
                  )}
                </div>
                <strong className="approved-progress-value">
                  {row.value === null ? '—' : `${row.value}%`}
                </strong>
              </div>
            ))}
            <p className="approved-progress-note">
              As barras representam evidências observadas nas brincadeiras; não são nota nem certificação de
              domínio.
            </p>
          </section>
        )}

        {current && view === 'achievements' && (
          <section className="approved-progress-summary-grid" aria-label="Conquistas">
            <article className="approved-progress-summary-card blue">
              <Trophy size={28} />
              <strong>{rewardCount}</strong>
              <span>recompensas recebidas</span>
            </article>
            <article className="approved-progress-summary-card yellow">
              <Sparkles size={28} />
              <strong>{evidenceTotal}</strong>
              <span>evidências registradas</span>
            </article>
            <article className="approved-progress-summary-card green">
              <Brain size={28} />
              <strong>
                {exploredFamilies}/{rows.length}
              </strong>
              <span>famílias exploradas</span>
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
              <span>interações com evidência</span>
            </article>
          </section>
        )}
      </div>
    </div>
  );
}
