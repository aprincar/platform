import { mostrarEmprestimos } from '../../docs/product/drafts/laboratorio-leitura/atividades.mjs';
import { investigations, checkChoice } from './investigations.mjs';

// Keep just the previous starting index per example, never the user's choice.
const positions = new Map();
function rotate(task) {
  const n = task.opcoes.length;
  const last = positions.get(task.id);
  const start = last === undefined ? Math.floor(Math.random() * n) : (last + 1) % n;
  positions.set(task.id, start);
  return task.opcoes.slice(start).concat(task.opcoes.slice(0, start));
}

function investigation(variants, { add, button, report, feedback }) {
  const year = add('select', '', add('label', 'Ano proposto'));
  for (const task of variants) add('option', task.ano + 'º ano', year);
  const body = add('div', '', undefined, 'investigation');
  function show() {
    body.replaceChildren();
    report('');
    const task = variants[year.selectedIndex];
    const sources = new Set();
    let choice;
    let reviewWarning = false;
    function choiceFeedback(option) {
      const result = checkChoice(task.id, option.id);
      return (
        'A escolha ' +
        result.escolha +
        '. Justificativa ' +
        result.justificativa +
        '. Avaliação final ' +
        result.avaliacaoFinal +
        '.'
      );
    }
    const work = add('div', '', body);
    const review = add('div', '', body);
    add('p', 'Antes de começar • ' + task.requisito, work, 'hint');
    add('p', task.contexto, work);
    add('h2', 'Fontes para investigar', work);
    add('p', 'Marque as fontes que ajudam a explicar sua escolha. Você pode mudar de ideia.', work);

    function sourceCard(item, container) {
      const card = add('section', '', container, 'source');
      add('h3', item.id.toUpperCase() + ' • ' + item.origem, card);
      add('p', item.texto, card);
      mostrarEmprestimos(item, card);
      return card;
    }
    for (const source of task.fontes) {
      const card = sourceCard(source, work);
      const select = button(
        'Usar fonte ' + source.id.toUpperCase(),
        () => {
          if (sources.has(source)) sources.delete(source);
          else sources.add(source);
          select.setAttribute('aria-pressed', String(sources.has(source)));
          if (reviewWarning) {
            // Restore the still-selected choice without moving the reader away from the source.
            if (choice) feedback.textContent = choiceFeedback(choice);
            else report('');
            reviewWarning = false;
          }
        },
        card,
      );
      select.setAttribute('aria-pressed', 'false');
    }
    add('h2', task.pergunta, work);
    const choices = add('div', '', work, 'choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', task.pergunta);
    for (const option of rotate(task)) {
      const control = button(
        option.texto,
        () => {
          choice = option;
          reviewWarning = false;
          for (const node of choices.children) node.setAttribute('aria-pressed', String(node === control));
          report(choiceFeedback(option));
        },
        choices,
      );
      control.setAttribute('aria-pressed', 'false');
    }
    add('aside', task.justificativa, work);
    add(
      'p',
      'Explique em voz alta ou no papel. Use apenas os dados fictícios. Nenhuma explicação é gravada.',
      work,
      'hint',
    );
    const details = add('details', '', work, 'prior');
    add('summary', 'Critérios para revisão humana', details);
    for (const criterion of task.rubrica) add('p', criterion, details);
    add('p', task.limites, details);
    button('Preparar revisão', prepareReview, work, 'primary');

    function prepareReview() {
      if (!choice) {
        reviewWarning = true;
        return report('Escolha uma das alternativas antes de preparar a revisão.');
      }
      if (!sources.size) {
        reviewWarning = true;
        return report('Marque ao menos uma fonte para discutir com outra pessoa.');
      }
      reviewWarning = false;
      report('');
      // Only the cited sources and the chosen answer belong on the review sheet.
      work.remove();
      const title = add('h2', 'Revisão em dupla', review);
      title.tabIndex = -1;
      add(
        'p',
        'Leia ou escute a justificativa. A escolha é provisória e a avaliação final continua pendente.',
        review,
      );
      add('p', task.contexto, review);
      add('h3', task.pergunta, review);
      add('p', choice.texto, review);
      add('h3', 'Fontes escolhidas', review);
      for (const source of task.fontes) if (sources.has(source)) sourceCard(source, review);
      if (sources.size !== task.fontes.length)
        add('p', 'Há outra fonte no enunciado. Ela muda sua interpretação?', review);
      add('aside', task.justificativa, review);
      add('h3', 'Pontos para retomar', review);
      add(
        'p',
        'Marque o que merece outra conversa. As marcas valem só nesta tela e não atribuem nota.',
        review,
        'hint',
      );
      const list = add('div', '', review, 'criteria');
      for (const criterion of task.rubrica) {
        const mark = button(
          criterion,
          () => {
            mark.setAttribute('aria-pressed', String(mark.getAttribute('aria-pressed') !== 'true'));
          },
          list,
        );
        mark.setAttribute('aria-pressed', 'false');
      }
      add('p', task.limites, review);
      add('h3', 'Fora da tela', review);
      add('p', task.transferencia, review);
      button(
        'Rever a escolha',
        () => {
          review.replaceChildren();
          review.before(work);
          feedback.textContent = choiceFeedback(choice);
          choices.querySelector('[aria-pressed=true]').focus();
        },
        review,
      );
      title.focus();
      title.scrollIntoView({ block: 'start' });
    }
  }
  year.onchange = show;
  show();
}

export function mediaLab(group) {
  const register = group('Leitura, mídia e investigação');
  for (const example of investigations.filter((item) => item.ano === 6)) {
    const variants = investigations.filter((item) => item.tema === example.tema);
    register(example.tipo[0].toUpperCase() + example.tipo.slice(1), (ui) => investigation(variants, ui));
  }
}
