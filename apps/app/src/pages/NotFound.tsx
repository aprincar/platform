import { Button } from '@mantine/core';
import { Link } from '@tanstack/react-router';
import { EmptyState } from '@aprincar/ui';

export function NotFound() {
  return (
    <div className="aprincar-page">
      <h1 className="sr-only">Página não encontrada</h1>
      <EmptyState
        title="Não encontramos esta página"
        description="O endereço pode ter mudado. Volte ao início para continuar."
        action={
          <Button component={Link} to="/" className="approved-primary-cta">
            Voltar ao início
          </Button>
        }
      />
    </div>
  );
}
