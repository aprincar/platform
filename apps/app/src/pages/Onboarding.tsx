import { Button, NumberInput, PasswordInput, Text, TextInput } from '@mantine/core';
import { ArrowLeft, ArrowRight, Check, Palette, Puzzle, Sparkles, Type, WholeWord } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AprincarMascot, Brand, AvatarPicker, AgePicker, InterestPicker } from '@aprincar/ui';
import { hasValidChildAge } from '@aprincar/learning-engine';
import { useAppStore } from '../app-store';
import { AgeNotice } from '../components/CatalogNotices';
import { hasParentPin, setParentPin, validParentPin } from '../parent-pin';

export const ONBOARDING_STEPS = ['Perfil', 'Idade', 'Habilidades', 'Interesses', 'Tempo'] as const;
const focusOptions = [
  ['letters', Type, 'Letras e Sons'],
  ['math', WholeWord, 'Contagem e Números'],
  ['logic', Puzzle, 'Lógica e Padrões'],
  ['motor', Sparkles, 'Coordenação e Traçado'],
  ['creative', Palette, 'Criatividade e Cores'],
] as const;
const timeOptions = [15, 30, 45, 60] as const;
const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

export function Onboarding() {
  const store = useAppStore();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLElement>(null);
  const previousStep = useRef(step);
  const [name, setName] = useState('');
  const [age, setAge] = useState<number | string>(5);
  const [avatar, setAvatar] = useState('⭐');
  const [focusSkills, setFocusSkills] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>(['animals']);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [requiresPin, setRequiresPin] = useState<boolean | null>(null);
  const [parentPin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  useEffect(() => {
    void hasParentPin()
      .then((has) => setRequiresPin(!has))
      .catch(() => setSaveError('Não foi possível verificar o PIN.'));
  }, []);
  const canContinue = useMemo(
    () => (step === 0 ? name.trim().length > 0 : step === 1 ? hasValidChildAge(Number(age)) : true),
    [step, name, age],
  );

  useLayoutEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    formRef.current?.querySelector('h1')?.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 767px)').matches) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [step]);

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError('');
    try {
      if (requiresPin === null) throw new Error('PIN indisponível.');
      if (requiresPin) {
        if (!validParentPin(parentPin) || parentPin !== confirmPin) {
          setSaveError('Informe e confirme um PIN de 4 a 8 dígitos.');
          return;
        }
        await setParentPin(parentPin, true);
        setRequiresPin(false);
        setPin('');
        setConfirmPin('');
      }
      await store.createProfile({
        name: name.trim() || 'Criança Aprincar',
        age: Number(age),
        avatar,
        focusSkills,
        interests,
        dailyGoalMinutes,
      });
      await navigate({ to: '/' });
    } catch {
      setSaveError('Não foi possível salvar o perfil. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="onboarding-shell approved-onboarding-shell">
      <div className="onboarding-card approved-onboarding-card">
        <aside className="onboarding-visual approved-onboarding-visual">
          <Brand compact />
          <AprincarMascot size={310} className="onboarding-mascot" />
          <div className="onboarding-visual-copy">
            <strong>Descobrir é uma grande aventura!</strong>
            <span>Um espaço para brincar e aprender.</span>
          </div>
        </aside>
        <main ref={formRef} className="onboarding-form" data-step={step}>
          <div className="onboarding-mobile-brand">
            <div className="approved-onboarding-logo" aria-label="Marca Aprincar">
              <Brand compact />
            </div>
            <div className="approved-onboarding-mobile-hero">
              <div className="approved-onboarding-mobile-copy">
                <strong>Descobrir é uma grande aventura!</strong>
                <span>Jogos educativos para aprender brincando.</span>
              </div>
              <AprincarMascot size={150} className="approved-onboarding-mobile-mascot" />
            </div>
          </div>
          <div className="onboarding-progress">
            {ONBOARDING_STEPS.map((label, index) => (
              <div
                key={label}
                className={`onboarding-progress-item ${index <= step ? 'active' : ''}`}
                aria-current={index === step ? 'step' : undefined}
              >
                <span className="onboarding-step">{index < step ? <Check size={12} /> : index + 1}</span>
                <small>{label}</small>
              </div>
            ))}
          </div>

          {step === 0 && (
            <section className="onboarding-step-panel">
              <span className="approved-kicker">Boas-vindas</span>
              <h1 tabIndex={-1}>Vamos criar seu espaço</h1>
              <p>Conte só o necessário para o Aprincar sugerir experiências adequadas.</p>
              <TextInput
                label="Nome ou apelido"
                value={name}
                onChange={(e) => setName(e.currentTarget.value)}
                size="lg"
                radius="lg"
                autoFocus
              />
              <Text fw={700} mt="lg" mb={8}>
                Escolha um avatar
              </Text>
              <AvatarPicker value={avatar} onChange={setAvatar} />
              <Text size="sm" mt="lg">
                Já tem uma cópia dos dados? Crie este perfil e depois abra Configurações para restaurar.
              </Text>
            </section>
          )}
          {step === 1 && (
            <section className="onboarding-step-panel">
              <span className="approved-kicker">Idade</span>
              <h1 tabIndex={-1}>Quantos anos?</h1>
              <p>A idade ajuda a sugerir jogos confortáveis.</p>
              <NumberInput
                label="Idade aproximada"
                min={2}
                max={14}
                hideControls
                clampBehavior="none"
                inputMode="numeric"
                value={age}
                onChange={setAge}
                error={
                  age !== '' && !hasValidChildAge(Number(age))
                    ? 'O Aprincar atende crianças de 2 a 14 anos.'
                    : undefined
                }
                size="lg"
                radius="lg"
              />
              <AgePicker value={Number(age)} onChange={setAge} />
              <AgeNotice profile={{ age: Number(age) }} />
            </section>
          )}
          {step === 2 && (
            <section className="onboarding-step-panel">
              <span className="approved-kicker">Habilidades</span>
              <h1 tabIndex={-1}>O que gosta de explorar?</h1>
              <p>Isso não é uma prova. Escolha quantas opções quiser.</p>
              <div className="onboarding-choice-grid">
                {focusOptions.map(([id, Icon, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={focusSkills.includes(id)}
                    className={`onboarding-choice ${focusSkills.includes(id) ? 'selected' : ''}`}
                    onClick={() => setFocusSkills(toggle(focusSkills, id))}
                  >
                    <Icon size={26} />
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
            </section>
          )}
          {step === 3 && (
            <section className="onboarding-step-panel">
              <span className="approved-kicker">Interesses</span>
              <h1 tabIndex={-1}>O que desperta curiosidade?</h1>
              <p>Os temas ajudam a variar as recomendações.</p>
              <InterestPicker selected={interests} onToggle={(id) => setInterests(toggle(interests, id))} />
            </section>
          )}
          {step === 4 && (
            <section className="onboarding-step-panel">
              <span className="approved-kicker">Tempo</span>
              <h1 tabIndex={-1}>Tempo para brincar</h1>
              <p>Ao completar esse tempo, os jogos param até amanhã. O responsável pode mudar depois.</p>
              <div className="time-choice-grid">
                {timeOptions.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={dailyGoalMinutes === minutes}
                    className={`time-choice ${dailyGoalMinutes === minutes ? 'selected' : ''}`}
                    onClick={() => setDailyGoalMinutes(minutes)}
                  >
                    <strong>{minutes} min</strong>
                    <span>por dia</span>
                  </button>
                ))}
              </div>
              {requiresPin && (
                <>
                  <PasswordInput
                    rightSectionWidth={48}
                    visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
                    styles={{ visibilityToggle: { width: 44, height: 44 } }}
                    size="lg"
                    label="PIN do responsável"
                    description="Crie um PIN de 4 a 8 dígitos para proteger os controles neste aparelho. Anote: ele não pode ser recuperado."
                    value={parentPin}
                    onChange={(e) => setPin(e.currentTarget.value)}
                    autoComplete="off"
                    mt="lg"
                  />
                  <PasswordInput
                    rightSectionWidth={48}
                    visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
                    styles={{ visibilityToggle: { width: 44, height: 44 } }}
                    size="lg"
                    label="Confirme o PIN"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.currentTarget.value)}
                    autoComplete="off"
                    mt="sm"
                  />
                </>
              )}
            </section>
          )}

          {saveError && (
            <Text role="alert" c="var(--ap-error)">
              {saveError}
            </Text>
          )}
          <div className="onboarding-actions">
            <Button
              variant="subtle"
              color="gray"
              disabled={step === 0}
              onClick={() => setStep((v) => Math.max(0, v - 1))}
              leftSection={<ArrowLeft size={17} />}
            >
              Voltar
            </Button>
            {step < ONBOARDING_STEPS.length - 1 ? (
              <Button
                className="approved-primary-cta"
                disabled={!canContinue}
                onClick={() => setStep((v) => v + 1)}
                rightSection={<ArrowRight size={17} />}
              >
                Continuar
              </Button>
            ) : (
              <Button
                className="approved-primary-cta"
                onClick={finish}
                loading={saving}
                rightSection={<Sparkles size={17} />}
              >
                Criar meu espaço
              </Button>
            )}
          </div>
          <Text size="xs" c="dimmed" ta="center" mt="lg">
            Perfis e progresso ficam neste dispositivo.
          </Text>
        </main>
      </div>
    </div>
  );
}
