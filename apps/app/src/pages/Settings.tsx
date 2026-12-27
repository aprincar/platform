import { Button, Group, PasswordInput, Select, Text } from '@mantine/core';
import { useState } from 'react';
import { Contrast, Download, LockKeyhole, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import { useAppStore } from '../app-store';
import { normalizeThemePreference } from '../theme';
import { LocalDataControls } from '../components/LocalDataControls';
import { setParentPin, validParentPin } from '../parent-pin';
import { useParentAuthorization } from '../parent-auth-context';

const themeCards = [
  { value: 'light', label: 'Claro', Icon: Sun },
  { value: 'dark', label: 'Escuro', Icon: Moon },
  { value: 'system', label: 'Automático', Icon: Smartphone },
  { value: 'contrast', label: 'Alto contraste', Icon: Contrast },
] as const;

export function Settings() {
  const authorization = useParentAuthorization();
  const { themePreference, setThemePreference } = useAppStore();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [pinError, setPinError] = useState('');

  return (
    <div className="aprincar-page approved-settings-page">
      <section className="approved-catalog-header">
        <span className="approved-kicker">Preferências</span>
        <h1>Configurações</h1>
        <p>Personalize o Aprincar sem alterar a experiência pedagógica.</p>
      </section>

      <section className="approved-settings-card">
        <div className="approved-settings-title">
          <Sun size={22} />
          <div>
            <strong>Tema da interface</strong>
            <span>Claro é o padrão visual aprovado.</span>
          </div>
        </div>
        <div className="approved-theme-grid">
          {themeCards.map(({ value, label, Icon }) => (
            <button
              key={value}
              aria-pressed={themePreference === value}
              className={themePreference === value ? 'active' : ''}
              onClick={() => void setThemePreference(value)}
            >
              <Icon size={24} />
              <strong>{label}</strong>
            </button>
          ))}
        </div>
        <Select
          className="sr-only"
          aria-label="Tema visual"
          value={themePreference}
          onChange={(value) => void setThemePreference(normalizeThemePreference(value))}
          data={[
            { value: 'system', label: 'Automático (seguir o aparelho)' },
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Escuro' },
            { value: 'contrast', label: 'Alto contraste' },
          ]}
        />
      </section>

      <section className="approved-settings-grid">
        <div className="approved-settings-card">
          <div className="approved-settings-title">
            <ShieldCheck size={22} />
            <div>
              <strong>Conteúdo da comunidade</strong>
              <span>Jogos da comunidade estão indisponíveis enquanto aguardam curadoria.</span>
            </div>
          </div>
        </div>

        <div className="approved-settings-card">
          <div className="approved-settings-title">
            <LockKeyhole size={22} />
            <div>
              <strong>PIN do responsável</strong>
              <span>Ajuda a evitar acesso acidental aos controles neste aparelho.</span>
            </div>
          </div>
          <PasswordInput
            rightSectionWidth={48}
            visibilityToggleButtonProps={{ 'aria-label': 'Mostrar ou ocultar PIN' }}
            styles={{ visibilityToggle: { width: 44, height: 44 } }}
            placeholder="Definir PIN"
            value={pin}
            onChange={(e) => setPin(e.currentTarget.value)}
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
                if (!validParentPin(pin)) {
                  setPinError('Use de 4 a 8 dígitos.');
                  return;
                }
                if (pin !== confirmPin) {
                  setPinError('Os PINs não coincidem.');
                  return;
                }
                try {
                  await setParentPin(pin, false, authorization);
                  setPinError('');
                  setPin('');
                  setConfirmPin('');
                  setPinSaved(true);
                  setTimeout(() => setPinSaved(false), 1800);
                } catch {
                  setPinError('Não foi possível salvar o PIN.');
                }
              }}
            >
              {pinSaved ? 'Salvo!' : 'Salvar PIN'}
            </Button>
          </Group>
        </div>

        <div className="approved-settings-card">
          <div className="approved-settings-title">
            <Download size={22} />
            <div>
              <strong>Backup local</strong>
              <span>Exporte perfis, evidências e progresso.</span>
            </div>
          </div>
          <LocalDataControls />
        </div>
      </section>
    </div>
  );
}
