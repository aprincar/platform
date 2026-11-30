(() => {
  const get = (id) => document.getElementById(id);
  const player = createPedagogicalAudio({});
  const catalog = literacyDraft;
  const choices = get('choices');
  const actions = get('actions');
  const slots = get('slots');
  const feedback = get('feedback');
  let wordIndex = 0;
  let listening;
  let mode = 'explore';
  let word;
  let muted = false;
  let view = 0;
  const button = (parent, label, handler, disabled = false) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.disabled = disabled;
    element.addEventListener('click', handler);
    parent.append(element);
    return element;
  };
  const say = (message) => { feedback.textContent = message; };
  const audioFeedback = (result) => {
    if (result.status === 'muted') say('O áudio está silenciado.');
    else if (result.status === 'unavailable') say('Gravação ainda não aprovada. Você pode explorar visualmente.');
    else if (result.status === 'played') say('Som reproduzido.');
  };
  function showExplore() {
    get('heading').textContent = 'Explore os sons';
    get('instruction').textContent = 'Toque nas peças para descobrir.';
    for (const item of [...catalog.letters, ...catalog.syllables]) {
      button(choices, item.label, async () => {
        const current = view;
        const result = await player.play(item.audioId);
        if (current === view) audioFeedback(result);
      });
    }
  }
  function showListening() {
    get('heading').textContent = 'Ouça e encontre';
    get('instruction').textContent = 'Escute o som e depois escolha uma sílaba.';
    const target = catalog.syllables[0];
    listening = createListeningSession({
      audioId: target.audioId,
      answerId: target.id,
      options: catalog.syllables.map(item => item.id),
    }, player);
    const options = catalog.syllables.map(item => button(choices, item.label, () => {
      const result = listening.choose(item.id);
      if (result === 'unassessed') return;
      for (const option of options) option.disabled = true;
      say(result === 'success' ? 'Muito bem!' : 'Escute mais uma vez e tente de novo.');
      replay.disabled = listening.state.complete;
    }, true));
    const replay = button(actions, 'Ouvir som', async () => {
      const current = view;
      for (const option of options) option.disabled = true;
      replay.disabled = true;
      const result = await listening.listen();
      if (current !== view) return;
      replay.disabled = false;
      for (const option of options) option.disabled = !listening.state.ready;
      audioFeedback(result);
    });
    say('Esta atividade exige uma gravação aprovada. Sem áudio, não há avaliação.');
  }
  function showWord(focusPieceId) {
    const item = catalog.words[wordIndex];
    get('heading').textContent = 'Monte a palavra';
    get('instruction').textContent = 'Encontre as sílabas de ' + item.label + '.';
    slots.hidden = false;
    slots.replaceChildren();
    choices.replaceChildren();
    actions.replaceChildren();
    const state = word.state;
    for (let i = 0; i < word.challenge.expectedLabels.length; i++) {
      const element = document.createElement('span');
      element.className = 'slot';
      element.textContent = word.challenge.pieces.find(piece => piece.id === state.selected[i])?.label ?? '…';
      slots.append(element);
    }
    for (const piece of word.challenge.pieces) {
      const element = button(choices, piece.label, () => {
        if (word.select(piece.id)) {
          say('');
          showWord(piece.id);
        }
      }, state.complete || state.selected.includes(piece.id) || state.selected.length === word.challenge.expectedLabels.length);
      element.dataset.pieceId = piece.id;
    }
    const undo = button(actions, 'Desfazer', () => {
      word.undo(); say(''); showWord();
      get('actions').firstElementChild?.focus();
    }, state.complete || !state.selected.length);
    const confirm = button(actions, 'Conferir', () => {
      const result = word.submit();
      say(result === 'success' ? 'Muito bem! Você montou a palavra.' : 'Experimente outra ordem.');
      showWord();
      if (result === 'success') actions.lastElementChild?.focus();
      else actions.firstElementChild?.focus();
    }, state.complete || state.selected.length !== word.challenge.expectedLabels.length);
    if (state.complete) button(actions, 'Próxima palavra', () => {
      wordIndex = (wordIndex + 1) % catalog.words.length;
      startWord();
      say('');
      get('heading').focus();
    });
    if (focusPieceId) {
      const next = Array.from(choices.children).find(element => !element.disabled);
      (next || (!confirm.disabled ? confirm : undo)).focus();
    }
  }
  function startWord() {
    word = createWordSession(catalog.words[wordIndex], ['MI', 'MU']);
    showWord();
  }
  function changeMode(next) {
    view++;
    listening?.cancel();
    player.stop();
    mode = next;
    for (const element of document.querySelectorAll('[data-mode]')) {
      element.setAttribute('aria-pressed', String(element.dataset.mode === mode));
    }
    slots.hidden = true;
    slots.replaceChildren();
    choices.replaceChildren();
    actions.replaceChildren();
    say('');
    if (mode === 'explore') showExplore();
    else if (mode === 'listen') showListening();
    else startWord();
  }
  for (const element of document.querySelectorAll('[data-mode]')) {
    element.addEventListener('click', () => { changeMode(element.dataset.mode); get('heading').focus(); });
  }
  get('mute').addEventListener('click', () => {
    muted = !muted;
    listening?.cancel();
    player.setMuted(muted);
    get('mute').setAttribute('aria-pressed', String(muted));
    get('mute').textContent = muted ? 'Ativar áudio' : 'Silenciar áudio';
    if (mode === 'listen') changeMode(mode);
  });
  window.addEventListener('pagehide', () => { listening?.cancel(); player.stop(); });
  changeMode('explore');
})();
