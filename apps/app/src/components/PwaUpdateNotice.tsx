import { Button } from '@mantine/core';
import { applyPwaUpdate, usePwaUpdate } from '../pwa-update';

export function PwaUpdateNotice() {
  const state = usePwaUpdate();
  if (state === 'idle') return null;
  return (
    <section className="pwa-update-notice" aria-label="Atualização do Aprincar">
      <div role="status">
        <strong>Nova versão pronta</strong>
        <span>
          Atualize quando quiser. Seus perfis serão mantidos. Jogos baixados são atualizados quando online.
        </span>
      </div>
      <Button onClick={applyPwaUpdate} loading={state === 'applying'} size="md">
        Atualizar agora
      </Button>
    </section>
  );
}
