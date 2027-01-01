import { Button, Group, Progress, Text } from '@mantine/core';
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useParams, useNavigate } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { db, readSkillHistory, type HistoryRequest } from '@aprincar/storage';
import { visibleSkillState } from '@aprincar/progress-engine';
import type { SkillState } from '@aprincar/extension-contracts';
import { getSkill } from '@aprincar/skill-graph';
import { ProgressState, SkillEvidenceList } from '@aprincar/ui';
import { useAppStore } from '../app-store';

export function ParentSkillDetail() {
  const { skillId } = useParams({ from: '/parent/skills/$skillId' });
  const navigate = useNavigate();
  const { profile, registry } = useAppStore();

  const [cursor, setCursor] = useState<{ profileId: string; skillId: string; request?: HistoryRequest }>();
  const selected = cursor?.profileId === profile?.id && cursor?.skillId === skillId ? cursor : undefined;
  const [snapshot, setSnapshot] = useState<{
    profileId: string;
    skillId: string;
    state: SkillState | null;
    history: Awaited<ReturnType<typeof readSkillHistory>>;
    selected?: typeof cursor;
  } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = profile ? profile.id + ':' + skillId : null;
  const current = snapshot?.profileId === profile?.id && snapshot?.skillId === skillId ? snapshot : null;
  const state = current?.state ?? null;
  const loadingPage = current?.selected !== selected && failedKey !== key;
  const evidences = (current?.history.evidence ?? []).map((ev) => ({
    id: ev.id,
    gameTitle: registry.find((game) => game.id === ev.gameId)?.name['pt-BR'] ?? ev.gameId,
    date: new Date(ev.occurredAt).toLocaleString('pt-BR'),
    result: ev.result,
    independent:
      ev.independenceExplicit !== true
        ? null
        : !ev.independent || ev.assistance !== 'none'
          ? false
          : ev.attemptsExplicit === true && ev.attempts === 1
            ? true
            : null,
  }));

  const skill = getSkill(skillId);

  useEffect(() => {
    if (!profile || !skillId) return;
    const profileId = profile.id;
    let active = true;
    setFailedKey(null);
    void db
      .transaction('r', [db.skillStates, db.evidence], async () => {
        const [state, history] = await Promise.all([
          db.skillStates.where('[profileId+skillId]').equals([profileId, skillId]).first(),
          readSkillHistory(db, profileId, skillId, selected?.request),
        ]);
        return {
          profileId,
          skillId,
          state: state ? visibleSkillState(state) : null,
          history,
          selected,
        };
      })
      .then((value) => {
        if (active) setSnapshot(value);
      })
      .catch(() => {
        if (active) setFailedKey(profileId + ':' + skillId);
      });
    return () => {
      active = false;
    };
  }, [profile?.id, skillId, selected]);

  const skillTitle = skill?.label['pt-BR'] ?? skillId;
  const skillDesc = skill?.description['pt-BR'] ?? 'Habilidade de desenvolvimento na infância.';
  const currentState = state?.state ?? 'unknown';
  const confidence = state?.confidence ?? 0;

  // Offscreen recommendations mapped by domain
  const offscreenSuggestions: Record<string, string> = {
    'perception.colors.match': 'Separe meias ou copos coloridos juntos durante a arrumação.',
    'perception.shapes.match': 'Procure objetos circulares e quadrados ao redor da sala.',
    'math.counting.1-10': 'Peça para contar 5 brinquedos e depois adicionar mais 2.',
    'literacy.letter.recognition': 'Procure as letras do nome da criança em placas ou embalagens.',
    'literacy.syllable.sound-match':
      'Escolha uma sílaba em cartões de papel depois de ouvir um adulto pronunciá-la.',
    'literacy.word.assemble-model': 'Monte uma palavra conhecida com cartões de sílabas e um modelo escrito.',
    'writing.trace-letter': 'Faça traçados na areia, farinha ou no papel com giz de cera.',
    'logic.patterns.ab': 'Monte uma sequência de garfo, colher, garfo, colher na mesa.',
    'creativity.visual-expression': 'Desenhe livremente no papel com tintas guache ou lápis de cor.',
  };

  const suggestion =
    offscreenSuggestions[skillId] ?? 'Explore atividades práticas e conversas em família no dia a dia.';

  return (
    <div className="aprincar-page approved-parent-page">
      <section className="section-head approved-parent-header">
        <div>
          <Button
            variant="subtle"
            color="gray"
            leftSection={<ArrowLeft size={16} />}
            onClick={() => navigate({ to: '/parent' })}
            mb="xs"
          >
            Voltar ao painel
          </Button>
          <div className="approved-kicker">Detalhe pedagógico</div>
          <h1 style={{ fontSize: 32 }}>{skillTitle}</h1>
          <p>{skillDesc}</p>
        </div>
        {current && <ProgressState state={currentState} />}
      </section>

      {!current ? (
        <p role={failedKey === key ? 'alert' : 'status'}>
          {failedKey === key ? 'Não foi possível carregar esta habilidade.' : 'Carregando habilidade…'}
        </p>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))',
              gap: 16,
            }}
          >
            <div className="parent-card approved-parent-card">
              <h3>Indícios de aprendizagem</h3>
              <Text size="sm" c="dimmed">
                Estimativa baseada nas atividades registradas. Não é uma avaliação clínica ou nota escolar.
              </Text>
              <div style={{ marginTop: 16 }}>
                {state && (state.evaluationVersion !== 3 || state.hasUnscoredEvidence) ? (
                  <Text size="sm" c="dimmed">
                    Há registros sem detalhes suficientes para avaliação.
                  </Text>
                ) : (
                  <>
                    <Progress
                      aria-label="Consistência nesta habilidade"
                      value={confidence * 100}
                      color="violet"
                      radius="xl"
                      size="lg"
                    />
                    <Group justify="space-between" mt="xs">
                      <Text size="xs" c="dimmed">
                        Indicador interno de consistência: {Math.round(confidence * 100)}%
                      </Text>
                      <Text size="xs" c="dimmed">
                        {state?.contextCount === 1
                          ? '1 contexto observado'
                          : `${state?.contextCount ?? 0} contextos observados`}
                      </Text>
                    </Group>
                  </>
                )}
              </div>
            </div>

            <div className="parent-card approved-parent-card" style={{ background: 'var(--ap-purple-soft)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Sparkles size={20} color="var(--ap-purple)" />
                <h3 style={{ margin: 0 }}>Sugestão fora da tela</h3>
              </div>
              <Text size="md" mt="sm" fw={600}>
                {suggestion}
              </Text>
              <Text size="xs" c="dimmed" mt="xs">
                Uma ideia para continuar a brincadeira longe da tela.
              </Text>
            </div>
          </div>

          <div className="parent-card approved-parent-card skill-history">
            <h3>Histórico de evidências registradas ({current.history.total})</h3>
            <Text size="sm" mb="md">
              O histórico distingue tentativas, prática com apoio e observações. Atividades experimentais não
              entram nesta avaliação.
            </Text>

            {current.history.pages > 1 && (
              <nav aria-label="Páginas do histórico" className="skill-history-nav">
                <span role="status" aria-atomic="true">
                  {loadingPage ? 'Carregando…' : `Página ${current.history.page} de ${current.history.pages}`}
                </span>
                <div>
                  {(
                    [
                      ['Primeira página', ChevronFirst, undefined, !!current.history.previous],
                      ['Página anterior', ChevronLeft, current.history.previous, !!current.history.previous],
                      ['Próxima página', ChevronRight, current.history.next, !!current.history.next],
                      ['Última página', ChevronLast, { direction: 'last' }, !!current.history.next],
                    ] as const
                  ).map(([label, Icon, target, allowed]) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={label}
                      title={label}
                      aria-disabled={!allowed || loadingPage}
                      onClick={() => {
                        if (allowed && !loadingPage)
                          setCursor({ profileId: current.profileId, skillId, request: target });
                      }}
                    >
                      <Icon aria-hidden="true" size={20} />
                    </button>
                  ))}
                </div>
              </nav>
            )}
            {failedKey === key && <p role="alert">Não foi possível abrir esta página. Tente novamente.</p>}
            {evidences.length === 0 ? (
              <div className="empty-state">
                Ainda não há evidências registradas para esta habilidade. Continue brincando com atividades
                relacionadas!
              </div>
            ) : (
              <SkillEvidenceList evidences={evidences} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
