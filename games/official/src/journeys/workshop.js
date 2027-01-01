import { createWorkshopEvidence } from './workshop-evidence.mjs';
import { createWorkshopProgress } from './workshop-progress.mjs';

/** Runs a set of situations that can each be solved by more than one strategy. */
export function startWorkshop({ activities, themes }) {
  // The host sandbox has no allow-forms, so a <form> would never fire submit.
  // Fields answer to a button and to Enter instead.
  const main = document.querySelector('main');
  const evidence = createWorkshopEvidence(window.aprincar);
  const marks = createWorkshopProgress(
    window.aprincar,
    activities.flatMap((activity) => activity.variations.map((item) => item.id)),
  );
  let marksLoaded = false;
  const progress = new Map(); // variation id -> attempts and help in this session
  const unsent = []; // recorded decisions that the host has not confirmed yet
  let origin; // card to focus when returning to the list

  function add(tag, text = '', parent = main, cls = '') {
    const node = document.createElement(tag);
    if (text !== '') node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  }
  function button(text, click, parent, cls = '') {
    const node = add('button', text, parent, cls);
    node.type = 'button';
    node.addEventListener('click', click);
    return node;
  }
  function heading(text, parent = main) {
    const node = add('h1', text, parent);
    node.tabIndex = -1;
    return node;
  }
  const publish = (view, extra = {}) => {
    window.__APRINCAR_GAME_STATE__ = { inputReady: true, view, ...extra };
  };
  const progressOf = (id) => {
    if (!progress.has(id)) progress.set(id, { attempts: 0, helped: false });
    return progress.get(id);
  };

  function ruler({ inicio, fim, intervalos, marca }, parent) {
    const figure = add('div', '', parent, 'ruler');
    figure.setAttribute('role', 'img');
    figure.setAttribute(
      'aria-label',
      `Reta de ${inicio} a ${fim} com ${intervalos} intervalos iguais. Marca no fim do ${marca}º intervalo a partir da esquerda.`,
    );
    const ticks = add('div', '', figure, 'ticks');
    for (let i = 0; i <= intervalos; i++) add('span', '', ticks, i === marca ? 'mark' : '');
    const ends = add('div', '', figure, 'ends');
    add('span', inicio, ends);
    add('span', fim, ends);
  }

  function showMarks(activity, card) {
    card.querySelector('small')?.remove();
    const done = activity.variations.filter((item) => evidence.isSolved(item.id) || marks.has(item.id)).length;
    const total = activity.variations.length;
    if (done) add('small', done === total ? 'Resolvida' : `${done} de ${total} resolvidas`, card);
  }

  // The list is usable at once. Saved marks arrive later, without moving the focus.
  async function loadMarks() {
    if (marksLoaded) return;
    marksLoaded = await marks.load();
    for (const activity of activities) {
      const card = main.querySelector(`[data-activity="${activity.id}"]`);
      if (card) showMarks(activity, card);
    }
  }

  function home() {
    main.replaceChildren();
    heading('Escolha uma situação');
    add('p', 'Cada uma pode ser resolvida por mais de um caminho.', main, 'lead');
    for (const theme of themes) {
      const section = add('section', '', main, 'theme');
      const title = add('h2', theme.title, section);
      title.id = 'tema-' + theme.id;
      section.setAttribute('aria-labelledby', title.id);
      const list = add('div', '', section, theme.compact ? 'cards compact' : 'cards');
      for (const activity of activities.filter((item) => item.theme === theme.id)) {
        const card = button('', () => open(activity), list, 'card');
        card.dataset.activity = activity.id;
        // A short label still has a full name for those who do not see the heading.
        if (activity.card) add('span', theme.title + ', ', card, 'hidden-text');
        add('span', activity.card ?? activity.title, card);
        showMarks(activity, card);
      }
    }
    publish('home');
    void loadMarks();
    const target = origin && main.querySelector(`[data-activity="${origin}"]`);
    if (target) target.focus();
    else window.scrollTo(0, 0);
  }

  function open(activity) {
    origin = activity.id;
    main.replaceChildren();
    button('Todas as situações', home, main, 'back');
    const title = heading(activity.title);
    const body = document.createElement('div');
    if (activity.variations.length > 1) {
      const picker = add('div', '', main, 'segments');
      picker.setAttribute('role', 'group');
      picker.setAttribute('aria-label', 'Números da situação');
      const two = activity.variations.length === 2;
      picker.style.gridTemplateColumns = `repeat(${activity.variations.length}, 1fr)`;
      const options = activity.variations.map((variation, i) =>
        button(
          two ? ['Primeiros números', 'Outros números'][i] : 'Versão ' + (i + 1),
          () => select(variation),
          picker,
        ),
      );
      const select = (variation) => {
        options.forEach((item, i) =>
          item.setAttribute('aria-pressed', String(activity.variations[i] === variation)),
        );
        show(activity, variation, body);
      };
      main.append(body);
      select(activity.variations[0]);
    } else {
      main.append(body);
      show(activity, activity.variations[0], body);
    }
    window.scrollTo(0, 0);
    title.focus({ preventScroll: true });
  }

  function show(activity, variation, body) {
    body.replaceChildren();
    const state = progressOf(variation.id);
    add('p', variation.statement, body, 'statement');
    if (variation.ruler) ruler(variation.ruler, body);
    if (variation.figure) variation.figure(add('div', '', body, 'figure'));
    if (variation.support) {
      const support = add('details', '', body);
      add('summary', 'O que ajuda a começar?', support);
      add('p', variation.support, support);
      support.addEventListener('toggle', () => { if (support.open) state.helped = true; });
    }
    const stage = add('section', '', body, 'stage');
    const status = add('div', '', body, 'status');
    status.setAttribute('role', 'status');
    const saving = add('div', '', body, 'saving');
    const discussion = add('section', '', body, 'discussion');
    discussion.hidden = true;
    const drafts = new Map(); // strategy id -> typed values, kept until leaving this set

    const clear = () => {
      status.textContent = '';
      delete status.dataset.tone;
      discussion.hidden = true;
      discussion.replaceChildren();
    };
    const say = (text, tone = 'hint') => {
      status.textContent = text;
      status.dataset.tone = tone;
    };

    function input(label, key, values, decimal, parent) {
      const wrapper = add('label', '', parent);
      add('span', label, wrapper);
      const node = add('input', '', wrapper);
      node.inputMode = decimal ? 'decimal' : 'numeric';
      node.autocomplete = 'off';
      node.maxLength = 12;
      node.value = values[key] ?? '';
      node.addEventListener('input', () => { values[key] = node.value; clear(); });
      node.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        stage.querySelector('button.primary')?.click();
      });
    }
    const read = (values, key, decimal) => {
      const text = (values[key] ?? '').trim();
      if (decimal) return text;
      return /^\d+$/.test(text) ? Number(text) : null;
    };
    const keysOf = ({ key, count }) =>
      count ? Array.from({ length: count }, (_, i) => key + '.' + i) : [key];
    const readFields = (fields, values, prefix) =>
      Object.fromEntries(fields.map((item) => {
        const found = keysOf(item).map((key) => read(values, prefix + key, item.decimal));
        return [item.key, item.count ? found : found[0]];
      }));
    function drawFields(fields, values, prefix, parent) {
      const grid = add('div', '', parent, fields.some((item) => item.count) ? 'fields many' : 'fields');
      for (const item of fields)
        keysOf(item).forEach((key, i) =>
          input(item.count ? `${item.label} ${i + 1}` : item.label, prefix + key, values, item.decimal, grid),
        );
    }
    const attemptFor = (strategy, values, withAnswer) => {
      const attempt = { estrategia: strategy.id, passos: readFields(strategy.fields, values, 'passo.') };
      if (!withAnswer) return attempt;
      if (strategy.answerFrom) return { ...attempt, resposta: attempt.passos[strategy.answerFrom] };
      const answers = readFields(strategy.answers, values, 'resposta.');
      return { ...attempt, resposta: strategy.answers.length === 1 ? answers[strategy.answers[0].key] : answers };
    };

    async function save(request) {
      if (request) unsent.push(request);
      while (unsent.length) {
        const item = unsent[0];
        if (!(await evidence.send(item))) break;
        // Another call may have confirmed the same request meanwhile.
        if (unsent[0] === item) unsent.shift();
        // Saved only after the record, so no later session shows a mark without one.
        if (item.payload.result === 'success') marks.add(item.payload.metadata.target);
      }
      const marked = await marks.flush();
      if (!saving.isConnected) return;
      saving.replaceChildren();
      if (!unsent.length && marked) return;
      add('p', 'Sua resposta ainda não foi guardada. Você pode continuar.', saving);
      button('Tentar guardar', () => { saving.replaceChildren(); void save(); }, saving);
    }

    function check(strategy, values, withAnswer) {
      clear();
      const result = variation.check(attemptFor(strategy, values, withAnswer));
      if (result.etapa === 'planejada') {
        draw(strategy, true);
        stage.querySelector('.answer input')?.focus();
        return;
      }
      if (typeof result.resposta === 'boolean') {
        state.attempts++;
        const request = evidence.prepare({
          taskId: variation.id, skillId: activity.skillId,
          outcome: result.resposta, attempts: state.attempts, helped: state.helped,
        });
        if (request) void save(request);
      }
      say(result.dica, result.resposta === true ? 'success' : 'hint');
      publish('activity', { taskId: variation.id, solved: evidence.isSolved(variation.id), stage: result.etapa });
      if (result.resposta === true) compare(strategy, result);
      else status.scrollIntoView({ block: 'nearest' });
    }

    function compare(strategy, result) {
      discussion.hidden = false;
      const title = add('h2', 'Compare os caminhos', discussion);
      title.tabIndex = -1;
      add('p', result.comparacao ?? 'Tente a outra estratégia. O resultado muda? Por quê?', discussion);
      if (variation.transfer) add('p', variation.transfer, discussion, 'transfer');
      add('p', 'Conte sua ideia para outra pessoa. Essa conversa não tem nota.', discussion, 'quiet');
      const actions = add('div', '', discussion, 'actions');
      const other = variation.strategies.find((item) => item.id !== strategy.id);
      button('Tentar outro caminho', () => {
        clear();
        draw(other, false);
        stage.querySelector('input')?.focus();
      }, actions);
      button('Escolher outra situação', home, actions);
      title.focus({ preventScroll: true });
      // The result and the comparison belong together at the top of the screen.
      status.scrollIntoView({ block: 'start' });
    }

    function draw(strategy, answering) {
      if (!drafts.has(strategy.id)) drafts.set(strategy.id, {});
      const values = drafts.get(strategy.id);
      stage.replaceChildren();
      add('h2', 'Escolha um caminho', stage);
      const choices = add('div', '', stage, 'choices');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-label', 'Estratégia');
      variation.strategies.forEach((option, i) => {
        const choice = button(option.label, () => {
          clear();
          draw(option, false);
          stage.querySelectorAll('.choices button')[i].focus();
        }, choices);
        choice.setAttribute('aria-pressed', String(option === strategy));
      });
      drawFields(strategy.fields, values, 'passo.', stage);
      const withAnswer = answering || !variation.planFirst;
      if (withAnswer && strategy.answers.length) {
        const answer = add('div', '', stage, 'answer');
        if (variation.planFirst) add('p', 'O caminho confere. Agora encontre o resultado.', answer, 'quiet');
        drawFields(strategy.answers, values, 'resposta.', answer);
      }
      button(withAnswer ? 'Conferir' : 'Continuar', () => check(strategy, values, withAnswer), stage, 'primary');
    }

    draw(variation.strategies[0], false);
    publish('activity', { taskId: variation.id, solved: evidence.isSolved(variation.id), stage: 'inicio' });
    void save();
  }

  window.addEventListener('pagehide', () => { void evidence.finish(); });
  home();
  void evidence.start();
}
