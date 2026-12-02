(() => {
  const get = (id) => document.getElementById(id);
  const catalog = literacyDraft;
  if (validateLiteracyCatalog(catalog).length) throw new Error('Invalid literacy catalog');
  const player = createPedagogicalAudio(catalog.clips);
  const choices = get('choices');
  const actions = get('actions');
  const slots = get('slots');
  const feedback = get('feedback');
  const picture = get('word-picture');
  let wordIndex = 0;
  let listeningIndex = 0;
  let family = catalog.families[0];
  const inFamily = items => items.filter(item => item.family === family);
  let listening;
  let mode = 'explore';
  let word;
  let muted = false;
  let hostMuted = false;
  const fixedMode = document.querySelector('main').dataset.fixedMode;
  const host = createLiteracyHost(window.aprincar);
  const evidence = createLiteracyEvidence(window.aprincar, {
    enabled: document.querySelector('main').dataset.assessment === 'true',
    mode: fixedMode, host, catalog,
  });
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
    for (const item of [...inFamily(catalog.letters), ...inFamily(catalog.phonemes), ...inFamily(catalog.syllables)]) {
      const label = item.kind === 'phoneme-in-context' ? item.label + ' em ' + item.context : item.label;
      button(choices, label, async () => {
        const current = view;
        const result = await player.play(item.audioId);
        if (current === view) {
          audioFeedback(result);
          void evidence.record({ targetId: item.id, result: 'observed', playback: result });
        }
      });
    }
  }
  function showListening() {
    get('heading').textContent = 'Ouça e encontre';
    get('instruction').textContent = 'Escute o som e depois escolha uma sílaba.';
    const items = inFamily(catalog.syllables);
    const target = items[listeningIndex % items.length];
    const challenge = createAuditoryChallenge(items, target.id);
    listening = createListeningSession(challenge, player);
    const options = challenge.options.map(id => {
      const item = items.find(candidate => candidate.id === id);
      return button(choices, item.label, () => {
        const result = listening.choose(item.id);
        if (result === 'unassessed') return;
        void evidence.record({ targetId: target.id, result, attempts: listening.state.attempts,
          playback: { status: 'played', clipId: challenge.audioId } });
        for (const option of options) option.disabled = true;
        say(result === 'success' ? 'Muito bem!' : 'Escute mais uma vez e tente de novo.');
        replay.disabled = listening.state.complete;
        if (result === 'success') button(actions, 'Próximo som', () => {
          listeningIndex++;
          changeMode('listen');
          get('heading').focus();
        }).focus();
      }, true);
    });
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
    const item = inFamily(catalog.words)[wordIndex];
    get('heading').textContent = 'Monte a palavra';
    get('instruction').textContent = 'Encontre as sílabas de ' + item.label + '.';
    const illustration = literacyIllustration(item.id);
    picture.hidden = !illustration;
    if (illustration) picture.src = illustration;
    picture.alt = item.label;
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
      if (result !== 'unassessed') void evidence.record({ targetId: item.id, result, attempts: word.state.attempts });
      say(result === 'success' ? 'Muito bem! Você montou a palavra.' : 'Experimente outra ordem.');
      showWord();
      if (result === 'success') actions.lastElementChild?.focus();
      else actions.firstElementChild?.focus();
    }, !state.canSubmit);
    if (state.complete) button(actions, 'Próxima palavra', () => {
      wordIndex = (wordIndex + 1) % inFamily(catalog.words).length;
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
    const item = inFamily(catalog.words)[wordIndex];
    const distractors = inFamily(catalog.syllables).map(part => part.label).filter(label => !item.syllables.includes(label));
    word = createWordSession(item, distractors.slice(0, 2));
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
    picture.hidden = true;
    picture.removeAttribute('src');
    slots.replaceChildren();
    choices.replaceChildren();
    actions.replaceChildren();
    say('');
    if (mode === 'explore') showExplore();
    else if (mode === 'listen') showListening();
    else startWord();
  }
  for (const item of catalog.families) {
    const element = document.createElement('option');
    element.value = item;
    element.textContent = item;
    get('family').append(element);
  }
  get('family').addEventListener('change', () => {
    family = get('family').value;
    wordIndex = 0;
    listeningIndex = 0;
    changeMode(mode);
  });
  for (const element of document.querySelectorAll('[data-mode]')) {
    element.addEventListener('click', () => { changeMode(element.dataset.mode); get('heading').focus(); });
  }
  function applyMute() {
    listening?.cancel();
    const effective = muted || hostMuted;
    player.setMuted(effective);
    get('mute').disabled = hostMuted;
    get('mute').setAttribute('aria-pressed', String(effective));
    get('mute').textContent = hostMuted ? 'Áudio silenciado pelo aplicativo' : muted ? 'Ativar áudio' : 'Silenciar áudio';
    if (mode === 'listen') changeMode(mode);
  }
  window.AprincarAudio = { setMuted(value) { hostMuted = Boolean(value); applyMute(); } };
  get('mute').addEventListener('click', () => { muted = !muted; applyMute(); });
  window.addEventListener('pagehide', () => { listening?.cancel(); player.stop(); void host.finish(); });
  if (fixedMode) {
    document.querySelector('nav').hidden = true;
    changeMode(fixedMode);
    void host.start(fixedMode);
  } else changeMode('explore');
})();
