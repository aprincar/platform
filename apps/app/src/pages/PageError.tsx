import { Button } from '@mantine/core';
import { EmptyState } from '@aprincar/ui';

export function PageError() {
  return (
    <div className="aprincar-page">
      <h1 className="sr-only">Algo não funcionou</h1>
      <EmptyState
        title="Esta página não abriu direito"
        description="O que já foi guardado continua neste aparelho. Tente abrir de novo."
        action={
          <Button className="approved-primary-cta" onClick={() => window.location.reload()}>
            Abrir de novo
          </Button>
        }
      />
    </div>
  );
}
