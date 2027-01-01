import { Button } from '@mantine/core';
import { Check } from 'lucide-react';
import type { GuidedCollection } from '../guided-play';

const helpLabels = ['Para começar', 'Deixe experimentar', 'Mudem o contexto'];

export function GuidedPlay({
  collection,
  played,
  disabled,
  onToggle,
}: {
  collection: GuidedCollection;
  played: (id: string) => boolean;
  disabled: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <section className="approved-section guided-play" aria-labelledby="guided-play-title">
      <span className="approved-kicker">Para o adulto ler</span>
      <h2 id="guided-play-title">{collection.title}</h2>
      <p>Abra um cartão, deixe a tela de lado e brinque do jeito que funcionar para vocês.</p>
      <p className="guided-care">{collection.care}</p>
      <div className="guided-cards">
        {collection.activities.map((activity) => (
          <details key={activity.id} data-activity-id={activity.id}>
            <summary>
              <span>{activity.title}</span>
              {played(activity.id) && (
                <small>
                  <Check size={14} aria-hidden="true" /> Já brincaram
                </small>
              )}
            </summary>
            {activity.ideas.map((idea, index) => (
              <div key={idea.text} className="guided-idea">
                {activity.ideas.length > 1 && <h3>Ideia {index + 1}</h3>}
                <p>{idea.text}</p>
                {idea.help && (
                  <p>
                    <strong>Mostre como:</strong> {idea.help}
                  </p>
                )}
                <p>
                  <strong>{activity.help.length ? 'O que pode acontecer:' : 'Repare, sem avaliar:'}</strong>{' '}
                  {idea.observe}
                </p>
              </div>
            ))}
            {activity.help.length > 0 && (
              <>
                <h3>Se quiserem uma ajuda</h3>
                <ul>
                  {activity.help.map((text, index) => (
                    <li key={text}>
                      <strong>{helpLabels[index]}:</strong> {text}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {activity.access && (
              <>
                <h3>Outras formas de participar</h3>
                <p>{activity.access}</p>
              </>
            )}
            {activity.mission && (
              <>
                <h3>Para continuar: {activity.mission.title}</h3>
                <p>{activity.mission.text}</p>
              </>
            )}
            <p className="guided-care">{collection.care}</p>
            <Button
              className={played(activity.id) ? 'ap-secondary' : 'ap-primary'}
              aria-pressed={played(activity.id)}
              disabled={disabled(activity.id)}
              onClick={() => onToggle(activity.id)}
            >
              {played(activity.id) ? 'Já brincamos juntos ✓' : 'Brincamos juntos'}
            </Button>
          </details>
        ))}
      </div>
    </section>
  );
}
