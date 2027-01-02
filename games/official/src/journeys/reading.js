import { createWorkshopEvidence } from './workshop-evidence.mjs';
import { createWorkshopProgress } from './workshop-progress.mjs';

// workshop.js has its own copy of the small DOM helpers. Sharing them would change
// the bytes of the two math journeys, which reviewers approve by hash.

/** Runs activities with one or more parts: a choice, a route, a cube net or a story. */
export function startReading({ activities, themes, lead }) {
  const main = document.querySelector('main');
  const evidence = createWorkshopEvidence(window.aprincar);
  const parts = activities.flatMap((activity) => activity.parts);
  const marks = createWorkshopProgress(
    window.aprincar,
    parts.filter((part) => part.skillId).map((part) => part.id),
  );
  const tried = new Map(); // part id -> signatures of the answers checked in this session
  const firstOption = new Map(); // part id -> option that came first, so the place never gives it away
  const unsent = []; // checked answers that the host has not confirmed yet
  let marksLoaded = false;
  let origin;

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
  function focusable(tag, text, parent) {
    const node = add(tag, text, parent);
    node.tabIndex = -1;
    return node;
  }
  function group(label, parent, cls) {
    const node = add('div', '', parent, cls);
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', label);
    return node;
  }
  const press = (items, current) =>
    items.forEach((item) => item.setAttribute('aria-pressed', String(item === current)));
  const publish = (view, extra = {}) => {
    window.__APRINCAR_GAME_STATE__ = { inputReady: true, view, ...extra };
  };
  const isDone = (part) => evidence.isSolved(part.id) || marks.has(part.id);

  function showMarks(activity, card) {
    card.querySelector('small')?.remove();
    const done = activity.parts.filter(isDone).length;
    const total = activity.parts.length;
    if (done) add('small', done === total ? 'Concluída' : `${done} de ${total} respondidas`, card);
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
    focusable('h1', 'Escolha uma atividade', main);
    add('p', lead, main, 'lead');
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

  function open(activity, index = 0) {
    origin = activity.id;
    main.replaceChildren();
    button('Todas as atividades', home, main, 'back');
    const title = focusable('h1', activity.title, main);
    const body = document.createElement('div');
    const go = (i) => {
      const part = activity.parts[i];
      if (activity.parts.length > 1) press([...picker.children], picker.children[i]);
      show(activity, part, body, activity.parts[i + 1] && (() => {
        go(i + 1);
        body.querySelector('.question')?.focus({ preventScroll: true });
        body.querySelector('.question')?.scrollIntoView({ block: 'center' });
      }));
    };
    let picker;
    if (activity.parts.length > 1) {
      picker = group('Perguntas sobre o texto', main, 'segments');
      picker.style.gridTemplateColumns = `repeat(${activity.parts.length}, 1fr)`;
      activity.parts.forEach((_, i) => button('Pergunta ' + (i + 1), () => go(i), picker));
    }
    main.append(body);
    go(index);
    window.scrollTo(0, 0);
    title.focus({ preventScroll: true });
  }

  function show(activity, part, body, next) {
    body.replaceChildren();
    if (part.context) add('p', part.context, body, 'quiet');
    if (part.statement) add('p', part.statement, body, 'statement');
    if (part.sentences) add('p', part.sentences.join(' '), body, 'statement passage');
    if (part.sources) {
      const sources = add('div', '', body, 'sources');
      for (const source of part.sources) {
        const card = add('section', '', sources, 'source');
        add('h2', source.title, card);
        if (source.text) add('p', source.text, card);
        source.figure?.(card);
      }
    }
    const stage = add('section', '', body, 'stage');
    const status = add('div', '', body, 'status');
    status.setAttribute('role', 'status');
    const saving = add('div', '', body, 'saving');
    const after = add('section', '', body, 'discussion');
    after.hidden = true;

    const clear = () => {
      status.textContent = '';
      delete status.dataset.tone;
      after.hidden = true;
      after.replaceChildren();
    };
    const say = (text, tone = 'hint') => {
      status.textContent = text;
      status.dataset.tone = tone;
    };

    async function save(item) {
      if (item) unsent.push(item);
      while (unsent.length) {
        const current = unsent[0];
        if (current.request && !(await evidence.send(current.request))) break;
        // Another call may have confirmed the same item meanwhile.
        if (unsent[0] === current) unsent.shift();
        // Saved only after the record, so no later session shows a mark without one.
        if (current.done) marks.add(current.done);
      }
      const marked = await marks.flush();
      if (!saving.isConnected) return;
      saving.replaceChildren();
      if (!unsent.length && marked) return;
      add('p', 'Sua resposta ainda não foi guardada. Você pode continuar.', saving);
      button('Tentar guardar', () => { saving.replaceChildren(); void save(); }, saving);
    }

    /** `choices` is the number of options when the answer could be found by elimination. */
    function record(outcome, signature, { choices = Infinity, confidence } = {}) {
      if (typeof outcome !== 'boolean') return;
      if (!tried.has(part.id)) tried.set(part.id, new Set());
      const seen = tried.get(part.id);
      // Checking the same answer again is not another attempt.
      if (seen.has(signature) && !outcome) return;
      seen.add(signature);
      if (outcome && isDone(part) && evidence.isSolved(part.id)) return;
      // The last option left says nothing about reading, so only the mark is kept.
      const request = outcome && seen.size >= choices
        ? null
        : evidence.prepare({
            taskId: part.id, skillId: part.skillId, outcome, attempts: seen.size, helped: false,
          });
      if (request && confidence) request.payload.confidence = confidence;
      if (request || outcome) void save({ request, done: outcome ? part.id : null });
    }

    function verdict(outcome, message, signature, options) {
      clear();
      record(outcome, signature, options);
      say(message, outcome === true ? 'success' : 'hint');
      publish('activity', { taskId: part.id, solved: outcome === true });
      if (outcome !== true) status.scrollIntoView({ block: 'nearest' });
    }

    // Nothing in this part is stored, sent or graded.
    function discuss(value) {
      const { prompts, list, review, checklist, limits, transfer } = part.talk;
      after.hidden = false;
      after.replaceChildren();
      const title = focusable('h2', part.kind === 'story' ? 'Agora é com você' : 'Conte como pensou', after);
      if (list) {
        const { title: name, items } = list(value);
        add('h3', name, after);
        const steps = add('ol', '', after, 'steps');
        for (const item of items) add('li', item, steps);
      }
      for (const text of prompts) add('p', text, after);
      if (checklist) {
        add('h3', 'O que apareceu na explicação?', after);
        add('p', 'Explique para alguém. Quem ouve marca o que escutou. As marcas somem ao sair.', after, 'quiet');
        const items = group('O que apareceu na explicação?', after, 'choices checklist');
        for (const text of checklist) {
          const item = button(text, () =>
            item.setAttribute('aria-pressed', String(item.getAttribute('aria-pressed') !== 'true')), items);
          item.setAttribute('aria-pressed', 'false');
        }
      }
      if (limits) {
        add('h3', 'O que ainda não dá para saber', after);
        add('p', limits, after);
      }
      if (transfer) {
        add('h3', 'Fora da tela', after);
        add('p', transfer, after, 'transfer');
      }
      if (review) {
        add('h3', 'Para quem leu ou ouviu', after);
        add('p', 'Que parte merece outra conversa?', after);
        const options = group('Parte para conversar', after, 'segments');
        options.style.gridTemplateColumns = `repeat(${review.length}, 1fr)`;
        const advice = add('p', '', after, 'transfer');
        advice.setAttribute('role', 'status');
        advice.hidden = true;
        for (const [name, text] of review) {
          const item = button(name, () => {
            press([...options.children], item);
            advice.hidden = false;
            advice.textContent = text;
          }, options);
          item.setAttribute('aria-pressed', 'false');
        }
      }
      add('p', 'Essa conversa não tem nota e não é gravada.', after, 'quiet');
      const actions = add('div', '', after, 'actions');
      if (next) button('Próxima pergunta', next, actions, 'primary');
      button('Escolher outra atividade', home, actions);
      return title;
    }
    function finish(value) {
      const title = discuss(value);
      title.focus({ preventScroll: true });
      // The result and the conversation belong together at the top of the screen.
      (status.textContent ? status : title).scrollIntoView({ block: 'start' });
    }

    function choice() {
      const question = focusable('h2', part.question, stage);
      question.classList.add('question');
      const list = group(part.question, stage, 'choices stacked');
      const count = part.options.length;
      const first = firstOption.has(part.id)
        ? (firstOption.get(part.id) + 1) % count
        : Math.floor(Math.random() * count);
      firstOption.set(part.id, first);
      const shown = [...part.options.slice(first), ...part.options.slice(0, first)];
      let chosen;
      const buttons = shown.map((option) =>
        button(option.text, (event) => {
          chosen = option;
          press(buttons, event.currentTarget);
          clear();
        }, list),
      );
      press(buttons, null);
      button('Conferir', () => {
        if (!chosen) return verdict(null, 'Escolha uma das respostas.');
        // One in three can be a guess, so a choice weighs less than a built answer.
        verdict(chosen.correct, chosen.correct ? part.success : part.hint, chosen.text, {
          choices: count, confidence: 0.4,
        });
        if (!chosen.correct) return;
        if (part.support) locate();
        else finish();
      }, stage, 'primary');
    }

    // Pointing at the sentence gives feedback, but only the answer is recorded.
    function locate() {
      after.hidden = false;
      const title = focusable('h2', 'Que frase ajudou você?', after);
      add('p', 'Toque na parte do texto que mostra isso.', after, 'quiet');
      const list = group('Frases do texto', after, 'choices stacked sentences');
      const reply = add('div', '', after, 'status');
      reply.setAttribute('role', 'status');
      const buttons = part.sentences.map((sentence, i) =>
        button(sentence, () => {
          press(buttons, buttons[i]);
          if (!part.support.includes(i)) {
            reply.textContent = 'Essa parte fala de outra coisa. Procure a que combina com sua resposta.';
            reply.scrollIntoView({ block: 'nearest' });
            return;
          }
          say('Você mostrou onde o texto apoia sua resposta.', 'success');
          finish();
        }, list),
      );
      press(buttons, null);
      title.focus({ preventScroll: true });
      status.scrollIntoView({ block: 'start' });
    }

    function route() {
      const { width, height, start, places, walls } = part.map;
      const arrows = {
        norte: [0, -1, 'Norte', '↑', 'ArrowUp'],
        oeste: [-1, 0, 'Oeste', '←', 'ArrowLeft'],
        leste: [1, 0, 'Leste', '→', 'ArrowRight'],
        sul: [0, 1, 'Sul', '↓', 'ArrowDown'],
      };
      const steps = [];
      const path = [start];
      const key = ([x, y]) => x + ',' + y;
      const blocked = new Set(walls.map(key));
      const named = new Map(places.map((place) => [key(place.cell), place.name]));
      const at = ([x, y]) => `linha ${y + 1}, coluna ${x + 1}`;

      const wrap = add('div', '', stage, 'journey');
      const view = add('div', '', wrap, 'view');
      const board = add('div', '', view, 'board map');
      board.style.gridTemplateColumns = `repeat(${width}, minmax(0, 1fr))`;
      board.setAttribute('role', 'img');
      board.setAttribute('aria-label',
        `Mapa com ${height} linhas e ${width} colunas. O norte fica acima. ` +
        places.map((place) => `${place.name}: ${at(place.cell)}`).join('. ') + '.' +
        (walls.length ? ` Barreiras: ${walls.map(at).join('; ')}.` : ''));
      const cells = new Map();
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const id = key([x, y]);
          const cell = add('span', '', board, blocked.has(id) ? 'wall' : '');
          add('b', blocked.has(id) ? '×' : (named.get(id)?.[0].toUpperCase() ?? ''), cell);
          add('small', '', cell);
          cells.set(id, cell);
        }
      // The label of the board already names every place.
      const legend = add('p', '', view, 'legend');
      legend.setAttribute('aria-hidden', 'true');
      for (const { name } of places) {
        const item = add('span', '', legend);
        add('b', name[0].toUpperCase(), item);
        item.append(' ' + name);
      }
      const side = add('div', '', wrap, 'side');
      const position = add('p', '', side, 'position');
      position.setAttribute('aria-live', 'polite');
      const pad = group('Andar uma casa', side, 'pad');

      function draw(note = '') {
        const here = path.at(-1);
        for (const [id, cell] of cells) {
          if (blocked.has(id)) continue;
          const order = path.findLastIndex((item) => key(item) === id);
          cell.classList.toggle('visited', order >= 0);
          cell.classList.toggle('here', key(here) === id);
          if (!named.has(id)) cell.firstChild.textContent = key(here) === id ? '●' : order > 0 ? order : '';
          else cell.lastChild.textContent = order > 0 ? order : '';
        }
        const name = named.get(key(here));
        position.textContent =
          `${note}Você está na ${at(here)}${name ? ' (' + name + ')' : ''}. ` +
          (steps.length === 1 ? '1 passo.' : `${steps.length} passos.`);
        undo.disabled = restart.disabled = !steps.length;
      }
      function walk(direction) {
        const [dx, dy] = arrows[direction];
        const [x, y] = path.at(-1);
        const target = [x + dx, y + dy];
        clear();
        if (!cells.has(key(target))) return draw('O mapa termina aqui. ');
        if (blocked.has(key(target))) return draw('Há uma barreira nesse lado. ');
        if (steps.length >= 32) return draw('Chegou a 32 passos. Desfaça ou recomece. ');
        steps.push(direction);
        path.push(target);
        draw();
      }
      for (const [direction, [, , label, arrow]] of Object.entries(arrows)) {
        const node = button('', () => walk(direction), pad, direction);
        add('span', arrow, node).setAttribute('aria-hidden', 'true');
        add('span', label, node);
      }
      stage.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const found = Object.entries(arrows).find(([, item]) => item[4] === event.key);
        if (!found) return;
        event.preventDefault();
        walk(found[0]);
      });
      const edit = add('div', '', stage, 'actions');
      // A button that disables itself would drop the keyboard focus.
      const keepFocus = (node) => { if (node.disabled) pad.firstChild.focus(); };
      const undo = button('Desfazer', () => {
        steps.pop(); path.pop(); clear(); draw(); keepFocus(undo);
      }, edit);
      const restart = button('Recomeçar', () => {
        steps.length = 0; path.length = 1; clear(); draw(); keepFocus(restart);
      }, edit);
      button('Conferir', () => {
        const { outcome, message } = part.check([...steps]);
        verdict(outcome, message, steps.join());
        if (outcome === true) finish([...steps]);
      }, edit, 'primary');
      draw();
    }

    function net() {
      const { size, fixed } = part;
      const letter = (i) => String.fromCharCode(65 + i);
      const chosen = new Set(fixed.map(([x, y]) => y * size + x));
      const locked = new Set(chosen);
      const point = (i) => [i % size, Math.floor(i / size)];
      const ordered = () => [...chosen].sort((a, b) => a - b);
      const board = group(`Malha de ${size} linhas e ${size} colunas`, stage, 'board net');
      board.style.gridTemplateColumns = `repeat(${size}, minmax(0, 1fr))`;
      const count = add('p', '', stage, 'position');
      count.setAttribute('aria-live', 'polite');
      const draw = (note = '') => {
        cells.forEach((cell, i) => cell.setAttribute('aria-pressed', String(chosen.has(i))));
        count.textContent = `${note}${chosen.size} de 6 quadrados.`;
      };
      const cells = Array.from({ length: size * size }, (_, i) => {
        const [x, y] = point(i);
        const cell = button(letter(i), () => {
          if (locked.has(i)) return draw('Este quadrado já faz parte da malha. ');
          if (!chosen.has(i) && chosen.size === 6) return draw('Retire um quadrado antes de pôr outro. ');
          if (!chosen.delete(i)) chosen.add(i);
          clear();
          draw();
        }, board, locked.has(i) ? 'locked' : '');
        cell.setAttribute('aria-label', `${letter(i)}, linha ${y + 1}, coluna ${x + 1}`);
        return cell;
      });
      const actions = add('div', '', stage, 'actions');
      button('Limpar', () => {
        chosen.clear();
        for (const i of locked) chosen.add(i);
        clear();
        draw();
      }, actions);
      button('Conferir', () => {
        const faces = ordered();
        const { outcome, message } = part.check(faces.map(point));
        verdict(outcome, message, faces.join());
        if (outcome === true) predict(faces);
      }, actions, 'primary');
      draw();

      // The prediction gives feedback and is not recorded.
      function predict(faces) {
        const pairs = part.opposites(faces.map(point));
        const opposite = faces[pairs.find((pair) => pair.includes(0)).find((i) => i !== 0)];
        after.hidden = false;
        const title = focusable('h2', `Com o cubo fechado, que face fica do lado oposto à ${letter(faces[0])}?`, after);
        add('p', 'Imagine uma delas como o chão. A outra seria o teto.', after, 'quiet');
        const list = group('Faces da malha', after, 'choices faces');
        const reply = add('div', '', after, 'status');
        reply.setAttribute('role', 'status');
        const buttons = faces.slice(1).map((face) => {
          const node = button(letter(face), () => {
            press(buttons, node);
            if (face !== opposite) {
              reply.textContent = `${letter(faces[0])} e ${letter(face)} ficam lado a lado. Dobre de novo na imaginação.`;
              return;
            }
            say(`${letter(faces[0])} e ${letter(face)} ficam em lados opostos.`, 'success');
            finish();
          }, list);
          return node;
        });
        press(buttons, null);
        title.focus({ preventScroll: true });
        status.scrollIntoView({ block: 'start' });
      }
    }

    function story() {
      const values = part.pickers.map((picker) => picker.options[0]);
      const opening = document.createElement('p');
      opening.className = 'statement passage';
      opening.setAttribute('aria-live', 'polite');
      const tell = () => { opening.textContent = part.opening(...values); };
      part.pickers.forEach((picker, i) => {
        add('h2', picker.label, stage);
        const list = group(picker.label, stage, 'choices');
        const buttons = picker.options.map((option) =>
          button(option[0].toUpperCase() + option.slice(1), (event) => {
            values[i] = option;
            press(buttons, event.currentTarget);
            tell();
          }, list),
        );
        press(buttons, buttons[0]);
      });
      stage.append(opening);
      tell();
      discuss();
    }

    ({ choice, route, net, story })[part.kind]();
    publish('activity', { taskId: part.id, solved: false });
    if (unsent.length) void save();
  }

  window.addEventListener('pagehide', () => { void evidence.finish(); });
  home();
  void evidence.start();
}
