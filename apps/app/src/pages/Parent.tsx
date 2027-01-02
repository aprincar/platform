import { loadTrailEvidence } from '../trail-evidence';
import {
  Avatar,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  PasswordInput,
  Progress,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { visibleSkillState } from '@aprincar/progress-engine';
import {
  db,
  localDay,
  playedSeconds,
  sumUsageSecondsForDay,
  type ChildProfile,
  type GameSessionRow,
  type UsageClockState,
} from '@aprincar/storage';
import { useEffect, useMemo, useState } from 'react';
import type { SkillState } from '@aprincar/extension-contracts';
import {
  canConsiderCursive,
  hasValidChildAge,
  isEligibleForProfile,
  summarizeLearningTrails,
} from '@aprincar/learning-engine';
import { getSkill, visibleSkills } from '@aprincar/skill-graph';
import {
  BarChart3,
  BookOpen,
  Clock3,
  HardDrive,
  Link2,
  LockKeyhole,
  Palette,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useAppStore } from '../app-store';
import { AgeNotice } from '../components/CatalogNotices';
import { LocalDataControls } from '../components/LocalDataControls';
import { setParentPin, validParentPin } from '../parent-pin';
import { useParentAuthorization } from '../parent-auth-context';
import { ProgressState, SkillProgress, TrustBadge } from '@aprincar/ui';

const formatDuration = (value: number) => {
  const seconds = Math.max(0, Math.round(value));
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

export function Parent() {
  const authorization = useParentAuthorization();
  const { profile, profiles, registry, selectProfile, createProfile, refresh } = useAppStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<string | null>('overview');
  const [snapshot, setSnapshot] = useState<{
    profileId: string;
    states: SkillState[];
    sessions: GameSessionRow[];
    evidence: Awaited<ReturnType<typeof loadTrailEvidence>>;
    dailyLimit: number;
    clockIssue: boolean;
  } | null>(null);
  const [limitDraft, setLimitDraft] = useState<number | string | null>(null);
  const [limitNotice, setLimitNotice] = useState('');
  const [failedProfileId, setFailedProfileId] = useState<string | null>(null);
  const current = snapshot?.profileId === profile?.id ? snapshot : null;
  const states = current?.states ?? [];
  const sessions = current?.sessions ?? [];
  const dailyLimit = current?.dailyLimit ?? 0;
  const limitValue = Number(limitDraft);
  const limitValid = Number.isInteger(limitValue) && limitValue >= 1 && limitValue <= 300;
  const usedMinutesToday = Math.round(sumUsageSecondsForDay(sessions, localDay()) / 60);
  const trailSummaries = useMemo(
    () =>
      current
        ? summarizeLearningTrails(
            current.profileId,
            current.evidence,
            registry.filter((entry) => isEligibleForProfile(entry, profile)),
            Date.now(),
          )
        : [],
    [current, registry, profile],
  );

  // Add profile modal
  const [addProfileModalOpened, { open: openAddProfileModal, close: closeAddProfileModal }] = useDisclosure();
  const [newChildName, setNewChildName] = useState('');
  const [newChildAge, setNewChildAge] = useState<number | string>(5);
  const [newChildAvatar, setNewChildAvatar] = useState('⭐');

  // PIN settings state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [pinError, setPinError] = useState('');
  const [clockConfirmOpened, setClockConfirmOpened] = useState(false);
  const [clockSaving, setClockSaving] = useState(false);
  const [clockError, setClockError] = useState('');
  const [editingProfile, setEditingProfile] = useState<ChildProfile | null>(null);
  const [profileAge, setProfileAge] = useState<number | string>('');
  const [cursiveReady, setCursiveReady] = useState(false);
  const [ageError, setAgeError] = useState('');
  const [ageSaving, setAgeSaving] = useState(false);
  const editAge = (child: ChildProfile) => {
    setProfileAge(hasValidChildAge(child.age) ? child.age : '');
    setCursiveReady(canConsiderCursive(child.age) && child.cursiveReadyAge === child.age);
    setAgeError('');
    setEditingProfile(child);
  };

  useEffect(() => {
    if (!profile) return;
    const profileId = profile.id;
    let active = true;
    setFailedProfileId(null);
    setLimitDraft(null);
    setLimitNotice('');
    void db
      .transaction('r', [db.skillStates, db.settings, db.sessions, db.evidence], async () => {
        const [states, limit, sessions, evidence, clock] = await Promise.all([
          db.skillStates.where('profileId').equals(profileId).toArray(),
          db.settings.get(`dailyLimit:${profileId}`),
          db.sessions.where('profileId').equals(profileId).toArray(),
          loadTrailEvidence(profileId),
          db.settings.get(`usageClock:${profileId}`),
        ]);
        return {
          profileId,
          states: states.map(visibleSkillState).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          sessions: sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
          evidence,
          dailyLimit: Number(limit?.value ?? 0),
          clockIssue: Boolean((clock?.value as UsageClockState | undefined)?.issue),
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

  // Saved by a button: a number half typed or half erased must never become the limit.
  const saveLimit = async (minutes: number) => {
    if (!profile || !current) return;
    const profileId = profile.id;
    setLimitNotice('');
    try {
      await db.transaction('rw', [db.profiles, db.settings], async () => {
        if (!(await db.profiles.get(profileId))) throw new Error('Profile no longer exists');
        await db.settings.put({ key: `dailyLimit:${profileId}`, value: minutes });
      });
      setSnapshot((previous) =>
        previous?.profileId === profileId ? { ...previous, dailyLimit: minutes } : previous,
      );
      setLimitDraft(null);
      setLimitNotice(minutes ? 'Limite salvo.' : 'Limite retirado.');
    } catch {
      setLimitNotice('Não foi possível salvar o limite. Tente novamente.');
    }
  };

  const handleCreateNewProfile = async () => {
    if (!newChildName.trim() || !hasValidChildAge(Number(newChildAge))) return;
    await createProfile({
      name: newChildName.trim(),
      age: Number(newChildAge),
      avatar: newChildAvatar,
    });
    setNewChildName('');
    closeAddProfileModal();
  };

  const consolidatedCount = states.filter((s) => s.state === 'consolidated').length;
  const developingCount = states.filter((s) => s.state === 'developing' || s.state === 'comfortable').length;
  const exploringCount = states.filter((s) => s.state === 'exploring').length;

  return (
    <div className="aprincar-page approved-parent-page">
      <section className="section-head approved-parent-header">
        <div>
          <div className="approved-kicker">Modo responsável</div>
          <h1 style={{ fontSize: 36 }}>Painel do responsável</h1>
          <p>Acompanhe o desenvolvimento lúdico sem transformar brincadeira em boletim ou ranking.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Select
            aria-label="Perfil acompanhado"
            value={profile?.id}
            onChange={(val) => val && selectProfile(val)}
            data={profiles.map((p) => ({ value: p.id, label: `${p.avatar} ${p.name}` }))}
            radius="xl"
            style={{ width: 'clamp(110px, 35vw, 170px)' }}
          />
          <Badge size="lg" color="teal" variant="light">
            Dados locais
          </Badge>
        </div>
      </section>

      {profile && !hasValidChildAge(profile.age) && (
        <section className="parent-card approved-parent-card" aria-label="Idade do perfil">
          <h2>Informe a idade deste perfil</h2>
          <Text size="sm">
            A idade ajuda a apresentar brincadeiras dentro da faixa indicada. Os dados existentes serão
            mantidos.
          </Text>
          <Button className="ap-primary" size="lg" mt="md" onClick={() => editAge(profile)}>
            Informar idade
          </Button>
        </section>
      )}

      {current?.clockIssue && (
        <section className="parent-card approved-parent-card" aria-label="Horário do aparelho">
          <h2>Verifique o horário deste aparelho</h2>
          <Text size="sm" role="status">
            O horário deste aparelho mudou. Confira data, hora e fuso antes de continuar.
          </Text>
          <Button className="ap-primary" size="lg" mt="md" onClick={() => setClockConfirmOpened(true)}>
            Conferi o horário
          </Button>
        </section>
      )}

      <div className="parent-layout">
        {/* Sidebar navigation */}
        <aside className="aprincar-panel parent-sidebar approved-parent-sidebar">
          <button
            type="button"
            aria-pressed={activeTab === 'overview'}
            className={activeTab === 'overview' ? 'active' : ''}
            onClick={() => setActiveTab('overview')}
          >
            <BarChart3 size={18} />
            Visão Geral
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'skills'}
            className={activeTab === 'skills' ? 'active' : ''}
            onClick={() => setActiveTab('skills')}
          >
            <BookOpen size={18} />
            Habilidades ({states.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'profiles'}
            className={activeTab === 'profiles' ? 'active' : ''}
            onClick={() => setActiveTab('profiles')}
          >
            <Users size={18} />
            Perfis ({profiles.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'history'}
            className={activeTab === 'history' ? 'active' : ''}
            onClick={() => setActiveTab('history')}
          >
            <Clock3 size={18} />
            Linha do Tempo
          </button>
          <Link to="/parent/offline" style={{ textDecoration: 'none' }}>
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                cursor: 'pointer',
              }}
            >
              <HardDrive size={18} />
              Gerenciador Offline
            </span>
          </Link>
          <button
            type="button"
            aria-pressed={activeTab === 'settings'}
            className={activeTab === 'settings' ? 'active' : ''}
            onClick={() => setActiveTab('settings')}
          >
            <Settings2 size={18} />
            Configurações & PIN
          </button>
        </aside>

        {/* Content area */}
        <div className="parent-content">
          {profile && !current && (
            <p role={failedProfileId === profile.id ? 'alert' : 'status'}>
              {failedProfileId === profile.id
                ? 'Não foi possível carregar os dados deste perfil.'
                : 'Carregando dados deste perfil…'}
            </p>
          )}
          {/* Tab 1: Overview */}
          {activeTab === 'overview' && current && (
            <>
              <div className="parent-kpis">
                <div className="parent-card approved-parent-card">
                  <Text size="sm" c="dimmed">
                    Perfil Selecionado
                  </Text>
                  <Text fz={26} fw={900}>
                    {profile?.avatar} {profile?.name}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {hasValidChildAge(profile?.age) ? `${profile.age} anos` : 'Idade não informada'}
                  </Text>
                </div>

                <div className="parent-card approved-parent-card">
                  <Text size="sm" c="dimmed">
                    Tempo Brincando Hoje
                  </Text>
                  <Text fz={32} fw={900}>
                    {usedMinutesToday} min
                  </Text>
                  <Text size="sm" c="dimmed">
                    {Number(dailyLimit) > 0 ? `de ${dailyLimit} min definidos` : 'sem limite diário'}
                  </Text>
                </div>

                <div className="parent-card approved-parent-card">
                  <Text size="sm" c="dimmed">
                    Habilidades em Exploração
                  </Text>
                  <Text fz={32} fw={900} c="var(--ap-purple-text)">
                    {states.length}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {consolidatedCount} consolidadas · {developingCount} praticando
                  </Text>
                </div>
              </div>

              <section className="parent-card approved-parent-card" aria-label="Trilhas de aprendizagem">
                <h2>Trilhas de aprendizagem</h2>
                <Text size="sm" c="dimmed">
                  Atividades praticadas e sugestões opcionais de revisão. Não são notas nem comprovação de
                  domínio.
                </Text>
                {trailSummaries.length === 0 && (
                  <Text size="sm" mt="sm">
                    Ainda não há trilhas disponíveis para este perfil.
                  </Text>
                )}
                {trailSummaries.map((trail) => (
                  <div key={trail.worldId} className="skill-row">
                    <Group justify="space-between" align="center" wrap="wrap">
                      <div>
                        <Text fw={700}>{trail.title}</Text>
                        <Text size="sm">
                          {trail.completed} de {trail.total} atividades praticadas
                        </Text>
                        <Text size="xs" c="dimmed">
                          {trail.due ? `${trail.due} para rever` : 'Nenhuma revisão sugerida agora'}
                        </Text>
                        {trail.nextTitle && <Text size="sm">Próxima sugestão: {trail.nextTitle}</Text>}
                      </div>
                      <Button
                        variant="light"
                        size="sm"
                        onClick={() =>
                          void navigate({ to: '/world/$worldId', params: { worldId: trail.worldId } })
                        }
                      >
                        Abrir trilha
                      </Button>
                    </Group>
                  </div>
                ))}
              </section>

              {/* Observed skills list preview */}
              <div className="parent-card approved-parent-card">
                <div className="section-head parent-skills-preview-head" style={{ marginBottom: 12 }}>
                  <div>
                    <h2 style={{ margin: 0 }}>Habilidades Observadas Recentemente</h2>
                    <p>O que as brincadeiras mostraram até agora. Não é nota nem diagnóstico.</p>
                  </div>
                  <Button variant="subtle" color="violet" onClick={() => setActiveTab('skills')}>
                    Ver todas
                  </Button>
                </div>

                {states.length === 0 ? (
                  <div className="empty-state">
                    Jogue algumas atividades para começar a registrar evidências locais de habilidades.
                  </div>
                ) : (
                  <div>
                    {states.slice(0, 6).map((s) => {
                      const skillDef = getSkill(s.skillId);
                      return (
                        <SkillProgress
                          key={s.skillId}
                          label={skillDef?.label['pt-BR'] ?? s.skillId}
                          state={s.state}
                          evidenceCount={s.evidenceCount}
                          contextCount={s.contextCount}
                          confidence={s.confidence}
                          confidenceAvailable={s.evaluationVersion === 3 && !s.hasUnscoredEvidence}
                          description={skillDef?.description['pt-BR']}
                          onClick={() =>
                            navigate({ to: '/parent/skills/$skillId', params: { skillId: s.skillId } })
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Screen time & Off-screen suggestions */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 14,
                }}
              >
                <div className="parent-card approved-parent-card">
                  <h2>Tempo de tela & Limites</h2>
                  <Text size="sm" c="dimmed" mb="md">
                    Defina um limite diário de uso para {profile?.name ?? 'a criança'} neste aparelho.
                  </Text>
                  <NumberInput
                    label="Limite diário (minutos)"
                    description={
                      dailyLimit
                        ? `Limite atual: ${dailyLimit} ${dailyLimit === 1 ? 'minuto' : 'minutos'}.`
                        : 'Hoje não há limite de tempo.'
                    }
                    error={
                      limitDraft !== null && limitDraft !== '' && !limitValid && 'Use de 1 a 300 minutos.'
                    }
                    placeholder="Sem limite"
                    allowDecimal={false}
                    allowNegative={false}
                    clampBehavior="none"
                    hideControls
                    inputMode="numeric"
                    value={limitDraft ?? (dailyLimit || '')}
                    onChange={(value) => {
                      setLimitDraft(value);
                      setLimitNotice('');
                    }}
                  />
                  <Group mt="sm" gap="sm">
                    <Button
                      className="ap-primary"
                      disabled={limitDraft === null || !limitValid}
                      onClick={() => void saveLimit(limitValue)}
                    >
                      Salvar limite
                    </Button>
                    {dailyLimit > 0 && (
                      <Button variant="light" size="md" onClick={() => void saveLimit(0)}>
                        Retirar o limite diário
                      </Button>
                    )}
                  </Group>
                  <Text role="status" size="sm" mt="sm">
                    {limitNotice}
                  </Text>
                </div>

                <div
                  className="parent-card approved-parent-card"
                  style={{ background: 'var(--ap-purple-soft)' }}
                >
                  <h2>Missões em Família</h2>
                  <Text size="sm">
                    Incentive atividades fora da tela para conectar o aprendizado digital com objetos e
                    situações do mundo real.
                  </Text>
                  <Button component={Link} to="/missions" className="ap-primary" size="sm" mt="md">
                    Explorar missões fora da tela
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Tab 2: Skills Graph */}
          {activeTab === 'skills' && current && (
            <div className="parent-card approved-parent-card">
              <div className="section-head" style={{ marginBottom: 14 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Mapa de Habilidades Pedagógicas</h2>
                  <p>Acompanhamento por áreas do desenvolvimento infantil.</p>
                </div>
              </div>

              {visibleSkills(registry, states).map((sk) => {
                const st = states.find((s) => s.skillId === sk.id);
                return (
                  <SkillProgress
                    key={sk.id}
                    label={sk.label['pt-BR'] ?? sk.id}
                    state={st?.state ?? 'unknown'}
                    evidenceCount={st?.evidenceCount ?? 0}
                    contextCount={st?.contextCount ?? 0}
                    confidence={st?.confidence ?? 0}
                    confidenceAvailable={!st || (st.evaluationVersion === 3 && !st.hasUnscoredEvidence)}
                    description={sk.description['pt-BR']}
                    onClick={() => navigate({ to: '/parent/skills/$skillId', params: { skillId: sk.id } })}
                  />
                );
              })}
            </div>
          )}

          {/* Tab 3: Profiles */}
          {activeTab === 'profiles' && (
            <div className="parent-card approved-parent-card">
              <div className="section-head parent-skills-preview-head" style={{ marginBottom: 16 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Perfis Infantis Cadastrados</h2>
                  <p>Cada perfil mantém seu próprio progresso, biblioteca e tempo de tela.</p>
                </div>
                <Button className="ap-primary" leftSection={<Plus size={16} />} onClick={openAddProfileModal}>
                  Novo Perfil
                </Button>
              </div>

              <div className="profile-management">
                {profiles.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className="profile-manage-card"
                    aria-pressed={p.id === profile?.id}
                    onClick={() => selectProfile(p.id)}
                  >
                    <span aria-hidden="true" style={{ fontSize: 32 }}>
                      {p.avatar}
                    </span>
                    <span>
                      <strong>{p.name}</strong>
                      <Text component="span" display="block" size="sm">
                        {hasValidChildAge(p.age) ? `${p.age} anos` : 'Idade não informada'} ·{' '}
                        {p.id === profile?.id ? 'Ativo agora' : 'Toque para selecionar'}
                      </Text>
                    </span>
                  </button>
                ))}
              </div>
              {profile && hasValidChildAge(profile.age) && (
                <Button className="ap-secondary" mt="md" onClick={() => editAge(profile)}>
                  Idade e atividades
                </Button>
              )}
            </div>
          )}

          {/* Tab 4: History / Timeline */}
          {activeTab === 'history' && current && (
            <div className="parent-card approved-parent-card">
              <h2 style={{ marginBottom: 14 }}>Linha do Tempo de Brincadeiras</h2>
              {sessions.filter((session) => session.source !== 'host').length === 0 ? (
                <div className="empty-state">Nenhuma sessão registrada recentemente.</div>
              ) : (
                <>
                  <Text size="sm" c="dimmed" className="parent-history-scroll-hint">
                    Deslize para ver todas as colunas.
                  </Text>
                  <Table.ScrollContainer
                    minWidth={480}
                    type="native"
                    role="region"
                    aria-label="Histórico de brincadeiras"
                    tabIndex={0}
                  >
                    <Table verticalSpacing="sm">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Jogo / Brincadeira</Table.Th>
                          <Table.Th>Início</Table.Th>
                          <Table.Th>Duração</Table.Th>
                          <Table.Th>Situação</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {sessions
                          .filter((session) => session.source !== 'host')
                          .slice(0, 15)
                          .map((s) => (
                            <Table.Tr key={s.id} data-game-id={s.extensionId}>
                              <Table.Td>
                                <strong>
                                  {registry.find((entry) => entry.id === s.extensionId)?.name['pt-BR'] ??
                                    s.extensionId}
                                </strong>
                              </Table.Td>
                              <Table.Td>{new Date(s.startedAt).toLocaleString('pt-BR')}</Table.Td>
                              <Table.Td>{formatDuration(playedSeconds(s, sessions))}</Table.Td>
                              <Table.Td>{s.endedAt ? 'Encerrada' : 'Sem encerramento registrado'}</Table.Td>
                            </Table.Tr>
                          ))}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                </>
              )}
            </div>
          )}

          {/* Tab 5: Settings & PIN */}
          {activeTab === 'settings' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 14,
              }}
            >
              <div className="parent-card approved-parent-card">
                <h2>PIN de Segurança do Adulto</h2>
                <Text size="sm" c="dimmed" mb="md">
                  O PIN ajuda a evitar acesso acidental. Quem controla o navegador pode alterar os dados
                  locais.
                </Text>
                <PasswordInput
                  rightSectionWidth={48}
                  visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
                  styles={{ visibilityToggle: { width: 44, height: 44 } }}
                  placeholder="Definir PIN (ex: 1234)"
                  value={newPin}
                  onChange={(e) => setNewPin(e.currentTarget.value)}
                  maxLength={8}
                  label="Novo PIN do responsável"
                  error={pinError}
                  size="lg"
                />
                <PasswordInput
                  rightSectionWidth={48}
                  visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
                  styles={{ visibilityToggle: { width: 44, height: 44 } }}
                  label="Confirme o novo PIN"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.currentTarget.value)}
                  maxLength={8}
                  mt="sm"
                  size="lg"
                />
                <Group mt="md">
                  <Button
                    className="ap-primary"
                    size="lg"
                    onClick={async () => {
                      if (!validParentPin(newPin)) {
                        setPinError('Use de 4 a 8 dígitos.');
                        return;
                      }
                      if (newPin !== confirmPin) {
                        setPinError('Os PINs não coincidem.');
                        return;
                      }
                      try {
                        await setParentPin(newPin, false, authorization);
                        setNewPin('');
                        setConfirmPin('');
                        setPinError('');
                        setPinSaved(true);
                        setTimeout(() => setPinSaved(false), 2000);
                      } catch {
                        setPinError('Não foi possível salvar o PIN.');
                      }
                    }}
                  >
                    {pinSaved ? 'Salvo!' : 'Salvar PIN'}
                  </Button>
                </Group>
              </div>

              <div className="parent-card approved-parent-card">
                <h2>Extensões da Comunidade</h2>
                <Text size="sm" c="dimmed" mt="md">
                  Jogos da comunidade estão indisponíveis enquanto aguardam curadoria.
                </Text>
              </div>

              <div className="parent-card approved-parent-card">
                <h2>Backup e Exportação</h2>
                <LocalDataControls />
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        opened={Boolean(editingProfile)}
        onClose={() => {
          if (!ageSaving) setEditingProfile(null);
        }}
        title="Idade do perfil"
        className="profile-age-dialog"
        closeButtonProps={{ size: 44, 'aria-label': 'Fechar edição do perfil' }}
        centered
        radius="xl"
      >
        <Stack>
          <Text size="sm">
            Informe a idade aproximada de <strong>{editingProfile?.name}</strong>, de 2 a 14 anos. As
            atividades disponíveis podem mudar. O histórico e a biblioteca serão mantidos.
          </Text>
          <NumberInput
            label="Idade do perfil"
            size="lg"
            hideControls
            inputMode="numeric"
            min={2}
            max={14}
            allowDecimal={false}
            clampBehavior="none"
            value={profileAge}
            onChange={(value) => {
              if (value !== profileAge) setCursiveReady(false);
              setProfileAge(value);
              setAgeError('');
            }}
          />
          <AgeNotice
            profile={{
              age: Number(profileAge),
              cursiveReadyAge: cursiveReady ? Number(profileAge) : undefined,
            }}
          />
          {canConsiderCursive(Number(profileAge)) && (
            <label className="profile-cursive-choice">
              <input
                type="checkbox"
                checked={cursiveReady}
                onChange={(event) => setCursiveReady(event.currentTarget.checked)}
              />
              <span>
                <strong>Permitir a Oficina de Cursiva</strong>
                <Text component="span" display="block" size="sm">
                  Observei que a criança já traça curvas e letras com conforto e quer experimentar a cursiva.
                  A prática é opcional.
                </Text>
              </span>
            </label>
          )}
          {ageError && (
            <Text role="alert" c="var(--ap-error)">
              {ageError}
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="subtle" size="lg" disabled={ageSaving} onClick={() => setEditingProfile(null)}>
              Cancelar
            </Button>
            <Button
              className="ap-primary"
              size="lg"
              loading={ageSaving}
              onClick={async () => {
                if (!profile || !editingProfile || profile.id !== editingProfile.id) {
                  setAgeError('O perfil mudou. Feche e selecione o perfil novamente.');
                  return;
                }
                const age = typeof profileAge === 'number' ? profileAge : Number(profileAge);
                if (!Number.isInteger(age) || age < 2 || age > 14) {
                  setAgeError('Informe uma idade entre 2 e 14 anos.');
                  return;
                }
                const id = editingProfile.id;
                setAgeSaving(true);
                setAgeError('');
                try {
                  await db.transaction('rw', [db.profiles, db.settings], async () => {
                    const saved = await db.profiles.get(id);
                    const selected = (await db.settings.get('selectedProfile'))?.value;
                    const available = await db.profiles.toArray();
                    const selectedId =
                      available.find((candidate) => candidate.id === selected)?.id ?? available[0]?.id;
                    const pin = (await db.settings.get('parentPin'))?.value;
                    if (
                      !saved ||
                      selectedId !== id ||
                      !authorization ||
                      JSON.stringify(pin) !== authorization
                    )
                      throw new Error('Authorization expired');
                    // Compare with the record shown when the dialog opened, even
                    // if a concurrent tab has already refreshed the current profile.
                    if (
                      !Object.is(saved.age, editingProfile.age) ||
                      saved.cursiveReadyAge !== editingProfile.cursiveReadyAge
                    )
                      throw new Error('Profile already updated');
                    const next = { ...saved, age };
                    if (canConsiderCursive(age) && cursiveReady) next.cursiveReadyAge = age;
                    else delete next.cursiveReadyAge;
                    await db.profiles.put(next);
                  });
                  await refresh();
                  setEditingProfile(null);
                } catch {
                  setAgeError('Não foi possível guardar a idade. Feche e confira os dados atuais do perfil.');
                } finally {
                  setAgeSaving(false);
                }
              }}
            >
              Salvar idade
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={clockConfirmOpened}
        onClose={() => {
          if (!clockSaving) setClockConfirmOpened(false);
        }}
        title="Confirmar horário do aparelho"
        closeButtonProps={{ 'aria-label': 'Fechar janela' }}
        centered
        radius="xl"
      >
        <Stack>
          <Text>
            Uma data incorreta pode alterar a contagem diária. Confirme somente depois de verificar a data, a
            hora e o fuso no aparelho.
          </Text>
          {clockError && (
            <Text role="alert" c="var(--ap-error)">
              {clockError}
            </Text>
          )}
          <Group justify="flex-end">
            <Button
              variant="subtle"
              size="lg"
              disabled={clockSaving}
              onClick={() => setClockConfirmOpened(false)}
            >
              Cancelar
            </Button>
            <Button
              className="ap-primary"
              loading={clockSaving}
              onClick={async () => {
                if (!profile) return;
                const id = profile.id;
                setClockSaving(true);
                setClockError('');
                try {
                  await db.transaction('rw', [db.profiles, db.settings], async () => {
                    if (!(await db.profiles.get(id))) throw new Error('Profile is no longer available');
                    const pin = (await db.settings.get('parentPin'))?.value;
                    if (!authorization || JSON.stringify(pin) !== authorization)
                      throw new Error('Authorization expired');
                    await db.settings.put({ key: `usageClock:${id}`, value: { lastWall: Date.now() } });
                  });
                  setSnapshot((previous) =>
                    previous?.profileId === id ? { ...previous, clockIssue: false } : previous,
                  );
                  setClockConfirmOpened(false);
                } catch {
                  setClockError('Não foi possível confirmar o horário. Tente novamente.');
                } finally {
                  setClockSaving(false);
                }
              }}
            >
              Confirmar horário
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Add profile modal */}
      <Modal
        opened={addProfileModalOpened}
        onClose={closeAddProfileModal}
        title="Cadastrar Nova Criança"
        closeButtonProps={{ 'aria-label': 'Fechar janela' }}
        centered
        radius="xl"
      >
        <Stack>
          <TextInput
            label="Nome ou apelido"
            placeholder="Ex: Pedro, Alice…"
            value={newChildName}
            onChange={(e) => setNewChildName(e.currentTarget.value)}
            required
            autoFocus
          />
          <NumberInput
            label="Idade"
            min={2}
            max={14}
            hideControls
            inputMode="numeric"
            allowDecimal={false}
            clampBehavior="none"
            value={newChildAge}
            onChange={setNewChildAge}
          />
          <AgeNotice profile={{ age: Number(newChildAge) }} />
          <Button
            className="ap-primary"
            fullWidth
            onClick={handleCreateNewProfile}
            disabled={!newChildName.trim() || !hasValidChildAge(Number(newChildAge))}
          >
            Salvar Perfil
          </Button>
        </Stack>
      </Modal>
    </div>
  );
}
