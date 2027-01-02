import { Button, PasswordInput, Text } from '@mantine/core';
import { liveQuery } from '@aprincar/storage';
import { filePicker, ParentAuthContext } from '../parent-auth-context';
import { useEffect, useState, type ReactNode } from 'react';
import {
  hasParentPin,
  parentPinFingerprint,
  setParentPin,
  validParentPin,
  verifyParentPin,
} from '../parent-pin';

const UNLOCK_MS = 5 * 60_000;

// A local barrier against accidental access, not device-level authentication.
export function ParentGate({
  children,
  initialSetup = false,
}: {
  children: ReactNode;
  initialSetup?: boolean;
}) {
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [answer, setAnswer] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void hasParentPin()
      .then((value) => {
        if (active) setHasPin(value);
      })
      .catch(() => {
        if (active) setError('Não foi possível verificar o acesso. Tente recarregar a página.');
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!unlocked) return;
    // Timers stop while a phone sleeps, so the wall clock is checked on return.
    const until = Date.now() + UNLOCK_MS;
    const timer = window.setTimeout(() => setUnlocked(false), UNLOCK_MS);
    const subscription = liveQuery(parentPinFingerprint).subscribe({
      next: (value) => {
        if (value !== fingerprint) {
          setNotice('O PIN foi alterado. Entre novamente para continuar.');
          setUnlocked(false);
        }
      },
      error: () => setUnlocked(false),
    });
    const lock = () => {
      if (document.visibilityState === 'visible') filePicker.open = false;
      if (Date.now() >= until || (document.visibilityState !== 'visible' && !filePicker.open))
        setUnlocked(false);
    };
    document.addEventListener('visibilitychange', lock);
    return () => {
      subscription.unsubscribe();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', lock);
    };
  }, [unlocked, fingerprint]);

  // First use sets a PIN during onboarding. If the last profile was erased,
  // the existing device PIN must still protect creation of a replacement.
  if (initialSetup && hasPin === false) return children;
  if (unlocked)
    return <ParentAuthContext.Provider value={fingerprint}>{children}</ParentAuthContext.Provider>;
  if (hasPin === null) return <Text role="status">{error || 'Verificando acesso do responsável…'}</Text>;

  async function unlock() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!hasPin) {
        if (!validParentPin(answer)) {
          setError('Use de 4 a 8 dígitos.');
          return;
        }
        if (answer !== confirmation) {
          setError('Os PINs não coincidem.');
          return;
        }
        const createdFingerprint = await setParentPin(answer, true);
        setFingerprint(createdFingerprint);
        setHasPin(true);
        setUnlocked(true);
      } else {
        const result = await verifyParentPin(answer);
        if (result === 'locked') setError('Muitas tentativas. Aguarde um minuto e tente novamente.');
        else if (result === 'invalid') setError('PIN incorreto. Tente novamente.');
        else if (result === 'unavailable')
          setError('Não foi possível verificar o PIN. Recarregue e tente novamente.');
        else {
          setFingerprint(result.fingerprint);
          setUnlocked(true);
        }
      }
    } catch {
      setError('Não foi possível verificar o acesso. Tente novamente.');
    } finally {
      setAnswer('');
      setConfirmation('');
      setBusy(false);
    }
  }

  return (
    <div className="aprincar-page approved-parent-page" style={{ alignItems: 'center', paddingTop: 40 }}>
      <form
        className="parent-card approved-parent-card"
        style={{ maxWidth: 440, width: '100%' }}
        onSubmit={(event) => {
          event.preventDefault();
          void unlock();
        }}
      >
        <h2>{hasPin ? 'Acesso do responsável' : 'Crie o PIN do responsável'}</h2>
        <Text size="sm" c="dimmed" mb="md">
          {hasPin
            ? 'Digite o PIN para acessar os controles.'
            : 'Crie um PIN de 4 a 8 dígitos para proteger os controles neste aparelho. Anote: ele não pode ser recuperado.'}
        </Text>
        {notice && (
          <Text role="status" mb="sm">
            {notice}
          </Text>
        )}
        <PasswordInput
          rightSectionWidth={48}
          visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
          styles={{ visibilityToggle: { width: 44, height: 44 } }}
          size="lg"
          label="PIN do responsável"
          value={answer}
          onChange={(event) => setAnswer(event.currentTarget.value)}
          error={error}
          autoFocus
          autoComplete="off"
        />
        {!hasPin && (
          <PasswordInput
            rightSectionWidth={48}
            visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
            styles={{ visibilityToggle: { width: 44, height: 44 } }}
            size="lg"
            label="Confirme o PIN"
            value={confirmation}
            onChange={(event) => setConfirmation(event.currentTarget.value)}
            autoComplete="off"
            mt="sm"
          />
        )}
        <Button type="submit" className="ap-primary" fullWidth mt="md" loading={busy}>
          {hasPin ? 'Entrar' : 'Criar PIN'}
        </Button>
        {hasPin && (
          <details className="pin-help">
            <summary>Esqueci o PIN</summary>
            <p>
              O PIN fica só neste aparelho e não pode ser recuperado. Para recomeçar, apague os dados deste
              site nas configurações do navegador. Isso também apaga os perfis, o progresso e os jogos
              baixados. Depois, se você tiver uma cópia dos dados, poderá restaurá-la em Configurações.
            </p>
          </details>
        )}
      </form>
    </div>
  );
}
