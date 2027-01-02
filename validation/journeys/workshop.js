import { avaliarPercurso, percursos } from '../../docs/product/drafts/oficina-matematica/percursos.mjs';

function ruler({ inicio, fim, intervalos, marca }, parent, add) {
  const figure = add('div', '', parent, 'ruler');
  figure.setAttribute('role', 'img');
  figure.setAttribute(
    'aria-label',
    `Reta de ${inicio} a ${fim} com ${intervalos} intervalos iguais. Marca no fim do ${marca}º intervalo a partir da esquerda.`,
  );
  const ticks = add('div', '', figure, 'ticks');
  for (let i = 0; i <= intervalos; i++) add('span', '', ticks, i === marca ? 'mark' : '');
  add('span', inicio, figure);
  add('span', fim, figure);
}

function activity(variants, { add, button, report, feedback }) {
  feedback.classList.add('workshop-feedback');
  const picker = add('select', '', add('label', 'Variação dos números'));
  for (const task of variants) add('option', 'Conjunto ' + task.variante, picker);
  const body = add('div');

  function show() {
    const task = variants[picker.selectedIndex];
    body.replaceChildren();
    const support = add('details', '', body, 'prior');
    add('summary', 'O que ajuda a começar?', support);
    add('p', task.requisito, support);
    add('p', task.enunciado, body);
    if (task.reta) ruler(task.reta, body, add);
    const stage = add('div', '', body, 'path-step');
    body.append(feedback);
    const discussion = add('div', '', body, 'path-discussion');

    function clearDiscussion() {
      report('');
      discussion.replaceChildren();
    }

    function reportFormError(text, form) {
      report(text);
      const active = document.activeElement;
      if (!form.contains(active)) return;
      const bounds = active.getBoundingClientRect();
      if (bounds.top >= 0 && bounds.bottom <= window.innerHeight) return;
      // Keep the error and keyboard focus reachable when magnification makes
      // the form and feedback too tall to fit in the viewport together.
      feedback.tabIndex = -1;
      feedback.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: 'start' });
    }

    function field(spec, parent) {
      const input = add('input', '', add('label', spec.label, parent));
      input.inputMode = spec.decimal ? 'decimal' : 'numeric';
      input.autocomplete = 'off';
      return input;
    }
    const read = (input) => {
      const value = input.value.trim();
      if (input.inputMode === 'decimal') return value;
      return /^\d+$/.test(value) ? Number(value) : null;
    };

    // Keep each draft only for this variation and discard it on leaving.
    const plans = new Map();
    function planner(strategy) {
      const form = document.createElement('form');
      const fields = strategy.fields.map((spec) => [spec.key, field(spec, form)]);
      add('button', 'Continuar', form, 'primary');
      form.oninput = () => report('');
      form.onsubmit = (event) => {
        event.preventDefault();
        const passos = Object.fromEntries(fields.map(([key, input]) => [key, read(input)]));
        const attempt = { estrategia: strategy.id, passos };
        const result = avaliarPercurso(task.id, attempt);
        if (result.etapa !== 'planejada') return reportFormError(result.dica, form);
        answer(strategy, attempt);
      };
      return form;
    }

    function plan(strategy) {
      stage.replaceChildren();
      clearDiscussion();
      add('h2', '1. Escolha uma estratégia', stage);
      const choices = add('div', '', stage, 'choices strategies');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-label', 'Estratégia');
      const fields = add('div', '', stage);
      const buttons = task.strategies.map((option) => button(option.label, () => select(option), choices));
      function select(option) {
        buttons.forEach((control, i) =>
          control.setAttribute('aria-pressed', String(task.strategies[i] === option)),
        );
        if (!plans.has(option)) plans.set(option, planner(option));
        fields.replaceChildren(plans.get(option));
        report('');
      }
      add(
        'p',
        'Pensou em outro caminho? Mostre sua ideia em papel ou explique a outra pessoa.',
        stage,
        'hint',
      );
      select(strategy);
      return fields.querySelector('input');
    }

    function answer(strategy, attempt) {
      stage.replaceChildren();
      report('');
      add('h2', '2. Confira o resultado', stage);
      add('p', strategy.label, stage, 'hint');
      const form = add('form', '', stage);
      const input = field(task.answers[0], form);
      const actions = add('div', '', form, 'row');
      add('button', 'Conferir', actions, 'primary');
      button('Rever a estratégia', () => plan(strategy).focus(), actions).type = 'button';
      form.oninput = clearDiscussion;
      form.onsubmit = (event) => {
        event.preventDefault();
        const result = avaliarPercurso(task.id, { ...attempt, resposta: read(input) });
        discussion.replaceChildren();
        if (!result.comparacao) return reportFormError(result.dica, form);
        report(result.dica);
        const title = add('h2', 'Compare os caminhos', discussion);
        title.tabIndex = -1;
        add('p', result.comparacao, discussion);
        add('aside', task.transferencia, discussion);
        add(
          'p',
          'Converse sobre a ideia com outra pessoa. Essa explicação fica sem nota.',
          discussion,
          'hint',
        );
        title.focus({ preventScroll: true });
        title.scrollIntoView({ block: 'center' });
      };
      input.focus();
    }
    plan(task.strategies[0]);
  }
  picker.onchange = show;
  show();
}

export function extraWorkshop(group) {
  for (const year of [3, 4, 5]) {
    const register = group(`Matemática • ${year}º ano proposto`, 'workshop-grid');
    for (const task of percursos.filter((item) => item.ano === year && item.variante === 1)) {
      register(task.title, (ui) =>
        activity(
          percursos.filter((item) => item.grupo === task.grupo),
          ui,
        ),
      );
    }
  }
}
