import {
  useLayoutEffect,
  useRef,
  useTransition,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Badge, Button, Group, Modal, Progress, Text, UnstyledButton } from '@mantine/core';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CloudDownload,
  CloudOff,
  Compass,
  Home,
  Info,
  Library,
  MoreHorizontal,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

export const APRINCAR_COLORS = {
  bg: '#F8FBFF',
  surface: '#FFFFFF',
  surfaceMuted: '#EFF6FF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#DCE8F7',
  blue: '#2563EB',
  blueStrong: '#1D4ED8',
  secondary: '#0EA5E9',
  sun: '#FBBF24',
  yellow: '#FBBF24',
  orange: '#F59E0B',
  leaf: '#10B981',
  coral: '#EF4444',
  purple: '#7C3AED',
  purpleSoft: '#F3E8FF',
  navy: '#0F172A',
  dark: '#07142E',
} as const;

export function BrandMark({ size = 46, style }: { size?: number; style?: CSSProperties }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/logo-symbol-approved-v5.svg`}
      width={size}
      height={Math.round(size * (195 / 220))}
      aria-hidden="true"
      style={{ objectFit: 'contain', ...style }}
      data-aprincar-brand="approved-v5"
      className="aprincar-brand-mark"
    />
  );
}

// The application publishes the resolved theme on the root. Keep exactly one
// logo in the DOM so host styles cannot reveal both variants (including Hub).
function subscribeBrandTheme(notify: () => void) {
  if (typeof document === 'undefined') return () => undefined;
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-aprincar-theme'],
  });
  return () => observer.disconnect();
}

function useLightBrandInk() {
  return useSyncExternalStore(
    subscribeBrandTheme,
    () => {
      const theme =
        typeof document === 'undefined' ? undefined : document.documentElement.dataset.aprincarTheme;
      return theme === 'dark' || theme === 'contrast' || theme === 'night';
    },
    () => false,
  );
}

export function Brand({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  const width = compact ? 162 : 205;
  const useLightInk = useLightBrandInk();
  const asset =
    light || useLightInk ? 'logo-horizontal-approved-dark-v6.svg' : 'logo-horizontal-approved-v6.svg';
  return (
    <Group
      gap={0}
      wrap="nowrap"
      className="aprincar-brand"
      data-aprincar-brand="approved-v5"
      style={{ width: `var(--aprincar-brand-width, ${width}px)`, minWidth: 0, maxWidth: '100%' }}
    >
      <div className="aprincar-brand-static" style={{ width: '100%', minWidth: 0 }}>
        <img
          src={`${import.meta.env.BASE_URL}brand/${asset}`}
          width={width}
          height={Math.round(width * (195 / 745))}
          alt="Aprincar"
          className="aprincar-brand-logo"
          style={{ display: 'block', width: '100%', height: 'auto', objectFit: 'contain' }}
        />
      </div>
    </Group>
  );
}

export function AprincarMascot({
  size = 240,
  className,
}: {
  size?: number;
  className?: string;
  withPencil?: boolean;
}) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/mascot-approved-v5.webp`}
      width={size}
      height={Math.round(size * 1.78)}
      className={className}
      alt="Mascote Aprincar: menino sorrindo e acenando"
      data-aprincar-brand="approved-v5"
      style={{ objectFit: 'contain' }}
    />
  );
}

export function TrustBadge({ trust }: { trust: string }) {
  const label =
    trust === 'official'
      ? 'Oficial'
      : trust === 'curated'
        ? 'Curado'
        : trust === 'experimental'
          ? 'Experimental'
          : 'Comunidade';
  const color =
    trust === 'official'
      ? 'blue'
      : trust === 'curated'
        ? 'teal'
        : trust === 'experimental'
          ? 'orange'
          : 'gray';
  return (
    <Badge variant="light" radius="xl" color={color}>
      {label}
    </Badge>
  );
}

export function OfflineBadge({ ready }: { ready: boolean }) {
  return (
    <Badge leftSection={<CloudOff size={12} />} color={ready ? 'teal' : 'gray'} radius="xl" variant="light">
      {ready ? 'Offline pronto' : 'Precisa de internet'}
    </Badge>
  );
}

export function PrincipleCard({ title, text, icon }: { title: string; text: string; icon?: ReactNode }) {
  return (
    <div className="aprincar-principle-card">
      <div className="aprincar-principle-icon">{icon ?? <ShieldCheck size={20} />}</div>
      <Text fw={850}>{title}</Text>
      <Text c="dimmed" size="sm">
        {text}
      </Text>
    </div>
  );
}

export function TouchButton({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  leftSection,
  rightSection,
  disabled = false,
  className,
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'subtle' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  leftSection?: ReactNode;
  rightSection?: ReactNode;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const cls = [
    'touch-button',
    variant === 'primary' ? 'ap-primary' : variant === 'secondary' ? 'ap-secondary' : '',
    size === 'lg' ? 'touch-button-lg' : size === 'sm' ? 'touch-button-sm' : '',
    fullWidth ? 'touch-button-full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Button
      className={cls}
      onClick={onClick}
      disabled={disabled}
      fullWidth={fullWidth}
      leftSection={leftSection}
      rightSection={rightSection}
      aria-label={ariaLabel}
    >
      {children}
    </Button>
  );
}

export function TouchIconButton({
  icon,
  onClick,
  ariaLabel,
  size = 48,
  active = false,
}: {
  icon: ReactNode;
  onClick?: () => void;
  ariaLabel: string;
  size?: number;
  active?: boolean;
}) {
  return (
    <button
      className={`touch-icon-button ${active ? 'active' : ''}`}
      style={{ width: size, height: size }}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {icon}
    </button>
  );
}

export function ProgressState({
  state,
  showLabel = true,
}: {
  state: 'unknown' | 'exploring' | 'developing' | 'comfortable' | 'consolidated';
  showLabel?: boolean;
}) {
  const configs = {
    unknown: { emoji: '🌱', label: 'Não observado', color: 'gray' },
    exploring: { emoji: '🌱', label: 'Explorando', color: 'blue' },
    developing: { emoji: '🌿', label: 'Desenvolvendo', color: 'violet' },
    comfortable: { emoji: '🌳', label: 'Confortável', color: 'teal' },
    consolidated: { emoji: '✨', label: 'Consolidado', color: 'yellow' },
  };

  const current = configs[state] ?? configs.unknown;

  return (
    <Badge color={current.color} radius="xl" variant="light" className="progress-state-badge">
      <span style={{ marginRight: 4 }}>{current.emoji}</span>
      {showLabel && current.label}
    </Badge>
  );
}

export function WorldCard({
  id,
  title,
  icon,
  color,
  description,
  onClick,
  active = false,
}: {
  id: string;
  title: string;
  icon: string;
  color?: string;
  description?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <article
      className={`world-card ${active ? 'active' : ''}`}
      style={{ '--world-accent': color ?? APRINCAR_COLORS.blue } as CSSProperties}
      onClick={onClick}
      data-world-id={id}
    >
      <div className="world-card-icon">{icon}</div>
      <div className="world-card-content">
        <h3 className="world-card-title">{title}</h3>
        {description && <p className="world-card-desc">{description}</p>}
      </div>
    </article>
  );
}

export function MissionCard({
  id,
  title,
  prompt,
  category = 'Casa',
  completed = false,
  disabled = false,
  onComplete,
  onNext,
}: {
  id: string;
  title: string;
  prompt: string;
  category?: string;
  completed?: boolean;
  disabled?: boolean;
  onComplete?: () => void;
  onNext?: () => void;
}) {
  return (
    <article className={`mission-card ${completed ? 'completed' : ''}`} data-mission-id={id}>
      <div className="mission-card-badge">
        <Sparkles size={14} />
        <span>Missão fora da tela · {category}</span>
      </div>
      <h3 className="mission-card-title">{title}</h3>
      <p className="mission-card-prompt">{prompt}</p>
      <div className="mission-card-actions">
        <Button
          className={completed ? 'ap-secondary' : 'ap-primary'}
          leftSection={completed ? <Check size={16} /> : <Star size={16} />}
          onClick={onComplete}
          disabled={disabled}
          aria-pressed={completed}
        >
          {completed ? 'Missão concluída! ✨' : 'Fizemos! 🎉'}
        </Button>
        {onNext && (
          <Button variant="subtle" color="gray" onClick={onNext} leftSection={<RotateCcw size={14} />}>
            Outra missão
          </Button>
        )}
      </div>
    </article>
  );
}

export function GameShelf({
  title,
  subtitle,
  children,
  action,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="shelf-section">
      {(title || action) && (
        <div className="section-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action && <div className="section-more">{action}</div>}
        </div>
      )}
      <div className="game-shelf" style={{ marginTop: 14 }}>
        {children}
      </div>
    </section>
  );
}

export function Carousel({ children }: { children: ReactNode }) {
  return <div className="game-shelf">{children}</div>;
}

export function LoadingState({ message = 'Preparando a brincadeira…' }: { message?: string }) {
  return (
    <div className="aprincar-loading-state" role="status" aria-live="polite">
      <AprincarMascot size={160} className="loading-mascot" />
      <Text fw={850} fz="xl" mt="md">
        {message}
      </Text>
      <Text size="sm" c="dimmed">
        Carregando atividades locais…
      </Text>
    </div>
  );
}

export function EmptyState({
  title = 'Nada por aqui ainda',
  description = 'Explore as novidades para preencher este espaço.',
  action,
  icon,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon ?? <Sparkles size={36} color={APRINCAR_COLORS.purple} />}</div>
      <Text fw={850} fz="xl">
        {title}
      </Text>
      <Text mt={6} c="dimmed" size="md" style={{ maxWidth: 440, margin: '6px auto 0' }}>
        {description}
      </Text>
      {action && <div style={{ marginTop: 20 }}>{action}</div>}
    </div>
  );
}

export function OfflineState({
  message = 'Tudo bem. Você pode continuar brincando com o que já está neste dispositivo.',
}: {
  message?: string;
}) {
  return (
    <div className="offline-state-banner">
      <CloudOff size={20} />
      <span>{message}</span>
    </div>
  );
}

export function ErrorState({
  title = 'Quase lá!',
  message = 'Vamos tentar de outro jeito?',
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error-state-card">
      <div className="error-state-icon">💫</div>
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && (
        <Button className="ap-primary" onClick={onRetry} leftSection={<RotateCcw size={16} />}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

export function InstallPrompt({ onInstall, onDismiss }: { onInstall: () => void; onDismiss: () => void }) {
  return (
    <aside className="install-prompt-panel" aria-label="Instalar Aprincar">
      <BrandMark size={36} />
      <div>
        <strong>Instale o Aprincar no seu celular</strong>
        <span>Brinque offline e acesse rápido com toque direto.</span>
      </div>
      <Group gap="xs">
        <Button size="xs" className="ap-primary" onClick={onInstall}>
          Instalar
        </Button>
        <UnstyledButton onClick={onDismiss} aria-label="Fechar aviso" style={{ padding: 4 }}>
          <X size={16} />
        </UnstyledButton>
      </Group>
    </aside>
  );
}

export function UpdatePrompt({ onUpdate, onDismiss }: { onUpdate: () => void; onDismiss: () => void }) {
  return (
    <div className="update-prompt-banner" role="alert">
      <Sparkles size={18} />
      <span>Nova versão pronta! Atualize quando terminar sua brincadeira.</span>
      <Group gap="xs" ml="auto">
        <Button size="xs" variant="white" color="blue" onClick={onUpdate}>
          Atualizar agora
        </Button>
        <UnstyledButton onClick={onDismiss} aria-label="Lembrar mais tarde">
          <X size={16} />
        </UnstyledButton>
      </Group>
    </div>
  );
}

export function AvatarPicker({
  value,
  onChange,
  avatars = ['⭐', '🦊', '🦕', '🐼', '🐯', '🐸', '🐙', '🐝', '🦁', '🚀', '🎨', '🎵'],
}: {
  value: string;
  onChange: (avatar: string) => void;
  avatars?: string[];
}) {
  return (
    <div className="avatar-choice-grid">
      {avatars.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={value === item}
          className={`avatar-choice ${value === item ? 'selected' : ''}`}
          onClick={() => onChange(item)}
          aria-label={`Avatar ${item}`}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function AgePicker({
  value,
  onChange,
  options = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
}: {
  value: number;
  onChange: (age: number) => void;
  options?: number[];
}) {
  return (
    <div className="age-shortcuts" role="group" aria-label="Escolher a idade">
      {options.map((age) => (
        <button
          key={age}
          type="button"
          aria-pressed={value === age}
          aria-label={`${age} anos`}
          className={value === age ? 'selected' : ''}
          onClick={() => onChange(age)}
        >
          {age}
        </button>
      ))}
    </div>
  );
}

export function InterestPicker({
  selected,
  onToggle,
  interests = [
    { id: 'animals', icon: '🦕', label: 'Bichos' },
    { id: 'space', icon: '🪐', label: 'Espaço' },
    { id: 'drawing', icon: '🖍️', label: 'Desenhar' },
    { id: 'music', icon: '🎵', label: 'Música' },
    { id: 'stories', icon: '📚', label: 'Histórias' },
    { id: 'building', icon: '🧱', label: 'Construir' },
    { id: 'puzzles', icon: '🧩', label: 'Desafios' },
    { id: 'robots', icon: '🤖', label: 'Robôs' },
  ],
}: {
  selected: string[];
  onToggle: (id: string) => void;
  interests?: { id: string; icon: string; label: string }[];
}) {
  return (
    <div className="onboarding-choice-grid">
      {interests.map(({ id, icon, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={selected.includes(id)}
          className={`onboarding-choice ${selected.includes(id) ? 'selected' : ''}`}
          onClick={() => onToggle(id)}
        >
          <span>{icon}</span>
          <strong>{label}</strong>
        </button>
      ))}
    </div>
  );
}

export function SkillProgress({
  label,
  state,
  evidenceCount = 0,
  contextCount = 0,
  confidence = 0,
  confidenceAvailable = true,
  description,
  offScreenActivity,
  onClick,
}: {
  label: string;
  state: 'unknown' | 'exploring' | 'developing' | 'comfortable' | 'consolidated';
  evidenceCount?: number;
  contextCount?: number;
  confidence?: number;
  confidenceAvailable?: boolean;
  description?: string;
  offScreenActivity?: string;
  onClick?: () => void;
}) {
  return (
    <div className="skill-row">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        {onClick ? (
          <button type="button" className="skill-row-open" onClick={onClick}>
            {label}
          </button>
        ) : (
          <Text fw={850} fz="md">
            {label}
          </Text>
        )}
        <ProgressState state={state} />
      </div>
      {description && (
        <Text size="sm" c="dimmed" mt={4}>
          {description}
        </Text>
      )}
      {confidenceAvailable ? (
        <Progress
          aria-label={`Consistência em ${label}`}
          value={Math.round(confidence * 100)}
          color="violet"
          radius="xl"
          mt={8}
        />
      ) : (
        <Text size="xs" c="dimmed" mt={8}>
          Há registros sem detalhes suficientes para avaliação.
        </Text>
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 6,
          fontSize: 12,
          color: 'var(--ap-muted)',
        }}
      >
        <span>
          {evidenceCount} evidência{evidenceCount === 1 ? '' : 's'} · {contextCount} contexto
          {contextCount === 1 ? '' : 's'}
        </span>
      </div>
      {offScreenActivity && (
        <div className="skill-offscreen-tip" style={{ marginTop: 8 }}>
          <Sparkles size={14} color={APRINCAR_COLORS.sun} />
          <span>Sugestão fora da tela: {offScreenActivity}</span>
        </div>
      )}
    </div>
  );
}

export function SkillEvidenceList({
  evidences,
}: {
  evidences: Array<{
    id: string;
    gameTitle?: string;
    date: string;
    result: string;
    independent: boolean | null;
  }>;
}) {
  return (
    <div className="skill-evidence-list">
      {evidences.map((ev) => (
        <div key={ev.id} className="skill-evidence-item">
          <div>
            <strong>{ev.gameTitle ?? 'Atividade Aprincar'}</strong>
            <small>{ev.date}</small>
          </div>
          <Badge
            size="sm"
            color={ev.result === 'success' ? 'teal' : ev.result === 'failure' ? 'gray' : 'blue'}
            variant="light"
          >
            {ev.result === 'success'
              ? ev.independent === true
                ? 'Acertou sem ajuda'
                : ev.independent === false
                  ? 'Acertou com apoio'
                  : 'Acertou'
              : ev.result === 'failure'
                ? 'Tentativa incorreta'
                : 'Explorou'}
          </Badge>
        </div>
      ))}
    </div>
  );
}

export function OrientationHint({ orientation }: { orientation: 'portrait' | 'landscape' }) {
  return (
    <div className="orientation-hint-banner" role="status">
      <Info size={16} />
      <span>
        Para melhor experiência, gire o dispositivo para{' '}
        {orientation === 'landscape' ? 'horizontal (lado a lado)' : 'vertical'}.
      </span>
    </div>
  );
}

export function GameLoading({ title = 'Preparando a brincadeira…' }: { title?: string }) {
  return (
    <div className="game-runtime-loading" role="status">
      <AprincarMascot size={150} className="loading-mascot" />
      <Text fw={850} mt="md" fz="lg">
        {title}
      </Text>
    </div>
  );
}

export function GameError({
  message = 'Não foi possível carregar esta brincadeira.',
  retryLabel = 'Tentar novamente',
  busy = false,
  onRetry,
  onExit,
}: {
  message?: string;
  retryLabel?: string;
  busy?: boolean;
  onRetry?: () => void;
  onExit?: () => void;
}) {
  return (
    <div className="game-runtime-message" role="alert">
      <h3>💫 Quase lá!</h3>
      <p>{message}</p>
      <Group justify="center" mt="md">
        {onRetry && (
          <Button className="ap-primary" onClick={onRetry} loading={busy}>
            {retryLabel}
          </Button>
        )}
        {onExit && (
          <Button variant="subtle" color="gray" onClick={onExit}>
            Sair do jogo
          </Button>
        )}
      </Group>
    </div>
  );
}

export function GameExitDialog({
  opened,
  onConfirm,
  onCancel,
}: {
  opened: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [leaving, startLeaving] = useTransition();
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    // An exit request from the sandbox arrives through a MessagePort.
    // Capture the opener before the dialog autofocus runs. A passive
    // effect can already see the cancel button instead of the iframe.
    const active = document.activeElement;
    opener.current = opened && active instanceof HTMLElement ? active : null;
  }, [opened]);
  const cancel = () => {
    if (leaving) return;
    const target = opener.current;
    onCancel();
    if (target?.isConnected) target.focus({ preventScroll: true });
  };
  const confirm = (button: HTMLButtonElement) => {
    if (leaving) return;
    startLeaving(async () => {
      // Publish the locked, live status before tearing down the iframe and
      // mounting the next route. A navigation in the click handler replaces
      // the dialog before a single status frame can reach the child.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => window.setTimeout(resolve, 0));
      });
      if (button.isConnected) await onConfirm();
    });
  };
  return (
    <Modal
      opened={opened}
      onClose={cancel}
      returnFocus={false}
      closeOnEscape={!leaving}
      centered
      title="Quer sair do jogo agora?"
      withCloseButton={false}
      closeOnClickOutside={false}
      radius="xl"
      overlayProps={{ backgroundOpacity: 0.72 }}
      transitionProps={{ duration: 0 }}
    >
      <Text role="status" style={{ display: 'grid' }}>
        <span style={{ gridArea: '1 / 1', visibility: leaving ? 'hidden' : undefined }}>
          Você pode voltar a brincar quando quiser.
        </span>
        {leaving && <span style={{ gridArea: '1 / 1' }}>Saindo do jogo…</span>}
      </Text>
      <Group justify="flex-end" mt="lg">
        <Button mih={44} variant="subtle" color="gray" onClick={cancel} disabled={leaving} data-autofocus>
          Continuar jogando
        </Button>
        <Button
          mih={44}
          className="ap-primary"
          aria-disabled={leaving}
          onClick={(event) => confirm(event.currentTarget)}
        >
          Sair e voltar
        </Button>
      </Group>
    </Modal>
  );
}
