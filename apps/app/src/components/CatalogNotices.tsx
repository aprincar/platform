import { Button, Text } from '@mantine/core';
import { hasValidChildAge, isAgeEligible } from '@aprincar/learning-engine';
import { Link } from '@tanstack/react-router';
import { useAppStore } from '../app-store';

/** The list of games could not be read. That is not the same as an age without games. */
export function CatalogUnavailable() {
  return (
    <div role="alert">
      <p>Não foi possível carregar os jogos. Verifique a internet e tente de novo.</p>
      <Button className="ap-primary" onClick={() => window.location.reload()}>
        Tentar novamente
      </Button>
    </div>
  );
}

/** Nothing in the catalog suits this profile, or its age is still missing. */
export function NoGamesForAge() {
  const { profile } = useAppStore();
  return hasValidChildAge(profile?.age) ? (
    <p>
      Os jogos para esta idade estão em preparação.{' '}
      <Link to="/missions">Explore as missões fora da tela</Link>.
    </p>
  ) : (
    <p>
      Falta informar a idade deste perfil. <Link to="/parent">Peça ajuda a um responsável</Link>.
    </p>
  );
}

/** Tells the adult, before the profile exists, what the app has for this age. */
export function AgeNotice({ age }: { age: number }) {
  const { registry } = useAppStore();
  if (!hasValidChildAge(age) || !registry.length || registry.some((entry) => isAgeEligible(entry, age)))
    return null;
  return (
    <Text role="status" size="sm" mt="sm">
      {age < 4
        ? 'Aos 2 e 3 anos, o Aprincar traz brincadeiras fora da tela, guiadas por um adulto. Os jogos começam aos 4.'
        : 'Os jogos para esta idade ainda estão em preparação. Por enquanto, há missões fora da tela.'}
    </Text>
  );
}
