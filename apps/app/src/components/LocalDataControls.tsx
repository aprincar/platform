import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core';
import { deleteChildProfile, exportLocalProfileData, type ChildProfile } from '@aprincar/storage';
import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAppStore } from '../app-store';

export function LocalDataControls() {
  const { profiles, refresh } = useAppStore();
  const [target, setTarget] = useState<ChildProfile | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const exportData = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await exportLocalProfileData();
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
    if (!target || confirmation !== target.name || busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteChildProfile(target.id);
      setTarget(null);
      setConfirmation('');
      await refresh();
    } catch {
      setError('Não foi possível concluir a operação. Confira os perfis antes de tentar novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Os dados ficam neste navegador. O arquivo exportado não é criptografado e contém dados infantis.
        Guarde-o em local protegido. A exportação não importa dados de volta automaticamente.
      </Text>
      <Button
        variant="light"
        leftSection={<Download size={16} />}
        loading={busy}
        onClick={() => void exportData()}
      >
        Exportar backup
      </Button>
      <Text fw={700}>Excluir perfil e seus dados</Text>
      {profiles.map((profile) => (
        <Group key={profile.id} justify="space-between">
          <Text>{profile.name}</Text>
          <Button
            variant="subtle"
            color="red"
            leftSection={<Trash2 size={16} />}
            aria-label={`Excluir perfil ${profile.name}`}
            disabled={busy}
            onClick={() => {
              setConfirmation('');
              setTarget(profile);
              setError('');
            }}
          >
            Excluir
          </Button>
        </Group>
      ))}
      {error && (
        <Text role="alert" c="red">
          {error}
        </Text>
      )}
      <Modal
        opened={target !== null}
        onClose={() => {
          if (!busy) setTarget(null);
        }}
        title="Excluir perfil definitivamente"
        centered
      >
        <Stack>
          <Text size="sm">
            O progresso, as brincadeiras salvas e as missões deste perfil serão excluídos deste navegador. Os
            outros perfis serão preservados. Exporte os dados antes se precisar.
          </Text>
          <TextInput
            label="Digite o nome do perfil para confirmar"
            value={confirmation}
            onChange={(event) => setConfirmation(event.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button variant="subtle" disabled={busy} onClick={() => setTarget(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              loading={busy}
              disabled={!target || confirmation !== target.name}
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
