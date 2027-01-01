import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { isEligibleForProfile } from '@aprincar/learning-engine';
import { useAppStore } from '../app-store';
import { CatalogUnavailable } from '../components/CatalogNotices';
import { GAME_FAMILIES, gamesInFamily } from '../game-families';

export function Worlds() {
  const { registry, profile } = useAppStore();
  const fitting = registry.filter((entry) => isEligibleForProfile(entry, profile));
  const families = GAME_FAMILIES.filter((family) => gamesInFamily(family.id, fitting).length);
  return (
    <div className="aprincar-page approved-worlds-page">
      <section className="approved-catalog-header">
        <div>
          <span className="approved-kicker">Aprenda por caminhos</span>
          <h1>Mundos de aprendizagem</h1>
          <p>Cada mundo reúne jogos parecidos. Escolha um e comece por onde quiser.</p>
        </div>
      </section>
      {!registry.length && <CatalogUnavailable />}
      {registry.length > 0 && !families.length && (
        <p>
          Os jogos para esta idade estão em preparação.{' '}
          <Link to="/missions">Explore as missões fora da tela</Link>.
        </p>
      )}
      <section className="approved-world-grid">
        {families.map((family) => (
          <Link
            key={family.id}
            to="/world/$worldId"
            params={{ worldId: family.id }}
            className={`approved-world-card category-${family.id}`}
          >
            <div className="approved-world-icon">{family.icon}</div>
            <div>
              <strong>{family.title}</strong>
              <p>{family.summary}</p>
            </div>
            <ArrowRight size={20} />
          </Link>
        ))}
      </section>
    </div>
  );
}
