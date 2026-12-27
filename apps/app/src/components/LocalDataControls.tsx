import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core';
import {
  deleteAllChildProfiles,
  deleteChildProfile,
  exportLocalProfileData,
  ProfileListChangedError,
  type ChildProfile,
} from '@aprincar/storage';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppStore } from '../app-store';
import { useParentAuthorization } from '../parent-auth-context';
import './local-data-controls.css';

type RemovalTarget = { kind: 'one'; profile: ChildProfile } | { kind: 'all'; profiles: ChildProfile[] };

export function LocalDataControls() {
  const { profiles, refresh } = useAppStore();
  const authorization = useParentAuthorization();
  const [target, setTarget] = useState<RemovalTarget | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const all = target?.kind === 'all';
  const required = all ? 'EXCLUIR' : target?.profile.name;
  const confirmed = !!required && confirmation === required;

  function openConfirmation(next: RemovalTarget) {
    setConfirmation('');
    setError('');
    setTarget(next);
  }

  const exportData = async () => {
    if (!authorization || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await exportLocalProfileData(authorization);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `aprincar-dados-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Não foi possível exportar os dados. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!authorization || !target || !confirmed || busy) return;
    setBusy(true);
    setError('');
    try {
      if (target.kind === 'all') await deleteAllChildProfiles(target.profiles, authorization);
      else await deleteChildProfile(target.profile.id, authorization);
      await refresh();
    } catch (cause) {
      if (cause instanceof ProfileListChangedError) {
        setError('A lista de perfis mudou. Confira os nomes antes de confirmar de novo.');
        await refresh().catch(() => setError('Recarregue a página para conferir a lista de perfis.'));
      } else {
        setError('Não foi possível concluir a operação. Confira os perfis antes de tentar novamente.');
      }
    } finally {
      setTarget(null);
      setConfirmation('');
      setBusy(false);
    }
  };

  return (
    <Stack gap="md" className="local-data-controls">
      <Text size="sm">
        O arquivo JSON inclui os dados de todos os perfis deste navegador e não é criptografado. Guarde-o em
        local protegido. O Aprincar não restaura esse arquivo automaticamente.
      </Text>
      <Button
        className="profile-export"
        leftSection={<Download size={16} />}
        disabled={!authorization || busy}
        onClick={() => void exportData()}
      >
        Exportar backup
      </Button>
      <Text fw={700}>Excluir perfil e seus dados</Text>
      {profiles.map((profile) => (
        <Group key={profile.id} justify="space-between" wrap="nowrap">
          <Text className="profile-name">{profile.name}</Text>
          <Button
            className="profile-remove"
            variant="subtle"
            leftSection={<Trash2 size={16} />}
            aria-label={`Excluir perfil ${profile.name}`}
            disabled={!authorization || busy}
            onClick={() => openConfirmation({ kind: 'one', profile })}
          >
            Excluir
          </Button>
        </Group>
      ))}
      <Button
        className="profile-remove profile-remove-all"
        variant="subtle"
        leftSection={<Trash2 size={16} />}
        disabled={!authorization || busy || !profiles.length}
        onClick={() => openConfirmation({ kind: 'all', profiles })}
      >
        Excluir todos os perfis
      </Button>
      {error && <Text role="alert">{error}</Text>}
      <Modal
        opened={target !== null}
        onClose={() => {
          if (!busy) setTarget(null);
        }}
        title={all ? 'Excluir todos os perfis' : 'Excluir perfil definitivamente'}
        classNames={{ content: 'profile-removal' }}
        closeButtonProps={{ 'aria-label': 'Fechar confirmação', disabled: busy }}
        centered
      >
        <Stack>
          <Text size="sm">
            {all ? (
              <>
                Você vai apagar os perfis de <strong>{target.profiles.map((p) => p.name).join(', ')}</strong>{' '}
                e todo o histórico, incluindo desenhos, missões e progresso. O PIN e os jogos baixados ficam
                neste navegador.
              </>
            ) : (
              <>
                Você vai apagar o perfil de <strong>{target?.profile.name}</strong>, incluindo desenhos,
                missões e progresso. Os outros perfis serão preservados.
              </>
            )}
          </Text>
          <Text size="sm">Não é possível desfazer. Cópias exportadas continuarão salvas.</Text>
          <TextInput
            label={all ? 'Digite EXCLUIR para confirmar' : 'Digite o nome do perfil para confirmar'}
            value={confirmation}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            onChange={(event) => setConfirmation(event.currentTarget.value)}
          />
          <Group justify="flex-end" gap="sm">
            <Button
              className="profile-cancel"
              variant="subtle"
              disabled={busy}
              onClick={() => setTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              className="profile-confirm"
              loading={busy}
              disabled={!confirmed || busy}
              onClick={() => void remove()}
            >
              Excluir definitivamente
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
