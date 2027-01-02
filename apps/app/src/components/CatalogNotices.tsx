import { Button, Text } from '@mantine/core';
import { hasValidChildAge, isEligibleForProfile } from '@aprincar/learning-engine';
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

export const noGamesText = (age: number) =>
  age < 4
    ? 'Os jogos começam aos 4 anos. Até lá, um adulto pode escolher brincadeiras fora da tela.'
    : 'Os jogos para esta idade estão em preparação.';

/** Nothing in the catalog suits this profile, or its age is still missing. */
export function NoGamesForAge() {
  const { profile } = useAppStore();
  return hasValidChildAge(profile?.age) ? (
    <p>
      {noGamesText(profile.age)} <Link to="/missions">Explore as missões fora da tela</Link>.
    </p>
  ) : (
    <p>
      Falta informar a idade deste perfil. <Link to="/parent">Peça ajuda a um responsável</Link>.
    </p>
  );
}

/** Says what the app has for this age, before the profile exists and above a short list of games. */
export function AgeNotice({ profile }: { profile: { age?: number; cursiveReadyAge?: number } }) {
  const { age } = profile;
  const { registry } = useAppStore();
  const count = registry.filter((entry) => isEligibleForProfile(entry, profile)).length;
  if (!hasValidChildAge(age) || !registry.length || count > 3) return null;
  return (
    <Text role="status" size="sm" mt="sm">
      {age < 4
        ? 'Aos 2 e 3 anos, o Aprincar traz brincadeiras fora da tela, guiadas por um adulto. Os jogos começam aos 4.'
        : count
          ? `Por enquanto há ${count === 1 ? '1 jogo' : `${count} jogos`} para esta idade. Outras atividades estão em preparação.`
          : 'As atividades para esta idade ainda estão em preparação. Por enquanto, há só missões fora da tela feitas para crianças menores.'}
    </Text>
  );
}
