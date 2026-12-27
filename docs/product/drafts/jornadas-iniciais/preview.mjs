const band = document.querySelector('#band');
const track = document.querySelector('#track');
const content = document.querySelector('#content');
const missionsElement = document.querySelector('#missions');
const byId = (id) => document.getElementById(id);
const text = (id, value) => {
  byId(id).textContent = value;
};
const make = (tag, value, className) => {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
};

function renderTrack(data) {
  const selected = data.tracks.find((item) => item.id === track.value && item.ageBand === band.value);
  if (!selected) {
    content.hidden = true;
    return;
  }
  const mission = data.physicalMissions.find(
    (item) => item.id === selected.transferMissionId && item.ageBand === selected.ageBand,
  );
  if (!mission) {
    content.hidden = true;
    byId('load-error').hidden = false;
    return;
  }
  byId('load-error').hidden = true;
  text('track-title', selected.title);
  text('objective', selected.objective);
  text('readiness', selected.readiness);
  const support = byId('support');
  support.value = 'modelar';
  support.onchange = () => text('suggestion', selected.support[support.value]);
  text('suggestion', selected.support.modelar);
  text('accessibility', selected.accessibility);
  const cards = selected.contexts.map((context, index) => {
    const card = make('article', '', 'context');
    card.append(make('h5', `Exemplo ${index + 1} · ${context.setting.replaceAll('-', ' ')}`));
    card.append(make('p', context.invitation));
    card.append(make('p', `Ação possível: ${context.observableAction}`));
    return card;
  });
  byId('contexts').replaceChildren(...cards);
  text('mission-title', mission.title);
  text('mission-steps', mission.steps);
  text('mission-observation', mission.observation);
  text('mission-safety', mission.safety);
  content.hidden = false;
}

function renderBand(data) {
  const tracks = data.tracks.filter((item) => item.ageBand === band.value);
  track.replaceChildren(...tracks.map((item) => new Option(item.title, item.id)));
  const missions = data.physicalMissions.filter((item) => item.ageBand === band.value);
  missionsElement.replaceChildren(
    ...missions.map((item) => {
      const card = make('details', '', 'card');
      card.append(make('summary', item.title));
      const body = make('div', '', 'card-content');
      body.append(make('h3', 'Convite'), make('p', item.steps));
      body.append(make('h3', 'Observação voluntária'), make('p', item.observation));
      body.append(make('h3', 'Cuidado'), make('p', item.safety));
      card.append(body);
      return card;
    }),
  );
  renderTrack(data);
}

try {
  const response = await fetch('./jornadas.json');
  if (!response.ok) throw new Error('Arquivo indisponível');
  const data = await response.json();
  if (data.status !== 'draft' || data.approved !== false || data.publication !== 'blocked_until_review')
    throw new Error('Estado de revisão inesperado');
  band.replaceChildren(new Option('4 a 5 anos', '4-5'), new Option('6 a 7 anos', '6-7'));
  band.disabled = false;
  track.disabled = false;
  band.addEventListener('change', () => renderBand(data));
  track.addEventListener('change', () => renderTrack(data));
  renderBand(data);
} catch {
  byId('load-error').hidden = false;
  byId('physical-title').parentElement.hidden = true;
}
